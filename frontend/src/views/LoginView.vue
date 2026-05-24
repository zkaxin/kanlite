<template>
  <div class="auth-page">
    <div class="auth-card">
      <router-link to="/" class="auth-logo" title="返回首页">
        <img src="/kanlite-logo.png" alt="KanLite" class="logo-img" />
        <p class="auth-subtitle">轻量看板，高效协作</p>
      </router-link>

      <div v-if="mode === 'login'" class="auth-switch" aria-label="登录注册切换">
        <router-link to="/login" class="switch-option active">登录</router-link>
        <router-link to="/register" class="switch-option">注册</router-link>
      </div>

      <form v-if="mode === 'login'" @submit.prevent="handleLogin" class="auth-form">
        <div class="form-group">
          <label>📧 邮箱</label>
          <input
            v-model="email"
            type="email"
            placeholder="your@email.com"
            required
            autocomplete="email"
          />
        </div>

        <div class="form-group">
          <label>🔒 密码</label>
          <input
            v-model="password"
            type="password"
            placeholder="请输入密码"
            required
            autocomplete="current-password"
          />
          <button type="button" class="forgot-link" @click="switchToForgot">
            忘记密码？
          </button>
        </div>

        <div v-if="errorMsg" class="error-msg">{{ errorMsg }}</div>

        <button type="submit" class="btn-primary" :disabled="loading">
          {{ loading ? '登录中...' : '登 录' }}
        </button>
      </form>

      <form v-else @submit.prevent="handleResetPassword" class="auth-form">
        <div class="forgot-header">
          <h2>忘了密码？请重置！</h2>
          <button type="button" class="back-login-btn" @click="switchToLogin">返回登录</button>
        </div>

        <div class="form-group">
          <label>📧 邮箱</label>
          <div class="code-send-row">
            <input
              v-model="forgot.email"
              type="email"
              placeholder="请输入注册邮箱"
              required
              autocomplete="email"
            />
            <button
              type="button"
              class="btn-send-code"
              :disabled="forgotCodeSending || forgotCooldown > 0"
              @click="sendForgotCode"
            >
              {{ forgotCodeSending ? '发送中...' : (forgotCooldown > 0 ? `${forgotCooldown}s` : '发送验证码') }}
            </button>
          </div>
        </div>

        <div class="form-group">
          <label>🔢 验证码</label>
          <input
            v-model="forgot.code"
            type="text"
            inputmode="numeric"
            maxlength="6"
            placeholder="请输入 6 位验证码"
            required
            autocomplete="one-time-code"
          />
        </div>

        <div class="form-group">
          <label>🔒 新密码</label>
          <input
            v-model="forgot.newPassword"
            type="password"
            placeholder="请输入新密码"
            required
            autocomplete="new-password"
          />
          <p class="form-hint">至少 8 位，需同时包含大写字母、小写字母和数字</p>
        </div>

        <div class="form-group">
          <label>🔒 确认密码</label>
          <input
            v-model="forgot.confirmPassword"
            type="password"
            placeholder="请再次输入新密码"
            required
            autocomplete="new-password"
          />
        </div>

        <div v-if="errorMsg" class="error-msg">{{ errorMsg }}</div>
        <div v-if="successMsg" class="success-msg">{{ successMsg }}</div>

        <button type="submit" class="btn-primary" :disabled="loading">
          {{ loading ? '重置中...' : '重置密码' }}
        </button>
      </form>

      <!-- 分割线 -->
      <div v-if="mode === 'login'" class="divider-row">
        <span class="divider-line"></span>
        <span class="divider-text">或</span>
        <span class="divider-line"></span>
      </div>

      <!-- Google OAuth 登录 -->
      <OAuthButton v-if="mode === 'login'" :disabled="loading" />
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import OAuthButton from '../components/OAuthButton.vue'

const router = useRouter()
const auth = useAuthStore()

const email = ref('')
const password = ref('')
const errorMsg = ref('')
const successMsg = ref('')
const loading = ref(false)
const mode = ref('login')
const forgotCodeSending = ref(false)
const forgotCooldown = ref(0)
let forgotCooldownTimer = null

const forgot = ref({
  email: '',
  code: '',
  newPassword: '',
  confirmPassword: ''
})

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
  // v1.0.2+ 新密钥（hex 解码 salt，与服务端 Buffer.from(salt,'hex') 一致）
  const newBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: hexToBytes(salt), iterations: 10000, hash: 'SHA-256' },
    keyMaterial, 256
  )
  const newKey = Array.from(new Uint8Array(newBits)).map(b => b.toString(16).padStart(2, '0')).join('')
  // 旧密钥（UTF-8 编码 salt，向后兼容 v1.0.1 之前的老用户）
  const oldBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 10000, hash: 'SHA-256' },
    keyMaterial, 256
  )
  const oldKey = Array.from(new Uint8Array(oldBits)).map(b => b.toString(16).padStart(2, '0')).join('')
  return `${newKey},${oldKey}`
}

async function handleLogin() {
  errorMsg.value = ''
  successMsg.value = ''
  loading.value = true

  try {
    // 先调登录，获取 db_key_salt
    const loginEmail = email.value.trim().toLowerCase()
    const result = await auth.login(loginEmail, password.value)

    // 如果返回了 db_key_salt（email 用户），派生 db_key 存入 store
    if (result.db_key_salt) {
      const dbKey = await deriveDbKey(password.value, result.db_key_salt)
      auth.setDbKey(dbKey)
    } else if (result.db_key_server) {
      // OAuth 用户（不应从登录页进来，兜底处理）
      auth.setDbKey(result.db_key_server)
    }

    await router.push('/kanban')
  } catch (err) {
    const msg = err.response?.data?.error || err.response?.data?.message || err.message || '登录失败'
    errorMsg.value = msg
  } finally {
    loading.value = false
  }
}

function switchToForgot() {
  errorMsg.value = ''
  successMsg.value = ''
  forgot.value.email = email.value.trim().toLowerCase()
  mode.value = 'forgot'
}

function switchToLogin() {
  errorMsg.value = ''
  successMsg.value = ''
  mode.value = 'login'
}

function startForgotCooldown() {
  forgotCooldown.value = 60
  if (forgotCooldownTimer) clearInterval(forgotCooldownTimer)
  forgotCooldownTimer = setInterval(() => {
    forgotCooldown.value -= 1
    if (forgotCooldown.value <= 0) {
      clearInterval(forgotCooldownTimer)
      forgotCooldownTimer = null
    }
  }, 1000)
}

async function sendForgotCode() {
  errorMsg.value = ''
  successMsg.value = ''
  const targetEmail = forgot.value.email.trim().toLowerCase()
  if (!targetEmail) {
    errorMsg.value = '请先输入注册邮箱'
    return
  }

  forgotCodeSending.value = true
  try {
    await auth.sendForgotPasswordCode(targetEmail)
    forgot.value.email = targetEmail
    successMsg.value = '验证码已发送，请查看邮箱'
    startForgotCooldown()
  } catch (err) {
    errorMsg.value = err.response?.data?.error || err.response?.data?.message || err.message || '验证码发送失败'
  } finally {
    forgotCodeSending.value = false
  }
}

async function handleResetPassword() {
  errorMsg.value = ''
  successMsg.value = ''

  const targetEmail = forgot.value.email.trim().toLowerCase()
  if (!targetEmail) {
    errorMsg.value = '请输入注册邮箱'
    return
  }
  if (!/^\d{6}$/.test(forgot.value.code)) {
    errorMsg.value = '验证码为 6 位数字'
    return
  }
  if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(forgot.value.newPassword)) {
    errorMsg.value = '新密码至少8位，需包含大小写字母和数字'
    return
  }
  if (forgot.value.newPassword !== forgot.value.confirmPassword) {
    errorMsg.value = '两次输入的新密码不一致'
    return
  }

  loading.value = true
  try {
    await auth.resetPassword(targetEmail, forgot.value.code, forgot.value.newPassword)
    successMsg.value = '密码已重置，请使用新密码登录'
    email.value = targetEmail
    password.value = ''
    forgot.value.code = ''
    forgot.value.newPassword = ''
    forgot.value.confirmPassword = ''
    setTimeout(() => {
      switchToLogin()
    }, 800)
  } catch (err) {
    errorMsg.value = err.response?.data?.error || err.response?.data?.message || err.message || '密码重置失败'
  } finally {
    loading.value = false
  }
}

onBeforeUnmount(() => {
  if (forgotCooldownTimer) clearInterval(forgotCooldownTimer)
})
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

.forgot-link {
  align-self: flex-end;
  padding: 0;
  border: none;
  background: transparent;
  color: #6239F6;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.forgot-link:hover {
  text-decoration: underline;
}

.forgot-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.forgot-header h2 {
  margin: 0;
  font-size: 18px;
  color: #1f2937;
}

.back-login-btn {
  padding: 0;
  border: none;
  background: transparent;
  color: #6239F6;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.code-send-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
}

.btn-send-code {
  padding: 0 12px;
  border: 1.5px solid #6239F6;
  border-radius: 10px;
  background: #fff;
  color: #6239F6;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.btn-send-code:hover:not(:disabled) {
  background: rgba(98, 57, 246, 0.06);
}

.btn-send-code:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.form-hint {
  margin: -2px 0 0;
  color: #8a8f9d;
  font-size: 12px;
  line-height: 1.4;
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

.btn-primary:hover {
  opacity: 0.9;
}

.btn-primary:active {
  transform: scale(0.98);
}

.btn-primary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.error-msg {
  color: #ef4444;
  font-size: 13px;
  text-align: center;
  padding: 8px;
  background: #fef2f2;
  border-radius: 8px;
}

.success-msg {
  color: #059669;
  font-size: 13px;
  text-align: center;
  padding: 8px;
  background: #ecfdf5;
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

.auth-link:hover {
  text-decoration: underline;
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

@media (max-width: 460px) {
  .auth-card {
    margin: 16px;
    padding: 36px 24px;
  }

  .code-send-row {
    grid-template-columns: 1fr;
  }

  .btn-send-code {
    height: 42px;
  }
}
</style>
