/**
 * 邮件发送模块
 * v0.13.0: 开发环境 console.log，生产环境走 Resend API
 */
import crypto from 'crypto'
import { Resend } from 'resend'

// Resend 客户端（懒初始化）
function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return null
  return new Resend(apiKey)
}

/**
 * 生成 N 位数字验证码
 * 使用 crypto.randomInt（加密安全随机数）
 */
export function generateCode(digits = 6) {
  let code = ''
  for (let i = 0; i < digits; i++) {
    code += crypto.randomInt(0, 10).toString()
  }
  return code
}

/**
 * 发送验证码邮件
 * - dev: console.log 打印验证码
 * - prod: 通过 Resend API 发送真实邮件
 *
 * @param {string} email - 收件人邮箱
 * @param {string} code - 6位数字验证码
 * @param {{ purpose?: string }} [options] - 可选配置
 * @returns {Promise<{ success: boolean }>}
 */
export async function sendVerificationEmail(email, code, options = {}) {
  // 开发环境：直接打印到控制台
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[DEV] 验证码发送到 ${email}: ${code}`)
    return { success: true }
  }

  // 生产环境：通过 Resend 发送
  const resend = getResendClient()
  if (!resend) {
    throw new Error('邮件服务未配置：请设置 RESEND_API_KEY 环境变量')
  }

  const MAIL_FROM = process.env.MAIL_FROM || 'KanLite <onboarding@resend.dev>'

  const html = `
    <div style="font-family:sans-serif;max-width:480px;margin:40px auto">
      <h2 style="color:#6239F6">KanLite 验证码</h2>
      <p>您的验证码是：</p>
      <div style="font-size:36px;font-weight:bold;letter-spacing:8px;
                  color:#6239F6;padding:20px;background:#f5f7fd;
                  border-radius:12px;text-align:center">${code}</div>
      <p style="color:#888;font-size:13px">验证码10分钟内有效，请勿泄露给他人。</p>
      <p style="color:#aaa;font-size:12px;margin-top:24px">
        如果这不是您的操作，请忽略此邮件。
      </p>
    </div>
  `
  const text = `您的 KanLite 验证码是：${code}，10分钟内有效。如果这不是您的操作，请忽略此邮件。`

  try {
    const { data, error } = await resend.emails.send({
      from: MAIL_FROM,
      to: [email],
      subject: options.purpose === 'reset' ? '【KanLite】重置密码验证码' : '【KanLite】您的验证码',
      html,
      text
    })

    if (error) {
      console.error('Resend 发送失败:', error)
      throw new Error('邮件发送失败: ' + (error.message || '未知错误'))
    }

    console.log(`✅ 邮件已发送至 ${email}, messageId: ${data?.id}`)
    return { success: true, id: data?.id }
  } catch (err) {
    // 包装非 Resend 错误
    if (!err.message.includes('邮件发送失败')) {
      console.error('Resend 调用异常:', err)
      throw new Error('邮件服务暂时不可用，请稍后重试')
    }
    throw err
  }
}

/**
 * 常量时间字符串比较（防时序攻击）
 */
export function safeCompare(a, b) {
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))
}
