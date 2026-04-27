/**
 * 邮件发送模块
 * v0.12.0: 开发环境 console.log，生产环境走 Cloudflare Email Service
 */
import crypto from 'crypto'

/**
 * 生成 N 位数字验证码
 * 使用 crypto.randomInt（加密安全随机数）
 */
function generateCode(digits = 6) {
  let code = ''
  for (let i = 0; i < digits; i++) {
    code += crypto.randomInt(0, 10).toString()
  }
  return code
}

/**
 * 发送验证码邮件
 * v0.12.0: 开发环境只 console.log，v0.13.0 接入 Cloudflare Email Service
 */
async function sendVerificationEmail(email, code) {
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[DEV] 验证码发送到 ${email}: ${code}`)
    return { success: true }
  }

  // 生产环境：Cloudflare Email Service REST API（v0.13.0 实现）
  const CF_ACCOUNT_ID = process.env.CF_ACCOUNT_ID
  const CF_API_TOKEN = process.env.CF_API_TOKEN
  const MAIL_FROM = process.env.MAIL_FROM || 'noreply@kanlite.app'

  if (!CF_ACCOUNT_ID || !CF_API_TOKEN) {
    console.error('❌ 邮件发送失败: 未配置 CF_ACCOUNT_ID 或 CF_API_TOKEN')
    throw new Error('邮件服务未配置')
  }

  const html = `
    <div style="font-family:sans-serif;max-width:480px;margin:40px auto">
      <h2 style="color:#6239F6">KanLite 验证码</h2>
      <p>您的验证码是：</p>
      <div style="font-size:36px;font-weight:bold;letter-spacing:8px;
                  color:#6239F6;padding:20px;background:#f5f7fd;
                  border-radius:12px;text-align:center">${code}</div>
      <p style="color:#888;font-size:13px">验证码10分钟内有效，请勿泄露给他人。</p>
    </div>
  `
  const text = `您的 KanLite 验证码是：${code}，10分钟内有效。`

  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/email/sending/send`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${CF_API_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        to: email,
        from: { address: MAIL_FROM, name: 'KanLite' },
        subject: '【KanLite】您的验证码',
        html,
        text
      })
    }
  )

  const result = await response.json()
  if (!result.success) {
    console.error('邮件发送失败:', result.errors)
    throw new Error('邮件发送失败: ' + (result.errors[0]?.message || '未知错误'))
  }
  return result
}

/**
 * 常量时间字符串比较（防时序攻击）
 */
function safeCompare(a, b) {
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))
}

export { generateCode, sendVerificationEmail, safeCompare }
