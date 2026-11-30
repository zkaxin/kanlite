/**
 * 数据库工厂 — 一人一库物理隔离（明文存储）
 *
 * 核心设计：
 * - global.db：认证数据（users / refresh_tokens / email_verify_codes）
 * - u_{userId}.db：业务数据（projects / tasks / sprints / comments）
 *
 * 用户业务库不再使用 SQLCipher 加密，密钥相关历史字段仅保留用于迁移回滚。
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

/**
 * 用户业务库的目标结构版本。
 * 只有当发布内容包含用户库 schema / 数据迁移时才提升此版本，
 * 以要求已有会话重新登录后再执行升级。
 */
export const USER_DB_SCHEMA_VERSION = '1.1.4'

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

/** 获取全局认证库 */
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

/**
 * 登录或请求鉴权后确保用户库处于目标结构版本。
 */
export function upgradeUserDbAfterLogin(userId) {
  const userDb = getUserDb(userId)
  userDb.prepare("INSERT OR REPLACE INTO _meta (key, value) VALUES ('schema_version', ?)").run(USER_DB_SCHEMA_VERSION)
  markUserDbSchemaCurrent(userId)
  return userDb
}

/** 根据 userId 获取用户库（明文 SQLite） */
export function getUserDb(userId) {
  return getDbByPath(path.join(USERS_DIR, `u_${userId}.db`))
}

/** 根据文件路径获取库（global.db 与用户库均为明文） */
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
 * 清除指定用户的缓存连接（例如迁移或维护后需要重新打开）
 * @param {string} userId - 用户 ID
 */
export function evictUserCache(userId) {
  const dbPath = path.join(USERS_DIR, `u_${userId}.db`)
  const keysToDelete = []
  for (const key of cache.keys()) {
    if (key === dbPath || String(key).startsWith(`${dbPath}:`)) {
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

/** 全局库 Schema（认证相关；密钥字段保留仅为历史兼容与迁移回滚） */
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

  const accessLogCols = db.prepare(`PRAGMA table_info(access_logs)`).all().map(c => c.name)
  if (!accessLogCols.includes('user_id')) {
    db.exec(`ALTER TABLE access_logs ADD COLUMN user_id TEXT`)
  }
  db.exec(`CREATE INDEX IF NOT EXISTS idx_access_logs_user_date ON access_logs(user_id, created_at)`)
}

/** 用户库 Schema（业务数据，明文存储） */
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
 * 为新用户初始化用户库（明文）。
 * 新账号不自动创建项目，由用户进入看板后手动创建第一个项目。
 * @param {string} userId
 */
export function initNewUserDb(userId) {
  return upgradeUserDbAfterLogin(userId)
}
