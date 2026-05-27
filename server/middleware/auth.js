/**
 * JWT 鉴权中间件
 * 从 Authorization: Bearer <token> 中解析用户身份
 * 注入 req.userId / req.userEmail / req.globalDb / req.userDb
 */
import 'dotenv/config'
import jwt from 'jsonwebtoken'
import { getGlobalDb, getUserDb, requiresUserDbUpgrade } from '../db-factory.js'

const JWT_SECRET = process.env.JWT_SECRET || 'kanlite-dev-secret-change-in-production-2026'
const JWT_REFRESH_EXPIRES = process.env.JWT_REFRESH_EXPIRES || '30d'
const JWT_ACCESS_EXPIRES = process.env.JWT_ACCESS_EXPIRES || '1h'

/**
 * 签发 access token（1小时）
 */
export function signAccessToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.display_name },
    JWT_SECRET,
    { expiresIn: JWT_ACCESS_EXPIRES }
  )
}

import crypto from 'crypto'

/**
 * 存储到 global.db 的辅助函数（内部自动获取 globalDb）
 */
export function storeRefreshToken(userId) {
  const db = getGlobalDb()
  const token = crypto.randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + parseExpiry(JWT_REFRESH_EXPIRES)).toISOString()
  db.prepare(`
    INSERT INTO refresh_tokens (token, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(token, userId, expiresAt, new Date().toISOString())
  return token
}

/**
 * 删除 refresh token（内部自动获取 globalDb）
 */
export function revokeRefreshToken(token) {
  const db = getGlobalDb()
  db.prepare('DELETE FROM refresh_tokens WHERE token = ?').run(token)
}

/**
 * 验证 refresh token 并签发新 access token
 * 注意：不做 token 轮换（不删除旧 token），避免并发 refresh 导致的自毁问题
 * Token 只在 logout 或过期时才被清除
 */
export function verifyRefreshToken(token) {
  const db = getGlobalDb()
  if (!token) throw new Error('未提供刷新令牌')

  const record = db.prepare(
    'SELECT * FROM refresh_tokens WHERE token = ?'
  ).get(token)

  if (!record) throw new Error('无效的刷新令牌')

  // 检查过期
  if (new Date(record.expires_at) < new Date()) {
    db.prepare('DELETE FROM refresh_tokens WHERE token = ?').run(token)
    throw new Error('刷新令牌已过期，请重新登录')
  }

  const user = db.prepare('SELECT id, email, display_name, avatar_url, db_key_salt, db_key_server, user_db_schema_version FROM users WHERE id = ?').get(record.user_id)
  if (!user) throw new Error('用户不存在')

  if (requiresUserDbUpgrade(user.user_db_schema_version)) {
    const error = new Error('新版本发布，请退出后重新登录')
    error.code = 'USER_DB_UPGRADE_LOGIN_REQUIRED'
    throw error
  }

  const newAccessToken = signAccessToken(user)

  return {
    access_token: newAccessToken,
    user,
    db_key_salt: user.db_key_salt,    // email 用户用于派生 db_key
    db_key_server: user.db_key_server  // OAuth 用户的数据库密钥
  }
}

/**
 * 解析过期时间字符串（如 '30d', '1h'）
 */
function parseExpiry(str) {
  const match = str.match(/^(\d+)([dhms])$/)
  if (!match) return 86400000 * 7 // 默认 7 天
  const num = parseInt(match[1])
  const unit = match[2]
  switch (unit) {
    case 's': return num * 1000
    case 'm': return num * 60000
    case 'h': return num * 3600000
    case 'd': return num * 86400000
    default: return 86400000 * 7
  }
}

/**
 * Express 中间件：JWT 鉴权
 * 注入 req.userId / req.userEmail / req.globalDb / req.userDb
 * 从 X-DB-Key header 获取数据库解密密钥
 */
export function authMiddleware(req, res, next) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: '未登录' })
  }
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET)
    req.userId = payload.sub
    req.userEmail = payload.email
    req.globalDb = getGlobalDb()

    const userSchema = req.globalDb.prepare('SELECT user_db_schema_version FROM users WHERE id = ?').get(payload.sub)
    if (!userSchema || requiresUserDbUpgrade(userSchema.user_db_schema_version)) {
      return res.status(409).json({
        success: false,
        message: '新版本发布，请退出后重新登录',
        code: 'USER_DB_UPGRADE_LOGIN_REQUIRED'
      })
    }

    // 从 X-DB-Key header 获取数据库密钥（前端 PBKDF2 派生或 OAuth db_key_server）
    const dbKey = req.headers['x-db-key'] || null
    try {
      req.userDb = getUserDb(payload.sub, dbKey)
      req.userDbKey = req.userDb?._kanliteDbKey || null
    } catch (dbErr) {
      // 数据库已加密但密钥缺失/错误 → 401 让前端重新登录派生密钥
      if (dbErr.message.includes('数据库已加密') || dbErr.message.includes('无法打开数据库') || dbErr.code === 'SQLITE_NOTADB') {
        return res.status(401).json({ success: false, message: '数据库密钥失效，请重新登录', code: 'DB_KEY_MISSING' })
      }
      throw dbErr  // 其他错误继续抛出 → 500
    }
    next()
  } catch (err) {
    // 区分 JWT 错误（401）和数据库/其他错误（500）
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError' || err.name === 'NotBeforeError') {
      return res.status(401).json({ success: false, message: 'token 已过期，请重新登录' })
    }
    console.error('[authMiddleware] 非 JWT 错误:', err.message)
    return res.status(500).json({ success: false, message: `服务异常: ${err.message}` })
  }
}

/**
 * 仅验证身份，不打开用户业务库。
 * 用于管理员等只需要 global.db 的接口，避免无意义地触碰用户加密库。
 */
export function identityMiddleware(req, res, next) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: '未登录' })
  }
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET)
    req.userId = payload.sub
    req.userEmail = payload.email
    req.globalDb = getGlobalDb()
    next()
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError' || err.name === 'NotBeforeError') {
      return res.status(401).json({ success: false, message: 'token 已过期，请重新登录' })
    }
    console.error('[identityMiddleware] 非 JWT 错误:', err.message)
    return res.status(500).json({ success: false, message: `服务异常: ${err.message}` })
  }
}

export function adminMiddleware(req, res, next) {
  identityMiddleware(req, res, () => {
    const admins = (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map(email => email.trim().toLowerCase())
      .filter(Boolean)
    if (!admins.length) {
      return res.status(403).json({ success: false, message: '管理员未配置，请设置 ADMIN_EMAILS' })
    }
    if (!admins.includes(String(req.userEmail || '').toLowerCase())) {
      return res.status(403).json({ success: false, message: '无管理员权限' })
    }
    next()
  })
}
