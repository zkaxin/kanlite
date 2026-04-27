<template>
  <div class="auth-page">
    <div class="auth-card">
      <div class="auth-logo">
        <div class="logo-icon">K</div>
        <h1>KanLite</h1>
        <p class="auth-subtitle">创建您的账户</p>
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
            placeholder="至少6位"
            required
            minlength="6"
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

      <div class="auth-footer">
        已有账户？<router-link to="/login" class="auth-link">立即登录</router-link>
      </div>

      <div class="auth-footer" style="margin-top: 12px;">
        <router-link to="/" class="auth-link">← 返回首页</router-link>
      </div>
    </div>

    <!-- 历史数据继承弹窗 -->
    <div v-if="showLegacyModal" class="modal-overlay" @click.self="skipLegacy">
      <div class="legacy-modal">
        <h3>🎉 注册成功！</h3>
        <p>检测到系统存在历史项目数据。是否将这些数据归属到您的账户？</p>
        <div class="legacy-buttons">
          <button class="btn-primary" @click="claimLegacy" :disabled="claiming">
            {{ claiming ? '继承中...' : '继承数据' }}
          </button>
          <button class="btn-secondary" @click="skipLegacy">不继承</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import http from '../api/index.js'
import { authHttp } from '../api/index.js'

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
const showLegacyModal = ref(false)
const claiming = ref(false)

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

  if (password.value.length < 6) {
    errorMsg.value = '密码至少6位'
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
  codeDigits.value[index] = val.replace(/\D/g, '')
  // 自动跳到下一个
  if (codeDigits.value[index] && index < 5) {
    codeRefs.value[index + 1]?.focus()
  }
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
    await auth.verifyEmail(email.value, password.value, code.value)

    // 检查是否有 _legacy 数据可继承
    try {
      const { data } = await http.get('/projects')
      // 如果没有自己的项目，可能可以继承 _legacy 的
      if (!data.data || data.data.length === 0) {
        showLegacyModal.value = true
        return  // 不跳转，等用户选择
      }
    } catch {
      // 忽略，直接跳转
    }

    router.push('/kanban')
  } catch (err) {
    errorMsg.value = err.response?.data?.error || '验证失败'
  } finally {
    loading.value = false
  }
}

async function claimLegacy() {
  claiming.value = true
  try {
    await authHttp.post('/auth/claim-legacy')
  } catch {
    // 忽略错误
  }
  showLegacyModal.value = false
  claiming.value = false
  router.push('/kanban')
}

function skipLegacy() {
  showLegacyModal.value = false
  router.push('/kanban')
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
  text-align: center;
  margin-bottom: 32px;
}

.logo-img {
  width: 48px;
  height: 48px;
  margin-bottom: 8px;
}

.auth-logo h1 {
  font-size: 28px;
  font-weight: 700;
  background: linear-gradient(135deg, #6239F6, #297AF2);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  margin: 0;
}

.auth-subtitle {
  color: #888;
  font-size: 14px;
  margin-top: 4px;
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

/* 历史数据继承弹窗 */
.modal-overlay {
  position: fixed;
  top: 0; left: 0; right: 0; bottom: 0;
  background: rgba(0,0,0,0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.legacy-modal {
  background: #fff;
  border-radius: 16px;
  padding: 32px;
  max-width: 380px;
  width: 90%;
  text-align: center;
}

.legacy-modal h3 {
  font-size: 20px;
  margin: 0 0 12px;
}

.legacy-modal p {
  color: #666;
  font-size: 14px;
  margin: 0 0 24px;
  line-height: 1.5;
}

.legacy-buttons {
  display: flex;
  gap: 12px;
  justify-content: center;
}
</style>
