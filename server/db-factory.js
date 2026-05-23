/**
 * 数据库工厂 — 一人一库物理隔离 + SQLCipher 加密
 *
 * 核心设计：
 * - global.db：认证数据（users / refresh_tokens / email_verify_codes）明文存储
 * - u_{userId}.db：业务数据（projects / tasks / sprints / comments）AES-256 加密
 *
 * 密钥管理：
 * - email 用户：前端 PBKDF2(password, db_key_salt) 派生 db_key，经 X-DB-Key header 传入
 * - OAuth 用户：服务端生成随机 db_key 存入 users.db_key_server
 *
 * LRU 缓存最多持有 MAX_OPEN 个连接，淘汰时自动关闭。
 */
import 'dotenv/config'
import Database from 'better-sqlite3-multiple-ciphers'
import path from 'path'
import fs from 'fs'

const DATA_DIR = process.env.DATA_DIR || path.join(import.meta.dirname || path.dirname(new URL(import.meta.url).pathname), 'data')
const GLOBAL_DB_PATH = path.join(DATA_DIR, 'global.db')
const USERS_DIR = path.join(DATA_DIR, 'users')

// LRU 缓存
const MAX_OPEN = 200
const cache = new Map()
const accessOrder = []

function lruGet(key) {
  if (!cache.has(key)) return null
  const idx = accessOrder.indexOf(key)
  if (idx > -1) accessOrder.splice(idx, 1)
  accessOrder.push(key)
  return cache.get(key)
}

function lruSet(key, db) {
  if (cache.has(key)) {
    const idx = accessOrder.indexOf(key)
    if (idx > -1) accessOrder.splice(idx, 1)
    accessOrder.push(key)
    return
  }
  if (cache.size >= MAX_OPEN) {
    const oldest = accessOrder.shift()
    const oldDb = cache.get(oldest)
    if (oldDb) {
      try { oldDb.close() } catch {}
    }
    cache.delete(oldest)
  }
  cache.set(key, db)
  accessOrder.push(key)
}

/** 获取全局认证库（明文，不加密） */
export function getGlobalDb() {
  return getDbByPath(GLOBAL_DB_PATH)
}

/**
 * 根据 userId 获取用户库（带加密支持）
 * @param {string} userId  - 用户 ID
 * @param {string|null} dbKey - 64 字符 hex 密钥；null 表示不加密（兼容明文旧库）
 */
export function getUserDb(userId, dbKey = null) {
  const dbPath = path.join(USERS_DIR, `u_${userId}.db`)

  // 缓存键包含 key 前缀，不同密钥不共用同一连接
  const cacheKey = dbKey ? `${userId}:${dbKey.slice(0, 8)}` : `${userId}:plain`
  const cached = lruGet(cacheKey)
  if (cached) return cached

  // 确保目录存在
  fs.mkdirSync(USERS_DIR, { recursive: true })

  // 如果数据库文件已存在且是明文，且提供了 dbKey → 自动迁移
  if (dbKey && fs.existsSync(dbPath) && !isDbEncrypted(dbPath)) {
    console.log(`[db-factory] 检测到明文数据库，自动迁移: u_${userId}.db`)
    migrateToEncrypted(dbPath, dbKey)
    console.log(`[db-factory] ✅ 迁移完成: u_${userId}.db`)
  }

  const db = new Database(dbPath)
  if (dbKey) {
    db.pragma(`cipher='sqlcipher'`)
    db.pragma(`key="${dbKey}"`)
  } else if (fs.existsSync(dbPath) && isDbEncrypted(dbPath)) {
    // 加密数据库但没有提供密钥 → 立即报错，避免后续 WAL pragma 崩溃
    db.close()
    throw new Error('数据库已加密，需要提供解密密钥（X-DB-Key header 缺失或为空）')
  }
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  initUserSchema(db)

  lruSet(cacheKey, db)
  return db
}

/**
 * 检测 SQLite 文件是否已加密
 * 尝试不带密钥读取 sqlite_master 表，失败则为加密
 */
function isDbEncrypted(dbPath) {
  if (!fs.existsSync(dbPath)) return false
  let testDb = null
  try {
    testDb = new Database(dbPath, { readonly: true })
    testDb.pragma('integrity_check')
    return false  // 明文，可以正常读取
  } catch {
    return true   // 加密，读取失败
  } finally {
    if (testDb) {
      try { testDb.close() } catch {}
    }
  }
}

/**
 * 将明文数据库迁移为 SQLCipher 加密格式
 * 迁移完成后旧文件保留为 .backup
 */
function migrateToEncrypted(dbPath, dbKey) {
  const backupPath = dbPath + '.backup'
  const newPath = dbPath + '.new'

  // 如果已有 .backup，说明之前迁移过，直接跳过
  if (fs.existsSync(backupPath) && !fs.existsSync(dbPath + '.new')) {
    return
  }

  // 1. 明文打开旧数据库
  const oldDb = new Database(dbPath)

  // 2. 创建新加密数据库
  const newDb = new Database(newPath)
  newDb.pragma(`cipher='sqlcipher'`)
  newDb.pragma(`key="${dbKey}"`)
  newDb.pragma('journal_mode = WAL')
  newDb.pragma('foreign_keys = OFF') // 迁移期间关闭外键约束

  // 3. 复制表结构 + 数据（按依赖顺序：先父表，再子表）
  const tables = ['_meta', 'projects', 'sprints', 'tasks', 'comments']
  for (const tableName of tables) {
    const meta = oldDb.prepare(
      `SELECT sql FROM sqlite_master WHERE type='table' AND name=?`
    ).get(tableName)
    if (!meta) continue

    // 创建表结构
    newDb.exec(meta.sql)

    // 复制数据
    const rows = oldDb.prepare(`SELECT * FROM ${tableName}`).all()
    if (rows.length === 0) continue

    const cols = Object.keys(rows[0])
    const placeholders = cols.map(() => '?').join(',')
    const insertStmt = newDb.prepare(
      `INSERT OR IGNORE INTO ${tableName} (${cols.join(',')}) VALUES (${placeholders})`
    )
    const insertMany = newDb.transaction((allRows) => {
      for (const row of allRows) insertStmt.run(Object.values(row))
    })
    insertMany(rows)
  }

  // 复制索引
  const indexes = oldDb.prepare(
    `SELECT sql FROM sqlite_master WHERE type='index' AND sql IS NOT NULL`
  ).all()
  for (const idx of indexes) {
    try { newDb.exec(idx.sql) } catch {}
  }

  // 4. 关闭两个数据库
  oldDb.close()
  newDb.pragma('foreign_keys = ON')
  newDb.close()

  // 5. 替换文件
  fs.renameSync(dbPath, backupPath)
  fs.renameSync(newPath, dbPath)
}

/** 根据文件路径获取库（仅用于 global.db，不加密） */
export function getDbByPath(dbPath) {
  const cached = lruGet(dbPath)
  if (cached) return cached

  fs.mkdirSync(path.dirname(dbPath), { recursive: true })

  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  if (dbPath === GLOBAL_DB_PATH || path.basename(dbPath) === 'global.db') {
    initGlobalSchema(db)
  } else {
    initUserSchema(db)
  }

  lruSet(dbPath, db)
  return db
}

/** 关闭所有连接（用于优雅退出） */
export function closeAll() {
  for (const [, db] of cache) {
    try { db.close() } catch {}
  }
  cache.clear()
  accessOrder.length = 0
}

/**
 * 清除指定用户的所有缓存连接（用于密码修改后刷新密钥）
 * @param {string} userId - 用户 ID
 */
export function evictUserCache(userId) {
  const keysToDelete = []
  for (const key of cache.keys()) {
    if (key.startsWith(`${userId}:`)) {
      keysToDelete.push(key)
    }
  }
  for (const key of keysToDelete) {
    const db = cache.get(key)
    if (db) {
      try { db.close() } catch {}
    }
    cache.delete(key)
    const idx = accessOrder.indexOf(key)
    if (idx > -1) accessOrder.splice(idx, 1)
  }
}

/** 全局库 Schema（认证相关，明文存储） */
function initGlobalSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS _meta (key TEXT PRIMARY KEY, value TEXT);

    CREATE TABLE IF NOT EXISTS users (
      id               TEXT PRIMARY KEY,
      email            TEXT UNIQUE NOT NULL,
      password_hash    TEXT,
      display_name     TEXT,
      avatar_url       TEXT,
      provider         TEXT DEFAULT 'email',
      google_id        TEXT UNIQUE,
      email_verified   INTEGER DEFAULT 0,
      created_at       TEXT NOT NULL,
      updated_at       TEXT,
      db_key_salt      TEXT,
      db_key_server    TEXT
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      token         TEXT PRIMARY KEY,
      user_id       TEXT NOT NULL,
      expires_at    TEXT NOT NULL,
      created_at    TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS email_verify_codes (
      id          TEXT PRIMARY KEY,
      email       TEXT NOT NULL,
      code        TEXT NOT NULL,
      purpose     TEXT NOT NULL,
      expires_at  TEXT NOT NULL,
      used        INTEGER DEFAULT 0,
      created_at  TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_email_verify_codes_email ON email_verify_codes(email);
    CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);
  `)

  // 自动补齐新字段（旧 global.db 升级兼容）
  const cols = db.prepare(`PRAGMA table_info(users)`).all().map(c => c.name)
  if (!cols.includes('db_key_salt')) {
    db.exec(`ALTER TABLE users ADD COLUMN db_key_salt TEXT`)
  }
  if (!cols.includes('db_key_server')) {
    db.exec(`ALTER TABLE users ADD COLUMN db_key_server TEXT`)
  }
}

/** 用户库 Schema（业务数据，加密存储） */
function initUserSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS _meta (key TEXT PRIMARY KEY, value TEXT);

    CREATE TABLE IF NOT EXISTS projects (
      id              TEXT PRIMARY KEY,
      name            TEXT NOT NULL,
      sort_order      INTEGER DEFAULT 0,
      columns         TEXT NOT NULL DEFAULT '[]',
      next_column_num INTEGER DEFAULT 1,
      creator_id      TEXT,
      created_at      TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id            TEXT PRIMARY KEY,
      project_id    TEXT NOT NULL,
      sprint_id     TEXT,
      title         TEXT NOT NULL,
      desc          TEXT DEFAULT '',
      status        TEXT NOT NULL,
      priority      TEXT DEFAULT '',
      progress      INTEGER DEFAULT 0,
      completed_at  TEXT,
      due_date      TEXT,
      sort_order    INTEGER DEFAULT 0,
      created_at    TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sprints (
      id          TEXT PRIMARY KEY,
      project_id  TEXT NOT NULL,
      name        TEXT NOT NULL,
      end_date    TEXT NOT NULL,
      goal        TEXT DEFAULT '',
      created_at  TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS comments (
      id          TEXT PRIMARY KEY,
      task_id     TEXT NOT NULL,
      user_id     TEXT,
      content     TEXT NOT NULL,
      created_at  TEXT NOT NULL,
      updated_at  TEXT,
      FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_projects_creator_id ON projects(creator_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
    CREATE INDEX IF NOT EXISTS idx_sprints_project_id ON sprints(project_id);
    CREATE INDEX IF NOT EXISTS idx_comments_task_id ON comments(task_id);
  `)

  // 迁移：comments 表新增 user_id 列（v0.19.0）
  const commentsCols = db.prepare('PRAGMA table_info(comments)').all().map(c => c.name)
  if (!commentsCols.includes('user_id')) {
    db.exec('ALTER TABLE comments ADD COLUMN user_id TEXT')
    // 旧评论 user_id 为 NULL，API 层 fallback 到 req.user
  }

  // 迁移：tasks 表新增 tags 列（v0.19.x）
  const tasksCols = db.prepare('PRAGMA table_info(tasks)').all().map(c => c.name)
  if (!tasksCols.includes('tags')) {
    db.exec("ALTER TABLE tasks ADD COLUMN tags TEXT DEFAULT '[]'")
  }
  // 迁移：tasks 表新增子卡片字段（v0.20.x）
  if (!tasksCols.includes('parent_card_id')) {
    db.exec('ALTER TABLE tasks ADD COLUMN parent_card_id TEXT')
  }
  if (!tasksCols.includes('is_subcard_done')) {
    db.exec('ALTER TABLE tasks ADD COLUMN is_subcard_done INTEGER DEFAULT 0')
  }
  if (!tasksCols.includes('subcard_sort_order')) {
    db.exec('ALTER TABLE tasks ADD COLUMN subcard_sort_order INTEGER DEFAULT 0')
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_tasks_parent_card_id ON tasks(parent_card_id)')

  // 迁移：projects 表新增 tag_labels 列（v0.19.x，存项目级标签文字 JSON Map）
  const projectsCols = db.prepare('PRAGMA table_info(projects)').all().map(c => c.name)
  if (!projectsCols.includes('tag_labels')) {
    db.exec("ALTER TABLE projects ADD COLUMN tag_labels TEXT DEFAULT '{}'")
  }

  // 迁移：优先级值从 high/medium/low 转换为 P1/P2/P3（v0.18.2）
  const priorityMigrated = db.prepare("SELECT value FROM _meta WHERE key = '_priority_migrated'").get()
  if (!priorityMigrated) {
    const changes = db.exec(`
      UPDATE tasks SET priority = 'P1' WHERE priority = 'high';
      UPDATE tasks SET priority = 'P2' WHERE priority = 'medium';
      UPDATE tasks SET priority = 'P3' WHERE priority = 'low';
    `)
    db.prepare("INSERT OR REPLACE INTO _meta (key, value) VALUES ('_priority_migrated', '1')").run()
  }
}

/**
 * 为新用户初始化用户库并创建默认项目
 * @param {string} userId
 * @param {string|null} dbKey - 加密密钥（新用户直接用加密库创建）
 */
export function initNewUserDb(userId, dbKey = null) {
  const userDb = getUserDb(userId, dbKey)

  const count = userDb.prepare('SELECT COUNT(*) as cnt FROM projects').get().cnt
  if (count === 0) {
    const now = new Date().toISOString()
    const defaultColumns = [
      { id: 'col_review', label: '需求池', color: '#8B5CF6', sort_order: 0 },
      { id: 'col_todo',   label: '待办',   color: '#297AF2', sort_order: 1 },
      { id: 'col_doing',  label: '进行中', color: '#297AF2', sort_order: 2 },
      { id: 'col_verify', label: '待审核', color: '#8b5cf6', sort_order: 3 },
      { id: 'col_done',   label: '已完成', color: '#10B981', sort_order: 4 }
    ]

    const genId = () => {
      const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
      let id = ''
      for (let i = 0; i < 6; i++) id += CHARS[Math.floor(Math.random() * CHARS.length)]
      return id
    }

    const projectId = genId()
    const sprintId = genId()

    userDb.prepare(`
      INSERT INTO projects (id, name, sort_order, columns, next_column_num, creator_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(projectId, '我的第一个项目', 0, JSON.stringify(defaultColumns), 1, userId, now)

    userDb.prepare(`
      INSERT INTO sprints (id, project_id, name, end_date, goal, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(sprintId, projectId, 'Sprint-260429', now.split('T')[0], '', now)
  }

  return userDb
}
