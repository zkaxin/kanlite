/**
 * 数据库工厂 — 一人一库物理隔离 + SQLCipher 加密
 *
 * 核心设计：
 * - global.db：认证数据（users / refresh_tokens / email_verify_codes）明文存储
 * - u_{userId}.db：业务数据（projects / tasks / sprints / comments）AES-256 加密
 *
 * 密钥管理：
 * - 每个用户仍然持有独立 user_db_key
 * - user_db_key 经 MASTER_KEY/DB_MASTER_KEY 保护后存入 global.db.encrypted_user_db_key
 * - 浏览器不再派生、存储或传输用户库密钥
 *
 * LRU 缓存最多持有 MAX_OPEN 个连接，淘汰时自动关闭。
 */
import 'dotenv/config'
import Database from 'better-sqlite3-multiple-ciphers'
import path from 'path'
import fs from 'fs'
import { decryptManagedDbKey, encryptManagedDbKey, generateDbKey } from './helpers/db-key.js'

const DATA_DIR = process.env.DATA_DIR || path.join(import.meta.dirname || path.dirname(new URL(import.meta.url).pathname), 'data')
const GLOBAL_DB_PATH = path.join(DATA_DIR, 'global.db')
const USERS_DIR = path.join(DATA_DIR, 'users')

/**
 * 用户业务库的目标结构版本。
 * 只有当发布内容包含用户库 schema / 数据迁移时才提升此版本，
 * 以要求已有会话重新登录后再执行升级。
 */
export const USER_DB_SCHEMA_VERSION = '1.1.4'
export const KEY_MODE_SERVER_MANAGED = 'server_managed'
export const KEY_MODE_PASSWORD_DERIVED = 'password_derived'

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

function compareSchemaVersions(left, right) {
  const leftParts = String(left || '').split('.').map(Number)
  const rightParts = String(right || '').split('.').map(Number)
  const length = Math.max(leftParts.length, rightParts.length)
  for (let i = 0; i < length; i++) {
    const delta = (leftParts[i] || 0) - (rightParts[i] || 0)
    if (delta !== 0) return delta
  }
  return 0
}

export function requiresUserDbUpgrade(schemaVersion) {
  return !schemaVersion || compareSchemaVersions(schemaVersion, USER_DB_SCHEMA_VERSION) < 0
}

export function markUserDbSchemaCurrent(userId) {
  getGlobalDb()
    .prepare('UPDATE users SET user_db_schema_version = ? WHERE id = ?')
    .run(USER_DB_SCHEMA_VERSION, userId)
}

export function getManagedUserDbKey(userId) {
  const user = getGlobalDb().prepare(`
    SELECT encrypted_user_db_key, db_key_server, key_mode
    FROM users
    WHERE id = ?
  `).get(userId)

  if (!user) {
    throw new Error('用户不存在')
  }

  if (user.encrypted_user_db_key) {
    return decryptManagedDbKey(user.encrypted_user_db_key)
  }

  const error = new Error('用户数据库密钥尚未完成服务端托管迁移，请重新登录')
  error.code = 'DB_KEY_MIGRATION_REQUIRED'
  throw error
}

export function setManagedUserDbKey(userId, dbKey, { clearLegacyServerKey = true } = {}) {
  const encrypted = encryptManagedDbKey(dbKey)
  const now = new Date().toISOString()
  getGlobalDb().prepare(`
    UPDATE users
    SET encrypted_user_db_key = ?,
        key_mode = ?,
        key_migrated_at = ?,
        db_key_server = CASE WHEN ? THEN NULL ELSE db_key_server END,
        user_db_schema_version = ?,
        updated_at = ?
    WHERE id = ?
  `).run(encrypted, KEY_MODE_SERVER_MANAGED, now, clearLegacyServerKey ? 1 : 0, USER_DB_SCHEMA_VERSION, now, userId)
  return encrypted
}

export function ensureManagedUserDbKey(userId) {
  try {
    return getManagedUserDbKey(userId)
  } catch (err) {
    if (err.code !== 'DB_KEY_MIGRATION_REQUIRED') throw err
  }
  const dbKey = generateDbKey()
  setManagedUserDbKey(userId, dbKey)
  return dbKey
}

export function adoptServerManagedDbKey(userId, dbKey) {
  setManagedUserDbKey(userId, dbKey)
  return dbKey
}

export function migrateUserDbToManagedKey(userId, oldDbKeys = null) {
  const dbPath = path.join(USERS_DIR, `u_${userId}.db`)
  fs.mkdirSync(USERS_DIR, { recursive: true })

  const newDbKey = generateDbKey()

  if (!fs.existsSync(dbPath)) {
    setManagedUserDbKey(userId, newDbKey)
    initNewUserDb(userId, newDbKey)
    return newDbKey
  }

  let oldDb = null
  let workingOldKey = null
  try {
    oldDb = getUserDb(userId, oldDbKeys)
    workingOldKey = oldDb?._kanliteDbKey || (oldDbKeys ? String(oldDbKeys).split(',')[0] : null)
  } finally {
    try { oldDb?.close() } catch {}
    evictUserCache(userId)
  }

  if (!workingOldKey) {
    const error = new Error('无法确认旧用户数据库密钥，不能迁移到服务端托管密钥')
    error.code = 'DB_KEY_MIGRATION_FAILED'
    throw error
  }

  rekeyUserDb(userId, workingOldKey, newDbKey)
  setManagedUserDbKey(userId, newDbKey)
  upgradeUserDbAfterLogin(userId, newDbKey)
  return newDbKey
}

/**
 * 登录已确认用户身份且提供了数据库密钥后，才允许执行用户库迁移。
 */
export function upgradeUserDbAfterLogin(userId, dbKey = null) {
  const userDb = getUserDb(userId, dbKey)
  userDb.prepare("INSERT OR REPLACE INTO _meta (key, value) VALUES ('schema_version', ?)").run(USER_DB_SCHEMA_VERSION)
  markUserDbSchemaCurrent(userId)
  return userDb
}

/**
 * 根据 userId 获取用户库（带加密支持）
 * @param {string} userId  - 用户 ID
 * @param {string|null} dbKey - 64 字符 hex 密钥，支持逗号分隔的多密钥（向后兼容老用户）
 *                              格式: "newKey,oldKey"，依次尝试直到成功
 */
export function getUserDb(userId, dbKey = null) {
  const dbPath = path.join(USERS_DIR, `u_${userId}.db`)
  fs.mkdirSync(USERS_DIR, { recursive: true })

  const resolvedDbKey = dbKey || getManagedUserDbKey(userId)

  // 支持逗号分隔的多密钥（向后兼容：前端同时派生新旧两种密钥）
  const keys = resolvedDbKey ? String(resolvedDbKey).split(',') : [null]
  const firstKey = keys[0]

  // 明文自动迁移（仅在提供密钥且数据库是明文时，用第一个密钥迁移）
  if (firstKey && fs.existsSync(dbPath) && !isDbEncrypted(dbPath)) {
    console.log(`[db-factory] 检测到明文数据库，自动迁移: u_${userId}.db`)
    migrateToEncrypted(dbPath, firstKey)
    console.log(`[db-factory] ✅ 迁移完成: u_${userId}.db`)
  }

  let lastError = null
  for (const key of keys) {
    const cacheKey = key ? `${userId}:${key.slice(0, 8)}` : `${userId}:plain`
    const cached = lruGet(cacheKey)
    if (cached) return cached

    const db = new Database(dbPath)
    try {
      if (key) {
        db.pragma(`cipher='sqlcipher'`)
        db.pragma(`key="${key}"`)
      } else if (fs.existsSync(dbPath) && isDbEncrypted(dbPath)) {
        // 加密数据库但没有提供密钥 → 尝试下一个密钥
        db.close()
        if (keys.length > 1) continue
        throw new Error('数据库已加密，但服务端托管密钥缺失或无效')
      }
      db.pragma('journal_mode = WAL')  // 密钥正确时才能成功
      db.pragma('foreign_keys = ON')
      initUserSchema(db)
      Object.defineProperty(db, '_kanliteDbKey', {
        value: key,
        enumerable: false,
        configurable: true
      })
      lruSet(cacheKey, db)
      return db
    } catch (e) {
      try { db.close() } catch {}
      lastError = e
      // 还有备用密钥 → 静默尝试下一个
      if (key !== keys[keys.length - 1]) continue
    }
  }

  if (lastError) throw lastError
  throw new Error('无法打开数据库')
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
  const backupPath = getAvailableBackupPath(dbPath)
  const newPath = dbPath + '.new'

  if (fs.existsSync(newPath)) {
    fs.rmSync(newPath, { force: true })
  }

  // 1. 明文打开旧数据库
  const oldDb = new Database(dbPath)
  oldDb.pragma('wal_checkpoint(TRUNCATE)')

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

function getAvailableBackupPath(dbPath) {
  const basePath = dbPath + '.backup'
  if (!fs.existsSync(basePath)) return basePath

  const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14)
  let idx = 0
  let candidate = `${basePath}.${stamp}`
  while (fs.existsSync(candidate)) {
    idx += 1
    candidate = `${basePath}.${stamp}.${idx}`
  }
  return candidate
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

/**
 * 重新加密用户数据库（修改密码时使用）
 * SQLCipher 不支持在 WAL 模式下 rekey，因此需要：
 * 1. 关闭所有缓存连接
 * 2. 用旧密钥打开数据库
 * 3. 切换到 DELETE journal mode
 * 4. 执行 PRAGMA rekey
 * 5. 切回 WAL mode
 * 6. 关闭连接
 *
 * @param {string} userId  - 用户 ID
 * @param {string} oldKey  - 旧数据库密钥（64 字符 hex）
 * @param {string} newKey  - 新数据库密钥（64 字符 hex）
 */
export function rekeyUserDb(userId, oldKey, newKey) {
  const dbPath = path.join(USERS_DIR, `u_${userId}.db`)

  // 1. 先清除所有缓存连接（确保文件没有被占用）
  evictUserCache(userId)

  // 2. 用旧密钥打开数据库
  const db = new Database(dbPath)
  try {
    db.pragma(`cipher='sqlcipher'`)
    db.pragma(`key="${oldKey}"`)

    // 3. 切换到 DELETE mode（rekey 不支持 WAL）
    db.pragma('journal_mode = DELETE')

    // 4. 执行 rekey
    db.pragma(`rekey="${newKey}"`)

    // 5. 切回 WAL mode
    db.pragma('journal_mode = WAL')

    // 6. 关闭连接
    db.close()
  } catch (err) {
    try { db.close() } catch {}
    throw err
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
      db_key_server    TEXT,
      db_key_recovery  TEXT,
      encrypted_user_db_key TEXT,
      key_mode         TEXT DEFAULT 'password_derived',
      key_migrated_at  TEXT,
      user_db_schema_version TEXT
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

    CREATE TABLE IF NOT EXISTS access_logs (
      id          TEXT PRIMARY KEY,
      visitor_id  TEXT NOT NULL,
      user_id     TEXT,
      path        TEXT NOT NULL,
      referrer    TEXT,
      user_agent  TEXT,
      ip_hash     TEXT,
      created_at  TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_email_verify_codes_email ON email_verify_codes(email);
    CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);
    CREATE INDEX IF NOT EXISTS idx_access_logs_created_at ON access_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_access_logs_visitor_date ON access_logs(visitor_id, created_at);
  `)

  // 自动补齐新字段（旧 global.db 升级兼容）
  const cols = db.prepare(`PRAGMA table_info(users)`).all().map(c => c.name)
  if (!cols.includes('db_key_salt')) {
    db.exec(`ALTER TABLE users ADD COLUMN db_key_salt TEXT`)
  }
  if (!cols.includes('db_key_server')) {
    db.exec(`ALTER TABLE users ADD COLUMN db_key_server TEXT`)
  }
  if (!cols.includes('db_key_recovery')) {
    db.exec(`ALTER TABLE users ADD COLUMN db_key_recovery TEXT`)
  }
  if (!cols.includes('encrypted_user_db_key')) {
    db.exec(`ALTER TABLE users ADD COLUMN encrypted_user_db_key TEXT`)
  }
  if (!cols.includes('key_mode')) {
    db.exec(`ALTER TABLE users ADD COLUMN key_mode TEXT DEFAULT 'password_derived'`)
  }
  if (!cols.includes('key_migrated_at')) {
    db.exec(`ALTER TABLE users ADD COLUMN key_migrated_at TEXT`)
  }
  if (!cols.includes('user_db_schema_version')) {
    db.exec(`ALTER TABLE users ADD COLUMN user_db_schema_version TEXT`)
  }

  const sessionClearMarker = db.prepare(
    "SELECT value FROM _meta WHERE key = 'email_sessions_cleared_for_server_managed_keys'"
  ).get()
  if (!sessionClearMarker) {
    db.exec(`
      DELETE FROM refresh_tokens
      WHERE user_id IN (SELECT id FROM users WHERE provider = 'email')
    `)
    db.prepare("INSERT OR REPLACE INTO _meta (key, value) VALUES ('email_sessions_cleared_for_server_managed_keys', ?)")
      .run(new Date().toISOString())
  }

  const accessLogCols = db.prepare(`PRAGMA table_info(access_logs)`).all().map(c => c.name)
  if (!accessLogCols.includes('user_id')) {
    db.exec(`ALTER TABLE access_logs ADD COLUMN user_id TEXT`)
  }
  db.exec(`CREATE INDEX IF NOT EXISTS idx_access_logs_user_date ON access_logs(user_id, created_at)`)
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
      id              TEXT PRIMARY KEY,
      project_id      TEXT NOT NULL,
      name            TEXT NOT NULL,
      end_date        TEXT NOT NULL,
      goal            TEXT DEFAULT '',
      columns         TEXT NOT NULL DEFAULT '[]',
      next_column_num INTEGER DEFAULT 1,
      created_at      TEXT NOT NULL,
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

  // 迁移：Sprint 使用独立列配置，旧数据从项目列复制为每个 Sprint 的初始配置。
  const sprintsCols = db.prepare('PRAGMA table_info(sprints)').all().map(c => c.name)
  if (!sprintsCols.includes('columns')) {
    db.exec("ALTER TABLE sprints ADD COLUMN columns TEXT NOT NULL DEFAULT '[]'")
  }
  if (!sprintsCols.includes('next_column_num')) {
    db.exec('ALTER TABLE sprints ADD COLUMN next_column_num INTEGER DEFAULT 1')
  }
  const sprintColumnsMigrated = db.prepare("SELECT value FROM _meta WHERE key = '_sprint_columns_migrated'").get()
  if (!sprintColumnsMigrated) {
    db.exec(`
      UPDATE sprints
      SET columns = COALESCE((SELECT projects.columns FROM projects WHERE projects.id = sprints.project_id), '[]'),
          next_column_num = COALESCE((SELECT projects.next_column_num FROM projects WHERE projects.id = sprints.project_id), 1)
      WHERE columns IS NULL OR columns = '[]';
    `)
    db.prepare("INSERT OR REPLACE INTO _meta (key, value) VALUES ('_sprint_columns_migrated', '1')").run()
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
 * 为新用户初始化用户库。
 * 新账号不自动创建项目，由用户进入看板后手动创建第一个项目。
 * @param {string} userId
 * @param {string|null} dbKey - 加密密钥（新用户直接用加密库创建）
 */
export function initNewUserDb(userId, dbKey = null) {
  const userDb = getUserDb(userId, dbKey)
  userDb.prepare("INSERT OR REPLACE INTO _meta (key, value) VALUES ('schema_version', ?)").run(USER_DB_SCHEMA_VERSION)
  markUserDbSchemaCurrent(userId)
  return userDb
}
