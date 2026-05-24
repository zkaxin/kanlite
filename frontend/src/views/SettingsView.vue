<template>
  <div class="settings-page">
    <!-- 顶部导航 -->
    <div class="settings-header">
      <button class="back-btn" @click="goBack">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
        返回看板
      </button>
      <h1 class="settings-title">个人设置</h1>
    </div>

    <div class="settings-body" v-if="loaded">
      <!-- 标签页切换 -->
      <div class="tabs-bar">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          :class="['tab-btn', { active: activeTab === tab.key }]"
          @click="activeTab = tab.key"
        >
          <svg v-if="tab.icon === 'profile'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
          <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
          {{ tab.label }}
        </button>
      </div>

      <!-- 标签页：个人资料 -->
      <div v-show="activeTab === 'profile'" class="tab-panel">
        <div class="settings-card">
          <!-- 头像 + 昵称区域 -->
          <div class="profile-top">
            <!-- 头像（可点击弹出选择器） -->
            <div class="avatar-editable" @click="showAvatarPicker = true">
              <div class="avatar-preview-large" :style="avatarStyle">
                <img v-if="previewAvatarUrl || user.avatar_url" :src="previewAvatarUrl || user.avatar_url" :alt="displayNickname" class="avatar-img" @error="handleAvatarError" />
                <span v-else class="avatar-letter">{{ avatarLetter }}</span>
              </div>
              <div class="avatar-edit-badge">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
              </div>
            </div>

            <!-- 昵称（可点击编辑） -->
            <div class="name-edit-area">
              <div v-if="!editingName" class="name-display" @click="startEditName">
                <span class="name-text">{{ displayNickname }}</span>
                <svg class="name-edit-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </div>
              <div v-else class="name-edit-row">
                <input
                  ref="nameInputRef"
                  v-model="form.display_name"
                  type="text"
                  placeholder="输入昵称"
                  maxlength="20"
                  class="name-input"
                  @keyup.enter="saveNameInline"
                  @keyup.escape="cancelEditName"
                  @blur="saveNameInline"
                />
                <span class="input-count">{{ (form.display_name || '').length }}/20</span>
              </div>
              <div class="name-hint">{{ user.email }}</div>
            </div>
          </div>

          <!-- 头像地址 -->
          <div class="form-row" style="margin-top: 24px;">
            <label>头像地址</label>
            <input
              v-model="form.avatar_url"
              type="url"
              placeholder="https://example.com/avatar.jpg（留空使用默认头像）"
              class="form-input"
            />
            <p class="form-hint">点击头像可选择随机头像，或直接输入公开图片链接</p>
          </div>

          <!-- 注册时间 -->
          <div class="info-row">
            <label>注册时间</label>
            <div class="info-value">{{ formatDate(user.created_at) }}</div>
          </div>

          <div v-if="profileMsg" :class="['form-msg', profileSuccess ? 'form-msg-success' : 'form-msg-error']">
            {{ profileMsg }}
          </div>

          <button
            class="btn-primary"
            :disabled="profileLoading || !profileChanged"
            @click="saveProfile"
          >
            {{ profileLoading ? '保存中...' : '保存修改' }}
          </button>
        </div>
      </div>

      <!-- 标签页：修改密码（仅邮箱注册用户显示） -->
      <div v-if="user.provider !== 'google'" v-show="activeTab === 'password'" class="tab-panel">
        <div class="settings-card">
          <div class="password-form">
            <!-- 邮箱提示 + 发送验证码 -->
            <div class="code-send-row">
              <div class="code-email-hint">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                <span>验证码将发送至 <strong>{{ user.email }}</strong></span>
              </div>
              <button
                class="btn-send-code"
                :disabled="codeCooldown > 0 || codeSending"
                @click="sendCode"
              >
                {{ codeSending ? '发送中...' : (codeCooldown > 0 ? `${codeCooldown}s 后重发` : '发送验证码') }}
              </button>
            </div>

            <div class="form-row">
              <label>邮箱验证码</label>
              <input
                v-model="pwd.code"
                type="text"
                inputmode="numeric"
                maxlength="6"
                placeholder="请输入 6 位验证码"
                class="form-input code-input"
                autocomplete="one-time-code"
              />
            </div>

            <div class="form-row">
              <label>新密码</label>
              <input
                v-model="pwd.new_password"
                type="password"
                placeholder="请输入新密码"
                class="form-input"
                autocomplete="new-password"
              />
              <p class="form-hint">至少 8 位，需同时包含大写字母、小写字母和数字</p>
            </div>

            <div class="form-row">
              <label>确认新密码</label>
              <input
                v-model="pwd.confirm_password"
                type="password"
                placeholder="请再次输入新密码"
                class="form-input"
                autocomplete="new-password"
              />
              <p v-if="passwordMismatch" class="form-error-hint">再次输入的密码不一致</p>
            </div>

            <button
              class="btn-primary"
              :disabled="pwdLoading || !pwdValid"
              @click="changePassword"
            >
              {{ pwdLoading ? '修改中...' : '修改密码' }}
            </button>
          </div>
        </div>
      </div>

      <!-- 头像选择弹窗 -->
      <Teleport to="body">
        <div v-if="showAvatarPicker" class="avatar-picker-overlay" @click.self="showAvatarPicker = false">
          <div class="avatar-picker-modal">
            <div class="picker-modal-header">
              <span class="picker-modal-title">选择头像</span>
              <button class="picker-modal-close" @click="showAvatarPicker = false">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>

            <!-- 当前头像预览 -->
            <div class="picker-current">
              <div class="picker-current-avatar" :style="previewAvatarStyle">
                <img v-if="previewAvatarUrl || user.avatar_url" :src="previewAvatarUrl || user.avatar_url" class="avatar-img" @error="handleAvatarError" />
                <span v-else class="avatar-letter">{{ avatarLetter }}</span>
              </div>
            </div>

            <div class="picker-header">
              <span class="picker-label">随机头像</span>
              <button class="refresh-btn" @click="refreshAvatars">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>
                换一批
              </button>
            </div>

            <div class="picker-grid">
              <button
                v-for="av in avatarOptions"
                :key="av.seed"
                :class="['avatar-option', { selected: (previewAvatarUrl || user.avatar_url) === av.url }]"
                @click="selectAvatar(av.url)"
                :title="av.style"
              >
                <img :src="av.url" :alt="av.style" class="avatar-option-img" />
                <div v-if="(previewAvatarUrl || user.avatar_url) === av.url" class="avatar-option-check">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                </div>
              </button>
            </div>

            <button class="picker-confirm-btn" @click="confirmAvatar">
              确认选择
            </button>
          </div>
        </div>
      </Teleport>
    </div>

    <!-- 全局 Toast -->
    <Toast ref="toast" />
  </div>
</template>

<script setup>
import { ref, computed, reactive, onMounted, nextTick, watch, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import { userApi } from '../api/index.js'
import Toast from '../components/Toast.vue'

const router = useRouter()
const auth = useAuthStore()
const toast = ref(null)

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

const loaded = ref(false)
const user = ref({})
const profileLoading = ref(false)
const profileMsg = ref('')
const profileSuccess = ref(false)
const pwdLoading = ref(false)
const codeSending = ref(false)
const codeCooldown = ref(0)
let codeTimer = null
const activeTab = ref('profile')
const previewAvatarUrl = ref('')
const showAvatarPicker = ref(false)
const editingName = ref(false)
const nameInputRef = ref(null)

// DiceBear 头像风格（精选 18 个，全部支持 9.x API）
const DICEBEAR_STYLES = [
  'adventurer', 'avataaars', 'bottts', 'fun-emoji', 'icons',
  'lorelei', 'micah', 'miniavs', 'notionists', 'open-peeps',
  'personas', 'pixel-art', 'thumbs', 'big-ears', 'big-smile',
  'shapes', 'pixel-art-neutral', 'bottts-neutral'
]

const tabs = computed(() => {
  const list = [{ key: 'profile', label: '个人资料', icon: 'profile' }]
  if (user.value.provider !== 'google') {
    list.push({ key: 'password', label: '修改密码', icon: 'lock' })
  }
  return list
})

const form = reactive({
  display_name: '',
  avatar_url: ''
})

const pwd = reactive({
  code: '',
  new_password: '',
  confirm_password: ''
})

// 昵称展示：优先用 DB 的非纯数字 display_name，否则用 auth store 的随机昵称
const displayNickname = computed(() => {
  const db = user.value.display_name || ''
  if (db && !db.match(/^\d+$/)) return db
  return auth.displayName
})

const avatarOptions = ref([])

function generateSeed() {
  return Math.random().toString(36).substring(2, 10)
}

function refreshAvatars() {
  const seed = generateSeed()
  // 随机选 12 个风格，每个风格不同 seed
  const shuffled = [...DICEBEAR_STYLES].sort(() => Math.random() - 0.5).slice(0, 12)
  avatarOptions.value = shuffled.map((style, i) => ({
    style,
    seed: `${seed}-${i}`,
    url: `https://api.dicebear.com/9.x/${style}/svg?seed=${seed}-${i}&radius=50&backgroundColor=transparent`
  }))
}

function selectAvatar(url) {
  previewAvatarUrl.value = url
  form.avatar_url = url
}

function confirmAvatar() {
  showAvatarPicker.value = false
}

// 监听弹窗打开时刷新头像
watch(showAvatarPicker, (val) => {
  if (val) refreshAvatars()
})

const profileChanged = computed(() => {
  // 昵称：对比 DB 原始值（纯数字时不比较，因为展示用的是随机昵称）
  const dbName = user.value.display_name || ''
  const nameChanged = dbName.match(/^\d+$/)
    ? form.display_name !== dbName  // 纯数字时只要编辑了就算变更
    : form.display_name !== dbName
  return nameChanged ||
         form.avatar_url !== (user.value.avatar_url || '')
})

const pwdValid = computed(() => {
  return pwd.code && pwd.code.length === 6 && /^\d+$/.test(pwd.code) &&
         pwd.new_password && /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(pwd.new_password) &&
         pwd.confirm_password && pwd.new_password === pwd.confirm_password
})

const passwordMismatch = computed(() => {
  return !!pwd.confirm_password && pwd.new_password !== pwd.confirm_password
})

const avatarLetter = computed(() => {
  const name = displayNickname.value
  if (name) return name.charAt(0).toUpperCase()
  return '?'
})

const avatarStyle = computed(() => {
  const colors = auth.avatarColors
  const hasUrl = previewAvatarUrl.value || user.value.avatar_url
  return {
    background: hasUrl
      ? 'none'
      : `linear-gradient(135deg, ${colors[0]}, ${colors[1]})`
  }
})

const previewAvatarStyle = computed(() => {
  const colors = auth.avatarColors
  const hasUrl = previewAvatarUrl.value || user.value.avatar_url
  return {
    background: hasUrl
      ? 'none'
      : `linear-gradient(135deg, ${colors[0]}, ${colors[1]})`
  }
})

function formatDate(iso) {
  if (!iso) return '-'
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function handleAvatarError(e) {
  e.target.style.display = 'none'
}

function goBack() {
  router.push('/kanban')
}

// --- 昵称行内编辑 ---
function startEditName() {
  // 编辑时用 displayNickname 作为初始值（纯数字 DB 值则用随机昵称）
  const db = user.value.display_name || ''
  form.display_name = db.match(/^\d+$/) ? displayNickname.value : db
  editingName.value = true
  nextTick(() => {
    if (nameInputRef.value) {
      nameInputRef.value.focus()
      nameInputRef.value.select()
    }
  })
}

function cancelEditName() {
  const db = user.value.display_name || ''
  form.display_name = db.match(/^\d+$/) ? displayNickname.value : db
  editingName.value = false
}

async function saveNameInline() {
  const trimmed = (form.display_name || '').trim()
  if (!trimmed || trimmed === (user.value.display_name || '')) {
    // 没改动，恢复
    cancelEditName()
    return
  }
  editingName.value = false
  // 自动触发保存
  profileMsg.value = ''
  profileLoading.value = true
  profileSuccess.value = false
  try {
    const updates = { display_name: trimmed }
    if (form.avatar_url !== (user.value.avatar_url || '')) {
      updates.avatar_url = form.avatar_url.trim()
    }
    const { data } = await userApi.updateProfile(updates)
    const updatedUser = data.data
    user.value = updatedUser
    form.display_name = updatedUser.display_name || ''
    form.avatar_url = updatedUser.avatar_url || ''
    previewAvatarUrl.value = ''
    auth.updateUser({
      display_name: updatedUser.display_name,
      avatar_url: updatedUser.avatar_url
    })
    profileMsg.value = '资料修改成功'
    profileSuccess.value = true
  } catch (err) {
    const msg = err.response?.data?.message || err.message || '修改失败'
    profileMsg.value = msg
    profileSuccess.value = false
  } finally {
    profileLoading.value = false
  }
}

async function loadProfile() {
  try {
    const { data } = await userApi.getProfile()
    user.value = data.data || {}
    form.display_name = user.value.display_name || ''
    form.avatar_url = user.value.avatar_url || ''
    loaded.value = true
  } catch {
    router.push('/login')
  }
}

async function saveProfile() {
  profileMsg.value = ''
  profileLoading.value = true
  profileSuccess.value = false

  try {
    const updates = {}
    const dbName = user.value.display_name || ''
    // 纯数字 display_name 视为未设置，提交任何非空值都算修改
    if (form.display_name !== dbName) {
      updates.display_name = form.display_name.trim()
    }
    if (form.avatar_url !== (user.value.avatar_url || '')) {
      updates.avatar_url = form.avatar_url.trim()
    }

    if (Object.keys(updates).length === 0) {
      profileLoading.value = false
      return
    }

    const { data } = await userApi.updateProfile(updates)
    const updatedUser = data.data

    user.value = updatedUser
    form.display_name = updatedUser.display_name || ''
    form.avatar_url = updatedUser.avatar_url || ''
    previewAvatarUrl.value = ''

    auth.updateUser({
      display_name: updatedUser.display_name,
      avatar_url: updatedUser.avatar_url
    })

    profileMsg.value = '资料修改成功'
    profileSuccess.value = true
  } catch (err) {
    const msg = err.response?.data?.message || err.message || '修改失败'
    profileMsg.value = msg
    profileSuccess.value = false
  } finally {
    profileLoading.value = false
  }
}

async function sendCode() {
  codeSending.value = true
  try {
    await userApi.sendResetCode()
    toast.value?.show('验证码已发送，请查收邮箱', 'success')
    // 60 秒倒计时
    codeCooldown.value = 60
    codeTimer = setInterval(() => {
      codeCooldown.value--
      if (codeCooldown.value <= 0) {
        clearInterval(codeTimer)
        codeTimer = null
      }
    }, 1000)
  } catch (err) {
    const msg = err.response?.data?.message || err.message || '发送失败'
    toast.value?.show(msg, 'error')
  } finally {
    codeSending.value = false
  }
}

async function changePassword() {
  pwdLoading.value = true

  if (pwd.new_password !== pwd.confirm_password) {
    toast.value?.show('两次输入的新密码不一致', 'error')
    pwdLoading.value = false
    return
  }

  if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(pwd.new_password)) {
    toast.value?.show('新密码至少8位，需包含大小写字母和数字', 'error')
    pwdLoading.value = false
    return
  }

  try {
    await userApi.changePassword({
      code: pwd.code,
      new_password: pwd.new_password
    })
    toast.value?.show('密码修改成功，请使用新密码重新登录', 'success')
    auth.clearAuth()
    setTimeout(() => {
      router.push('/login')
    }, 900)
  } catch (err) {
    const msg = err.response?.data?.message || err.message || '修改失败'
    toast.value?.show(msg, 'error')
  } finally {
    pwdLoading.value = false
  }
}

onUnmounted(() => {
  if (codeTimer) clearInterval(codeTimer)
})

onMounted(() => {
  loadProfile()
})
</script>

<style scoped>
.settings-page {
  min-height: 100vh;
  background: linear-gradient(135deg, #F5F7FD 0%, #E8ECF8 100%);
}

/* 顶部导航 */
.settings-header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px 32px;
  background: var(--bg-card);
  border-bottom: 1px solid var(--border-color);
  box-shadow: 0 1px 4px rgba(0,0,0,0.04);
}

.back-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border: 1.5px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-card);
  color: var(--text-muted);
  font-size: 14px;
  cursor: pointer;
  transition: var(--transition);
  box-shadow: 0 2px 8px rgba(0,0,0,0.06);
}

.back-btn:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
  border-color: rgba(98, 57, 246, 0.25);
}

.settings-title {
  font-size: 20px;
  font-weight: 700;
  background: var(--accent-gradient);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  margin: 0;
}

/* 内容区域 */
.settings-body {
  max-width: 600px;
  margin: 0 auto;
  padding: 32px 20px;
}

/* 标签页栏 */
.tabs-bar {
  display: flex;
  gap: 4px;
  background: var(--bg-card);
  border-radius: 12px;
  padding: 4px;
  margin-bottom: 24px;
  box-shadow: 0 2px 12px rgba(98, 57, 246, 0.06);
}

.tab-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 20px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: var(--text-muted);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.25s ease;
}

.tab-btn:hover {
  color: var(--text-secondary);
  background: var(--bg-hover);
}

.tab-btn.active {
  color: #fff;
  background: var(--accent-gradient);
  box-shadow: 0 2px 8px rgba(98, 57, 246, 0.3);
}

/* 标签面板 */
.tab-panel {
  animation: fadeIn 0.25s ease;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}

/* 卡片 */
.settings-card {
  background: var(--bg-card);
  border-radius: 16px;
  padding: 32px;
  box-shadow: 0 4px 20px rgba(98, 57, 246, 0.08);
}

/* 头像 + 昵称顶部区域 */
.profile-top {
  display: flex;
  align-items: center;
  gap: 24px;
}

/* 可编辑头像 */
.avatar-editable {
  position: relative;
  cursor: pointer;
  flex-shrink: 0;
  transition: transform 0.2s;
}

.avatar-editable:hover {
  transform: scale(1.05);
}

.avatar-editable:hover .avatar-edit-badge {
  opacity: 1;
}

.avatar-preview-large {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  box-shadow: 0 4px 12px rgba(98, 57, 246, 0.2);
}

.avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-letter {
  color: #fff;
  font-size: 34px;
  font-weight: 700;
}

.avatar-edit-badge {
  position: absolute;
  bottom: 0;
  right: 0;
  width: 24px;
  height: 24px;
  background: var(--accent-gradient);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid #fff;
  opacity: 0;
  transition: opacity 0.2s;
}

/* 昵称编辑区域 */
.name-edit-area {
  flex: 1;
  min-width: 0;
}

.name-display {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  padding: 6px 10px;
  border-radius: 8px;
  transition: background 0.2s;
}

.name-display:hover {
  background: var(--bg-hover);
}

.name-text {
  font-size: 20px;
  font-weight: 700;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.name-edit-icon {
  flex-shrink: 0;
  color: var(--text-muted);
  transition: color 0.2s;
}

.name-display:hover .name-edit-icon {
  color: #6239F6;
}

.name-hint {
  font-size: 13px;
  color: var(--text-muted);
  margin-top: 4px;
  padding-left: 10px;
}

.name-edit-row {
  position: relative;
}

.name-input {
  width: 100%;
  padding: 8px 50px 8px 10px;
  border: 1.5px solid #6239F6;
  border-radius: 10px;
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
  outline: none;
  box-shadow: 0 0 0 3px rgba(98, 57, 246, 0.15);
  box-sizing: border-box;
}

.input-count {
  position: absolute;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 12px;
  color: var(--text-muted);
}

/* 表单 */
.form-row {
  margin-bottom: 20px;
}

.form-row label {
  display: block;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-secondary);
  margin-bottom: 6px;
}

.form-input {
  width: 100%;
  padding: 10px 14px;
  border: 1.5px solid var(--border-color);
  border-radius: 10px;
  font-size: 14px;
  outline: none;
  transition: border-color 0.2s;
  box-sizing: border-box;
}

.form-input:focus {
  border-color: #6239F6;
  box-shadow: 0 0 0 3px rgba(98, 57, 246, 0.1);
}

.form-hint {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 4px;
}

.form-error-hint {
  margin: 4px 0 0;
  color: #ef4444;
  font-size: 12px;
  line-height: 1.4;
}

/* 只读信息行 */
.info-row {
  display: flex;
  align-items: center;
  margin-bottom: 16px;
  gap: 16px;
}

.info-row label {
  flex-shrink: 0;
  width: 72px;
  font-size: 13px;
  color: var(--text-muted);
}

.info-value {
  font-size: 14px;
  color: var(--text-primary);
}

/* 消息提示 */
.form-msg {
  font-size: 13px;
  text-align: center;
  padding: 8px 12px;
  border-radius: 8px;
  margin-bottom: 12px;
}

.form-msg-success {
  color: #16a34a;
  background: #f0fdf4;
}

.form-msg-error {
  color: #ef4444;
  background: #fef2f2;
}

/* 按钮 */
.btn-primary {
  width: 100%;
  padding: 11px;
  border: none;
  border-radius: 10px;
  font-size: 15px;
  font-weight: 600;
  color: #fff;
  background: var(--accent-gradient);
  cursor: pointer;
  transition: opacity 0.2s, transform 0.1s;
  margin-top: 8px;
}

.btn-primary:hover:not(:disabled) {
  opacity: 0.9;
}

.btn-primary:active:not(:disabled) {
  transform: scale(0.98);
}

.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* ========== 头像选择弹窗 ========== */
.avatar-picker-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  animation: overlayIn 0.2s ease;
}

@keyframes overlayIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

.avatar-picker-modal {
  background: var(--bg-card);
  border-radius: 20px;
  padding: 28px;
  width: 420px;
  max-width: 92vw;
  max-height: 85vh;
  overflow-y: auto;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.15);
  animation: modalIn 0.25s ease;
}

@keyframes modalIn {
  from { opacity: 0; transform: scale(0.95) translateY(10px); }
  to { opacity: 1; transform: scale(1) translateY(0); }
}

.picker-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.picker-modal-title {
  font-size: 17px;
  font-weight: 700;
  color: var(--text-primary);
}

.picker-modal-close {
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 8px;
  background: var(--bg-hover);
  color: var(--text-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.picker-modal-close:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

/* 当前头像预览 */
.picker-current {
  display: flex;
  justify-content: center;
  margin-bottom: 20px;
}

.picker-current-avatar {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  box-shadow: 0 4px 16px rgba(98, 57, 246, 0.2);
}

.picker-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.picker-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-secondary);
}

.refresh-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-card);
  color: var(--text-muted);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.refresh-btn:hover {
  border-color: #6239F6;
  color: #6239F6;
  background: rgba(98, 57, 246, 0.04);
}

.picker-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  margin-bottom: 20px;
}

.avatar-option {
  position: relative;
  width: 100%;
  aspect-ratio: 1;
  padding: 8px;
  border: 2px solid rgba(98,57,246,0.12);
  border-radius: 14px;
  background: var(--bg-card);
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar-option:hover {
  border-color: #c4b5fd;
  transform: scale(1.05);
  box-shadow: 0 2px 8px rgba(98, 57, 246, 0.15);
}

.avatar-option.selected {
  border-color: #6239F6;
  background: rgba(98, 57, 246, 0.06);
  box-shadow: 0 0 0 3px rgba(98, 57, 246, 0.15);
}

.avatar-option-img {
  width: 100%;
  height: 100%;
  border-radius: 8px;
}

.avatar-option-check {
  position: absolute;
  top: -4px;
  right: -4px;
  width: 20px;
  height: 20px;
  background: var(--accent-gradient);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 1px 4px rgba(0,0,0,0.15);
}

.picker-confirm-btn {
  width: 100%;
  padding: 10px;
  border: none;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 600;
  color: #fff;
  background: var(--accent-gradient);
  cursor: pointer;
  transition: opacity 0.2s;
}

.picker-confirm-btn:hover {
  opacity: 0.9;
}

/* ========== 修改密码 ========== */

.code-send-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 20px;
  padding: 12px 16px;
  background: var(--bg-hover);
  border-radius: 10px;
}

.code-email-hint {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-secondary);
  flex: 1;
  min-width: 0;
}

.code-email-hint strong {
  color: var(--text-primary);
  word-break: break-all;
}

.btn-send-code {
  flex-shrink: 0;
  padding: 7px 16px;
  border: 1.5px solid #6239F6;
  border-radius: 8px;
  background: var(--bg-card);
  color: #6239F6;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  white-space: nowrap;
}

.btn-send-code:hover:not(:disabled) {
  background: #6239F6;
  color: #fff;
}

.btn-send-code:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  border-color: var(--border-color);
  color: var(--text-muted);
}

.code-input {
  letter-spacing: 4px;
  font-size: 18px;
  font-weight: 600;
  text-align: center;
}

/* 响应式 */
@media (max-width: 640px) {
  .settings-header {
    padding: 16px;
  }

  .settings-body {
    padding: 20px 16px;
  }

  .settings-card {
    padding: 24px 20px;
  }

  .profile-top {
    flex-direction: column;
    text-align: center;
  }

  .name-display {
    justify-content: center;
  }

  .name-hint {
    padding-left: 0;
    text-align: center;
  }

  .picker-grid {
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
  }

  .avatar-picker-modal {
    padding: 20px;
    width: 95vw;
  }
}
</style>
