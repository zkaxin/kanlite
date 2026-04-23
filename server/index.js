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

// ==================== ID 生成工具 ====================
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
const genId = (len = 6) => {
  let id = ''
  for (let i = 0; i < len; i++) id += CHARS[Math.floor(Math.random() * CHARS.length)]
  return id
}

// 确保 ID 唯一（防碰撞，需先 db.read()）
// 注意: 函数体在 db.read() 之后调用时才会访问 db.data，此时 db 已初始化
const genUniqueId = () => {
  const allIds = new Set([
    ...db.data.projects.map(p => String(p.id)),
    ...db.data.tasks.map(t => String(t.id)),
    ...db.data.sprints.map(s => String(s.id)),
    ...db.data.comments.map(c => String(c.id))
  ])
  let id
  do { id = genId() } while (allIds.has(id))
  return id
}

// ==================== 数据库初始化 ====================
const DATA_DIR = join(__dirname, 'data')
const DB_PATH = join(DATA_DIR, 'kanban.json')

if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })

// 默认 5 列模板
const DEFAULT_COLUMNS = [
  { id: 'col_review', label: '需求池', color: '#8B5CF6', sort_order: 0 },
  { id: 'col_todo',   label: '待办',   color: '#297AF2', sort_order: 1 },
  { id: 'col_doing',  label: '进行中', color: '#297AF2', sort_order: 2 },
  { id: 'col_verify', label: '待审核', color: '#8b5cf6', sort_order: 3 },
  { id: 'col_done',   label: '已完成', color: '#10B981', sort_order: 4 }
]

const defaultData = {
  projects: [
    { id: genId(), name: '我的第一个项目', created_at: new Date().toISOString(), columns: DEFAULT_COLUMNS.map(c => ({ ...c })), next_column_num: 1 }
  ],
  tasks: [],
  sprints: [],
  comments: [],
  _meta: {}
}

const adapter = new JSONFile(DB_PATH)
const db = new Low(adapter, defaultData)

await db.read()
// 确保默认数据存在
if (!db.data.projects) db.data = defaultData
// 确保评论数据存在
if (!db.data.comments) {
  db.data.comments = []
}
// 确保 Sprint 数据存在
if (!db.data.sprints) {
  db.data.sprints = []
}
// 为现有任务补充 sprint_id（兼容旧数据）
db.data.tasks.forEach(t => {
  if (!t.sprint_id) t.sprint_id = null
})

// 数据迁移：全局列 → 项目级列
if (db.data._meta._columns_migrated !== true && db.data.columns) {
  for (const proj of db.data.projects) {
    // 把全局列复制给项目（保持原列 ID，任务 status 不需要改）
    proj.columns = db.data.columns.map(c => ({ ...c }))
    proj.next_column_num = proj.next_column_num || db.data._meta.next_column_num || 1
  }
  delete db.data.columns
  db.data._meta._columns_migrated = true
} else if (!db.data._meta._columns_migrated) {
  // 全局列不存在但有旧项目，给无 columns 的项目补上默认列
  for (const proj of db.data.projects) {
    if (!proj.columns || !proj.columns.length) {
      proj.columns = DEFAULT_COLUMNS.map(c => ({ ...c }))
      proj.next_column_num = proj.next_column_num || 1
    }
  }
  db.data._meta._columns_migrated = true
}
// 数据迁移：为没有 Sprint 的项目创建初始 Sprint-260423，并将该项目的无归属任务归入
if (db.data._meta._sprint_migrated !== true) {
  const projectIds = [...new Set(db.data.projects.map(p => p.id))]
  for (const pid of projectIds) {
    // 检查该项目是否已有 Sprint
    const hasSprint = db.data.sprints.some(s => s.project_id === pid)
    if (!hasSprint) {
      const sprintId = genUniqueId()
      db.data.sprints.push({
        id: sprintId,
        project_id: pid,
        name: 'Sprint-260423',
        end_date: '2026-04-23',
        goal: '',
        created_at: new Date().toISOString()
      })
      // 将该项目下无 sprint_id 的任务归入此 Sprint
      db.data.tasks.forEach(t => {
        if (t.project_id === pid && !t.sprint_id) {
          t.sprint_id = sprintId
        }
      })
    }
  }
  db.data._meta._sprint_migrated = true
}
await db.write()

console.log(`🚀 阿信看板后端服务运行在 http://localhost:${PORT}`)
console.log(`📂 数据库路径: ${DB_PATH}`)

// ==================== 中间件 ====================
app.use(cors())
app.use(express.json())

// ==================== 项目接口 ====================

// GET /api/projects - 获取所有项目
app.get('/api/projects', async (req, res) => {
  await db.read()
  const projects = [...db.data.projects].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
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
  const id = genUniqueId()
  const project = {
    id,
    name: name.trim(),
    created_at: new Date().toISOString(),
    columns: DEFAULT_COLUMNS.map(c => ({ ...c })),
    next_column_num: 1
  }
  db.data.projects.push(project)
  await db.write()
  res.json({ success: true, data: project })
})

// PUT /api/projects/:id - 更新项目名
app.put('/api/projects/:id', async (req, res) => {
  const id = req.params.id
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
  const id = req.params.id
  await db.read()
  db.data.projects = db.data.projects.filter(p => p.id !== id)
  // 级联删除该项目的任务、Sprint、评论
  const taskIds = db.data.tasks.filter(t => t.project_id === id).map(t => t.id)
  db.data.tasks = db.data.tasks.filter(t => t.project_id !== id)
  db.data.sprints = db.data.sprints.filter(s => s.project_id !== id)
  db.data.comments = db.data.comments.filter(c => !taskIds.includes(c.task_id))
  await db.write()
  res.json({ success: true })
})

// ==================== 任务接口 ====================

// GET /api/projects/:id/tasks - 获取项目任务（已废弃，保留兼容）
app.get('/api/projects/:id/tasks', async (req, res) => {
  const projectId = req.params.id
  await db.read()
  const tasks = db.data.tasks
    .filter(t => t.project_id === projectId)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || new Date(a.created_at) - new Date(b.created_at))
  const tasksWithCount = tasks.map(t => ({
    ...t,
    comment_count: db.data.comments.filter(c => c.task_id === t.id).length
  }))
  res.json({ success: true, data: tasksWithCount })
})

// POST /api/tasks - 新建任务
app.post('/api/tasks', async (req, res) => {
  const { project_id, title, desc, status, priority, progress, sprint_id } = req.body
  if (!title?.trim()) {
    return res.status(400).json({ success: false, message: '任务标题不能为空' })
  }
  await db.read()
  const id = genUniqueId()
  const sameCol = db.data.tasks.filter(
    t => t.project_id === project_id && t.sprint_id === sprint_id && t.status === (status || 'todo')
  )
  const maxOrder = sameCol.reduce((m, t) => Math.max(m, t.sort_order ?? 0), 0)

  const taskProgress = Math.max(0, Math.min(100, parseInt(progress) || 0))

  const task = {
    id,
    project_id,
    sprint_id: sprint_id || null,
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
  const id = req.params.id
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
  const id = req.params.id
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
  const id = req.params.id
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
  const id = req.params.id
  await db.read()
  db.data.tasks = db.data.tasks.filter(t => t.id !== id)
  db.data.comments = db.data.comments.filter(c => c.task_id !== id)
  await db.write()
  res.json({ success: true })
})

// ==================== Sprint 接口 ====================

// 辅助函数：根据 end_date 生成 Sprint 名称 Sprint-yymmdd
const sprintNameFromEndDate = (endDate) => {
  const d = new Date(endDate)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `Sprint-${String(d.getFullYear()).slice(2)}${mm}${dd}`
}

// GET /api/projects/:id/sprints - 获取项目所有 Sprint
app.get('/api/projects/:id/sprints', async (req, res) => {
  const projectId = req.params.id
  await db.read()
  const sprints = db.data.sprints
    .filter(s => s.project_id === projectId)
    .sort((a, b) => new Date(b.end_date) - new Date(a.end_date))
  res.json({ success: true, data: sprints })
})

// POST /api/sprints - 新建 Sprint
app.post('/api/sprints', async (req, res) => {
  const { project_id, end_date, goal, name, copy_incomplete } = req.body
  if (!project_id || !end_date) {
    return res.status(400).json({ success: false, message: '项目ID和终止日期为必填' })
  }
  await db.read()

  const id = genUniqueId()
  const sprintName = name?.trim() || sprintNameFromEndDate(end_date)

  const sprint = {
    id,
    project_id,
    name: sprintName,
    end_date: end_date,
    goal: goal || '',
    created_at: new Date().toISOString()
  }
  db.data.sprints.push(sprint)

  // 如果需要复制未完成卡片
  if (copy_incomplete) {
    // 找到该项目最新的 Sprint（按 end_date 降序，排除刚创建的这个）
    const prevSprints = db.data.sprints
      .filter(s => s.project_id === project_id && s.id !== id)
      .sort((a, b) => new Date(b.end_date) - new Date(a.end_date))

    if (prevSprints.length > 0) {
      const prevSprintId = prevSprints[0].id
      const incompleteTasks = db.data.tasks.filter(
        t => t.project_id === project_id && t.sprint_id === prevSprintId && (t.progress || 0) < 100
      )

      for (const srcTask of incompleteTasks) {
        const newTaskId = genUniqueId()
        const sameCol = db.data.tasks.filter(
          t => t.project_id === project_id && t.sprint_id === id && t.status === (srcTask.status || 'todo')
        )
        const maxOrder = sameCol.reduce((m, t) => Math.max(m, t.sort_order ?? 0), 0)

        db.data.tasks.push({
          id: newTaskId,
          project_id: project_id,
          sprint_id: id,
          title: srcTask.title,
          desc: srcTask.desc || '',
          status: srcTask.status,
          priority: srcTask.priority || 'medium',
          progress: 0,
          completed_at: null,
          sort_order: maxOrder + 1,
          created_at: new Date().toISOString()
        })
      }
    }
  }

  await db.write()
  res.json({ success: true, data: sprint })
})

// PUT /api/sprints/:id - 编辑 Sprint
app.put('/api/sprints/:id', async (req, res) => {
  const id = req.params.id
  const { name, end_date, goal } = req.body
  await db.read()
  const sprint = db.data.sprints.find(s => s.id === id)
  if (!sprint) return res.status(404).json({ success: false, message: 'Sprint不存在' })
  if (name?.trim()) sprint.name = name.trim()
  if (end_date) sprint.end_date = end_date
  if (goal !== undefined) sprint.goal = goal
  await db.write()
  res.json({ success: true, data: sprint })
})

// DELETE /api/sprints/:id - 删除 Sprint
app.delete('/api/sprints/:id', async (req, res) => {
  const id = req.params.id
  await db.read()
  const sprint = db.data.sprints.find(s => s.id === id)
  if (!sprint) return res.status(404).json({ success: false, error: 'Sprint not found' })

  // 找出该 Sprint 下的任务
  const affectedTasks = db.data.tasks.filter(t => t.sprint_id === id)
  // 尝试将任务转移到同一项目的另一个最新 Sprint
  const otherSprint = db.data.sprints
    .filter(s => s.id !== id && s.project_id === sprint.project_id)
    .sort((a, b) => new Date(b.end_date) - new Date(a.end_date))[0]

  if (otherSprint) {
    db.data.tasks.forEach(t => {
      if (t.sprint_id === id) t.sprint_id = otherSprint.id
    })
  } else {
    // 没有其他 Sprint，直接删除这些孤立任务
    const affectedIds = new Set(affectedTasks.map(t => t.id))
    db.data.tasks = db.data.tasks.filter(t => !affectedIds.has(t.id))
    // 同时删除这些任务的评论
    db.data.comments = db.data.comments.filter(c => !affectedIds.has(c.task_id))
  }

  db.data.sprints = db.data.sprints.filter(s => s.id !== id)
  await db.write()
  res.json({
    success: true,
    transferred_to: otherSprint ? otherSprint.id : null,
    task_count: affectedTasks.length
  })
})

// GET /api/sprints/:id/tasks - 获取某 Sprint 下所有任务
app.get('/api/sprints/:id/tasks', async (req, res) => {
  const sprintId = req.params.id
  await db.read()
  const tasks = db.data.tasks
    .filter(t => t.sprint_id === sprintId)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || new Date(a.created_at) - new Date(b.created_at))
  const tasksWithCount = tasks.map(t => ({
    ...t,
    comment_count: db.data.comments.filter(c => c.task_id === t.id).length
  }))
  res.json({ success: true, data: tasksWithCount })
})

// ==================== 评论接口 ====================

// GET /api/tasks/:id/comments - 获取任务评论
app.get('/api/tasks/:id/comments', async (req, res) => {
  const taskId = req.params.id
  await db.read()
  const comments = db.data.comments
    .filter(c => c.task_id === taskId)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
  res.json({ success: true, data: comments })
})

// POST /api/tasks/:id/comments - 添加评论
app.post('/api/tasks/:id/comments', async (req, res) => {
  const taskId = req.params.id
  const { content } = req.body
  if (!content?.trim()) {
    return res.status(400).json({ success: false, message: '评论内容不能为空' })
  }
  await db.read()
  const task = db.data.tasks.find(t => t.id === taskId)
  if (!task) return res.status(404).json({ success: false, message: '任务不存在' })
  const id = genUniqueId()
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
  const id = req.params.id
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
  const id = req.params.id
  await db.read()
  db.data.comments = db.data.comments.filter(c => c.id !== id)
  await db.write()
  res.json({ success: true })
})

// ==================== 列接口（项目级）====================

// GET /api/projects/:id/columns - 获取项目列
app.get('/api/projects/:id/columns', async (req, res) => {
  const projectId = req.params.id
  await db.read()
  const proj = db.data.projects.find(p => p.id === projectId)
  if (!proj) return res.status(404).json({ success: false, message: '项目不存在' })
  const columns = [...(proj.columns || [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  res.json({ success: true, data: columns })
})

// POST /api/projects/:id/columns - 新建列
app.post('/api/projects/:id/columns', async (req, res) => {
  const projectId = req.params.id
  const { label, color } = req.body
  if (!label?.trim()) {
    return res.status(400).json({ success: false, message: '列名称不能为空' })
  }
  await db.read()
  const proj = db.data.projects.find(p => p.id === projectId)
  if (!proj) return res.status(404).json({ success: false, message: '项目不存在' })
  if (!proj.columns) proj.columns = []
  const maxOrder = proj.columns.reduce((m, c) => Math.max(m, c.sort_order ?? 0), -1)
  const colId = `col_${proj.next_column_num || 0}`
  proj.next_column_num = (proj.next_column_num || 0) + 1
  const column = {
    id: colId,
    label: label.trim(),
    color: color || '#8b8b8b',
    sort_order: maxOrder + 1
  }
  proj.columns.push(column)
  await db.write()
  res.json({ success: true, data: column })
})

// PUT /api/projects/:id/columns/:colId - 更新列（重命名 / 改色）
app.put('/api/projects/:id/columns/:colId', async (req, res) => {
  const { id: projectId, colId } = req.params
  const { label, color } = req.body
  await db.read()
  const proj = db.data.projects.find(p => p.id === projectId)
  if (!proj) return res.status(404).json({ success: false, message: '项目不存在' })
  const col = (proj.columns || []).find(c => c.id === colId)
  if (!col) return res.status(404).json({ success: false, message: '列不存在' })
  if (label?.trim()) col.label = label.trim()
  if (color) col.color = color
  await db.write()
  res.json({ success: true, data: col })
})

// DELETE /api/projects/:id/columns/:colId - 删除列
app.delete('/api/projects/:id/columns/:colId', async (req, res) => {
  const { id: projectId, colId } = req.params
  await db.read()
  const proj = db.data.projects.find(p => p.id === projectId)
  if (!proj) return res.status(404).json({ success: false, message: '项目不存在' })
  if (!proj.columns) proj.columns = []
  proj.columns = proj.columns.filter(c => c.id !== colId)
  // 该列下的任务移到最左侧的列
  const firstCol = [...proj.columns].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))[0]
  if (firstCol) {
    db.data.tasks.forEach(t => {
      if (t.project_id === projectId && t.status === colId) t.status = firstCol.id
    })
  }
  await db.write()
  res.json({ success: true })
})

// PATCH /api/projects/:id/columns/reorder - 列排序
app.patch('/api/projects/:id/columns/reorder', async (req, res) => {
  const projectId = req.params.id
  const { orders } = req.body // [{id, sort_order}]
  if (!Array.isArray(orders)) {
    return res.status(400).json({ success: false, message: '参数格式错误' })
  }
  await db.read()
  const proj = db.data.projects.find(p => p.id === projectId)
  if (!proj) return res.status(404).json({ success: false, message: '项目不存在' })
  if (!proj.columns) proj.columns = []
  for (const { id, sort_order } of orders) {
    const col = proj.columns.find(c => c.id === id)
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
      sprints: db.data.sprints,
      comments: db.data.comments,
      exported_at: new Date().toISOString()
    }
  })
})

app.listen(PORT, () => {
  console.log(`✅ 服务已就绪，访问 http://localhost:${PORT}`)
})
