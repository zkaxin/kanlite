import express from 'express'
import cors from 'cors'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { mkdirSync, existsSync, readFileSync, renameSync } from 'fs'
import Database from 'better-sqlite3'
import dotenv from 'dotenv'
import cookieParser from 'cookie-parser'
import bcrypt from 'bcryptjs'
import passport from 'passport'
import { Strategy as GoogleStrategy } from 'passport-google-oauth20'

// 加载环境变量
dotenv.config()

// 导入自定义模块
import {
  SlidingWindowLimiter,
  sendCodeLimiter,
  authLimiter,
  globalLimiter,
  verifyAttemptLimiter,
  createRateLimitMiddleware,
  getClientIp
} from './rate-limit.js'
import rateLimitMiddleware from './rate-limit.js'
import { generateCode, sendVerificationEmail, safeCompare } from './email.js'
import {
  signAccessToken, storeRefreshToken, revokeRefreshToken,
  verifyRefreshToken, authMiddleware
} from './middleware/auth.js'
import {
  verifyProjectOwner, verifyTaskOwner,
  verifySprintOwner, verifyCommentOwner
} from './helpers/ownership.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = 3001

// ==================== Cookie 工具 ====================
/**
 * 判断是否应该使用 secure cookie
 * 真正的 HTTPS 环境才设 secure，避免本地 http 开发时 cookie 无法写入
 */
function isSecure() {
  // 显式配置了 HTTPS 环境变量
  if (process.env.HTTPS === 'true' || process.env.PROTOCOL === 'https') return true
  return false
}

/** 统一的 refresh_token cookie 选项 */
const COOKIE_OPTS = {
  httpOnly: true,
  secure: isSecure(),
  sameSite: isSecure() ? 'strict' : 'lax',
  maxAge: 30 * 24 * 3600 * 1000  // 30天
}

// ==================== ID 生成工具 ====================
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
const genId = (len = 6) => {
  let id = ''
  for (let i = 0; i < len; i++) id += CHARS[Math.floor(Math.random() * CHARS.length)]
  return id
}

// ==================== SQLite 数据库初始化 ====================
const DATA_DIR = join(__dirname, 'data')
const DB_PATH = join(DATA_DIR, 'kanban.db')
const JSON_PATH = join(DATA_DIR, 'kanban.json')

if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })

const db = new Database(DB_PATH)

// 启用 WAL 模式，提升并发读性能
db.pragma('journal_mode = WAL')
// 外键约束开启
db.pragma('foreign_keys = ON')

// ==================== 建表 DDL（含新增的 users/refresh_tokens/email_verify_codes 表）====================
db.exec(`
  CREATE TABLE IF NOT EXISTS _meta (key TEXT PRIMARY KEY, value TEXT);

  CREATE TABLE IF NOT EXISTS projects (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    sort_order  INTEGER DEFAULT 0,
    columns     TEXT NOT NULL DEFAULT '[]',
    next_column_num INTEGER DEFAULT 1,
    creator_id  TEXT,
    created_at  TEXT NOT NULL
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

  -- v0.12.0 新增：用户体系 3 张表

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
`)

// 预编译通用语句（性能优化）
const genUniqueId = () => {
  const projectIds = db.prepare('SELECT id FROM projects').all().map(r => r.id)
  const taskIds = db.prepare('SELECT id FROM tasks').all().map(r => r.id)
  const sprintIds = db.prepare('SELECT id FROM sprints').all().map(r => r.id)
  const commentIds = db.prepare('SELECT id FROM comments').all().map(r => r.id)
  const allIds = new Set([...projectIds, ...taskIds, ...sprintIds, ...commentIds])
  let id
  do { id = genId() } while (allIds.has(id))
  return id
}

// ==================== 默认列模板 ====================
const DEFAULT_COLUMNS = [
  { id: 'col_review', label: '需求池', color: '#8B5CF6', sort_order: 0 },
  { id: 'col_todo',   label: '待办',   color: '#297AF2', sort_order: 1 },
  { id: 'col_doing',  label: '进行中', color: '#297AF2', sort_order: 2 },
  { id: 'col_verify', label: '待审核', color: '#8b5cf6', sort_order: 3 },
  { id: 'col_done',   label: '已完成', color: '#10B981', sort_order: 4 }
]

// ==================== 数据迁移（kanban.json → SQLite）====================
function migrateFromJson() {
  if (!existsSync(JSON_PATH)) return false

  try {
    const raw = readFileSync(JSON_PATH, 'utf-8')
    const json = JSON.parse(raw)

    const existingCount = db.prepare('SELECT COUNT(*) as cnt FROM projects').get().cnt
    if (existingCount > 0) {
      console.log('⚠️  SQLite 已有数据，跳过 JSON 迁移')
      return false
    }

    const insertProject = db.prepare(`
      INSERT INTO projects (id, name, sort_order, columns, next_column_num, created_at)
      VALUES (@id, @name, @sort_order, @columns, @next_column_num, @created_at)
    `)
    const insertTask = db.prepare(`
      INSERT INTO tasks (id, project_id, sprint_id, title, desc, status, priority, progress, completed_at, sort_order, created_at)
      VALUES (@id, @project_id, @sprint_id, @title, @desc, @status, @priority, @progress, @completed_at, @sort_order, @created_at)
    `)
    const insertSprint = db.prepare(`
      INSERT INTO sprints (id, project_id, name, end_date, goal, created_at)
      VALUES (@id, @project_id, @name, @end_date, @goal, @created_at)
    `)
    const insertComment = db.prepare(`
      INSERT INTO comments (id, task_id, content, created_at, updated_at)
      VALUES (@id, @task_id, @content, @created_at, @updated_at)
    `)

    // 迁移项目
    const projects = json.projects || []
    for (const p of projects) {
      const cols = p.columns || DEFAULT_COLUMNS.map(c => ({ ...c }))
      insertProject.run({
        id: p.id, name: p.name, sort_order: p.sort_order ?? 0,
        columns: JSON.stringify(cols),
        next_column_num: p.next_column_num || 1,
        created_at: p.created_at || new Date().toISOString()
      })
    }

    // 迁移任务
    const tasks = json.tasks || []
    for (const t of tasks) {
      insertTask.run({
        id: t.id, project_id: t.project_id, sprint_id: t.sprint_id || null,
        title: t.title, desc: t.desc || '', status: t.status || 'todo',
        priority: t.priority || 'medium',
        progress: t.progress || 0,
        completed_at: t.completed_at || null,
        sort_order: t.sort_order ?? 0,
        created_at: t.created_at || new Date().toISOString()
      })
    }

    // 迁移 Sprint
    const sprints = json.sprints || []
    for (const s of sprints) {
      insertSprint.run({
        id: s.id, project_id: s.project_id, name: s.name,
        end_date: s.end_date, goal: s.goal || '',
        created_at: s.created_at || new Date().toISOString()
      })
    }

    // 迁移评论
    const comments = json.comments || []
    for (const c of comments) {
      insertComment.run({
        id: c.id, task_id: c.task_id, content: c.content,
        created_at: c.created_at || new Date().toISOString(),
        updated_at: c.updated_at || null
      })
    }

    const archivePath = JSON_PATH + '.archive'
    renameSync(JSON_PATH, archivePath)

    console.log(`✅ 数据迁移完成：${projects.length} 项目, ${tasks.length} 任务, ${sprints.length} Sprint, ${comments.length} 评论`)
    console.log(`📦 原文件已归档至: ${archivePath}`)
    return true
  } catch (err) {
    console.error('❌ 数据迁移失败:', err.message)
    return false
  }
}

migrateFromJson()

// ==================== Schema 迁移（自动补齐字段 + 用户体系迁移）====================
function migrateSchema() {
  try {
    // ---- tasks.due_date 列 ----
    const taskCols = db.prepare("PRAGMA table_info(tasks)").all()
    if (!taskCols.some(c => c.name === 'due_date')) {
      db.exec('ALTER TABLE tasks ADD COLUMN due_date TEXT')
      console.log('✅ Schema 迁移: 已为 tasks 表添加 due_date 列')
    }

    // ---- projects.creator_id 列（v0.12.0 新增）----
    const projCols = db.prepare("PRAGMA table_info(projects)").all()
    if (!projCols.some(c => c.name === 'creator_id')) {
      db.exec('ALTER TABLE projects ADD COLUMN creator_id TEXT')
      console.log('✅ Schema 迁移: 已为 projects 表添加 creator_id 列')
    }

    // ---- 旧数据归属迁移：creator_id 为 NULL 的项目归 _legacy 用户 ----
    const orphanCount = db.prepare(
      "SELECT COUNT(*) as cnt FROM projects WHERE creator_id IS NULL"
    ).get().cnt

    if (orphanCount > 0) {
      // 确保 _legacy 用户存在
      db.prepare(`
        INSERT OR IGNORE INTO users (id, email, display_name, provider, email_verified, created_at)
        VALUES ('_legacy', 'legacy@kanlite.local', '历史数据', 'system', 1, ?)
      `).run(new Date().toISOString())

      // 归属所有无主项目
      db.prepare("UPDATE projects SET creator_id = '_legacy' WHERE creator_id IS NULL").run()
      console.log(`✅ 数据迁移: ${orphanCount} 个历史项目已归属 _legacy 用户`)
    }

    // ---- 添加索引 ----
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_projects_creator_id ON projects(creator_id);
      CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
      CREATE INDEX IF NOT EXISTS idx_sprints_project_id ON sprints(project_id);
      CREATE INDEX IF NOT EXISTS idx_comments_task_id ON comments(task_id);
      CREATE INDEX IF NOT EXISTS idx_email_verify_codes_email ON email_verify_codes(email);
      CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);
    `)

    // 记录 schema 版本
    db.prepare(`INSERT OR REPLACE INTO _meta (key, value) VALUES ('schema_version', '0.12.0')`).run()
  } catch (err) {
    console.error('❌ Schema 迁移失败:', err.message)
  }
}
migrateSchema()

// 如果是全新安装且没有任何数据，创建默认项目
const projectCount = db.prepare('SELECT COUNT(*) as cnt FROM projects').get().cnt
if (projectCount === 0) {
  const defaultProjId = genId()
  db.prepare(`
    INSERT INTO projects (id, name, sort_order, columns, next_column_num, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    defaultProjId,
    '我的第一个项目',
    0,
    JSON.stringify(DEFAULT_COLUMNS.map(c => ({ ...c }))),
    1,
    new Date().toISOString()
  )
  db.prepare(`
    INSERT INTO sprints (id, project_id, name, end_date, goal, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    genId(),
    defaultProjId,
    'Sprint-260427',
    '2026-04-27',
    '',
    new Date().toISOString()
  )
  console.log('✅ 已创建默认项目和初始 Sprint')
}

console.log(`🚀 KanLite 后端服务 (SQLite) 运行在 http://localhost:${PORT}`)
console.log(`📂 数据库路径: ${DB_PATH}`)

// ==================== 中间件 ====================
app.use(cors())
app.use(express.json())
app.use(cookieParser())

// ==================== Passport + Google OAuth ====================
app.use(passport.initialize())

// Google OAuth 策略（仅在配置了 Client ID 时启用）
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173'

if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET) {
  passport.use(new GoogleStrategy({
    clientID: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    callbackURL: '/auth/google/callback'
  }, (accessToken, refreshToken, profile, done) => {
    try {
      const googleId = profile.id
      const email = profile.emails?.[0]?.value
      const displayName = profile.displayName || email?.split('@')[0] || 'Google用户'
      const avatarUrl = profile.photos?.[0]?.value || null

      if (!email) {
        return done(new Error('Google 账号未关联邮箱'), null)
      }

      // 查找是否已有 google_id 匹配的用户
      let user = db.prepare('SELECT * FROM users WHERE google_id = ?').get(googleId)

      if (user) {
        // 已有 Google 账号关联用户，更新头像和昵称
        db.prepare(`
          UPDATE users SET avatar_url = COALESCE(?, avatar_url), updated_at = ?
          WHERE id = ?
        `).run(avatarUrl, new Date().toISOString(), user.id)
        user = db.prepare('SELECT id, email, display_name, avatar_url, provider FROM users WHERE id = ?').get(user.id)
        return done(null, user)
      }

      // 查找是否已有同邮箱的用户（邮箱合并）
      user = db.prepare('SELECT * FROM users WHERE email = ?').get(email)

      if (user) {
        // 关联 Google ID 到已有用户
        db.prepare(`
          UPDATE users SET google_id = ?, avatar_url = COALESCE(?, avatar_url),
          email_verified = 1, updated_at = ?
          WHERE id = ?
        `).run(googleId, avatarUrl, new Date().toISOString(), user.id)
        user = db.prepare('SELECT id, email, display_name, avatar_url, provider FROM users WHERE id = ?').get(user.id)
        return done(null, user)
      }

      // 全新用户，创建
      const userId = genId()
      const now = new Date().toISOString()
      db.prepare(`
        INSERT INTO users (id, email, display_name, avatar_url, provider, google_id, email_verified, created_at)
        VALUES (?, ?, ?, ?, 'google', ?, 1, ?)
      `).run(userId, email, displayName, avatarUrl, googleId, now)

      user = { id: userId, email, display_name: displayName, avatar_url: avatarUrl, provider: 'google' }
      return done(null, user)
    } catch (err) {
      return done(err, null)
    }
  }))

  console.log('✅ Google OAuth 策略已启用')
} else {
  console.log('⚠️  Google OAuth 未配置（缺少 GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET）')
}

// 邮箱格式校验
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

// 发送前检查：同一邮箱是否刚发过（第二层防护）
function checkEmailCooldown(email) {
  const row = db.prepare(`
    SELECT created_at FROM email_verify_codes
    WHERE email = ?
    ORDER BY created_at DESC LIMIT 1
  `).get(email)

  if (row) {
    const lastSent = new Date(row.created_at).getTime()
    const elapsed = Date.now() - lastSent
    const cooldown = 60_000  // 60秒冷却
    if (elapsed < cooldown) {
      const remaining = Math.ceil((cooldown - elapsed) / 1000)
      throw new Error(`验证码已发送，请 ${remaining} 秒后再试`)
    }
  }
}

// 清除该邮箱未使用的旧验证码（可按 purpose 过滤）
function invalidateOldCodes(email, purpose) {
  if (purpose) {
    db.prepare(`
      UPDATE email_verify_codes SET used = 1
      WHERE email = ? AND used = 0 AND purpose = ?
    `).run(email, purpose)
  } else {
    db.prepare(`
      UPDATE email_verify_codes SET used = 1
      WHERE email = ? AND used = 0
    `).run(email)
  }
}

// 存储验证码到数据库
function storeCode(email, code, purpose) {
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString() // 10分钟过期
  db.prepare(`
    INSERT INTO email_verify_codes (id, email, code, purpose, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(genId(), email, code, purpose, expiresAt, new Date().toISOString())
}

// 辅助函数
const getProjectById = db.prepare('SELECT * FROM projects WHERE id = ?')
const getTaskById = db.prepare('SELECT * FROM tasks WHERE id = ?')
const getSprintById = db.prepare('SELECT * FROM sprints WHERE id = ?')
const getCommentById = db.prepare('SELECT * FROM comments WHERE id = ?')

const sprintNameFromEndDate = (endDate) => {
  const d = new Date(endDate)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `Sprint-${String(d.getFullYear()).slice(2)}${mm}${dd}`
}

const getTaskCommentCount = (taskId) => {
  return db.prepare('SELECT COUNT(*) as cnt FROM comments WHERE task_id = ?').get(taskId).cnt
}

function attachCommentCounts(tasks) {
  return tasks.map(t => ({
    ...t,
    comment_count: getTaskCommentCount(t.id)
  }))
}

// ==================== 认证路由（无需鉴权）====================

// 所有 /auth/* 先过全局限频
app.use('/auth', createRateLimitMiddleware(globalLimiter))

// POST /auth/register — 发送验证码
app.post('/auth/register', createRateLimitMiddleware(sendCodeLimiter), async (req, res) => {
  const { email, password } = req.body

  try {
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ success: false, error: '邮箱格式无效' })
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ success: false, error: '密码至少6位' })
    }

    // 检查是否已注册
    const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(email)
    if (existingUser) {
      return res.status(409).json({ success: false, error: '该邮箱已注册' })
    }

    // 第二层：邮箱冷却检查
    checkEmailCooldown(email)

    // 生成 + 存储 + 发送验证码
    invalidateOldCodes(email)
    const code = generateCode(6)
    storeCode(email, code, 'register')

    await sendVerificationEmail(email, code)

    res.json({ success: true, message: '验证码已发送' })
  } catch (err) {
    res.status(400).json({ success: false, error: err.message })
  }
})

// POST /auth/verify-email — 验证码 → 创建用户
app.post('/auth/verify-email', createRateLimitMiddleware(authLimiter), async (req, res) => {
  const { email, password, code } = req.body
  const clientIp = getClientIp(req)

  try {
    // 基础校验
    if (!code || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ success: false, error: '验证码为6位数字' })
    }

    // 查询验证码记录
    const record = db.prepare(`
      SELECT * FROM email_verify_codes
      WHERE email = ? AND used = 0 AND purpose = 'register'
      ORDER BY created_at DESC LIMIT 1
    `).get(email)

    if (!record) return res.status(400).json({ success: false, error: '验证码不存在或已使用' })

    // 过期检查
    if (Date.now() - new Date(record.expires_at).getTime() > 0) {
      db.prepare('UPDATE email_verify_codes SET used = 1 WHERE id = ?').run(record.id)
      return res.status(400).json({ success: false, error: '验证码已过期，请重新获取' })
    }

    // 第三层：错误次数检查（IP+邮箱联合 key）
    const attemptKey = `${clientIp}:${email}`
    const attemptResult = verifyAttemptLimiter.check(attemptKey)
    if (!attemptResult.allowed) {
      return res.status(429).json({ success: false, error: '尝试次数过多，请15分钟后重试' })
    }

    // 安全比较
    if (!safeCompare(record.code, code)) {
      const remaining = verifyAttemptLimiter.maxRequests - (attemptResult.remaining + 1)
      return res.status(400).json({
        success: false,
        error: `验证码错误，还剩 ${remaining} 次机会`
      })
    }

    // ✅ 验证成功，创建用户
    const userId = genId()
    const now = new Date().toISOString()
    const passwordHash = await bcrypt.hash(password, 12)

    db.prepare(`
      INSERT INTO users (id, email, password_hash, display_name, provider, email_verified, created_at)
      VALUES (?, ?, ?, ?, 'email', 1, ?)
    `).run(userId, email, passwordHash, email.split('@')[0], now)

    // 标记验证码已用
    db.prepare('UPDATE email_verify_codes SET used = 1 WHERE id = ?').run(record.id)

    // 签发 token
    const user = { id: userId, email, display_name: email.split('@')[0] }
    const accessToken = signAccessToken(user)
    const refreshToken = storeRefreshToken(db, userId)

    // 设置 httpOnly cookie
    res.cookie('refresh_token', refreshToken, COOKIE_OPTS)

    res.json({
      success: true,
      data: { access_token: accessToken, user }
    })
  } catch (err) {
    res.status(400).json({ success: false, error: err.message })
  }
})

// POST /auth/login — 密码登录
app.post('/auth/login', createRateLimitMiddleware(authLimiter), async (req, res) => {
  const { email, password } = req.body

  try {
    if (!email || !password) {
      return res.status(400).json({ success: false, error: '邮箱和密码不能为空' })
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ? AND provider = ?').get(email, 'email')
    if (!user || !user.password_hash) {
      return res.status(401).json({ success: false, error: '邮箱或密码错误' })
    }

    const valid = await bcrypt.compare(password, user.password_hash)
    if (!valid) {
      return res.status(401).json({ success: false, error: '邮箱或密码错误' })
    }

    if (!user.email_verified) {
      return res.status(403).json({ success: false, error: '请先完成邮箱验证' })
    }

    // 签发 token
    const userData = { id: user.id, email: user.email, display_name: user.display_name }
    const accessToken = signAccessToken(userData)
    const refreshToken = storeRefreshToken(db, user.id)

    res.cookie('refresh_token', refreshToken, COOKIE_OPTS)

    res.json({
      success: true,
      data: { access_token: accessToken, user: userData }
    })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message })
  }
})

// POST /auth/refresh — 刷新 access token
app.post('/auth/refresh', createRateLimitMiddleware(authLimiter), (req, res) => {
  const token = req.cookies?.refresh_token || req.headers['x-refresh-token']

  try {
    const result = verifyRefreshToken(db, token)
    res.json({ success: true, data: result })
  } catch (err) {
    res.clearCookie('refresh_token')
    res.status(401).json({ success: false, error: err.message })
  }
})

// POST /auth/logout — 注销
app.post('/auth/logout', (req, res) => {
  const token = req.cookies?.refresh_token || req.headers['x-refresh-token']
  if (token) revokeRefreshToken(db, token)
  res.clearCookie('refresh_token')
  res.json({ success: true, message: '已注销' })
})

// ==================== Google OAuth 路由 ====================

// GET /auth/google — 发起 Google OAuth 登录
app.get('/auth/google',
  (req, res, next) => {
    if (!GOOGLE_CLIENT_ID) {
      return res.status(503).json({ success: false, error: 'Google 登录未配置' })
    }
    // 保存来源页面到 session（通过 state 参数传递）
    const state = req.query.redirect || ''
    passport.authenticate('google', {
      scope: ['profile', 'email'],
      state
    })(req, res, next)
  }
)

// GET /auth/google/callback — Google OAuth 回调
app.get('/auth/google/callback',
  passport.authenticate('google', { session: false, failureRedirect: '/login?error=google_auth_failed' }),
  (req, res) => {
    const user = req.user
    // 签发 JWT
    const userData = { id: user.id, email: user.email, display_name: user.display_name }
    const accessToken = signAccessToken(userData)
    const refreshToken = storeRefreshToken(db, user.id)

    // 设置 httpOnly cookie
    res.cookie('refresh_token', refreshToken, COOKIE_OPTS)

    // 重定向到前端 OAuth 回调页面
    const redirectPath = req.query.state || '/kanban'
    const redirectUrl = `${FRONTEND_URL}/oauth/callback?access_token=${accessToken}&user=${encodeURIComponent(JSON.stringify(userData))}&redirect=${encodeURIComponent(redirectPath)}`
    res.redirect(redirectUrl)
  }
)

// GET /auth/google/status — 检查 Google OAuth 是否已配置
app.get('/auth/google/status', (req, res) => {
  res.json({
    success: true,
    enabled: !!(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET)
  })
})

// GET /auth/me — 获取当前用户信息
app.get('/auth/me', authMiddleware, (req, res) => {
  const user = db.prepare(
    'SELECT id, email, display_name, avatar_url, provider, email_verified, created_at FROM users WHERE id = ?'
  ).get(req.userId)

  if (!user) return res.status(404).json({ success: false, error: '用户不存在' })

  res.json({ success: true, data: user })
})

// POST /auth/claim-legacy — 继承历史数据
app.post('/auth/claim-legacy', authMiddleware, (req, res) => {
  // 只有第一个真实用户可以继承
  const realUserCount = db.prepare(
    "SELECT COUNT(*) as cnt FROM users WHERE id != '_legacy' AND provider != 'system'"
  ).get().cnt

  if (realUserCount > 1) {
    return res.status(400).json({
      success: false,
      message: '历史数据已被其他用户继承'
    })
  }

  const result = db.prepare(
    "UPDATE projects SET creator_id = ? WHERE creator_id = '_legacy'"
  ).run(req.userId)

  res.json({
    success: true,
    claimed: result.changes,
    message: `已继承 ${result.changes} 个历史项目`
  })
})

// ==================== API 路由（全部需要鉴权 + 数据隔离）====================

// 所有 /api/* 统一挂载鉴权中间件和数据隔离
app.use('/api', (req, res, next) => authMiddleware(req, res, next))

// ==================== 用户设置接口（v0.15.0）====================

// GET /api/user — 获取当前用户详情
app.get('/api/user', (req, res) => {
  const user = db.prepare(
    'SELECT id, email, display_name, avatar_url, provider, email_verified, created_at, updated_at FROM users WHERE id = ?'
  ).get(req.userId)

  if (!user) {
    return res.status(404).json({ success: false, message: '用户不存在' })
  }

  res.json({ success: true, data: user })
})

// PUT /api/user/profile — 修改昵称和头像
app.put('/api/user/profile', (req, res) => {
  const { display_name, avatar_url } = req.body

  // 构建更新字段
  const updates = []
  const values = []

  if (display_name !== undefined) {
    const trimmed = String(display_name).trim()
    if (!trimmed || trimmed.length > 20) {
      return res.status(400).json({ success: false, message: '昵称长度应为 1~20 个字符' })
    }
    updates.push('display_name = ?')
    values.push(trimmed)
  }

  if (avatar_url !== undefined) {
    const trimmed = String(avatar_url).trim()
    // 允许空字符串（清除头像，回退到首字母）
    if (trimmed && !/^https?:\/\/.+/i.test(trimmed)) {
      return res.status(400).json({ success: false, message: '头像地址须为合法 HTTP(S) URL' })
    }
    updates.push('avatar_url = ?')
    values.push(trimmed)
  }

  if (updates.length === 0) {
    return res.status(400).json({ success: false, message: '没有需要修改的内容' })
  }

  updates.push("updated_at = ?")
  values.push(new Date().toISOString())
  values.push(req.userId)

  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...values)

  // 返回更新后的用户信息
  const user = db.prepare(
    'SELECT id, email, display_name, avatar_url, provider, email_verified, created_at, updated_at FROM users WHERE id = ?'
  ).get(req.userId)

  res.json({ success: true, data: user })
})

// POST /api/user/send-reset-code — 发送修改密码验证码
app.post('/api/user/send-reset-code', async (req, res) => {
  const clientIp = getClientIp(req)

  try {
    // 查询当前用户邮箱
    const user = db.prepare('SELECT id, email, provider FROM users WHERE id = ?').get(req.userId)
    if (!user) {
      return res.status(404).json({ success: false, message: '用户不存在' })
    }

    // OAuth 用户不需要修改密码
    if (user.provider === 'google') {
      return res.status(400).json({ success: false, message: 'OAuth 用户请通过第三方平台管理密码' })
    }

    // 邮箱冷却检查
    checkEmailCooldown(user.email)

    // 生成 + 存储 + 发送验证码
    invalidateOldCodes(user.email, 'reset_password')
    const code = generateCode(6)
    storeCode(user.email, code, 'reset_password')

    await sendVerificationEmail(user.email, code)

    res.json({ success: true, message: '验证码已发送' })
  } catch (err) {
    res.status(400).json({ success: false, message: err.message })
  }
})

// PUT /api/user/password — 通过验证码修改密码
app.put('/api/user/password', (req, res) => {
  const { code, new_password } = req.body
  const clientIp = getClientIp(req)

  if (!code || !new_password) {
    return res.status(400).json({ success: false, message: '请填写验证码和新密码' })
  }

  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({ success: false, message: '验证码为6位数字' })
  }

  if (new_password.length < 6) {
    return res.status(400).json({ success: false, message: '新密码长度不能少于 6 个字符' })
  }

  // 查询用户
  const user = db.prepare('SELECT id, email, password_hash, provider FROM users WHERE id = ?').get(req.userId)
  if (!user) {
    return res.status(404).json({ success: false, message: '用户不存在' })
  }

  // OAuth 用户不支持
  if (user.provider === 'google') {
    return res.status(400).json({ success: false, message: 'OAuth 用户请通过第三方平台管理密码' })
  }

  // 查询验证码记录
  const record = db.prepare(`
    SELECT * FROM email_verify_codes
    WHERE email = ? AND used = 0 AND purpose = 'reset_password'
    ORDER BY created_at DESC LIMIT 1
  `).get(user.email)

  if (!record) {
    return res.status(400).json({ success: false, message: '请先获取验证码' })
  }

  // 过期检查
  if (Date.now() - new Date(record.expires_at).getTime() > 0) {
    db.prepare('UPDATE email_verify_codes SET used = 1 WHERE id = ?').run(record.id)
    return res.status(400).json({ success: false, message: '验证码已过期，请重新获取' })
  }

  // 错误次数检查
  const attemptKey = `${clientIp}:${user.email}:reset`
  const attemptResult = verifyAttemptLimiter.check(attemptKey)
  if (!attemptResult.allowed) {
    return res.status(429).json({ success: false, message: '尝试次数过多，请15分钟后重试' })
  }

  // 安全比较验证码
  if (!safeCompare(record.code, code)) {
    const remaining = verifyAttemptLimiter.maxRequests - (attemptResult.remaining + 1)
    return res.status(400).json({ success: false, message: `验证码错误，还剩 ${remaining} 次机会` })
  }

  // 验证成功，更新密码
  const newHash = bcrypt.hashSync(new_password, 12)
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    newHash, new Date().toISOString(), req.userId
  )

  // 标记验证码已用
  db.prepare('UPDATE email_verify_codes SET used = 1 WHERE id = ?').run(record.id)

  res.json({ success: true, message: '密码修改成功' })
})

// ==================== 项目接口（改造：加 creator_id 过滤/注入）====================

// GET /api/projects — 只返回当前用户的项目
app.get('/api/projects', (req, res) => {
  const projects = db.prepare('SELECT * FROM projects WHERE creator_id = ? ORDER BY sort_order ASC').all(req.userId)
  const parsed = projects.map(p => ({ ...p, columns: JSON.parse(p.columns || '[]') }))
  res.json({ success: true, data: parsed })
})

// PATCH /api/projects/reorder — 验证所有项目的归属
app.patch('/api/projects/reorder', (req, res) => {
  const { orders } = req.body
  if (!Array.isArray(orders)) {
    return res.status(400).json({ success: false, message: '参数格式错误' })
  }
  const updateOrder = db.prepare('UPDATE projects SET sort_order = ? WHERE id = ?')
  for (const { id, sort_order } of orders) {
    // 验证每个项目都属于当前用户
    if (!verifyProjectOwner(db, id, req.userId)) {
      return res.status(403).json({ success: false, message: '无权操作此项目' })
    }
    updateOrder.run(sort_order, id)
  }
  res.json({ success: true })
})

// POST /api/projects — 创建时注入 creator_id
app.post('/api/projects', (req, res) => {
  const { name } = req.body
  if (!name?.trim()) {
    return res.status(400).json({ success: false, message: '项目名称不能为空' })
  }
  const id = genUniqueId()
  const now = new Date().toISOString()
  const project = {
    id,
    name: name.trim(),
    sort_order: 0,
    columns: JSON.stringify(DEFAULT_COLUMNS.map(c => ({ ...c }))),
    next_column_num: 1,
    creator_id: req.userId,
    created_at: now
  }
  db.prepare(`
    INSERT INTO projects (id, name, sort_order, columns, next_column_num, creator_id, created_at)
    VALUES (@id, @name, @sort_order, @columns, @next_column_num, @creator_id, @created_at)
  `).run(project)

  project.columns = JSON.parse(project.columns)
  res.json({ success: true, data: project })

  // 自动为新建项目创建默认 Sprint
  db.prepare(`
    INSERT INTO sprints (id, project_id, name, end_date, goal, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(genId(), id, sprintNameFromEndDate(new Date().toISOString().split('T')[0]), '', now)
})

// PUT /api/projects/:id — 更新项目名（需验证归属）
app.put('/api/projects/:id', (req, res) => {
  const id = req.params.id
  const { name } = req.body
  if (!name?.trim()) {
    return res.status(400).json({ success: false, message: '项目名称不能为空' })
  }
  const proj = verifyProjectOwner(db, id, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权操作此项目' })

  db.prepare('UPDATE projects SET name = ? WHERE id = ?').run(name.trim(), id)
  const updated = getProjectById.get(id)
  res.json({ success: true, data: { ...updated, columns: JSON.parse(updated.columns || '[]') } })
})

// DELETE /api/projects/:id — 删除项目（需验证归属）
app.delete('/api/projects/:id', (req, res) => {
  const id = req.params.id
  const proj = verifyProjectOwner(db, id, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权操作此项目' })

  db.prepare('DELETE FROM projects WHERE id = ?').run(id)
  res.json({ success: true })
})

// ==================== 列接口（需验证项目归属）====================

app.get('/api/projects/:id/columns', (req, res) => {
  const projectId = req.params.id
  const proj = verifyProjectOwner(db, projectId, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权访问此项目' })

  const columns = JSON.parse(proj.columns || '[]')
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  res.json({ success: true, data: columns })
})

app.post('/api/projects/:id/columns', (req, res) => {
  const projectId = req.params.id
  const { label, color } = req.body
  if (!label?.trim()) return res.status(400).json({ success: false, message: '列名称不能为空' })
  const proj = verifyProjectOwner(db, projectId, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权访问此项目' })

  const columns = JSON.parse(proj.columns || '[]')
  const maxOrder = columns.reduce((m, c) => Math.max(m, c.sort_order ?? 0), -1)
  const colNum = proj.next_column_num || 0
  const colId = `col_${colNum}`

  const column = { id: colId, label: label.trim(), color: color || '#8b8b8b', sort_order: maxOrder + 1 }
  columns.push(column)

  db.prepare('UPDATE projects SET columns = ?, next_column_num = ? WHERE id = ?')
    .run(JSON.stringify(columns), colNum + 1, projectId)

  res.json({ success: true, data: column })
})

app.put('/api/projects/:id/columns/:colId', (req, res) => {
  const { id: projectId, colId } = req.params
  const { label, color } = req.body
  const proj = verifyProjectOwner(db, projectId, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权访问此项目' })

  let columns = JSON.parse(proj.columns || '[]')
  const col = columns.find(c => c.id === colId)
  if (!col) return res.status(404).json({ success: false, message: '列不存在' })

  if (label?.trim()) col.label = label.trim()
  if (color) col.color = color

  db.prepare('UPDATE projects SET columns = ? WHERE id = ?').run(JSON.stringify(columns), projectId)
  res.json({ success: true, data: col })
})

app.delete('/api/projects/:id/columns/:colId', (req, res) => {
  const { id: projectId, colId } = req.params
  const proj = verifyProjectOwner(db, projectId, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权访问此项目' })

  let columns = JSON.parse(proj.columns || '[]')
  columns = columns.filter(c => c.id !== colId)

  const delTasks = db.prepare('DELETE FROM tasks WHERE project_id = ? AND status = ?').run(projectId, colId)
  db.prepare('UPDATE projects SET columns = ? WHERE id = ?').run(JSON.stringify(columns), projectId)
  res.json({ success: true, data: { deletedTasks: delTasks.changes } })
})

app.patch('/api/projects/:id/columns/reorder', (req, res) => {
  const projectId = req.params.id
  const { orders } = req.body
  if (!Array.isArray(orders)) return res.status(400).json({ success: false, message: '参数格式错误' })
  const proj = verifyProjectOwner(db, projectId, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权访问此项目' })

  let columns = JSON.parse(proj.columns || '[]')
  for (const { id, sort_order } of orders) {
    const col = columns.find(c => c.id === id)
    if (col) col.sort_order = sort_order
  }
  db.prepare('UPDATE projects SET columns = ? WHERE id = ?').run(JSON.stringify(columns), projectId)
  res.json({ success: true })
})

// ==================== Sprint 接口（需验证项目归属）====================

app.get('/api/projects/:id/sprints', (req, res) => {
  const projectId = req.params.id
  const proj = verifyProjectOwner(db, projectId, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权访问此项目' })

  const sprints = db.prepare('SELECT * FROM sprints WHERE project_id = ? ORDER BY end_date DESC').all(projectId)
  res.json({ success: true, data: sprints })
})

app.post('/api/sprints', (req, res) => {
  const { project_id, end_date, goal, name, copy_incomplete } = req.body
  if (!project_id || !end_date) {
    return res.status(400).json({ success: false, message: '项目ID和终止日期为必填' })
  }

  // 验证项目归属
  const proj = verifyProjectOwner(db, project_id, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权操作此项目' })

  const sprintName = name?.trim() || sprintNameFromEndDate(end_date)

  const existing = db.prepare(
    'SELECT id FROM sprints WHERE project_id = ? AND end_date = ?'
  ).get(project_id, end_date)

  if (existing) {
    return res.status(409).json({ success: false, message: '该 Sprint 已创建，请勿重复创建', duplicate: true })
  }

  const id = genUniqueId()
  const now = new Date().toISOString()
  db.prepare(
    'INSERT INTO sprints (id, project_id, name, end_date, goal, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, project_id, sprintName, end_date, goal || '', now)

  const sprint = { id, project_id, name: sprintName, end_date, goal: goal || '', created_at: now }

  // 复制未完成卡片
  if (copy_incomplete) {
    const prevSprint = db.prepare(
      'SELECT id FROM sprints WHERE project_id = ? AND id != ? ORDER BY end_date DESC LIMIT 1'
    ).get(project_id, id)

    if (prevSprint) {
      const incompleteTasks = db.prepare(
        'SELECT * FROM tasks WHERE project_id = ? AND sprint_id = ? AND progress < 100'
      ).all(project_id, prevSprint.id)

      for (const src of incompleteTasks) {
        const maxOrderResult = db.prepare(
          'SELECT COALESCE(MAX(sort_order), -1) as mo FROM tasks WHERE project_id = ? AND sprint_id = ? AND status = ?'
        ).get(project_id, id, src.status || 'todo')

        db.prepare(`
          INSERT INTO tasks (id, project_id, sprint_id, title, desc, status, priority, progress, completed_at, sort_order, created_at)
          VALUES (@id, @project_id, @sprint_id, @title, @desc, @status, @priority, @progress, @completed_at, @sort_order, @created_at)
        `).run({
          id: genUniqueId(), project_id, sprint_id: id,
          title: src.title, desc: src.desc || '', status: src.status,
          priority: src.priority || 'medium', progress: 0, completed_at: null,
          sort_order: maxOrderResult.mo + 1, created_at: now
        })
      }
    }
  }

  res.json({ success: true, data: sprint })
})

app.put('/api/sprints/:id', (req, res) => {
  const id = req.params.id
  const { name, end_date, goal } = req.body
  const sprint = verifySprintOwner(db, id, req.userId)
  if (!sprint) return res.status(403).json({ success: false, message: '无权操作此Sprint' })

  const updates = []
  const params = []
  if (name?.trim()) { updates.push('name = ?'); params.push(name.trim()) }
  if (end_date) { updates.push('end_date = ?'); params.push(end_date) }
  if (goal !== undefined) { updates.push('goal = ?'); params.push(goal) }

  if (updates.length > 0) {
    params.push(id)
    db.prepare(`UPDATE sprints SET ${updates.join(', ')} WHERE id = ?`).run(...params)
  }
  res.json({ success: true, data: getSprintById.get(id) })
})

app.delete('/api/sprints/:id', (req, res) => {
  const id = req.params.id
  const sprint = verifySprintOwner(db, id, req.userId)
  if (!sprint) return res.status(403).json({ success: false, message: '无权操作此Sprint' })

  const taskInfo = db.prepare('SELECT COUNT(*) as cnt FROM tasks WHERE sprint_id = ?').get(id)
  if (taskInfo.cnt > 0) {
    db.prepare('DELETE FROM tasks WHERE sprint_id = ?').run(id)
  }
  db.prepare('DELETE FROM sprints WHERE id = ?').run(id)
  res.json({ success: true, data: { deletedTasks: taskInfo.cnt } })
})

app.get('/api/sprints/:id/tasks', (req, res) => {
  const sprintId = req.params.id
  // 通过 sprint 验证归属
  const sprint = verifySprintOwner(db, sprintId, req.userId)
  if (!sprint) return res.status(403).json({ success: false, message: '无权查看此Sprint' })

  const tasks = db.prepare('SELECT * FROM tasks WHERE sprint_id = ? ORDER BY sort_order ASC, created_at ASC').all(sprintId)
  res.json({ success: true, data: attachCommentCounts(tasks) })
})

// ==================== 任务接口（需通过任务→项目验证归属）====================

app.get('/api/projects/:id/tasks', (req, res) => {
  const projectId = req.params.id
  const proj = verifyProjectOwner(db, projectId, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权访问此项目' })

  const tasks = db.prepare('SELECT * FROM tasks WHERE project_id = ? ORDER BY sort_order ASC, created_at ASC').all(projectId)
  res.json({ success: true, data: attachCommentCounts(tasks) })
})

app.post('/api/tasks', (req, res) => {
  const { project_id, title, desc, status, priority, progress, sprint_id, due_date } = req.body
  if (!title?.trim()) return res.status(400).json({ success: false, message: '任务标题不能为空' })
  if (!project_id) return res.status(400).json({ success: false, message: '缺少 project_id' })

  // 验证项目归属
  if (!verifyProjectOwner(db, project_id, req.userId)) {
    return res.status(403).json({ success: false, message: '无权在此项目中创建任务' })
  }

  const id = genUniqueId()
  const taskStatus = status || 'todo'
  const taskProgress = Math.max(0, Math.min(100, parseInt(progress) || 0))
  const now = new Date().toISOString()

  const maxOrderResult = db.prepare(
    'SELECT COALESCE(MAX(sort_order), -1) as mo FROM tasks WHERE project_id = ? AND sprint_id = ? AND status = ?'
  ).get(project_id, sprint_id || null, taskStatus)

  const task = {
    id, project_id, sprint_id: sprint_id || null,
    title: title.trim(), desc: desc || '', status: taskStatus,
    priority: priority || 'medium', progress: taskProgress,
    completed_at: taskProgress >= 100 ? now : null,
    due_date: due_date || null, sort_order: maxOrderResult.mo + 1, created_at: now
  }

  db.prepare(`
    INSERT INTO tasks (id, project_id, sprint_id, title, desc, status, priority, progress, completed_at, sort_order, created_at)
    VALUES (@id, @project_id, @sprint_id, @title, @desc, @status, @priority, @progress, @completed_at, @sort_order, @created_at)
  `).run(task)

  res.json({ success: true, data: task })
})

app.put('/api/tasks/:id', (req, res) => {
  const id = req.params.id
  const { title, desc, status, priority, progress, due_date } = req.body
  if (!title?.trim()) return res.status(400).json({ success: false, message: '任务标题不能为空' })

  const task = verifyTaskOwner(db, id, req.userId)
  if (!task) return res.status(403).json({ success: false, message: '无权操作此任务' })

  const updates = ['title = ?', 'desc = ?']
  const params = [title.trim(), desc || '']
  if (status !== undefined) { updates.push('status = ?'); params.push(status) }
  if (priority !== undefined) { updates.push('priority = ?'); params.push(priority) }

  let newProgress = task.progress
  if (progress !== undefined) {
    newProgress = Math.max(0, Math.min(100, parseInt(progress) || 0))
    updates.push('progress = ?')
    params.push(newProgress)
    if (newProgress >= 100 && !task.completed_at) {
      updates.push('completed_at = ?')
      params.push(new Date().toISOString())
    } else if (newProgress < 100) {
      updates.push('completed_at = ?')
      params.push(null)
    }
  }
  if (due_date !== undefined) { updates.push('due_date = ?'); params.push(due_date || null) }

  params.push(id)
  db.prepare(`UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`).run(...params)
  res.json({ success: true, data: getTaskById.get(id) })
})

app.patch('/api/tasks/:id/status', (req, res) => {
  const id = req.params.id
  const { status, sort_order } = req.body
  if (!verifyTaskOwner(db, id, req.userId)) {
    return res.status(403).json({ success: false, message: '无权操作此任务' })
  }
  db.prepare('UPDATE tasks SET status = ?, sort_order = ? WHERE id = ?').run(status, sort_order ?? 0, id)
  res.json({ success: true, data: getTaskById.get(id) })
})

app.patch('/api/tasks/:id/progress', (req, res) => {
  const id = req.params.id
  const { progress } = req.body
  if (progress === undefined) return res.status(400).json({ success: false, message: '缺少 progress 参数' })

  if (!verifyTaskOwner(db, id, req.userId)) {
    return res.status(403).json({ success: false, message: '无权操作此任务' })
  }

  const newProgress = Math.max(0, Math.min(100, parseInt(progress) || 0))
  const completedAt = newProgress >= 100 ? new Date().toISOString() : null
  db.prepare('UPDATE tasks SET progress = ?, completed_at = ? WHERE id = ?').run(newProgress, completedAt, id)
  res.json({ success: true, data: getTaskById.get(id) })
})

app.patch('/api/tasks/reorder', (req, res) => {
  const { orders } = req.body
  if (!Array.isArray(orders)) return res.status(400).json({ success: false, message: '参数格式错误' })

  const updateStmt = db.prepare('UPDATE tasks SET status = ?, sort_order = ? WHERE id = ?')
  const updateMany = db.transaction((items) => {
    for (const item of items) {
      // 验证每个任务都归属于当前用户
      if (!verifyTaskOwner(db, item.id, req.userId)) {
        throw new Error('UNAUTHORIZED_TASK:' + item.id)
      }
      updateStmt.run(item.status, item.sort_order, item.id)
    }
  })

  try {
    updateMany(orders)
    res.json({ success: true })
  } catch (err) {
    if (err.message.startsWith('UNAUTHORIZED_TASK:')) {
      return res.status(403).json({ success: false, message: '无权操作部分任务' })
    }
    throw err
  }
})

app.delete('/api/tasks/:id', (req, res) => {
  const id = req.params.id
  if (!verifyTaskOwner(db, id, req.userId)) {
    return res.status(403).json({ success: false, message: '无权操作此任务' })
  }
  db.prepare('DELETE FROM tasks WHERE id = ?').run(id)
  res.json({ success: true })
})

// ==================== 评论接口（需通过评论→任务→项目验证归属）====================

app.get('/api/tasks/:id/comments', (req, res) => {
  const taskId = req.params.id
  if (!verifyTaskOwner(db, taskId, req.userId)) {
    return res.status(403).json({ success: false, message: '无权查看此任务' })
  }
  const comments = db.prepare('SELECT * FROM comments WHERE task_id = ? ORDER BY created_at ASC').all(taskId)
  res.json({ success: true, data: comments })
})

app.post('/api/tasks/:id/comments', (req, res) => {
  const taskId = req.params.id
  const { content } = req.body
  if (!content?.trim()) return res.status(400).json({ success: false, message: '评论内容不能为空' })

  if (!verifyTaskOwner(db, taskId, req.userId)) {
    return res.status(403).json({ success: false, message: '无权在此任务下添加评论' })
  }

  const id = genUniqueId()
  const now = new Date().toISOString()
  db.prepare('INSERT INTO comments (id, task_id, content, created_at) VALUES (?, ?, ?, ?)').run(id, taskId, content.trim(), now)
  res.json({ success: true, data: { id, task_id: taskId, content: content.trim(), created_at: now } })
})

app.put('/api/comments/:id', (req, res) => {
  const id = req.params.id
  const { content } = req.body
  if (!content?.trim()) return res.status(400).json({ success: false, message: '评论内容不能为空' })

  if (!verifyCommentOwner(db, id, req.userId)) {
    return res.status(403).json({ success: false, message: '无权编辑此评论' })
  }

  const now = new Date().toISOString()
  db.prepare('UPDATE comments SET content = ?, updated_at = ? WHERE id = ?').run(content.trim(), now, id)
  res.json({ success: true, data: getCommentById.get(id) })
})

app.delete('/api/comments/:id', (req, res) => {
  const id = req.params.id
  if (!verifyCommentOwner(db, id, req.userId)) {
    return res.status(403).json({ success: false, message: '无权删除此评论' })
  }
  db.prepare('DELETE FROM comments WHERE id = ?').run(id)
  res.json({ success: true })
})

// ==================== 导出接口（只导出用户自己的数据）====================

app.get('/api/export', (req, res) => {
  const projects = db.prepare('SELECT * FROM projects WHERE creator_id = ?').all(req.userId)
  const projectsParsed = projects.map(p => ({ ...p, columns: JSON.parse(p.columns || '[]') }))

  const projectIds = projects.map(p => p.id)
  let tasks, sprints, comments
  if (projectIds.length > 0) {
    const placeholders = projectIds.map(() => '?').join(',')
    tasks = db.prepare(`SELECT * FROM tasks WHERE project_id IN (${placeholders})`).all(...projectIds)
    sprints = db.prepare(`SELECT * FROM sprints WHERE project_id IN (${placeholders})`).all(...projectIds)
    comments = db.prepare(`SELECT * FROM comments WHERE task_id IN (SELECT id FROM tasks WHERE project_id IN (${placeholders}))`).all(...projectIds)
  } else {
    tasks = []
    sprints = []
    comments = []
  }

  res.json({
    success: true,
    data: { projects: projectsParsed, tasks, sprints, comments, exported_at: new Date().toISOString() }
  })
})

// ==================== 启动服务 ====================
app.listen(PORT, () => {
  console.log(`✅ 服务已就绪，访问 http://localhost:${PORT}`)
})
