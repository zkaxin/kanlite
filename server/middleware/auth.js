/**
 * JWT 鉴权中间件
 * 从 Authorization: Bearer <token> 中解析用户身份
 * 注入 req.userId / req.userEmail
 */
import jwt from 'jsonwebtoken'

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

/**
 * 签发 refresh token（30天）
 */
function signRefreshToken(userId) {
  const tokenBytes = crypto.randomBytes(32).toString('hex')
  // refresh_token 存入 DB，这里返回原始值供调用方存储
  return tokenBytes
}

import crypto from 'crypto'

// 存储到 DB 的辅助函数
export function storeRefreshToken(db, userId) {
  const token = crypto.randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + parseExpiry(JWT_REFRESH_EXPIRES)).toISOString()
  db.prepare(`
    INSERT INTO refresh_tokens (token, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(token, userId, expiresAt, new Date().toISOString())
  return token
}

/**
 * 删除 refresh token
 */
export function revokeRefreshToken(db, token) {
  db.prepare('DELETE FROM refresh_tokens WHERE token = ?').run(token)
}

/**
 * 验证 refresh token 并签发新 access token
 * 注意：不做 token 轮换（不删除旧 token），避免并发 refresh 导致的自毁问题
 * Token 只在 logout 或过期时才被清除
 */
export function verifyRefreshToken(db, token) {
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

  const user = db.prepare('SELECT id, email, display_name FROM users WHERE id = ?').get(record.user_id)
  if (!user) throw new Error('用户不存在')

  const newAccessToken = signAccessToken(user)

  return { access_token: newAccessToken, user }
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
    next()
  } catch (err) {
    res.status(401).json({ success: false, message: 'token 已过期，请重新登录' })
  }
}
