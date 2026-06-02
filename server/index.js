import express from 'express'
import cors from 'cors'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { mkdirSync, existsSync, readFileSync, renameSync, readdirSync, statSync } from 'fs'
import crypto from 'crypto'
import dotenv from 'dotenv'
import cookieParser from 'cookie-parser'
import bcrypt from 'bcryptjs'
import passport from 'passport'
import jwt from 'jsonwebtoken'
import { Strategy as GoogleStrategy } from 'passport-google-oauth20'

// 加载环境变量
dotenv.config()

// 导入数据库工厂（一人一库）
import {
  getGlobalDb,
  getUserDb,
  closeAll,
  initNewUserDb,
  evictUserCache,
  rekeyUserDb,
  upgradeUserDbAfterLogin,
  adoptServerManagedDbKey,
  ensureManagedUserDbKey,
  migrateUserDbToManagedKey,
  setManagedUserDbKey
} from './db-factory.js'

// 导入密钥工具函数
import { deriveKey, generateSalt, generateDbKey, encryptDbKey, decryptDbKey } from './helpers/db-key.js'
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
  verifyRefreshToken, authMiddleware, adminMiddleware
} from './middleware/auth.js'
import {
  verifyProjectOwner, verifyTaskOwner,
  verifySprintOwner, verifyCommentOwner
} from './helpers/ownership.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = Number(process.env.PORT || 3001)
const DATA_DIR = process.env.DATA_DIR || join(__dirname, 'data')
const USERS_DIR = join(DATA_DIR, 'users')

// ==================== Cookie 工具 ====================
/**
 * 判断是否应该使用 secure cookie
 * 真正的 HTTPS 环境才设 secure，避免本地 http 开发时 cookie 无法写入
 */
function isSecure(req) {
  // 1. 显式环境变量
  if (process.env.HTTPS === 'true' || process.env.PROTOCOL === 'https') return true
  // 2. Cloudflare / Nginx 反向代理透传的真实协议头
  if (req && req.headers?.['x-forwarded-proto'] === 'https') return true
  return false
}

/** 统一的 refresh_token cookie 选项（工厂函数，接受 req 以判断是否 HTTPS） */
function getCookieOpts(req) {
  const secure = isSecure(req)
  return {
    httpOnly: true,
    secure,
    // SameSite=None 在 Cloudflare 代理下必须配合 Secure=true 才能跨层传递
    // SameSite=Lax 在纯 HTTP 或直连时使用，更安全
    sameSite: secure ? 'none' : 'lax',
    maxAge: 30 * 24 * 3600 * 1000  // 30天
  }
}

/** 向后兼容：非 req 场景（如启动时的 COOKIE_OPTS 引用）保留原始静态对象 */
const COOKIE_OPTS = getCookieOpts(null)

// ==================== ID 生成工具 ====================
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
const genId = (len = 6) => {
  let id = ''
  for (let i = 0; i < len; i++) id += CHARS[Math.floor(Math.random() * CHARS.length)]
  return id
}

// ==================== 数据库初始化（一人一库）====================
// 启动时确保 global.db 创建
getGlobalDb()

// ==================== 默认列模板 ====================
const DEFAULT_COLUMNS = [
  { id: 'col_review', label: '需求池', color: '#8B5CF6', sort_order: 0 },
  { id: 'col_todo',   label: '待办',   color: '#297AF2', sort_order: 1 },
  { id: 'col_doing',  label: '进行中', color: '#297AF2', sort_order: 2 },
  { id: 'col_verify', label: '待审核', color: '#8b5cf6', sort_order: 3 },
  { id: 'col_done',   label: '已完成', color: '#10B981', sort_order: 4 }
]

// ==================== ID 生成（改为函数参数，不再依赖全局 db 闭包）====================
function genUniqueId(userDb) {
  const projectIds = userDb.prepare('SELECT id FROM projects').all().map(r => r.id)
  const taskIds = userDb.prepare('SELECT id FROM tasks').all().map(r => r.id)
  const sprintIds = userDb.prepare('SELECT id FROM sprints').all().map(r => r.id)
  const commentIds = userDb.prepare('SELECT id FROM comments').all().map(r => r.id)
  const allIds = new Set([...projectIds, ...taskIds, ...sprintIds, ...commentIds])
  let id
  do { id = genId() } while (allIds.has(id))
  return id
}

function hashForAnalytics(value = '') {
  return crypto
    .createHash('sha256')
    .update(`${process.env.ANALYTICS_SALT || process.env.JWT_SECRET || 'kanlite'}:${value}`)
    .digest('hex')
    .slice(0, 32)
}

function getAnalyticsUserId(req) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) return null
  try {
    const secret = process.env.JWT_SECRET || 'kanlite-dev-secret-change-in-production-2026'
    const payload = jwt.verify(header.slice(7), secret)
    return payload?.sub || null
  } catch {
    return null
  }
}

console.log(`🚀 KanLite 后端服务 (一人一库) 运行在 http://localhost:${PORT}`)

// ==================== 中间件 ====================
// 信任 Cloudflare / Nginx 反向代理的 X-Forwarded-* 头
app.set('trust proxy', 1)
app.use(cors())
app.use(express.json())
app.use(cookieParser())

app.post('/api/analytics/pageview', createRateLimitMiddleware(globalLimiter), (req, res) => {
  try {
    const visitorId = String(req.body?.visitor_id || '').trim()
    const path = String(req.body?.path || '/').trim().slice(0, 240)
    const referrer = String(req.body?.referrer || '').trim().slice(0, 500)
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 500)

    if (!/^[A-Za-z0-9_-]{12,80}$/.test(visitorId)) {
      return res.status(400).json({ success: false, error: 'visitor_id 无效' })
    }
    if (!path.startsWith('/')) {
      return res.status(400).json({ success: false, error: 'path 无效' })
    }

    getGlobalDb().prepare(`
      INSERT INTO access_logs (id, visitor_id, user_id, path, referrer, user_agent, ip_hash, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      genId(12),
      visitorId,
      getAnalyticsUserId(req),
      path,
      referrer || null,
      userAgent || null,
      hashForAnalytics(getClientIp(req)),
      new Date().toISOString()
    )

    res.status(204).end()
  } catch (err) {
    res.status(400).json({ success: false, error: err.message })
  }
})

// ==================== Passport + Google OAuth ====================
app.use(passport.initialize())

// Google OAuth 策略（仅在配置了 Client ID 时启用）
const IS_PRODUCTION = process.env.NODE_ENV === 'production'
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET
const FRONTEND_URL = IS_PRODUCTION ? 'https://kanlite.xyz' : 'http://localhost:5173'
const OAUTH_CALLBACK_BASE_URL = IS_PRODUCTION ? 'https://kanlite.xyz' : 'http://localhost:3001'
const GOOGLE_CALLBACK_URL = `${OAUTH_CALLBACK_BASE_URL.replace(/\/$/, '')}/auth/google/callback`

if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET) {
  passport.use(new GoogleStrategy({
    clientID: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    callbackURL: GOOGLE_CALLBACK_URL
  }, (accessToken, refreshToken, profile, done) => {
    try {
      const db = getGlobalDb()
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

        ensureGoogleUserManagedKey(user)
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

        ensureGoogleUserManagedKey(user)
        user = db.prepare('SELECT id, email, display_name, avatar_url, provider FROM users WHERE id = ?').get(user.id)
        return done(null, user)
      }

      // 全新用户，创建
      const userId = genId()
      const now = new Date().toISOString()
      const serverDbKey = generateDbKey()

      db.prepare(`
        INSERT INTO users (id, email, display_name, avatar_url, provider, google_id, email_verified, created_at)
        VALUES (?, ?, ?, ?, 'google', ?, 1, ?)
      `).run(userId, email, displayName, avatarUrl, googleId, now)
      setManagedUserDbKey(userId, serverDbKey)

      // 初始化用户库，OAuth 用户直接用加密库创建。项目由用户进入看板后手动创建。
      initNewUserDb(userId, serverDbKey)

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

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase()
}

function getRecoveryProtectKey() {
  const secret = process.env.DB_RECOVERY_SECRET || process.env.JWT_SECRET
  if (!secret) {
    throw new Error('缺少 DB_RECOVERY_SECRET 或 JWT_SECRET，无法保护数据库恢复密钥')
  }
  return crypto.createHash('sha256').update(secret).digest('hex')
}

function protectDbKey(dbKey) {
  return encryptDbKey(dbKey, getRecoveryProtectKey())
}

function unprotectDbKey(encrypted) {
  return decryptDbKey(encrypted, getRecoveryProtectKey())
}

function deriveLegacyKey(password, salt) {
  return crypto.pbkdf2Sync(password, Buffer.from(salt, 'utf8'), 10000, 32, 'sha256').toString('hex')
}

function migrateEmailUserToServerManagedKey(user, password) {
  if (user.encrypted_user_db_key) {
    upgradeUserDbAfterLogin(user.id)
    return
  }

  let legacyKeys = null
  if (user.db_key_recovery) {
    legacyKeys = unprotectDbKey(user.db_key_recovery)
  } else {
    let dbKeySalt = user.db_key_salt
    if (!dbKeySalt) {
      dbKeySalt = generateSalt()
      getGlobalDb().prepare('UPDATE users SET db_key_salt = ? WHERE id = ?').run(dbKeySalt, user.id)
    }
    legacyKeys = `${deriveKey(password, dbKeySalt)},${deriveLegacyKey(password, dbKeySalt)}`
  }

  migrateUserDbToManagedKey(user.id, legacyKeys)
}

function ensureGoogleUserManagedKey(user) {
  if (user.encrypted_user_db_key) {
    upgradeUserDbAfterLogin(user.id)
    return
  }

  if (user.db_key_server) {
    adoptServerManagedDbKey(user.id, user.db_key_server)
    upgradeUserDbAfterLogin(user.id)
    return
  }

  const dbKey = ensureManagedUserDbKey(user.id)
  upgradeUserDbAfterLogin(user.id, dbKey)
}

// 发送前检查：同一邮箱是否刚发过（第二层防护）
function checkEmailCooldown(email) {
  const db = getGlobalDb()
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
  const db = getGlobalDb()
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
  const db = getGlobalDb()
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString() // 10分钟过期
  db.prepare(`
    INSERT INTO email_verify_codes (id, email, code, purpose, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(genId(), email, code, purpose, expiresAt, new Date().toISOString())
}

// 辅助函数（改为函数，不再全局预编译，因为每个用户库不同）
function getProject(userDb, id) {
  return userDb.prepare('SELECT * FROM projects WHERE id = ?').get(id)
}
function getTask(userDb, id) {
  return userDb.prepare('SELECT * FROM tasks WHERE id = ?').get(id)
}
function getSprint(userDb, id) {
  return userDb.prepare('SELECT * FROM sprints WHERE id = ?').get(id)
}

function parseSprint(sprint) {
  if (!sprint) return sprint
  return { ...sprint, columns: JSON.parse(sprint.columns || '[]') }
}
function getComment(userDb, id) {
  return userDb.prepare('SELECT * FROM comments WHERE id = ?').get(id)
}

const sprintNameFromEndDate = (endDate) => {
  const d = new Date(endDate)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `Sprint-${String(d.getFullYear()).slice(2)}${mm}${dd}`
}

const getTaskCommentCount = (userDb, taskId) => {
  return userDb.prepare('SELECT COUNT(*) as cnt FROM comments WHERE task_id = ?').get(taskId).cnt
}

function attachCommentCounts(userDb, tasks) {
  if (!tasks.length) return tasks
  const placeholders = tasks.map(() => '?').join(',')
  const counts = userDb.prepare(`
    SELECT task_id, COUNT(*) as cnt
    FROM comments
    WHERE task_id IN (${placeholders})
    GROUP BY task_id
  `).all(...tasks.map(t => t.id))
  const countMap = new Map(counts.map(row => [row.task_id, row.cnt]))
  return tasks.map(t => ({
    ...t,
    comment_count: countMap.get(t.id) || 0
  }))
}

/**
 * 为评论列表附加评论者的 display_name 和 avatar_url
 * 从 global.db 的 users 表批量查询，user_id 为 NULL 时 fallback 到 req.userId
 */
function enrichCommentsWithUserInfo(req, comments) {
  if (!comments.length) return comments
  const globalDb = req.globalDb
  const currentUserId = req.userId

  // 收集所有需要查询的 user_id（评论的 user_id，加上当前用户作为 fallback）
  const needUserIds = new Set()
  comments.forEach(c => {
    if (c.user_id) needUserIds.add(c.user_id)
    else needUserIds.add(currentUserId)
  })
  const userIds = [...needUserIds]

  // 批量查询 global.db
  const userInfoMap = {}
  if (userIds.length > 0) {
    const placeholders = userIds.map(() => '?').join(',')
    const users = globalDb.prepare(
      `SELECT id, display_name, avatar_url FROM users WHERE id IN (${placeholders})`
    ).all(...userIds)
    users.forEach(u => {
      userInfoMap[u.id] = { display_name: u.display_name, avatar_url: u.avatar_url }
    })
  }

  // 富化每条评论
  return comments.map(c => {
    const uid = c.user_id || currentUserId
    const info = userInfoMap[uid] || { display_name: '未知用户', avatar_url: '' }
    return { ...c, display_name: info.display_name, avatar_url: info.avatar_url }
  })
}

// ==================== 认证路由（无需鉴权）====================

// 所有 /auth/* 先过全局限频
app.use('/auth', createRateLimitMiddleware(globalLimiter))

// POST /auth/register — 发送验证码
app.post('/auth/register', createRateLimitMiddleware(sendCodeLimiter), async (req, res) => {
  const email = normalizeEmail(req.body.email)
  const { password } = req.body
  const globalDb = getGlobalDb()

  try {
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ success: false, error: '邮箱格式无效' })
    }
    if (!password || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(password)) {
      return res.status(400).json({ success: false, error: '密码至少8位，需包含大小写字母和数字' })
    }

    // 检查是否已注册
    const existingUser = globalDb.prepare('SELECT id FROM users WHERE email = ?').get(email)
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
  const email = normalizeEmail(req.body.email)
  const { password, code } = req.body
  const clientIp = getClientIp(req)
  const globalDb = getGlobalDb()

  try {
    // 基础校验
    if (!code || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ success: false, error: '验证码为6位数字' })
    }

    // 查询验证码记录
    const record = globalDb.prepare(`
      SELECT * FROM email_verify_codes
      WHERE email = ? AND used = 0 AND purpose = 'register'
      ORDER BY created_at DESC LIMIT 1
    `).get(email)

    if (!record) return res.status(400).json({ success: false, error: '验证码不存在或已使用' })

    // 过期检查
    if (Date.now() - new Date(record.expires_at).getTime() > 0) {
      globalDb.prepare('UPDATE email_verify_codes SET used = 1 WHERE id = ?').run(record.id)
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
    const passwordHash = await bcrypt.hash(password, 10)

    // 初始化用户库。新账号不自动创建项目，由用户进入看板后手动创建。
    const initialDbKey = generateDbKey()

    globalDb.prepare(`
      INSERT INTO users (id, email, password_hash, display_name, provider, email_verified, created_at)
      VALUES (?, ?, ?, ?, 'email', 1, ?)
    `).run(userId, email, passwordHash, email.split('@')[0], now)
    setManagedUserDbKey(userId, initialDbKey)

    // 标记验证码已用
    globalDb.prepare('UPDATE email_verify_codes SET used = 1 WHERE id = ?').run(record.id)

    initNewUserDb(userId, initialDbKey)

    // 签发 token
    const user = { id: userId, email, display_name: email.split('@')[0] }
    const accessToken = signAccessToken(user)
    const refreshToken = storeRefreshToken(userId)

    // 设置 httpOnly cookie
    res.cookie('refresh_token', refreshToken, getCookieOpts(req))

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
  const email = normalizeEmail(req.body.email)
  const { password } = req.body
  const globalDb = getGlobalDb()

  try {
    if (!email || !password) {
      return res.status(400).json({ success: false, error: '邮箱和密码不能为空' })
    }

    const user = globalDb.prepare('SELECT * FROM users WHERE email = ? AND provider = ?').get(email, 'email')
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

    migrateEmailUserToServerManagedKey(user, password)

    // 签发 token
    const userData = { id: user.id, email: user.email, display_name: user.display_name, avatar_url: user.avatar_url }
    const accessToken = signAccessToken(userData)
    const refreshToken = storeRefreshToken(user.id)

    res.cookie('refresh_token', refreshToken, getCookieOpts(req))

    res.json({
      success: true,
      data: {
        access_token: accessToken,
        user: userData
      }
    })
  } catch (err) {
    res.status(500).json({ success: false, error: err.message })
  }
})

// POST /auth/forgot-password — 未登录发送找回密码验证码
app.post('/auth/forgot-password', createRateLimitMiddleware(sendCodeLimiter), async (req, res) => {
  const email = normalizeEmail(req.body.email)
  const globalDb = getGlobalDb()

  try {
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ success: false, error: '邮箱格式无效' })
    }

    const user = globalDb.prepare('SELECT id, email, provider FROM users WHERE email = ?').get(email)
    if (!user) {
      return res.status(404).json({ success: false, error: '该邮箱尚未注册' })
    }
    if (user.provider === 'google') {
      return res.status(400).json({ success: false, error: 'Google 登录用户请通过 Google 账号管理密码' })
    }

    checkEmailCooldown(email)
    invalidateOldCodes(email, 'forgot_password')
    const code = generateCode(6)
    storeCode(email, code, 'forgot_password')
    await sendVerificationEmail(email, code, { purpose: 'reset' })

    res.json({ success: true, message: '验证码已发送' })
  } catch (err) {
    res.status(400).json({ success: false, error: err.message })
  }
})

// POST /auth/reset-password — 未登录通过验证码重置密码
app.post('/auth/reset-password', createRateLimitMiddleware(authLimiter), async (req, res) => {
  const email = normalizeEmail(req.body.email)
  const { code, new_password } = req.body
  const clientIp = getClientIp(req)
  const globalDb = getGlobalDb()

  try {
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ success: false, error: '邮箱格式无效' })
    }
    if (!code || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ success: false, error: '验证码为6位数字' })
    }
    if (!new_password || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(new_password)) {
      return res.status(400).json({ success: false, error: '新密码至少8位，需包含大小写字母和数字' })
    }

    const user = globalDb.prepare(`
      SELECT id, email, provider, db_key_salt, db_key_recovery, encrypted_user_db_key
      FROM users
      WHERE email = ?
    `).get(email)
    if (!user) {
      return res.status(404).json({ success: false, error: '该邮箱尚未注册' })
    }
    if (user.provider === 'google') {
      return res.status(400).json({ success: false, error: 'Google 登录用户请通过 Google 账号管理密码' })
    }

    const record = globalDb.prepare(`
      SELECT * FROM email_verify_codes
      WHERE email = ? AND used = 0 AND purpose = 'forgot_password'
      ORDER BY created_at DESC LIMIT 1
    `).get(email)
    if (!record) {
      return res.status(400).json({ success: false, error: '请先获取验证码' })
    }
    if (Date.now() - new Date(record.expires_at).getTime() > 0) {
      globalDb.prepare('UPDATE email_verify_codes SET used = 1 WHERE id = ?').run(record.id)
      return res.status(400).json({ success: false, error: '验证码已过期，请重新获取' })
    }

    const attemptKey = `${clientIp}:${email}:forgot`
    const attemptResult = verifyAttemptLimiter.check(attemptKey)
    if (!attemptResult.allowed) {
      return res.status(429).json({ success: false, error: '尝试次数过多，请15分钟后重试' })
    }
    if (!safeCompare(record.code, code)) {
      const remaining = verifyAttemptLimiter.maxRequests - (attemptResult.remaining + 1)
      return res.status(400).json({ success: false, error: `验证码错误，还剩 ${remaining} 次机会` })
    }

    const newHash = bcrypt.hashSync(new_password, 10)
    const userDbPath = join(USERS_DIR, `u_${user.id}.db`)

    if (!user.encrypted_user_db_key) {
      if (existsSync(userDbPath) && !user.db_key_recovery) {
        return res.status(400).json({
          success: false,
          error: '该账号是早期安全版本创建的账号，暂不支持自助找回，请联系管理员协助恢复'
        })
      }

      const managedDbKey = generateDbKey()
      if (!existsSync(userDbPath)) {
        setManagedUserDbKey(user.id, managedDbKey)
        initNewUserDb(user.id, managedDbKey)
      } else {
        rekeyUserDb(user.id, unprotectDbKey(user.db_key_recovery), managedDbKey)
        setManagedUserDbKey(user.id, managedDbKey)
        upgradeUserDbAfterLogin(user.id)
      }
    }

    const saveReset = globalDb.transaction(() => {
      globalDb.prepare(`
        UPDATE users
        SET password_hash = ?, updated_at = ?
        WHERE id = ?
      `).run(newHash, new Date().toISOString(), user.id)
      globalDb.prepare('UPDATE email_verify_codes SET used = 1 WHERE id = ?').run(record.id)
      globalDb.prepare('DELETE FROM refresh_tokens WHERE user_id = ?').run(user.id)
    })
    saveReset()
    evictUserCache(user.id)

    res.json({ success: true, message: '密码已重置，请使用新密码登录' })
  } catch (err) {
    res.status(400).json({ success: false, error: err.message })
  }
})

// POST /auth/refresh — 刷新 access token
app.post('/auth/refresh', createRateLimitMiddleware(authLimiter), (req, res) => {
  const token = req.cookies?.refresh_token || req.headers['x-refresh-token']

  try {
    const result = verifyRefreshToken(token)
    res.json({ success: true, data: result })
  } catch (err) {
    if (err.code === 'USER_DB_UPGRADE_LOGIN_REQUIRED' || err.code === 'DB_KEY_MIGRATION_REQUIRED') {
      return res.status(409).json({
        success: false,
        error: err.message,
        code: err.code
      })
    }
    res.clearCookie('refresh_token')
    res.status(401).json({ success: false, error: err.message })
  }
})

// POST /auth/logout — 注销
app.post('/auth/logout', (req, res) => {
  const token = req.cookies?.refresh_token || req.headers['x-refresh-token']
  if (token) revokeRefreshToken(token)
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
    const userData = { id: user.id, email: user.email, display_name: user.display_name, avatar_url: user.avatar_url }
    const accessToken = signAccessToken(userData)
    const refreshToken = storeRefreshToken(user.id)

    // 设置 httpOnly cookie
    res.cookie('refresh_token', refreshToken, getCookieOpts(req))

    // 构建回调参数
    const callbackData = {
      access_token: accessToken,
      user: userData
    }

    // 重定向到前端 OAuth 回调页面
    const redirectPath = req.query.state || '/kanban'
    const redirectUrl = `${FRONTEND_URL}/oauth/callback?access_token=${accessToken}&user=${encodeURIComponent(JSON.stringify(callbackData))}&redirect=${encodeURIComponent(redirectPath)}`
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
  const user = req.globalDb.prepare(
    'SELECT id, email, display_name, avatar_url, provider, email_verified, created_at FROM users WHERE id = ?'
  ).get(req.userId)

  if (!user) return res.status(404).json({ success: false, error: '用户不存在' })

  res.json({ success: true, data: user })
})

// POST /auth/claim-legacy — 继承历史数据（v0.16.0: 迁移脚本已处理，返回已完成）
app.post('/auth/claim-legacy', authMiddleware, (req, res) => {
  res.json({
    success: true,
    claimed: 0,
    message: '历史数据已在系统升级时自动完成迁移'
  })
})

// ==================== 管理员 Dashboard（仅账号与平台统计，不读取用户业务明文）====================
const DASHBOARD_TIMEZONE_OFFSET_MS = 8 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

function dateKey(value) {
  return new Date(new Date(value).getTime() + DASHBOARD_TIMEZONE_OFFSET_MS).toISOString().slice(0, 10)
}

function startOfDashboardDay(value = new Date()) {
  const shifted = new Date(new Date(value).getTime() + DASHBOARD_TIMEZONE_OFFSET_MS)
  const shiftedDayStart = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate())
  return new Date(shiftedDayStart - DASHBOARD_TIMEZONE_OFFSET_MS)
}

function addDashboardDays(value, days) {
  return new Date(value.getTime() + days * DAY_MS)
}

function maskEmail(email = '') {
  const [name, domain] = String(email).split('@')
  if (!domain) return email
  const visible = name.length <= 2 ? name[0] || '' : `${name.slice(0, 2)}***`
  return `${visible}@${domain}`
}

function formatBytes(bytes) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`
}

function getUserDbFileStats() {
  if (!existsSync(USERS_DIR)) {
    return { files: [], totalBytes: 0 }
  }
  const files = readdirSync(USERS_DIR)
    .filter(name => /^u_.+\.db$/.test(name))
    .map(name => {
      const filePath = join(USERS_DIR, name)
      const stat = statSync(filePath)
      const userId = name.replace(/^u_/, '').replace(/\.db$/, '')
      return {
        user_id: userId,
        filename: name,
        size_bytes: stat.size,
        size_label: formatBytes(stat.size),
        updated_at: stat.mtime.toISOString()
      }
    })
  const totalBytes = files.reduce((sum, file) => sum + file.size_bytes, 0)
  return { files, totalBytes }
}

function getVisitStats(globalDb, startDate) {
  return globalDb.prepare(`
    SELECT
      COUNT(*) as pv,
      COUNT(DISTINCT visitor_id) as uv,
      COUNT(DISTINCT CASE WHEN user_id IS NOT NULL THEN user_id END) as dau
    FROM access_logs
    WHERE created_at >= ?
  `).get(startDate.toISOString())
}

app.get('/api/admin/dashboard', adminMiddleware, (req, res) => {
  const globalDb = req.globalDb
  const now = new Date()
  const todayStart = startOfDashboardDay(now)
  const sevenDaysAgo = addDashboardDays(todayStart, -6)
  const thirtyDaysAgo = addDashboardDays(todayStart, -29)

  const users = globalDb.prepare(`
    SELECT id, email, display_name, provider, email_verified, created_at, updated_at
    FROM users
    ORDER BY created_at DESC
  `).all()

  const refreshStats = globalDb.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN expires_at > ? THEN 1 ELSE 0 END) as active,
      SUM(CASE WHEN expires_at <= ? THEN 1 ELSE 0 END) as expired
    FROM refresh_tokens
  `).get(now.toISOString(), now.toISOString())

  const verifyCodeStats = globalDb.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN used = 0 AND expires_at > ? THEN 1 ELSE 0 END) as active,
      SUM(CASE WHEN used = 1 THEN 1 ELSE 0 END) as used
    FROM email_verify_codes
  `).get(now.toISOString())

  const dbFiles = getUserDbFileStats()
  const dbFileMap = new Map(dbFiles.files.map(file => [file.user_id, file]))
  const visitToday = getVisitStats(globalDb, todayStart)
  const visit7Days = getVisitStats(globalDb, sevenDaysAgo)
  const visit30Days = getVisitStats(globalDb, thirtyDaysAgo)
  const visitTotal = globalDb.prepare(`
    SELECT
      COUNT(*) as pv,
      COUNT(DISTINCT visitor_id) as uv,
      COUNT(DISTINCT CASE WHEN user_id IS NOT NULL THEN user_id END) as dau
    FROM access_logs
  `).get()

  const providerCounts = users.reduce((acc, user) => {
    const key = user.provider || 'email'
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})

  const registrationTrend = []
  const visitTrend = []
  for (let i = 13; i >= 0; i -= 1) {
    const day = addDashboardDays(todayStart, -i)
    const nextDay = addDashboardDays(day, 1)
    const key = dateKey(day)
    registrationTrend.push({
      date: key,
      count: users.filter(user => dateKey(user.created_at) === key).length
    })
    const visitDay = globalDb.prepare(`
      SELECT
        COUNT(*) as pv,
        COUNT(DISTINCT visitor_id) as uv,
        COUNT(DISTINCT CASE WHEN user_id IS NOT NULL THEN user_id END) as dau
      FROM access_logs
      WHERE created_at >= ? AND created_at < ?
    `).get(day.toISOString(), nextDay.toISOString())
    visitTrend.push({
      date: key,
      pv: visitDay.pv || 0,
      uv: visitDay.uv || 0,
      dau: visitDay.dau || 0
    })
  }

  const recentUsersPageSize = 10
  const recentUsersTotalPages = Math.max(1, Math.ceil(users.length / recentUsersPageSize))
  const requestedRecentUsersPage = Number.parseInt(req.query.recent_users_page, 10)
  const recentUsersPage = Math.min(
    Math.max(Number.isFinite(requestedRecentUsersPage) ? requestedRecentUsersPage : 1, 1),
    recentUsersTotalPages
  )
  const recentUsersOffset = (recentUsersPage - 1) * recentUsersPageSize
  const enrichedUsers = users.slice(recentUsersOffset, recentUsersOffset + recentUsersPageSize).map(user => {
    const dbFile = dbFileMap.get(user.id)
    return {
      id: user.id,
      email: maskEmail(user.email),
      display_name: user.display_name || '',
      provider: user.provider || 'email',
      email_verified: !!user.email_verified,
      created_at: user.created_at,
      db_exists: !!dbFile,
      db_size_label: dbFile?.size_label || '0 B'
    }
  })

  res.json({
    success: true,
    data: {
      configured_admin: req.userEmail,
      summary: {
        total_users: users.length,
        email_users: providerCounts.email || 0,
        google_users: providerCounts.google || 0,
        verified_users: users.filter(user => !!user.email_verified).length,
        unverified_users: users.filter(user => !user.email_verified).length,
        new_today: users.filter(user => new Date(user.created_at) >= todayStart).length,
        new_7_days: users.filter(user => new Date(user.created_at) >= sevenDaysAgo).length,
        new_30_days: users.filter(user => new Date(user.created_at) >= thirtyDaysAgo).length,
        active_refresh_tokens: refreshStats.active || 0,
        user_db_files: dbFiles.files.length,
        user_db_total_size: formatBytes(dbFiles.totalBytes),
        pv_today: visitToday.pv || 0,
        uv_today: visitToday.uv || 0,
        dau_today: visitToday.dau || 0,
        pv_7_days: visit7Days.pv || 0,
        uv_7_days: visit7Days.uv || 0,
        dau_7_days: visit7Days.dau || 0,
        pv_30_days: visit30Days.pv || 0,
        uv_30_days: visit30Days.uv || 0,
        dau_30_days: visit30Days.dau || 0
      },
      visits: {
        total_pv: visitTotal.pv || 0,
        total_uv: visitTotal.uv || 0,
        total_dau: visitTotal.dau || 0,
        today: { pv: visitToday.pv || 0, uv: visitToday.uv || 0, dau: visitToday.dau || 0 },
        last_7_days: { pv: visit7Days.pv || 0, uv: visit7Days.uv || 0, dau: visit7Days.dau || 0 },
        last_30_days: { pv: visit30Days.pv || 0, uv: visit30Days.uv || 0, dau: visit30Days.dau || 0 }
      },
      provider_counts: providerCounts,
      refresh_tokens: {
        total: refreshStats.total || 0,
        active: refreshStats.active || 0,
        expired: refreshStats.expired || 0
      },
      verify_codes: {
        total: verifyCodeStats.total || 0,
        active: verifyCodeStats.active || 0,
        used: verifyCodeStats.used || 0
      },
      registration_trend: registrationTrend,
      visit_trend: visitTrend,
      recent_users: enrichedUsers,
      recent_users_pagination: {
        page: recentUsersPage,
        page_size: recentUsersPageSize,
        total: users.length,
        total_pages: recentUsersTotalPages
      },
      storage: {
        files: dbFiles.files.length,
        total_bytes: dbFiles.totalBytes,
        total_label: formatBytes(dbFiles.totalBytes),
        average_label: formatBytes(dbFiles.files.length ? Math.round(dbFiles.totalBytes / dbFiles.files.length) : 0)
      }
    }
  })
})

// ==================== API 路由（全部需要鉴权 + 数据隔离）====================

// 所有 /api/* 统一挂载鉴权中间件和数据隔离
app.use('/api', (req, res, next) => authMiddleware(req, res, next))

// ==================== 用户设置接口（v0.15.0）====================

// GET /api/user — 获取当前用户详情
app.get('/api/user', (req, res) => {
  const user = req.globalDb.prepare(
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

  req.globalDb.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...values)

  // 返回更新后的用户信息
  const user = req.globalDb.prepare(
    'SELECT id, email, display_name, avatar_url, provider, email_verified, created_at, updated_at FROM users WHERE id = ?'
  ).get(req.userId)

  res.json({ success: true, data: user })
})

// POST /api/user/send-reset-code — 发送修改密码验证码
app.post('/api/user/send-reset-code', async (req, res) => {
  const clientIp = getClientIp(req)

  try {
    // 查询当前用户邮箱
    const user = req.globalDb.prepare('SELECT id, email, provider FROM users WHERE id = ?').get(req.userId)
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

    await sendVerificationEmail(user.email, code, { purpose: 'reset' })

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

  if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(new_password)) {
    return res.status(400).json({ success: false, message: '新密码至少8位，需包含大小写字母和数字' })
  }

  // 查询用户
  const user = req.globalDb.prepare('SELECT id, email, password_hash, provider FROM users WHERE id = ?').get(req.userId)
  if (!user) {
    return res.status(404).json({ success: false, message: '用户不存在' })
  }

  // OAuth 用户不支持
  if (user.provider === 'google') {
    return res.status(400).json({ success: false, message: 'OAuth 用户请通过第三方平台管理密码' })
  }

  // 查询验证码记录
  const record = req.globalDb.prepare(`
    SELECT * FROM email_verify_codes
    WHERE email = ? AND used = 0 AND purpose = 'reset_password'
    ORDER BY created_at DESC LIMIT 1
  `).get(user.email)

  if (!record) {
    return res.status(400).json({ success: false, message: '请先获取验证码' })
  }

  // 过期检查
  if (Date.now() - new Date(record.expires_at).getTime() > 0) {
    req.globalDb.prepare('UPDATE email_verify_codes SET used = 1 WHERE id = ?').run(record.id)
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

  const newHash = bcrypt.hashSync(new_password, 10)

  const savePasswordChange = req.globalDb.transaction(() => {
    req.globalDb.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
      newHash, new Date().toISOString(), req.userId
    )
    req.globalDb.prepare('UPDATE email_verify_codes SET used = 1 WHERE id = ?').run(record.id)
    req.globalDb.prepare('DELETE FROM refresh_tokens WHERE user_id = ?').run(req.userId)
  })
  savePasswordChange()

  evictUserCache(req.userId)

  res.json({
    success: true,
    message: '密码修改成功，请使用新密码重新登录'
  })
})

// ==================== 项目接口（一人一库：去掉 WHERE creator_id，库即用户）====================

// GET /api/kanban/bootstrap — 看板首屏聚合数据，减少公网串行请求
app.get('/api/kanban/bootstrap', (req, res) => {
  const requestedProjectId = req.query.project_id ? String(req.query.project_id) : null
  const projects = req.userDb.prepare('SELECT * FROM projects ORDER BY sort_order ASC, created_at ASC').all()
  const parsedProjects = projects.map(p => ({ ...p, columns: JSON.parse(p.columns || '[]') }))

  if (!parsedProjects.length) {
    return res.json({
      success: true,
      data: {
        projects: [],
        currentProjectId: null,
        sprints: [],
        selectedSprintId: null,
        selectedYear: new Date().getFullYear(),
        tasks: [],
        columns: []
      }
    })
  }

  const hasRequestedProject = requestedProjectId && parsedProjects.some(p => p.id === requestedProjectId)
  const currentProjectId = hasRequestedProject ? requestedProjectId : parsedProjects[0].id

  const sprints = req.userDb.prepare(
    'SELECT * FROM sprints WHERE project_id = ? ORDER BY end_date DESC'
  ).all(currentProjectId).map(parseSprint)

  const selectedSprint = sprints[0] || null
  const selectedSprintId = selectedSprint?.id || null
  const selectedYear = selectedSprint?.end_date
    ? new Date(selectedSprint.end_date).getFullYear()
    : new Date().getFullYear()

  const tasks = selectedSprintId
    ? attachCommentCounts(req.userDb, req.userDb.prepare(`
        SELECT * FROM tasks
        WHERE sprint_id = ? AND parent_card_id IS NULL
        ORDER BY sort_order ASC, created_at ASC
      `).all(selectedSprintId))
    : []

  const columns = selectedSprint?.columns?.length
    ? [...selectedSprint.columns].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    : []

  res.json({
    success: true,
    data: {
      projects: parsedProjects,
      currentProjectId,
      sprints,
      selectedSprintId,
      selectedYear,
      tasks,
      columns
    }
  })
})

// GET /api/projects — 返回用户库中所有项目（库即用户，无需过滤）
app.get('/api/projects', (req, res) => {
  const projects = req.userDb.prepare('SELECT * FROM projects ORDER BY sort_order ASC').all()
  const parsed = projects.map(p => ({ ...p, columns: JSON.parse(p.columns || '[]') }))
  res.json({ success: true, data: parsed })
})

// PATCH /api/projects/reorder — 验证所有项目的归属
app.patch('/api/projects/reorder', (req, res) => {
  const { orders } = req.body
  if (!Array.isArray(orders)) {
    return res.status(400).json({ success: false, message: '参数格式错误' })
  }
  const updateOrder = req.userDb.prepare('UPDATE projects SET sort_order = ? WHERE id = ?')
  for (const { id, sort_order } of orders) {
    // 验证每个项目都属于当前用户
    if (!verifyProjectOwner(req.userDb, id, req.userId)) {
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
  const id = genUniqueId(req.userDb)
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
  req.userDb.prepare(`
    INSERT INTO projects (id, name, sort_order, columns, next_column_num, creator_id, created_at)
    VALUES (@id, @name, @sort_order, @columns, @next_column_num, @creator_id, @created_at)
  `).run(project)

  project.columns = JSON.parse(project.columns)
  res.json({ success: true, data: project })

  // 自动为新建项目创建默认 Sprint（end_date 默认为今天）
  const todayDate = new Date().toISOString().split('T')[0]
  req.userDb.prepare(`
    INSERT INTO sprints (id, project_id, name, end_date, goal, columns, next_column_num, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(genId(), id, '默认Sprint', todayDate, '', JSON.stringify(DEFAULT_COLUMNS.map(c => ({ ...c }))), 1, now)
})

// PUT /api/projects/:id — 更新项目名（需验证归属）
app.put('/api/projects/:id', (req, res) => {
  const id = req.params.id
  const { name } = req.body
  if (!name?.trim()) {
    return res.status(400).json({ success: false, message: '项目名称不能为空' })
  }
  const proj = verifyProjectOwner(req.userDb, id, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权操作此项目' })

  req.userDb.prepare('UPDATE projects SET name = ? WHERE id = ?').run(name.trim(), id)
  const updated = getProject(req.userDb, id)
  res.json({ success: true, data: { ...updated, columns: JSON.parse(updated.columns || '[]') } })
})

// DELETE /api/projects/:id — 删除项目（需验证归属）
app.delete('/api/projects/:id', (req, res) => {
  const id = req.params.id
  const proj = verifyProjectOwner(req.userDb, id, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权操作此项目' })

  req.userDb.prepare('DELETE FROM projects WHERE id = ?').run(id)
  res.json({ success: true })
})

// ==================== 列接口（以 Sprint 为范围）====================

app.get('/api/sprints/:id/columns', (req, res) => {
  const sprint = verifySprintOwner(req.userDb, req.params.id, req.userId)
  if (!sprint) return res.status(403).json({ success: false, message: '无权访问此Sprint' })

  const columns = JSON.parse(sprint.columns || '[]')
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  res.json({ success: true, data: columns })
})

app.post('/api/sprints/:id/columns', (req, res) => {
  const sprintId = req.params.id
  const { label, color } = req.body
  if (!label?.trim()) return res.status(400).json({ success: false, message: '列名称不能为空' })
  const sprint = verifySprintOwner(req.userDb, sprintId, req.userId)
  if (!sprint) return res.status(403).json({ success: false, message: '无权访问此Sprint' })

  const columns = JSON.parse(sprint.columns || '[]')
  const maxOrder = columns.reduce((m, c) => Math.max(m, c.sort_order ?? 0), -1)
  const colNum = sprint.next_column_num || 0
  const colId = `col_${colNum}`

  const column = { id: colId, label: label.trim(), color: color || '#8b8b8b', sort_order: maxOrder + 1 }
  columns.push(column)

  req.userDb.prepare('UPDATE sprints SET columns = ?, next_column_num = ? WHERE id = ?')
    .run(JSON.stringify(columns), colNum + 1, sprintId)

  res.json({ success: true, data: column })
})

app.put('/api/sprints/:id/columns/:colId', (req, res) => {
  const { id: sprintId, colId } = req.params
  const { label, color } = req.body
  const sprint = verifySprintOwner(req.userDb, sprintId, req.userId)
  if (!sprint) return res.status(403).json({ success: false, message: '无权访问此Sprint' })

  const columns = JSON.parse(sprint.columns || '[]')
  const col = columns.find(c => c.id === colId)
  if (!col) return res.status(404).json({ success: false, message: '列不存在' })

  if (label?.trim()) col.label = label.trim()
  if (color) col.color = color

  req.userDb.prepare('UPDATE sprints SET columns = ? WHERE id = ?').run(JSON.stringify(columns), sprintId)
  res.json({ success: true, data: col })
})

app.delete('/api/sprints/:id/columns/:colId', (req, res) => {
  const { id: sprintId, colId } = req.params
  const sprint = verifySprintOwner(req.userDb, sprintId, req.userId)
  if (!sprint) return res.status(403).json({ success: false, message: '无权访问此Sprint' })

  let columns = JSON.parse(sprint.columns || '[]')
  columns = columns.filter(c => c.id !== colId)

  const delTasks = req.userDb.prepare('DELETE FROM tasks WHERE project_id = ? AND sprint_id = ? AND status = ?')
    .run(sprint.project_id, sprintId, colId)
  req.userDb.prepare('UPDATE sprints SET columns = ? WHERE id = ?').run(JSON.stringify(columns), sprintId)
  res.json({ success: true, data: { deletedTasks: delTasks.changes } })
})

app.patch('/api/sprints/:id/columns/reorder', (req, res) => {
  const sprintId = req.params.id
  const { orders } = req.body
  if (!Array.isArray(orders)) return res.status(400).json({ success: false, message: '参数格式错误' })
  const sprint = verifySprintOwner(req.userDb, sprintId, req.userId)
  if (!sprint) return res.status(403).json({ success: false, message: '无权访问此Sprint' })

  const columns = JSON.parse(sprint.columns || '[]')
  for (const { id, sort_order } of orders) {
    const col = columns.find(c => c.id === id)
    if (col) col.sort_order = sort_order
  }
  req.userDb.prepare('UPDATE sprints SET columns = ? WHERE id = ?').run(JSON.stringify(columns), sprintId)
  res.json({ success: true })
})

// ==================== Sprint 接口（需验证项目归属）====================

// ==================== 项目标签文字接口 ====================

app.get('/api/projects/:id/tag-labels', (req, res) => {
  const projectId = req.params.id
  const proj = verifyProjectOwner(req.userDb, projectId, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权访问此项目' })
  let tagLabels = {}
  try { tagLabels = JSON.parse(proj.tag_labels || '{}') } catch {}
  res.json({ success: true, data: tagLabels })
})

app.put('/api/projects/:id/tag-labels', (req, res) => {
  const projectId = req.params.id
  const proj = verifyProjectOwner(req.userDb, projectId, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权访问此项目' })
  const { tag_labels } = req.body
  const tagLabelsStr = typeof tag_labels === 'string' ? tag_labels : JSON.stringify(tag_labels || {})
  req.userDb.prepare('UPDATE projects SET tag_labels = ? WHERE id = ?').run(tagLabelsStr, projectId)
  res.json({ success: true, data: JSON.parse(tagLabelsStr) })
})

app.get('/api/projects/:id/sprints', (req, res) => {
  const projectId = req.params.id
  const proj = verifyProjectOwner(req.userDb, projectId, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权访问此项目' })

  const sprints = req.userDb.prepare('SELECT * FROM sprints WHERE project_id = ? ORDER BY end_date DESC').all(projectId)
    .map(parseSprint)
  res.json({ success: true, data: sprints })
})

app.post('/api/sprints', (req, res) => {
  const { project_id, end_date, goal, name, copy_incomplete } = req.body
  if (!project_id || !end_date) {
    return res.status(400).json({ success: false, message: '项目ID和终止日期为必填' })
  }

  // 验证项目归属
  const proj = verifyProjectOwner(req.userDb, project_id, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权操作此项目' })

  const sprintName = name?.trim() || sprintNameFromEndDate(end_date)

  const existing = req.userDb.prepare(
    'SELECT id FROM sprints WHERE project_id = ? AND end_date = ?'
  ).get(project_id, end_date)

  if (existing) {
    return res.status(409).json({ success: false, message: '该 Sprint 已创建，请勿重复创建', duplicate: true })
  }

  const id = genUniqueId(req.userDb)
  const now = new Date().toISOString()
  const prevSprint = req.userDb.prepare(
    'SELECT * FROM sprints WHERE project_id = ? ORDER BY end_date DESC LIMIT 1'
  ).get(project_id)
  const initialColumns = prevSprint?.columns || proj.columns || JSON.stringify(DEFAULT_COLUMNS.map(c => ({ ...c })))
  const initialNextColumnNum = prevSprint?.next_column_num || proj.next_column_num || 1
  req.userDb.prepare(
    'INSERT INTO sprints (id, project_id, name, end_date, goal, columns, next_column_num, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, project_id, sprintName, end_date, goal || '', initialColumns, initialNextColumnNum, now)

  const sprint = parseSprint({
    id, project_id, name: sprintName, end_date, goal: goal || '',
    columns: initialColumns, next_column_num: initialNextColumnNum, created_at: now
  })

  // 复制未完成卡片
  if (copy_incomplete) {
    if (prevSprint) {
      const incompleteTasks = req.userDb.prepare(
        'SELECT * FROM tasks WHERE project_id = ? AND sprint_id = ? AND progress < 100'
      ).all(project_id, prevSprint.id)

      for (const src of incompleteTasks) {
        const maxOrderResult = req.userDb.prepare(
          'SELECT COALESCE(MAX(sort_order), -1) as mo FROM tasks WHERE project_id = ? AND sprint_id = ? AND status = ?'
        ).get(project_id, id, src.status || 'todo')

        req.userDb.prepare(`
          INSERT INTO tasks (id, project_id, sprint_id, title, desc, status, priority, progress, completed_at, sort_order, created_at)
          VALUES (@id, @project_id, @sprint_id, @title, @desc, @status, @priority, @progress, @completed_at, @sort_order, @created_at)
        `).run({
          id: genUniqueId(req.userDb), project_id, sprint_id: id,
          title: src.title, desc: src.desc || '', status: src.status,
          priority: src.priority || '', progress: 0, completed_at: null,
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
  const sprint = verifySprintOwner(req.userDb, id, req.userId)
  if (!sprint) return res.status(403).json({ success: false, message: '无权操作此Sprint' })

  const updates = []
  const params = []
  if (name?.trim()) { updates.push('name = ?'); params.push(name.trim()) }
  if (end_date) { updates.push('end_date = ?'); params.push(end_date) }
  if (goal !== undefined) { updates.push('goal = ?'); params.push(goal) }

  if (updates.length > 0) {
    params.push(id)
    req.userDb.prepare(`UPDATE sprints SET ${updates.join(', ')} WHERE id = ?`).run(...params)
  }
  res.json({ success: true, data: parseSprint(getSprint(req.userDb, id)) })
})

app.delete('/api/sprints/:id', (req, res) => {
  const id = req.params.id
  const sprint = verifySprintOwner(req.userDb, id, req.userId)
  if (!sprint) return res.status(403).json({ success: false, message: '无权操作此Sprint' })

  const taskInfo = req.userDb.prepare('SELECT COUNT(*) as cnt FROM tasks WHERE sprint_id = ?').get(id)
  if (taskInfo.cnt > 0) {
    req.userDb.prepare('DELETE FROM tasks WHERE sprint_id = ?').run(id)
  }
  req.userDb.prepare('DELETE FROM sprints WHERE id = ?').run(id)
  res.json({ success: true, data: { deletedTasks: taskInfo.cnt } })
})

app.get('/api/sprints/:id/tasks', (req, res) => {
  const sprintId = req.params.id
  // 通过 sprint 验证归属
  const sprint = verifySprintOwner(req.userDb, sprintId, req.userId)
  if (!sprint) return res.status(403).json({ success: false, message: '无权查看此Sprint' })

  const tasks = req.userDb.prepare('SELECT * FROM tasks WHERE sprint_id = ? AND parent_card_id IS NULL ORDER BY sort_order ASC, created_at ASC').all(sprintId)
  res.json({ success: true, data: attachCommentCounts(req.userDb, tasks) })
})

// ==================== 任务接口（需通过任务→项目验证归属）====================

app.get('/api/projects/:id/tasks', (req, res) => {
  const projectId = req.params.id
  const proj = verifyProjectOwner(req.userDb, projectId, req.userId)
  if (!proj) return res.status(403).json({ success: false, message: '无权访问此项目' })

  const tasks = req.userDb.prepare('SELECT * FROM tasks WHERE project_id = ? AND parent_card_id IS NULL ORDER BY sort_order ASC, created_at ASC').all(projectId)
  res.json({ success: true, data: attachCommentCounts(req.userDb, tasks) })
})

app.post('/api/tasks', (req, res) => {
  const { project_id, title, desc, status, priority, progress, sprint_id, due_date } = req.body
  if (!title?.trim()) return res.status(400).json({ success: false, message: '任务标题不能为空' })
  if (!project_id) return res.status(400).json({ success: false, message: '缺少 project_id' })

  // 验证项目归属
  if (!verifyProjectOwner(req.userDb, project_id, req.userId)) {
    return res.status(403).json({ success: false, message: '无权在此项目中创建任务' })
  }

  const id = genUniqueId(req.userDb)
  const taskStatus = status || 'todo'
  const taskProgress = Math.max(0, Math.min(100, parseInt(progress) || 0))
  const now = new Date().toISOString()

  const maxOrderResult = req.userDb.prepare(
    'SELECT COALESCE(MAX(sort_order), -1) as mo FROM tasks WHERE project_id = ? AND sprint_id = ? AND status = ?'
  ).get(project_id, sprint_id || null, taskStatus)

  const task = {
    id, project_id, sprint_id: sprint_id || null,
    title: title.trim(), desc: desc || '', status: taskStatus,
    priority: priority || '', progress: taskProgress,
    completed_at: taskProgress >= 100 ? now : null,
    due_date: due_date || null, sort_order: maxOrderResult.mo + 1, created_at: now
  }

  req.userDb.prepare(`
    INSERT INTO tasks (id, project_id, sprint_id, title, desc, status, priority, progress, completed_at, sort_order, created_at)
    VALUES (@id, @project_id, @sprint_id, @title, @desc, @status, @priority, @progress, @completed_at, @sort_order, @created_at)
  `).run(task)

  res.json({ success: true, data: task })
})

app.put('/api/tasks/:id', (req, res) => {
  const id = req.params.id
  const { title, desc, status, priority, progress, due_date, tags } = req.body
  if (!title?.trim()) return res.status(400).json({ success: false, message: '任务标题不能为空' })

  const task = verifyTaskOwner(req.userDb, id, req.userId)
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
  if (tags !== undefined) {
    // tags 存为 JSON 字符串，支持数组（颜色值列表）
    const tagsStr = typeof tags === 'string' ? tags : JSON.stringify(tags || [])
    updates.push('tags = ?')
    params.push(tagsStr)
  }

  params.push(id)
  req.userDb.prepare(`UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`).run(...params)
  res.json({ success: true, data: getTask(req.userDb, id) })
})

app.patch('/api/tasks/:id/status', (req, res) => {
  const id = req.params.id
  const { status, sort_order } = req.body
  if (!verifyTaskOwner(req.userDb, id, req.userId)) {
    return res.status(403).json({ success: false, message: '无权操作此任务' })
  }
  req.userDb.prepare('UPDATE tasks SET status = ?, sort_order = ? WHERE id = ?').run(status, sort_order ?? 0, id)
  res.json({ success: true, data: getTask(req.userDb, id) })
})

app.patch('/api/tasks/:id/progress', (req, res) => {
  const id = req.params.id
  const { progress } = req.body
  if (progress === undefined) return res.status(400).json({ success: false, message: '缺少 progress 参数' })

  if (!verifyTaskOwner(req.userDb, id, req.userId)) {
    return res.status(403).json({ success: false, message: '无权操作此任务' })
  }

  const newProgress = Math.max(0, Math.min(100, parseInt(progress) || 0))
  const completedAt = newProgress >= 100 ? new Date().toISOString() : null
  req.userDb.prepare('UPDATE tasks SET progress = ?, completed_at = ? WHERE id = ?').run(newProgress, completedAt, id)
  res.json({ success: true, data: getTask(req.userDb, id) })
})

app.patch('/api/tasks/reorder', (req, res) => {
  const { orders } = req.body
  if (!Array.isArray(orders)) return res.status(400).json({ success: false, message: '参数格式错误' })

  const updateStmt = req.userDb.prepare('UPDATE tasks SET status = ?, sort_order = ? WHERE id = ?')
  const updateMany = req.userDb.transaction((items) => {
    for (const item of items) {
      // 验证每个任务都归属于当前用户
      if (!verifyTaskOwner(req.userDb, item.id, req.userId)) {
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
  if (!verifyTaskOwner(req.userDb, id, req.userId)) {
    return res.status(403).json({ success: false, message: '无权操作此任务' })
  }
  req.userDb.prepare('DELETE FROM tasks WHERE parent_card_id = ?').run(id)
  req.userDb.prepare('DELETE FROM tasks WHERE id = ?').run(id)
  res.json({ success: true })
})

// ==================== 子卡片接口 ====================

app.get('/api/tasks/:id/subcards', (req, res) => {
  const parentId = req.params.id
  const parent = verifyTaskOwner(req.userDb, parentId, req.userId)
  if (!parent) return res.status(403).json({ success: false, message: '无权查看此任务' })

  const subcards = req.userDb.prepare(`
    SELECT * FROM tasks
    WHERE parent_card_id = ?
    ORDER BY subcard_sort_order ASC, created_at ASC
  `).all(parentId)
  res.json({ success: true, data: subcards })
})

app.post('/api/tasks/:id/subcards', (req, res) => {
  const parentId = req.params.id
  const { title } = req.body
  if (!title?.trim()) return res.status(400).json({ success: false, message: '子卡片标题不能为空' })

  const parent = verifyTaskOwner(req.userDb, parentId, req.userId)
  if (!parent) return res.status(403).json({ success: false, message: '无权在此任务下创建子卡片' })

  const id = genUniqueId(req.userDb)
  const now = new Date().toISOString()
  const maxOrderResult = req.userDb.prepare(
    'SELECT COALESCE(MAX(subcard_sort_order), -1) as mo FROM tasks WHERE parent_card_id = ?'
  ).get(parentId)

  const subcard = {
    id,
    project_id: parent.project_id,
    sprint_id: parent.sprint_id || null,
    title: title.trim(),
    desc: '',
    status: parent.status || 'todo',
    priority: '',
    progress: 0,
    completed_at: null,
    due_date: null,
    sort_order: 0,
    created_at: now,
    tags: '[]',
    parent_card_id: parentId,
    is_subcard_done: 0,
    subcard_sort_order: maxOrderResult.mo + 1
  }

  req.userDb.prepare(`
    INSERT INTO tasks (
      id, project_id, sprint_id, title, desc, status, priority, progress, completed_at,
      due_date, sort_order, created_at, tags, parent_card_id, is_subcard_done, subcard_sort_order
    ) VALUES (
      @id, @project_id, @sprint_id, @title, @desc, @status, @priority, @progress, @completed_at,
      @due_date, @sort_order, @created_at, @tags, @parent_card_id, @is_subcard_done, @subcard_sort_order
    )
  `).run(subcard)

  res.json({ success: true, data: subcard })
})

app.put('/api/subcards/:id', (req, res) => {
  const id = req.params.id
  const { title } = req.body
  if (!title?.trim()) return res.status(400).json({ success: false, message: '子卡片标题不能为空' })

  const sub = verifyTaskOwner(req.userDb, id, req.userId)
  if (!sub || !sub.parent_card_id) return res.status(404).json({ success: false, message: '子卡片不存在' })

  req.userDb.prepare('UPDATE tasks SET title = ? WHERE id = ?').run(title.trim(), id)
  res.json({ success: true, data: getTask(req.userDb, id) })
})

app.patch('/api/subcards/:id/toggle', (req, res) => {
  const id = req.params.id
  const sub = verifyTaskOwner(req.userDb, id, req.userId)
  if (!sub || !sub.parent_card_id) return res.status(404).json({ success: false, message: '子卡片不存在' })

  const done = sub.is_subcard_done ? 0 : 1
  req.userDb.prepare('UPDATE tasks SET is_subcard_done = ? WHERE id = ?').run(done, id)
  res.json({ success: true, data: getTask(req.userDb, id) })
})

app.patch('/api/subcards/reorder', (req, res) => {
  const { orders } = req.body
  if (!Array.isArray(orders)) return res.status(400).json({ success: false, message: '参数格式错误' })

  const updateStmt = req.userDb.prepare('UPDATE tasks SET subcard_sort_order = ? WHERE id = ?')
  const tx = req.userDb.transaction((items) => {
    for (const item of items) {
      const sub = verifyTaskOwner(req.userDb, item.id, req.userId)
      if (!sub || !sub.parent_card_id) throw new Error('UNAUTHORIZED_SUBCARD:' + item.id)
      updateStmt.run(item.subcard_sort_order, item.id)
    }
  })

  try {
    tx(orders)
    res.json({ success: true })
  } catch (err) {
    if (err.message.startsWith('UNAUTHORIZED_SUBCARD:')) {
      return res.status(403).json({ success: false, message: '无权操作部分子卡片' })
    }
    throw err
  }
})

app.delete('/api/subcards/:id', (req, res) => {
  const id = req.params.id
  const sub = verifyTaskOwner(req.userDb, id, req.userId)
  if (!sub || !sub.parent_card_id) return res.status(404).json({ success: false, message: '子卡片不存在' })
  req.userDb.prepare('DELETE FROM tasks WHERE id = ?').run(id)
  res.json({ success: true })
})

// ==================== 评论接口（需通过评论→任务→项目验证归属）====================

app.get('/api/tasks/:id/comments', (req, res) => {
  const taskId = req.params.id
  if (!verifyTaskOwner(req.userDb, taskId, req.userId)) {
    return res.status(403).json({ success: false, message: '无权查看此任务' })
  }
  const comments = req.userDb.prepare('SELECT * FROM comments WHERE task_id = ? ORDER BY created_at ASC').all(taskId)
  const enriched = enrichCommentsWithUserInfo(req, comments)
  res.json({ success: true, data: enriched })
})

app.post('/api/tasks/:id/comments', (req, res) => {
  const taskId = req.params.id
  const { content } = req.body
  if (!content?.trim()) return res.status(400).json({ success: false, message: '评论内容不能为空' })

  if (!verifyTaskOwner(req.userDb, taskId, req.userId)) {
    return res.status(403).json({ success: false, message: '无权在此任务下添加评论' })
  }

  const id = genUniqueId(req.userDb)
  const now = new Date().toISOString()
  req.userDb.prepare('INSERT INTO comments (id, task_id, user_id, content, created_at) VALUES (?, ?, ?, ?, ?)').run(id, taskId, req.userId, content.trim(), now)
  const newComment = { id, task_id: taskId, user_id: req.userId, content: content.trim(), created_at: now, updated_at: null }
  const enriched = enrichCommentsWithUserInfo(req, [newComment])
  res.json({ success: true, data: enriched[0] })
})

app.put('/api/comments/:id', (req, res) => {
  const id = req.params.id
  const { content } = req.body
  if (!content?.trim()) return res.status(400).json({ success: false, message: '评论内容不能为空' })

  if (!verifyCommentOwner(req.userDb, id, req.userId)) {
    return res.status(403).json({ success: false, message: '无权编辑此评论' })
  }

  const now = new Date().toISOString()
  req.userDb.prepare('UPDATE comments SET content = ?, updated_at = ? WHERE id = ?').run(content.trim(), now, id)
  const updated = getComment(req.userDb, id)
  const enriched = enrichCommentsWithUserInfo(req, [updated])
  res.json({ success: true, data: enriched[0] })
})

app.delete('/api/comments/:id', (req, res) => {
  const id = req.params.id
  if (!verifyCommentOwner(req.userDb, id, req.userId)) {
    return res.status(403).json({ success: false, message: '无权删除此评论' })
  }
  req.userDb.prepare('DELETE FROM comments WHERE id = ?').run(id)
  res.json({ success: true })
})

// ==================== 导出接口（库即用户，直接导出用户库所有数据）====================

app.get('/api/export', (req, res) => {
  const projects = req.userDb.prepare('SELECT * FROM projects').all()
  const projectsParsed = projects.map(p => ({ ...p, columns: JSON.parse(p.columns || '[]') }))

  const projectIds = projects.map(p => p.id)
  let tasks, sprints, comments
  if (projectIds.length > 0) {
    const placeholders = projectIds.map(() => '?').join(',')
    tasks = req.userDb.prepare(`SELECT * FROM tasks WHERE project_id IN (${placeholders})`).all(...projectIds)
    sprints = req.userDb.prepare(`SELECT * FROM sprints WHERE project_id IN (${placeholders})`).all(...projectIds).map(parseSprint)
    comments = req.userDb.prepare(`SELECT * FROM comments WHERE task_id IN (SELECT id FROM tasks WHERE project_id IN (${placeholders}))`).all(...projectIds)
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
