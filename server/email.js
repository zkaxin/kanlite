/**
 * 邮件发送模块
 * 开发环境 console.log，生产环境优先走 Brevo SMTP
 */
import 'dotenv/config'
import crypto from 'crypto'
import nodemailer from 'nodemailer'

function getBrevoApiKey() {
  return process.env.BREVO_API_KEY || process.env.BREVOAPIKEY || process.env.brevoapikey || ''
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST || process.env.BREVO_SMTP_HOST || ''
  const port = Number(process.env.SMTP_PORT || process.env.BREVO_SMTP_PORT || 587)
  const user = process.env.SMTP_USER || process.env.BREVO_SMTP_USER || ''
  const pass = process.env.SMTP_PASS || process.env.BREVO_SMTP_KEY || process.env.BREVO_SMTP_PASS || ''
  if (!host || !user || !pass) return null
  return { host, port, user, pass }
}

function parseMailFrom(value = '') {
  const match = value.match(/^(.*?)\s*<([^>]+)>$/)
  if (match) {
    return {
      name: match[1].trim() || 'KanLite',
      email: match[2].trim()
    }
  }
  return {
    name: 'KanLite',
    email: value.trim()
  }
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
 * - prod: 通过 Brevo SMTP 发送真实邮件；未配置 SMTP 时可回退到 Brevo API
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

  const MAIL_FROM = process.env.MAIL_FROM || 'KanLite <noreply@kanlite.xyz>'
  const sender = parseMailFrom(MAIL_FROM)
  if (!sender.email) {
    throw new Error('邮件服务未配置：请设置 MAIL_FROM 发件邮箱')
  }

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
  const subject = options.purpose === 'reset' ? '【KanLite】重置密码验证码' : '【KanLite】您的验证码'

  const smtpConfig = getSmtpConfig()
  if (smtpConfig) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpConfig.host,
        port: smtpConfig.port,
        secure: smtpConfig.port === 465,
        auth: {
          user: smtpConfig.user,
          pass: smtpConfig.pass
        }
      })

      const info = await transporter.sendMail({
        from: `"${sender.name}" <${sender.email}>`,
        to: email,
        subject,
        html,
        text
      })

      console.log(`✅ 邮件已通过 SMTP 发送至 ${email}, messageId: ${info.messageId || '-'}`)
      return { success: true, id: info.messageId }
    } catch (err) {
      console.error('Brevo SMTP 发送失败:', err)
      throw new Error('邮件服务暂时不可用，请稍后重试')
    }
  }

  // 兼容备用：未配置 SMTP 时通过 Brevo API 发送
  const brevoApiKey = getBrevoApiKey()
  if (!brevoApiKey) {
    throw new Error('邮件服务未配置：请设置 SMTP_HOST/SMTP_USER/SMTP_PASS 或 BREVO_API_KEY')
  }
  if (brevoApiKey.startsWith('xsmtpsib')) {
    throw new Error('邮件服务配置错误：当前是 Brevo SMTP key，请配置 SMTP_HOST/SMTP_USER/SMTP_PASS')
  }

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': brevoApiKey,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        sender,
        to: [{ email }],
        subject,
        htmlContent: html,
        textContent: text
      })
    })

    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      const message = data.message || data.error || `HTTP ${response.status}`
      console.error('Brevo 发送失败:', data)
      throw new Error('邮件发送失败: ' + message)
    }

    console.log(`✅ 邮件已发送至 ${email}, messageId: ${data?.messageId || data?.id || '-'}`)
    return { success: true, id: data?.messageId || data?.id }
  } catch (err) {
    if (!err.message.includes('邮件发送失败')) {
      console.error('Brevo 调用异常:', err)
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
