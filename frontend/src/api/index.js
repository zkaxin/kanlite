import axios from 'axios'

const http = axios.create({
  baseURL: '/api',
  timeout: 10000
})

// 项目接口
export const projectApi = {
  getAll: () => http.get('/projects'),
  create: (name) => http.post('/projects', { name }),
  update: (id, name) => http.put(`/projects/${id}`, { name }),
  reorder: (orders) => http.patch('/projects/reorder', { orders }),
  delete: (id) => http.delete(`/projects/${id}`)
}

// 列接口
export const columnApi = {
  getAll: () => http.get('/columns'),
  create: (label, color) => http.post('/columns', { label, color }),
  update: (id, data) => http.put(`/columns/${id}`, data),
  delete: (id) => http.delete(`/columns/${id}`),
  reorder: (orders) => http.patch('/columns/reorder', { orders })
}

// 任务接口
export const taskApi = {
  getByProject: (projectId) => http.get(`/projects/${projectId}/tasks`),
  create: (data) => http.post('/tasks', data),
  update: (id, data) => http.put(`/tasks/${id}`, data),
  updateStatus: (id, status, sort_order) => http.patch(`/tasks/${id}/status`, { status, sort_order }),
  reorder: (orders) => http.patch('/tasks/reorder', { orders }),
  delete: (id) => http.delete(`/tasks/${id}`)
}

// 导出备份
export const exportData = () => http.get('/export')

export default http
