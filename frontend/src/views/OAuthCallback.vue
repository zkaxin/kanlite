<template>
  <div class="oauth-callback">
    <div class="callback-card">
      <div class="spinner"></div>
      <p>{{ statusMsg }}</p>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const statusMsg = ref('正在完成登录...')

onMounted(() => {
  try {
    const token = route.query.access_token
    const userStr = route.query.user

    if (token && userStr) {
      const callbackData = JSON.parse(decodeURIComponent(userStr))

      // 兼容新旧数据格式
      // 新格式: { access_token, user, db_key_server }
      // 旧格式: { id, email, display_name, ... }
      const isOldFormat = callbackData && !callbackData.access_token && callbackData.id
      const userData = isOldFormat ? callbackData : callbackData.user || callbackData
      const dbKeyServer = isOldFormat ? null : callbackData.db_key_server

      auth.setAuth(token, userData)

      // 存储 db_key_server（OAuth 用户需要用此密钥解密数据库）
      if (dbKeyServer) {
        auth.setDbKey(dbKeyServer)
      }

      statusMsg.value = '登录成功，正在跳转...'
      const redirect = route.query.redirect || '/kanban'
      router.push(redirect)
    } else {
      // 检查是否有错误
      if (route.query.error) {
        statusMsg.value = '登录失败: ' + decodeURIComponent(route.query.error)
        setTimeout(() => router.push('/login'), 2000)
      } else {
        // 没有 token，跳转登录页
        router.push('/login')
      }
    }
  } catch (err) {
    console.error('OAuth callback error:', err)
    statusMsg.value = '登录处理失败'
    setTimeout(() => router.push('/login'), 1500)
  }
})
</script>

<style scoped>
.oauth-callback {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #F5F7FD 0%, #E8ECF8 100%);
}

.callback-card {
  text-align: center;
  padding: 48px;
  background: #fff;
  border-radius: 20px;
  box-shadow: 0 8px 32px rgba(98, 57, 246, 0.1);
}

.callback-card p {
  margin-top: 16px;
  color: #666;
  font-size: 14px;
}

.spinner {
  width: 40px;
  height: 40px;
  border: 3px solid #e0e0e0;
  border-top-color: #6239F6;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
  margin: 0 auto;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
