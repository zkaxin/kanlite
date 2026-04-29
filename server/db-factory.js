/**
 * 数据库工厂 — 一人一库物理隔离
 *
 * 核心设计：
 * - global.db：认证数据（users / refresh_tokens / email_verify_codes）
 * - u_{userId}.db：业务数据（projects / tasks / sprints / comments）
 *
 * LRU 缓存最多持有 MAX_OPEN 个连接，淘汰时自动关闭。
 */
import Database from 'better-sqlite3'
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
  // 更新访问顺序
  const idx = accessOrder.indexOf(key)
  if (idx > -1) accessOrder.splice(idx, 1)
  accessOrder.push(key)
  return cache.get(key)
}

function lruSet(key, db) {
  if (cache.has(key)) {
    // 已存在，只更新顺序
    const idx = accessOrder.indexOf(key)
    if (idx > -1) accessOrder.splice(idx, 1)
    accessOrder.push(key)
    return
  }
  if (cache.size >= MAX_OPEN) {
    // 淘汰最久未使用的连接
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

/** 根据 userId 获取用户库（自动创建） */
export function getUserDb(userId) {
  const dbPath = path.join(USERS_DIR, `u_${userId}.db`)
  return getDbByPath(dbPath)
}

/** 根据文件路径获取库（带缓存 + Schema 初始化） */
export function getDbByPath(dbPath) {
  const cached = lruGet(dbPath)
  if (cached) return cached

  // 确保目录存在
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })

  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  // 根据路径类型初始化 Schema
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
  for (const [key, db] of cache) {
    try { db.close() } catch {}
  }
  cache.clear()
  accessOrder.length = 0
}

/** 全局库 Schema（认证相关） */
function initGlobalSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS _meta (key TEXT PRIMARY KEY, value TEXT);

    CREATE TABLE IF NOT EXISTS users (
      id            TEXT PRIMARY KEY,
      email         TEXT UNIQUE NOT NULL,
      password_hash TEXT,
      display_name  TEXT,
      avatar_url    TEXT,
      provider      TEXT DEFAULT 'email',
      google_id     TEXT UNIQUE,
      email_verified INTEGER DEFAULT 0,
      created_at    TEXT NOT NULL,
      updated_at    TEXT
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
}

/** 用户库 Schema（业务数据） */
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
      priority      TEXT DEFAULT 'medium',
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
}

/**
 * 为新用户初始化用户库并创建默认项目
 * @param {string} userId
 */
export function initNewUserDb(userId) {
  const userDb = getUserDb(userId)

  // 检查是否已有项目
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

    const projectId = (() => {
      const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
      let id = ''
      for (let i = 0; i < 6; i++) id += CHARS[Math.floor(Math.random() * CHARS.length)]
      return id
    })()

    const sprintId = (() => {
      const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
      let id = ''
      for (let i = 0; i < 6; i++) id += CHARS[Math.floor(Math.random() * CHARS.length)]
      return id
    })()

    userDb.prepare(`
      INSERT INTO projects (id, name, sort_order, columns, next_column_num, creator_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(projectId, '我的第一个项目', 0, JSON.stringify(defaultColumns), 1, userId, now)

    userDb.prepare(`
      INSERT INTO sprints (id, project_id, name, end_date, goal, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(sprintId, projectId, 'Sprint-260429', '', now)
  }

  return userDb
}
