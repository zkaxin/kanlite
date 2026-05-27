import { defineStore } from 'pinia'
import http from '../api/index.js'
import { authHttp } from '../api/index.js'

// 随机头像颜色池（基于用户 email 稳定生成）
const AVATAR_COLORS = [
  ['#6239F6', '#297AF2'], // 紫→蓝
  ['#E85D75', '#F0A500'], // 红→金
  ['#00B8D4', '#00E676'], // 青→绿
  ['#FF6B6B', '#FF8E53'], // 橙红→橙
  ['#9C27B0', '#673AB7'], // 紫罗兰→深紫
  ['#2196F3', '#00BCD4'], // 蓝→青
  ['#4CAF50', '#8BC34A'], // 绿→浅绿
  ['#FF5722', '#FFC107'], // 深橙→琥珀
  ['#607D8B', '#90A4AE'], // 蓝灰→灰蓝
  ['#E91E63', '#F06292']  // 粉→浅粉
]

// 昵称前缀库
const ADJECTIVES = ['快乐', '聪明', '勤奋', '勇敢', '温柔', '活泼', '冷静', '热情', '专注', '乐观',
  '神秘', '自由', '梦幻', '星光', '月光', '清风', '晨曦', '晚霞', '彩虹', '极光']
const NOUNS = ['行者', '探索者', '梦想家', '创造者', '冒险家', '思考者', '观察者', '实践者',
  '设计师', '工程师', '艺术家', '领航员', '守护者', '开拓者', '追梦人']

/**
 * 根据字符串生成稳定随机数
 */
function stableHash(str) {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash |= 0
  }
  return Math.abs(hash)
}

/**
 * 根据邮箱获取稳定的头像颜色对
 */
function getAvatarColors(email) {
  return AVATAR_COLORS[stableHash(email) % AVATAR_COLORS.length]
}

/**
 * 根据邮箱生成稳定的随机昵称
 */
function generateNickname(email) {
  const h = stableHash(email)
  const adj = ADJECTIVES[h % ADJECTIVES.length]
  const noun = NOUNS[(h >> 4) % NOUNS.length]
  return `${adj}${noun}`
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: null,       // access_token（内存，页面刷新丢失）
    user: null,        // 当前用户信息 { id, email, display_name }
    dbKey: null,       // 用户数据库解密密钥（仅存内存 + sessionStorage）
    upgradeLoginRequired: false, // 用户库发布升级后，旧会话需重新登录
    initialized: false,   // 是否已尝试从 /auth/me 恢复会话
    _restorePromise: null // 缓存恢复会话的 promise，防止并发重复调用
  }),

  getters: {
    isLoggedIn: (state) => !!state.token && !!state.user,
    /**
     * 头像颜色（基于邮箱稳定生成）
     */
    avatarColors: (state) => state.email ? getAvatarColors(state.user?.email || '') : AVATAR_COLORS[0],
    /**
     * 显示昵称（优先用 display_name，否则生成随机昵称）
     */
    displayName: (state) => {
      if (state.user?.display_name && !state.user.display_name.match(/^\d+$/)) {
        return state.user.display_name
      }
      if (state.user?.email) {
        return generateNickname(state.user.email)
      }
      return '用户'
    },
    /**
     * 头像首字母
     */
    avatarLetter: (state) => {
      // 优先用 displayName（纯数字 display_name 会生成随机昵称）
      const display = state.user?.display_name || ''
      if (display && !display.match(/^\d+$/)) {
        return display.charAt(0).toUpperCase()
      }
      // 纯数字 display_name → 用随机昵称的首字母
      if (state.user?.email) {
        return generateNickname(state.user.email).charAt(0).toUpperCase()
      }
      return '?'
    }
  },

  actions: {
    /**
     * 设置登录状态
     */
    setAuth(token, user) {
      this.token = token
      this.user = user
      this.upgradeLoginRequired = false
      try { sessionStorage.setItem('kanlite_token', token) } catch {}
      try { sessionStorage.setItem('kanlite_user', JSON.stringify(user)) } catch{}
    },

    /**
     * 单独设置 db_key（登录后派生完成时调用）
     */
    setDbKey(dbKey) {
      this.dbKey = dbKey
      try { sessionStorage.setItem('kanlite_db_key', dbKey) } catch {}
    },

    /**
     * 清除登录状态
     */
    clearAuth() {
      this.token = null
      this.user = null
      this.dbKey = null
      try { sessionStorage.removeItem('kanlite_token') } catch {}
      try { sessionStorage.removeItem('kanlite_user') } catch {}
      try { sessionStorage.removeItem('kanlite_db_key') } catch {}
    },

    /**
     * 尝试恢复会话（页面刷新时调用）
     * 使用 Promise 缓存：多个并发调用共享同一个 promise
     */
    async restoreSession() {
      // 已成功恢复过，直接返回
      if (this.token && this.user) return true

      // 正在恢复中，复用已有 promise（防止并发重复请求）
      if (this._restorePromise) return this._restorePromise

      this._restorePromise = this._doRestore()
      try {
        return await this._restorePromise
      } finally {
        this._restorePromise = null
        this.initialized = true
      }
    },

    /**
     * 实际执行恢复会话的内部方法
     */
    async _doRestore() {
      try {
        const response = await authHttp.post('/auth/refresh')
        const payload = response.data
        if (payload.success && payload.data) {
          this.setAuth(payload.data.accessToken || payload.data.access_token, payload.data.user)

          // 恢复 dbKey：优先从 sessionStorage 取（email 用户，dbKey 存在 sessionStorage）
          const storedDbKey = (() => { try { return sessionStorage.getItem('kanlite_db_key') } catch { return null } })()
          if (storedDbKey) {
            this.dbKey = storedDbKey
          } else if (payload.data.db_key_server) {
            // OAuth 用户：服务端返回 db_key_server
            this.setDbKey(payload.data.db_key_server)
          }
        }
        return !!payload.success
      } catch (err) {
        if (err.response?.data?.code === 'USER_DB_UPGRADE_LOGIN_REQUIRED') {
          this.upgradeLoginRequired = true
        } else {
          this.clearAuth()
        }
        return false
      }
    },

    /**
     * 刷新 access_token
     */
    async refresh() {
      try {
        const response = await authHttp.post('/auth/refresh')
        const payload = response.data
        if (payload.success && payload.data) {
          this.setAuth(payload.data.accessToken || payload.data.access_token, payload.data.user)
        }
      } catch (err) {
        if (err.response?.data?.code === 'USER_DB_UPGRADE_LOGIN_REQUIRED') {
          this.upgradeLoginRequired = true
        } else {
          this.clearAuth()
        }
        throw new Error('登录已过期')
      }
    },

    /**
     * 注销
     */
    async logout() {
      try {
        await authHttp.post('/auth/logout')
      } finally {
        this.clearAuth()
      }
    },

    /**
     * 邮箱注册 — 发送验证码
     */
    async sendRegisterCode(email, password) {
      return authHttp.post('/auth/register', { email, password })
    },

    /**
     * 验证邮箱验证码并完成注册
     */
    async verifyEmail(email, password, code) {
      const response = await authHttp.post('/auth/verify-email', { email, password, code })
      const payload = response.data
      this.setAuth(payload.data.access_token, payload.data.user)
      return payload.data
    },

    /**
     * 密码登录
     */
    async login(email, password) {
      const response = await authHttp.post('/auth/login', { email, password })
      const payload = response.data
      this.setAuth(payload.data.access_token, payload.data.user)
      return payload.data
    },

    /**
     * 忘记密码 — 发送验证码
     */
    async sendForgotPasswordCode(email) {
      return authHttp.post('/auth/forgot-password', { email })
    },

    /**
     * 忘记密码 — 通过验证码重置密码
     */
    async resetPassword(email, code, newPassword) {
      return authHttp.post('/auth/reset-password', {
        email,
        code,
        new_password: newPassword
      })
    },

    /**
     * 更新本地用户信息（设置页修改后即时同步）
     */
    updateUser(partial) {
      if (this.user) {
        this.user = { ...this.user, ...partial }
        try { sessionStorage.setItem('kanlite_user', JSON.stringify(this.user)) } catch {}
      }
    }
  }
})
