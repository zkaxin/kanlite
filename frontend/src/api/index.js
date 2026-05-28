import axios from 'axios'

const http = axios.create({
  baseURL: '/api',
  timeout: 10000,
  withCredentials: true
})

// 认证接口（不走 /api 前缀，直接访问根路径）
export const authHttp = axios.create({
  baseURL: '',
  timeout: 10000,
  withCredentials: true  // 携带 cookie（refresh_token）
})

// 请求拦截器：自动携带 Bearer token + X-DB-Key
http.interceptors.request.use(cfg => {
  const token = getTokenFromStore()
  if (token) {
    cfg.headers.Authorization = `Bearer ${token}`
  }
  const dbKey = getDbKeyFromStore()
  if (dbKey) {
    cfg.headers['X-DB-Key'] = dbKey
  }
  return cfg
})

// 响应拦截器：401 自动 refresh
http.interceptors.response.use(
  res => res,
  async err => {
    const originalRequest = err.config
    if (err.response?.data?.code === 'USER_DB_UPGRADE_LOGIN_REQUIRED') {
      const authStore = await getAuthStore()
      authStore.upgradeLoginRequired = true
      return Promise.reject(err)
    }

    // 避免死循环（已 retry 过的请求不再重试）
    if (err.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true

      try {
        const authStore = await getAuthStore()

        // 如果 restoreSession 正在进行中（页面刷新后首次），等待它完成
        if (authStore._restorePromise) {
          await authStore._restorePromise
        } else {
          // 用模块级 refresh 锁：同一 Tab 多个并发 401 只 refresh 一次
          if (!_refreshLock) {
            _refreshLock = authStore.refresh().finally(() => { _refreshLock = null })
          }
          await _refreshLock
        }

        // 重试原请求（token 已被 refresh 更新）
        originalRequest.headers.Authorization = `Bearer ${authStore.token}`
        if (authStore.dbKey) {
          originalRequest.headers['X-DB-Key'] = authStore.dbKey
        }
        return http(originalRequest)
      } catch (refreshErr) {
        const authStore = await getAuthStore()
        // 升级提醒由顶层确认弹窗处理，用户确认后再退出登录
        if (authStore.upgradeLoginRequired) {
          return Promise.reject(refreshErr)
        }
        authStore.clearAuth()
        if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
          window.location.href = '/login'
        }
        return Promise.reject(refreshErr)
      }
    }

    return Promise.reject(err)
  }
)

// 延迟获取 auth store，打破循环依赖（api ↔ stores/auth）
let _authStore = null
async function getAuthStore() {
  if (!_authStore) {
    const { useAuthStore } = await import('../stores/auth.js')
    _authStore = useAuthStore()
  }
  return _authStore
}

// 模块级 refresh 锁：同一 Tab 内多个并发 401 只触发一次 refresh
let _refreshLock = null

// 从 sessionStorage 同步读取 token（避免循环依赖）
function getTokenFromStore() {
  try {
    return sessionStorage.getItem('kanlite_token')
  } catch {
    return null
  }
}

// 从 sessionStorage 同步读取 db_key（避免循环依赖）
function getDbKeyFromStore() {
  try {
    return sessionStorage.getItem('kanlite_db_key')
  } catch {
    return null
  }
}

// ==================== API 接口封装（保持原有接口名不变）====================

// 项目接口
export const projectApi = {
  getAll: () => http.get('/projects'),
  create: (name) => http.post('/projects', { name }),
  update: (id, name) => http.put(`/projects/${id}`, { name }),
  reorder: (orders) => http.patch('/projects/reorder', { orders }),
  delete: (id) => http.delete(`/projects/${id}`),
  getTagLabels: (id) => http.get(`/projects/${id}/tag-labels`),
  updateTagLabels: (id, tag_labels) => http.put(`/projects/${id}/tag-labels`, { tag_labels })
}

// 列接口（Sprint 级）
export const columnApi = {
  getAll: (sprintId) => http.get(`/sprints/${sprintId}/columns`),
  create: (sprintId, label, color) => http.post(`/sprints/${sprintId}/columns`, { label, color }),
  update: (sprintId, colId, data) => http.put(`/sprints/${sprintId}/columns/${colId}`, data),
  delete: (sprintId, colId) => http.delete(`/sprints/${sprintId}/columns/${colId}`),
  reorder: (sprintId, orders) => http.patch(`/sprints/${sprintId}/columns/reorder`, { orders })
}

// Sprint 接口
export const sprintApi = {
  getByProject: (projectId) => http.get(`/projects/${projectId}/sprints`),
  create: (data) => http.post('/sprints', data),
  update: (id, data) => http.put(`/sprints/${id}`, data),
  delete: (id) => http.delete(`/sprints/${id}`),
  getTasks: (sprintId) => http.get(`/sprints/${sprintId}/tasks`)
}

// 任务接口
export const taskApi = {
  getByProject: (projectId) => http.get(`/projects/${projectId}/tasks`),
  getBySprint: (sprintId) => http.get(`/sprints/${sprintId}/tasks`),
  create: (data) => http.post('/tasks', data),
  update: (id, data) => http.put(`/tasks/${id}`, data),
  updateStatus: (id, status, sort_order) => http.patch(`/tasks/${id}/status`, { status, sort_order }),
  updateProgress: (id, progress) => http.patch(`/tasks/${id}/progress`, { progress }),
  reorder: (orders) => http.patch('/tasks/reorder', { orders }),
  delete: (id) => http.delete(`/tasks/${id}`)
}

// 子卡片接口
export const subcardApi = {
  getByTask: (taskId) => http.get(`/tasks/${taskId}/subcards`),
  create: (taskId, title) => http.post(`/tasks/${taskId}/subcards`, { title }),
  update: (id, title) => http.put(`/subcards/${id}`, { title }),
  toggle: (id) => http.patch(`/subcards/${id}/toggle`),
  reorder: (orders) => http.patch('/subcards/reorder', { orders }),
  delete: (id) => http.delete(`/subcards/${id}`)
}

// 导出备份
export const exportData = () => http.get('/export')

// 用户设置接口
export const userApi = {
  getProfile: () => http.get('/user'),
  updateProfile: (data) => http.put('/user/profile', data),
  sendResetCode: () => http.post('/user/send-reset-code'),
  changePassword: (data) => http.put('/user/password', data)
}

// 管理员 Dashboard（仅平台账号与存储元信息）
export const adminApi = {
  getDashboard: (params = {}) => http.get('/admin/dashboard', { params })
}

// 评论接口
export const commentApi = {
  getByTask: (taskId) => http.get(`/tasks/${taskId}/comments`),
  create: (taskId, content) => http.post(`/tasks/${taskId}/comments`, { content }),
  update: (id, content) => http.put(`/comments/${id}`, { content }),
  delete: (id) => http.delete(`/comments/${id}`)
}

export default http
