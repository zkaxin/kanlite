<template>
  <div class="auth-page">
    <div class="auth-card">
      <div class="auth-logo">
        <img src="/kanlite-logo.png" alt="KanLite" class="logo-img" />
       <!-- <h1>KanLite</h1> -->
        <p class="auth-subtitle">轻量看板，高效协作</p>
      </div>

      <form @submit.prevent="handleLogin" class="auth-form">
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
        </div>

        <div v-if="errorMsg" class="error-msg">{{ errorMsg }}</div>

        <button type="submit" class="btn-primary" :disabled="loading">
          {{ loading ? '登录中...' : '登 录' }}
        </button>
      </form>

      <!-- 分割线 -->
      <div class="divider-row">
        <span class="divider-line"></span>
        <span class="divider-text">或</span>
        <span class="divider-line"></span>
      </div>

      <!-- Google OAuth 登录 -->
      <OAuthButton :disabled="loading" />

      <div class="auth-footer">
        还没有账户？<router-link to="/register" class="auth-link">立即注册</router-link>
      </div>

      <div class="auth-footer" style="margin-top: 12px;">
        <router-link to="/" class="auth-link">← 返回首页</router-link>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import OAuthButton from '../components/OAuthButton.vue'

const router = useRouter()
const auth = useAuthStore()

const email = ref('')
const password = ref('')
const errorMsg = ref('')
const loading = ref(false)

/** hex 字符串 → Uint8Array（与服务端 Buffer.from(salt, 'hex') 对齐） */
function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16)
  }
  return bytes
}

/** 使用 Web Crypto API 派生 db_key（与服务端 PBKDF2 对称） */
async function deriveDbKey(password, salt) {
  const enc = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey(
    'raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: hexToBytes(salt), iterations: 10000, hash: 'SHA-256' },
    keyMaterial, 256
  )
  return Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('')
}

async function handleLogin() {
  errorMsg.value = ''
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
</style>
