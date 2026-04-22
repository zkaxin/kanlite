import express from 'express'
import cors from 'cors'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { mkdirSync, existsSync } from 'fs'
import { Low } from 'lowdb'
import { JSONFile } from 'lowdb/node'

const __dirname = dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = 3001

// ==================== 数据库初始化 ====================
const DATA_DIR = join(__dirname, 'data')
const DB_PATH = join(DATA_DIR, 'kanban.json')

if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })

const defaultData = {
  projects: [
    { id: 1, name: '我的第一个项目', created_at: new Date().toISOString() }
  ],
  columns: [
    { id: 'todo',   label: '待办',   color: '#6239F6', sort_order: 0 },
    { id: 'doing',  label: '进行中', color: '#297AF2', sort_order: 1 },
    { id: 'review', label: '待审核', color: '#8B5CF6', sort_order: 2 },
    { id: 'done',   label: '已完成', color: '#10B981', sort_order: 3 }
  ],
  tasks: [],
  comments: [],
  _meta: { next_project_id: 2, next_task_id: 1, next_column_num: 5, next_comment_id: 1 }
}

const adapter = new JSONFile(DB_PATH)
const db = new Low(adapter, defaultData)

await db.read()
// 确保默认数据存在
if (!db.data.projects) db.data = defaultData
// 确保列数据存在（兼容旧数据库）
if (!db.data.columns) {
  db.data.columns = defaultData.columns
}
// 确保评论数据存在
if (!db.data.comments) {
  db.data.comments = []
}
if (!db.data._meta.next_comment_id) {
  db.data._meta.next_comment_id = 1
}
await db.write()

console.log(`🚀 阿信看板后端服务运行在 http://localhost:${PORT}`)
console.log(`📂 数据库路径: ${DB_PATH}`)

// ==================== 中间件 ====================
app.use(cors())
app.use(express.json())

// 工具函数
const nextId = async (key) => {
  await db.read()
  const id = db.data._meta[key]
  db.data._meta[key]++
  await db.write()
  return id
}

// ==================== 项目接口 ====================

// GET /api/projects - 获取所有项目
app.get('/api/projects', async (req, res) => {
  await db.read()
  const projects = [...db.data.projects].sort(
    (a, b) => (a.sort_order ?? a.id) - (b.sort_order ?? b.id)
  )
  res.json({ success: true, data: projects })
})

// PATCH /api/projects/reorder - 项目排序
app.patch('/api/projects/reorder', async (req, res) => {
  const { orders } = req.body // [{id, sort_order}]
  if (!Array.isArray(orders)) {
    return res.status(400).json({ success: false, message: '参数格式错误' })
  }
  await db.read()
  for (const { id, sort_order } of orders) {
    const proj = db.data.projects.find(p => p.id === id)
    if (proj) proj.sort_order = sort_order
  }
  await db.write()
  res.json({ success: true })
})

// POST /api/projects - 新建项目
app.post('/api/projects', async (req, res) => {
  const { name } = req.body
  if (!name?.trim()) {
    return res.status(400).json({ success: false, message: '项目名称不能为空' })
  }
  await db.read()
  const id = db.data._meta.next_project_id++
  const project = { id, name: name.trim(), created_at: new Date().toISOString() }
  db.data.projects.push(project)
  await db.write()
  res.json({ success: true, data: project })
})

// PUT /api/projects/:id - 更新项目名
app.put('/api/projects/:id', async (req, res) => {
  const id = parseInt(req.params.id)
  const { name } = req.body
  if (!name?.trim()) {
    return res.status(400).json({ success: false, message: '项目名称不能为空' })
  }
  await db.read()
  const proj = db.data.projects.find(p => p.id === id)
  if (!proj) return res.status(404).json({ success: false, message: '项目不存在' })
  proj.name = name.trim()
  await db.write()
  res.json({ success: true, data: proj })
})

// DELETE /api/projects/:id - 删除项目
app.delete('/api/projects/:id', async (req, res) => {
  const id = parseInt(req.params.id)
  await db.read()
  db.data.projects = db.data.projects.filter(p => p.id !== id)
  db.data.tasks = db.data.tasks.filter(t => t.project_id !== id)
  await db.write()
  res.json({ success: true })
})

// ==================== 任务接口 ====================

// GET /api/projects/:id/tasks - 获取项目任务
app.get('/api/projects/:id/tasks', async (req, res) => {
  const projectId = parseInt(req.params.id)
  await db.read()
  const tasks = db.data.tasks
    .filter(t => t.project_id === projectId)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || new Date(a.created_at) - new Date(b.created_at))
  // 为每个任务附加评论数量
  const tasksWithCount = tasks.map(t => ({
    ...t,
    comment_count: db.data.comments.filter(c => c.task_id === t.id).length
  }))
  res.json({ success: true, data: tasksWithCount })
})

// POST /api/tasks - 新建任务
app.post('/api/tasks', async (req, res) => {
  const { project_id, title, desc, status, priority, progress } = req.body
  if (!title?.trim()) {
    return res.status(400).json({ success: false, message: '任务标题不能为空' })
  }
  await db.read()
  const id = db.data._meta.next_task_id++
  const sameCol = db.data.tasks.filter(
    t => t.project_id === project_id && t.status === (status || 'todo')
  )
  const maxOrder = sameCol.reduce((m, t) => Math.max(m, t.sort_order ?? 0), 0)

  const taskProgress = Math.max(0, Math.min(100, parseInt(progress) || 0))

  const task = {
    id,
    project_id,
    title: title.trim(),
    desc: desc || '',
    status: status || 'todo',
    priority: priority || 'medium',
    progress: taskProgress,
    completed_at: taskProgress >= 100 ? new Date().toISOString() : null,
    sort_order: maxOrder + 1,
    created_at: new Date().toISOString()
  }
  db.data.tasks.push(task)
  await db.write()
  res.json({ success: true, data: task })
})

// PUT /api/tasks/:id - 编辑任务
app.put('/api/tasks/:id', async (req, res) => {
  const id = parseInt(req.params.id)
  const { title, desc, status, priority, progress } = req.body
  if (!title?.trim()) {
    return res.status(400).json({ success: false, message: '任务标题不能为空' })
  }
  await db.read()
  const task = db.data.tasks.find(t => t.id === id)
  if (!task) return res.status(404).json({ success: false, message: '任务不存在' })
  task.title = title.trim()
  task.desc = desc || ''
  task.status = status
  task.priority = priority
  // 处理进度
  if (progress !== undefined) {
    const newProgress = Math.max(0, Math.min(100, parseInt(progress) || 0))
    task.progress = newProgress
    if (newProgress >= 100 && !task.completed_at) {
      task.completed_at = new Date().toISOString()
    } else if (newProgress < 100) {
      task.completed_at = null
    }
  }
  await db.write()
  res.json({ success: true, data: task })
})

// PATCH /api/tasks/:id/status - 更新状态（拖拽）
app.patch('/api/tasks/:id/status', async (req, res) => {
  const id = parseInt(req.params.id)
  const { status, sort_order } = req.body
  await db.read()
  const task = db.data.tasks.find(t => t.id === id)
  if (!task) return res.status(404).json({ success: false, message: '任务不存在' })
  task.status = status
  task.sort_order = sort_order ?? 0
  await db.write()
  res.json({ success: true, data: task })
})

// PATCH /api/tasks/:id/progress - 更新任务进度
app.patch('/api/tasks/:id/progress', async (req, res) => {
  const id = parseInt(req.params.id)
  const { progress } = req.body
  if (progress === undefined) {
    return res.status(400).json({ success: false, message: '缺少 progress 参数' })
  }
  await db.read()
  const task = db.data.tasks.find(t => t.id === id)
  if (!task) return res.status(404).json({ success: false, message: '任务不存在' })
  const newProgress = Math.max(0, Math.min(100, parseInt(progress) || 0))
  task.progress = newProgress
  if (newProgress >= 100 && !task.completed_at) {
    task.completed_at = new Date().toISOString()
  } else if (newProgress < 100) {
    task.completed_at = null
  }
  await db.write()
  res.json({ success: true, data: task })
})

// PATCH /api/tasks/reorder - 批量更新排序
app.patch('/api/tasks/reorder', async (req, res) => {
  const { orders } = req.body // [{id, status, sort_order}]
  await db.read()
  for (const { id, status, sort_order } of orders) {
    const task = db.data.tasks.find(t => t.id === id)
    if (task) {
      task.status = status
      task.sort_order = sort_order
    }
  }
  await db.write()
  res.json({ success: true })
})

// DELETE /api/tasks/:id - 删除任务
app.delete('/api/tasks/:id', async (req, res) => {
  const id = parseInt(req.params.id)
  await db.read()
  db.data.tasks = db.data.tasks.filter(t => t.id !== id)
  db.data.comments = db.data.comments.filter(c => c.task_id !== id)
  await db.write()
  res.json({ success: true })
})

// ==================== 评论接口 ====================

// GET /api/tasks/:id/comments - 获取任务评论
app.get('/api/tasks/:id/comments', async (req, res) => {
  const taskId = parseInt(req.params.id)
  await db.read()
  const comments = db.data.comments
    .filter(c => c.task_id === taskId)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
  res.json({ success: true, data: comments })
})

// POST /api/tasks/:id/comments - 添加评论
app.post('/api/tasks/:id/comments', async (req, res) => {
  const taskId = parseInt(req.params.id)
  const { content } = req.body
  if (!content?.trim()) {
    return res.status(400).json({ success: false, message: '评论内容不能为空' })
  }
  await db.read()
  const task = db.data.tasks.find(t => t.id === taskId)
  if (!task) return res.status(404).json({ success: false, message: '任务不存在' })
  const id = db.data._meta.next_comment_id++
  const comment = {
    id,
    task_id: taskId,
    content: content.trim(),
    created_at: new Date().toISOString()
  }
  db.data.comments.push(comment)
  await db.write()
  res.json({ success: true, data: comment })
})

// PUT /api/comments/:id - 编辑评论
app.put('/api/comments/:id', async (req, res) => {
  const id = parseInt(req.params.id)
  const { content } = req.body
  if (!content?.trim()) {
    return res.status(400).json({ success: false, message: '评论内容不能为空' })
  }
  await db.read()
  const comment = db.data.comments.find(c => c.id === id)
  if (!comment) return res.status(404).json({ success: false, message: '评论不存在' })
  comment.content = content.trim()
  comment.updated_at = new Date().toISOString()
  await db.write()
  res.json({ success: true, data: comment })
})

// DELETE /api/comments/:id - 删除评论
app.delete('/api/comments/:id', async (req, res) => {
  const id = parseInt(req.params.id)
  await db.read()
  db.data.comments = db.data.comments.filter(c => c.id !== id)
  await db.write()
  res.json({ success: true })
})

// ==================== 列接口 ====================

// GET /api/columns - 获取所有列
app.get('/api/columns', async (req, res) => {
  await db.read()
  const columns = [...db.data.columns].sort((a, b) => a.sort_order - b.sort_order)
  res.json({ success: true, data: columns })
})

// POST /api/columns - 新建列
app.post('/api/columns', async (req, res) => {
  const { label, color } = req.body
  if (!label?.trim()) {
    return res.status(400).json({ success: false, message: '列名称不能为空' })
  }
  await db.read()
  const maxOrder = db.data.columns.reduce((m, c) => Math.max(m, c.sort_order ?? 0), -1)
  const id = `custom_${db.data._meta.next_column_num++}`
  const column = {
    id,
    label: label.trim(),
    color: color || '#8b8b8b',
    sort_order: maxOrder + 1
  }
  db.data.columns.push(column)
  await db.write()
  res.json({ success: true, data: column })
})

// PUT /api/columns/:id - 更新列（重命名 / 改色）
app.put('/api/columns/:id', async (req, res) => {
  const { id } = req.params
  const { label, color } = req.body
  await db.read()
  const col = db.data.columns.find(c => c.id === id)
  if (!col) return res.status(404).json({ success: false, message: '列不存在' })
  if (label?.trim()) col.label = label.trim()
  if (color) col.color = color
  await db.write()
  res.json({ success: true, data: col })
})

// DELETE /api/columns/:id - 删除列
app.delete('/api/columns/:id', async (req, res) => {
  const { id } = req.params
  await db.read()
  const col = db.data.columns.find(c => c.id === id)
  if (!col) return res.status(404).json({ success: false, message: '列不存在' })
  db.data.columns = db.data.columns.filter(c => c.id !== id)
  // 该列下的任务移到最左侧的列
  const firstCol = [...db.data.columns].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))[0]
  if (firstCol) {
    db.data.tasks.forEach(t => {
      if (t.status === id) t.status = firstCol.id
    })
  }
  await db.write()
  res.json({ success: true })
})

// PATCH /api/columns/reorder - 列排序
app.patch('/api/columns/reorder', async (req, res) => {
  const { orders } = req.body // [{id, sort_order}]
  if (!Array.isArray(orders)) {
    return res.status(400).json({ success: false, message: '参数格式错误' })
  }
  await db.read()
  for (const { id, sort_order } of orders) {
    const col = db.data.columns.find(c => c.id === id)
    if (col) col.sort_order = sort_order
  }
  await db.write()
  res.json({ success: true })
})

// GET /api/export - 数据导出
app.get('/api/export', async (req, res) => {
  await db.read()
  res.json({
    success: true,
    data: {
      projects: db.data.projects,
      tasks: db.data.tasks,
      exported_at: new Date().toISOString()
    }
  })
})

app.listen(PORT, () => {
  console.log(`✅ 服务已就绪，访问 http://localhost:${PORT}`)
})
