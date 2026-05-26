#!/usr/bin/env node

/**
 * 迁移脚本：从共享库 kanban.db 拆分到一人一库架构
 *
 * 用法：node scripts/migrate-to-per-user-db.js
 *
 * 操作：
 * 1. 读取 server/data/kanban.db（只读）
 * 2. 创建 server/data/global.db（认证数据）
 * 3. 按 creator_id 拆分业务数据到 server/data/users/u_{userId}.db
 * 4. 备份旧库为 kanban.db.bak.{timestamp}
 *
 * 幂等性：检测 global.db 是否已存在，存在则提示并退出
 */
import Database from 'better-sqlite3'
import fs from 'fs'
import path, { dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.join(__dirname, 'data')
const SHARED_DB_PATH = path.join(DATA_DIR, 'kanban.db')
const GLOBAL_DB_PATH = path.join(DATA_DIR, 'global.db')
const USERS_DIR = path.join(DATA_DIR, 'users')

// 检查共享库是否存在
if (!fs.existsSync(SHARED_DB_PATH)) {
  console.error('❌ 找不到共享库:', SHARED_DB_PATH)
  process.exit(1)
}

// 检查 global.db 是否已存在（幂等性）
if (fs.existsSync(GLOBAL_DB_PATH)) {
  console.error('❌ global.db 已存在，迁移可能已经执行过')
  console.error('   如需重新迁移，请先删除 global.db 和 users/ 目录')
  process.exit(1)
}

console.log('🚀 开始迁移：一人一库物理隔离')
console.log(`📂 共享库: ${SHARED_DB_PATH}`)
console.log(`📂 目标: ${GLOBAL_DB_PATH} + ${USERS_DIR}/u_*.db`)
console.log()

// 以只读方式打开共享库
const sharedDb = new Database(SHARED_DB_PATH, { readonly: true, fileMustExist: true })

// 创建 global.db
fs.mkdirSync(DATA_DIR, { recursive: true })
fs.mkdirSync(USERS_DIR, { recursive: true })

const globalDb = new Database(GLOBAL_DB_PATH)
globalDb.pragma('journal_mode = WAL')
globalDb.pragma('foreign_keys = ON')

// 初始化 global.db Schema
globalDb.exec(`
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

// 用户库 Schema 模板
const USER_DB_SCHEMA = `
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
    content     TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    updated_at  TEXT,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_projects_creator_id ON projects(creator_id);
  CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
  CREATE INDEX IF NOT EXISTS idx_sprints_project_id ON sprints(project_id);
  CREATE INDEX IF NOT EXISTS idx_comments_task_id ON comments(task_id);
`

// ========= 迁移统计 =========
let stats = {
  users: 0,
  refresh_tokens: 0,
  email_verify_codes: 0,
  projects: 0,
  tasks: 0,
  sprints: 0,
  comments: 0,
  userDbs: 0,
  orphanProjects: 0
}

// ========= Step 1: 迁移认证数据到 global.db =========
console.log('📋 Step 1: 迁移认证数据到 global.db ...')

const users = sharedDb.prepare('SELECT * FROM users').all()
const insertUser = globalDb.prepare(`
  INSERT OR IGNORE INTO users (id, email, password_hash, display_name, avatar_url, provider, google_id, email_verified, created_at, updated_at)
  VALUES (@id, @email, @password_hash, @display_name, @avatar_url, @provider, @google_id, @email_verified, @created_at, @updated_at)
`)

for (const u of users) {
  insertUser.run(u)
  stats.users++
}

const refreshTokens = sharedDb.prepare('SELECT * FROM refresh_tokens').all()
const insertRefreshToken = globalDb.prepare(`
  INSERT OR IGNORE INTO refresh_tokens (token, user_id, expires_at, created_at)
  VALUES (@token, @user_id, @expires_at, @created_at)
`)

for (const rt of refreshTokens) {
  insertRefreshToken.run(rt)
  stats.refresh_tokens++
}

const emailCodes = sharedDb.prepare('SELECT * FROM email_verify_codes').all()
const insertEmailCode = globalDb.prepare(`
  INSERT OR IGNORE INTO email_verify_codes (id, email, code, purpose, expires_at, used, created_at)
  VALUES (@id, @email, @code, @purpose, @expires_at, @used, @created_at)
`)

for (const ec of emailCodes) {
  insertEmailCode.run(ec)
  stats.email_verify_codes++
}

console.log(`   ✅ users: ${stats.users}, refresh_tokens: ${stats.refresh_tokens}, email_verify_codes: ${stats.email_verify_codes}`)

// ========= Step 2: 按 creator_id 拆分业务数据 =========
console.log()
console.log('📋 Step 2: 拆分业务数据到用户库 ...')

const allProjects = sharedDb.prepare('SELECT * FROM projects').all()
const userDbCache = new Map()

function getUserDbForMigration(userId) {
  if (!userId) return null
  if (userDbCache.has(userId)) return userDbCache.get(userId)

  const dbPath = path.join(USERS_DIR, `u_${userId}.db`)
  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.exec(USER_DB_SCHEMA)
  db.prepare(`INSERT OR REPLACE INTO _meta (key, value) VALUES ('schema_version', '1.0')`).run()
  userDbCache.set(userId, db)
  stats.userDbs++
  return db
}

for (const project of allProjects) {
  const userId = project.creator_id
  if (!userId) {
    stats.orphanProjects++
    console.log(`   ⚠️ 跳过无归属项目: ${project.id} (${project.name})`)
    continue
  }

  const userDb = getUserDbForMigration(userId)
  if (!userDb) continue

  // 迁移项目
  userDb.prepare(`
    INSERT OR IGNORE INTO projects (id, name, sort_order, columns, next_column_num, creator_id, created_at)
    VALUES (@id, @name, @sort_order, @columns, @next_column_num, @creator_id, @created_at)
  `).run(project)
  stats.projects++

  // 迁移该项目的 Sprint
  const sprints = sharedDb.prepare('SELECT * FROM sprints WHERE project_id = ?').all(project.id)
  for (const sprint of sprints) {
    userDb.prepare(`
      INSERT OR IGNORE INTO sprints (id, project_id, name, end_date, goal, columns, next_column_num, created_at)
      VALUES (@id, @project_id, @name, @end_date, @goal, @columns, @next_column_num, @created_at)
    `).run({
      ...sprint,
      columns: project.columns || '[]',
      next_column_num: project.next_column_num || 1
    })
    stats.sprints++
  }

  // 迁移该项目的任务
  const tasks = sharedDb.prepare('SELECT * FROM tasks WHERE project_id = ?').all(project.id)
  for (const task of tasks) {
    userDb.prepare(`
      INSERT OR IGNORE INTO tasks (id, project_id, sprint_id, title, desc, status, priority, progress, completed_at, due_date, sort_order, created_at)
      VALUES (@id, @project_id, @sprint_id, @title, @desc, @status, @priority, @progress, @completed_at, @due_date, @sort_order, @created_at)
    `).run(task)
    stats.tasks++

    // 迁移该任务的评论
    const comments = sharedDb.prepare('SELECT * FROM comments WHERE task_id = ?').all(task.id)
    for (const comment of comments) {
      userDb.prepare(`
        INSERT OR IGNORE INTO comments (id, task_id, content, created_at, updated_at)
        VALUES (@id, @task_id, @content, @created_at, @updated_at)
      `).run(comment)
      stats.comments++
    }
  }
}

console.log(`   ✅ ${stats.userDbs} 个用户库, ${stats.projects} 项目, ${stats.sprints} Sprint, ${stats.tasks} 任务, ${stats.comments} 评论`)
if (stats.orphanProjects > 0) {
  console.log(`   ⚠️ ${stats.orphanProjects} 个无归属项目被跳过`)
}

// ========= Step 3: 记录迁移版本 =========
globalDb.prepare(`INSERT OR REPLACE INTO _meta (key, value) VALUES ('schema_version', '0.16.0')`).run()

// ========= Step 4: 关闭数据库 =========
sharedDb.close()
globalDb.close()
for (const db of userDbCache.values()) {
  db.close()
}

// ========= Step 5: 备份旧库 =========
const timestamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
const backupPath = `${SHARED_DB_PATH}.bak.${timestamp}`
fs.renameSync(SHARED_DB_PATH, backupPath)

console.log()
console.log('📦 旧库已备份:', backupPath)
console.log()
console.log('========== 迁移完成 ==========')
console.log(`   users: ${stats.users}`)
console.log(`   refresh_tokens: ${stats.refresh_tokens}`)
console.log(`   email_verify_codes: ${stats.email_verify_codes}`)
console.log(`   用户库: ${stats.userDbs} 个`)
console.log(`   projects: ${stats.projects}`)
console.log(`   sprints: ${stats.sprints}`)
console.log(`   tasks: ${stats.tasks}`)
console.log(`   comments: ${stats.comments}`)
console.log('================================')
