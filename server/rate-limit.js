/**
 * 内存型滑动窗口限流器
 * 无需额外依赖（不用 Redis），适合 KanLite 单实例部署
 */
class SlidingWindowLimiter {
  /**
   * @param {Object} options
   * @param {number} options.windowMs    - 时间窗口（毫秒）
   * @param {number} options.maxRequests - 窗口内最大请求数
   * @param {string} options.keyPrefix   - 键前缀（区分接口）
   */
  constructor({ windowMs, maxRequests, keyPrefix }) {
    this.windowMs = windowMs
    this.maxRequests = maxRequests
    this.keyPrefix = keyPrefix
    // key → [timestamp1, timestamp2, ...]
    this.requests = new Map()
    // 定期清理过期条目，防止内存泄漏
    setInterval(() => this.cleanup(), 60_000)
  }

  check(key) {
    const now = Date.now()
    const fullKey = `${this.keyPrefix}:${key}`
    let timestamps = this.requests.get(fullKey)

    if (!timestamps) {
      this.requests.set(fullKey, [now])
      return { allowed: true, remaining: this.maxRequests - 1 }
    }

    // 移除窗口外的旧记录
    timestamps = timestamps.filter(t => now - t < this.windowMs)
    this.requests.set(fullKey, timestamps)

    if (timestamps.length >= this.maxRequests) {
      // 计算剩余等待时间
      const oldest = timestamps[0]
      const retryAfter = Math.ceil((oldest + this.windowMs - now) / 1000)
      return { allowed: false, retryAfter }
    }

    timestamps.push(now)
    return { allowed: true, remaining: this.maxRequests - timestamps.length - 1 }
  }

  cleanup() {
    const cutoff = Date.now() - this.windowMs
    for (const [key, timestamps] of this.requests) {
      const filtered = timestamps.filter(t => t > cutoff)
      if (filtered.length === 0) this.requests.delete(key)
      else this.requests.set(key, filtered)
    }
  }
}

// ---- 实例化：不同接口独立限速 ----

// 发送验证码：每 IP 每 60s 最多 3 次（严格）
const sendCodeLimiter = new SlidingWindowLimiter({
  windowMs: 60_000,
  maxRequests: 3,
  keyPrefix: 'send-code'
})

// 登录/验证：每 IP 每 60s 最多 10 次（宽松，正常用户不会超）
const authLimiter = new SlidingWindowLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  keyPrefix: 'auth'
})

// 全局兜底：每 IP 每 60s 最多 30 次（防止整体滥用）
const globalLimiter = new SlidingWindowLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  keyPrefix: 'global'
})

// 验证码错误次数跟踪（第三层防护）
const verifyAttemptLimiter = new SlidingWindowLimiter({
  windowMs: 15 * 60_000,  // 15 分钟窗口
  maxRequests: 5,          // 5 次错误后锁定
  keyPrefix: 'verify-attempt'
})

/**
 * Express 中间件工厂
 */
function createRateLimitMiddleware(limiter) {
  return (req, res, next) => {
    // 从 CF 连接头获取真实 IP（如果部署在 CF 后面）
    const ip = req.headers['cf-connecting-ip']
              || req.headers['x-forwarded-for']?.split(',')[0]?.trim()
              || req.ip
              || 'unknown'

    const result = limiter.check(ip)

    if (!result.allowed) {
      res.setHeader('Retry-After', result.retryAfter)
      res.status(429).json({
        error: 'Too Many Requests',
        message: `操作过于频繁，请 ${result.retryAfter} 秒后重试`,
        retryAfter: result.retryAfter
      })
      return
    }

    res.setHeader('X-RateLimit-Remaining', result.remaining)
    next()
  }
}

/**
 * 获取客户端 IP
 */
function getClientIp(req) {
  return req.headers['cf-connecting-ip']
    || req.headers['x-forwarded-for']?.split(',')[0]?.trim()
    || req.ip
    || 'unknown'
}

export {
  SlidingWindowLimiter,
  sendCodeLimiter,
  authLimiter,
  globalLimiter,
  verifyAttemptLimiter,
  createRateLimitMiddleware,
  getClientIp
}

// 默认导出中间件实例（直接用于 app.use）
const middleware = {
  sendCodeLimiter: createRateLimitMiddleware(sendCodeLimiter),
  authLimiter: createRateLimitMiddleware(authLimiter),
  globalLimiter: createRateLimitMiddleware(globalLimiter)
}
export default middleware
