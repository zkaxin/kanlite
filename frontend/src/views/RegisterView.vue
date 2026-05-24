<template>
  <div class="auth-page">
    <div class="auth-card">
      <router-link to="/" class="auth-logo" title="返回首页">
        <img src="/kanlite-logo.png" alt="KanLite" class="logo-img" />
        <p class="auth-subtitle">创建您的账户</p>
      </router-link>

      <div class="auth-switch" aria-label="登录注册切换">
        <router-link to="/login" class="switch-option">登录</router-link>
        <router-link to="/register" class="switch-option active">注册</router-link>
      </div>

      <!-- Step 1: 输入邮箱和密码 -->
      <form v-if="step === 1" @submit.prevent="handleSendCode" class="auth-form">
        <div class="form-group">
          <label>📧 邮箱地址</label>
          <input
            v-model="email"
            type="email"
            placeholder="your@email.com"
            required
            autocomplete="email"
          />
        </div>

        <div class="form-group">
          <label>🔒 设置密码</label>
          <input
            v-model="password"
            type="password"
            placeholder="至少8位，含大小写字母+数字"
            required
            minlength="8"
            autocomplete="new-password"
          />
        </div>

        <div class="form-group">
          <label>🔒 确认密码</label>
          <input
            v-model="confirmPassword"
            type="password"
            placeholder="再次输入密码"
            required
            autocomplete="new-password"
          />
        </div>

        <div v-if="errorMsg" class="error-msg">{{ errorMsg }}</div>

        <button type="submit" class="btn-primary" :disabled="loading">
          {{ loading ? '发送中...' : '发送验证码' }}
        </button>
      </form>

      <!-- Step 2: 输入验证码 -->
      <form v-else @submit.prevent="handleVerify" class="auth-form">
        <p class="step-hint">验证码已发送至 <strong>{{ email }}</strong></p>

        <div class="code-inputs">
          <input
            v-for="i in 6"
            :key="i"
            :ref="el => codeRefs[i-1] = el"
            v-model="codeDigits[i-1]"
            type="text"
            maxlength="1"
            inputmode="numeric"
            pattern="[0-9]"
            class="code-input"
            @input="onCodeInput(i-1)"
            @paste="onCodePaste(i-1, $event)"
            @keydown.backspace="onCodeBackspace(i-1, $event)"
          />
        </div>

        <div v-if="errorMsg" class="error-msg">{{ errorMsg }}</div>

        <button type="submit" class="btn-primary" :disabled="loading || code.length < 6">
          {{ loading ? '验证中...' : '注册并登录' }}
        </button>

        <div class="resend-row">
          <button
            v-if="resendTimer <= 0"
            type="button"
            class="btn-text"
            @click="handleSendCode"
          >
            重新发送验证码
          </button>
          <span v-else class="timer-text">{{ resendTimer }}s 后可重发</span>
        </div>
      </form>


    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/index.js'
import OAuthButton from '../components/OAuthButton.vue'

const router = useRouter()
const auth = useAuthStore()

const step = ref(1)
const email = ref('')
const password = ref('')
const confirmPassword = ref('')
const codeDigits = ref(['', '', '', '', '', ''])
const codeRefs = ref([])
const errorMsg = ref('')
const loading = ref(false)
const resendTimer = ref(0)

const code = computed(() => codeDigits.value.join(''))

let timerInterval = null

function startTimer() {
  resendTimer.value = 60
  clearInterval(timerInterval)
  timerInterval = setInterval(() => {
    resendTimer.value--
    if (resendTimer.value <= 0) clearInterval(timerInterval)
  }, 1000)
}

async function handleSendCode() {
  errorMsg.value = ''

  if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(password.value)) {
    errorMsg.value = '密码至少8位，需包含大小写字母和数字'
    return
  }
  if (password.value !== confirmPassword.value) {
    errorMsg.value = '两次密码不一致'
    return
  }

  loading.value = true
  try {
    await auth.sendRegisterCode(email.value, password.value)
    step.value = 2
    startTimer()
    // 自动聚焦第一个验证码输入框
    setTimeout(() => codeRefs.value[0]?.focus(), 100)
  } catch (err) {
    errorMsg.value = err.response?.data?.error || '发送验证码失败'
  } finally {
    loading.value = false
  }
}

function onCodeInput(index) {
  const val = codeDigits.value[index]
  // 只允许数字
  const digits = val.replace(/\D/g, '')
  if (digits.length > 1) {
    fillCodeDigits(digits, index)
    return
  }

  codeDigits.value[index] = digits
  // 自动跳到下一个
  if (codeDigits.value[index] && index < 5) {
    codeRefs.value[index + 1]?.focus()
  }
}

function fillCodeDigits(text, startIndex = 0) {
  const digits = String(text).replace(/\D/g, '').slice(0, 6 - startIndex)
  if (!digits) return

  digits.split('').forEach((digit, offset) => {
    codeDigits.value[startIndex + offset] = digit
  })

  const nextIndex = Math.min(startIndex + digits.length, 5)
  codeRefs.value[nextIndex]?.focus()
}

function onCodePaste(index, event) {
  event.preventDefault()
  const text = event.clipboardData?.getData('text') || ''
  fillCodeDigits(text, index)
}

function onCodeBackspace(index, event) {
  if (!codeDigits.value[index] && index > 0) {
    codeRefs.value[index - 1]?.focus()
  }
}

async function handleVerify() {
  if (code.value.length < 6) return

  errorMsg.value = ''
  loading.value = true

  try {
    const result = await auth.verifyEmail(email.value, password.value, code.value)

    // 注册成功后派生 db_key（服务端返回 db_key_salt）
    if (result.db_key_salt) {
      const dbKey = await deriveDbKey(password.value, result.db_key_salt)
      auth.setDbKey(dbKey)
    }

    router.push('/kanban')
  } catch (err) {
    errorMsg.value = err.response?.data?.error || '验证失败'
  } finally {
    loading.value = false
  }
  }

/** hex 字符串 → Uint8Array（与服务端 Buffer.from(salt, 'hex') 对齐） */
function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16)
  }
  return bytes
}

/** 派生新旧两版 db_key（逗号分隔），向后兼容老用户数据库 */
async function deriveDbKey(password, salt) {
  const enc = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey(
    'raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']
  )
  // v1.0.2+ 新密钥（hex 解码 salt）
  const newBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: hexToBytes(salt), iterations: 10000, hash: 'SHA-256' },
    keyMaterial, 256
  )
  const newKey = Array.from(new Uint8Array(newBits)).map(b => b.toString(16).padStart(2, '0')).join('')
  // 旧密钥（UTF-8 编码 salt，向后兼容老用户）
  const oldBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 10000, hash: 'SHA-256' },
    keyMaterial, 256
  )
  const oldKey = Array.from(new Uint8Array(oldBits)).map(b => b.toString(16).padStart(2, '0')).join('')
  return `${newKey},${oldKey}`
}
</script>

<style scoped>
.auth-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #F5F7FD 0%, #E8ECF8 100%);
}

.auth-card {
  background: #fff;
  border-radius: 20px;
  padding: 48px 40px;
  width: 100%;
  max-width: 420px;
  box-shadow: 0 8px 32px rgba(98, 57, 246, 0.1);
}

.auth-logo {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  margin-bottom: 24px;
  text-decoration: none;
  color: inherit;
}

.logo-img {
  height: 48px;
  margin-bottom: 8px;
}

.brand-name {
  font-size: 28px;
  font-weight: 700;
  background: linear-gradient(135deg, #6239F6, #297AF2);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  line-height: 1.1;
}

.auth-subtitle {
  color: #888;
  font-size: 14px;
  margin-top: 4px;
}

.auth-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  margin-bottom: 24px;
  background: #f3f4f8;
  border-radius: 12px;
}

.switch-option {
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  color: #667085;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  transition: background 0.2s, color 0.2s, box-shadow 0.2s;
}

.switch-option.active {
  color: #6239F6;
  background: #fff;
  box-shadow: 0 2px 8px rgba(98, 57, 246, 0.12);
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-group label {
  font-size: 13px;
  color: #555;
  font-weight: 500;
}

.form-group input {
  padding: 12px 16px;
  border: 1.5px solid #e0e0e0;
  border-radius: 10px;
  font-size: 15px;
  outline: none;
  transition: border-color 0.2s;
}

.form-group input:focus {
  border-color: #6239F6;
  box-shadow: 0 0 0 3px rgba(98, 57, 246, 0.1);
}

.btn-primary {
  padding: 12px;
  border: none;
  border-radius: 10px;
  font-size: 16px;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #6239F6, #297AF2);
  cursor: pointer;
  transition: opacity 0.2s, transform 0.1s;
  margin-top: 8px;
}

.btn-primary:hover { opacity: 0.9; }
.btn-primary:active { transform: scale(0.98); }
.btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }

.btn-secondary {
  padding: 12px 24px;
  border: 1.5px solid #e0e0e0;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 500;
  color: #555;
  background: #fff;
  cursor: pointer;
}

.btn-secondary:hover { background: #f5f5f5; }

.btn-text {
  background: none;
  border: none;
  color: #6239F6;
  font-size: 13px;
  cursor: pointer;
  font-weight: 500;
}

.btn-text:hover { text-decoration: underline; }

.error-msg {
  color: #ef4444;
  font-size: 13px;
  text-align: center;
  padding: 8px;
  background: #fef2f2;
  border-radius: 8px;
}

.auth-footer {
  text-align: center;
  margin-top: 20px;
  font-size: 14px;
  color: #888;
}

.auth-link {
  color: #6239F6;
  text-decoration: none;
  font-weight: 500;
}

.auth-link:hover { text-decoration: underline; }

/* 验证码输入框 */
.step-hint {
  text-align: center;
  font-size: 14px;
  color: #666;
  margin: 0;
}

.step-hint strong { color: #6239F6; }

.code-inputs {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin: 8px 0;
}

.code-input {
  width: 44px;
  height: 52px;
  text-align: center;
  font-size: 24px;
  font-weight: 700;
  border: 2px solid #e0e0e0;
  border-radius: 10px;
  outline: none;
  transition: border-color 0.2s;
}

.code-input:focus {
  border-color: #6239F6;
  box-shadow: 0 0 0 3px rgba(98, 57, 246, 0.1);
}

.resend-row {
  text-align: center;
  margin-top: 8px;
}

.timer-text {
  font-size: 13px;
  color: #999;
}

.divider-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 20px;
}

.divider-line {
  flex: 1;
  height: 1px;
  background: #e0e0e0;
}

.divider-text {
  font-size: 12px;
  color: #aaa;
  white-space: nowrap;
}

</style>
