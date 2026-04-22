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

// 列接口（项目级）
export const columnApi = {
  getAll: (projectId) => http.get(`/projects/${projectId}/columns`),
  create: (projectId, label, color) => http.post(`/projects/${projectId}/columns`, { label, color }),
  update: (projectId, colId, data) => http.put(`/projects/${projectId}/columns/${colId}`, data),
  delete: (projectId, colId) => http.delete(`/projects/${projectId}/columns/${colId}`),
  reorder: (projectId, orders) => http.patch(`/projects/${projectId}/columns/reorder`, { orders })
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

// 导出备份
export const exportData = () => http.get('/export')

// 评论接口
export const commentApi = {
  getByTask: (taskId) => http.get(`/tasks/${taskId}/comments`),
  create: (taskId, content) => http.post(`/tasks/${taskId}/comments`, { content }),
  update: (id, content) => http.put(`/comments/${id}`, { content }),
  delete: (id) => http.delete(`/comments/${id}`)
}

export default http
