import express from 'express'
import cors from 'cors'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { mkdirSync, existsSync, readFileSync, renameSync, writeFileSync } from 'fs'
import Database from 'better-sqlite3'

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

// ==================== SQLite 数据库初始化 ====================
const DATA_DIR = join(__dirname, 'data')
const DB_PATH = join(DATA_DIR, 'kanban.db')
const JSON_PATH = join(DATA_DIR, 'kanban.json')

if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })

const db = new Database(DB_PATH)

// 启用 WAL 模式，提升并发读性能
db.pragma('journal_mode = WAL')
// 外键约束开启
db.pragma('foreign_keys = ON')

// ==================== 建表 DDL ====================
db.exec(`
  CREATE TABLE IF NOT EXISTS projects (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    sort_order  INTEGER DEFAULT 0,
    columns     TEXT NOT NULL DEFAULT '[]',
    next_column_num INTEGER DEFAULT 1,
    created_at  TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id            TEXT PRIMARY KEY,
    project_id    TEXT NOT NULL,
    sprint_id     TEXT,
    title         TEXT NOT NULL,
    desc          TEXT DEFAULT '',
    status        TEXT NOT NULL,
    priority      TEXT DEFAULT 'medium',
    progress      INTEGER DEFAULT 0,
    completed_at  TEXT,
    due_date      TEXT,
    sort_order    INTEGER DEFAULT 0,
    created_at    TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS sprints (
    id          TEXT PRIMARY KEY,
    project_id  TEXT NOT NULL,
    name        TEXT NOT NULL,
    end_date    TEXT NOT NULL,
    goal        TEXT DEFAULT '',
    created_at  TEXT NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS comments (
    id          TEXT PRIMARY KEY,
    task_id     TEXT NOT NULL,
    content     TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    updated_at  TEXT,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
  );
`)

// 预编译通用语句（性能优化）
const genUniqueId = () => {
  const projectIds = db.prepare('SELECT id FROM projects').all().map(r => r.id)
  const taskIds = db.prepare('SELECT id FROM tasks').all().map(r => r.id)
  const sprintIds = db.prepare('SELECT id FROM sprints').all().map(r => r.id)
  const commentIds = db.prepare('SELECT id FROM comments').all().map(r => r.id)
  const allIds = new Set([...projectIds, ...taskIds, ...sprintIds, ...commentIds])
  let id
  do { id = genId() } while (allIds.has(id))
  return id
}

// ==================== 默认列模板 ====================
const DEFAULT_COLUMNS = [
  { id: 'col_review', label: '需求池', color: '#8B5CF6', sort_order: 0 },
  { id: 'col_todo',   label: '待办',   color: '#297AF2', sort_order: 1 },
  { id: 'col_doing',  label: '进行中', color: '#297AF2', sort_order: 2 },
  { id: 'col_verify', label: '待审核', color: '#8b5cf6', sort_order: 3 },
  { id: 'col_done',   label: '已完成', color: '#10B981', sort_order: 4 }
]

// ==================== 数据迁移（kanban.json → SQLite）====================
function migrateFromJson() {
  if (!existsSync(JSON_PATH)) return false

  try {
    const raw = readFileSync(JSON_PATH, 'utf-8')
    const json = JSON.parse(raw)

    // 检查是否已有数据（防止重复迁移）
    const existingCount = db.prepare('SELECT COUNT(*) as cnt FROM projects').get().cnt
    if (existingCount > 0) {
      console.log('⚠️  SQLite 已有数据，跳过 JSON 迁移')
      return false
    }

    const insertProject = db.prepare(`
      INSERT INTO projects (id, name, sort_order, columns, next_column_num, created_at)
      VALUES (@id, @name, @sort_order, @columns, @next_column_num, @created_at)
    `)
    const insertTask = db.prepare(`
      INSERT INTO tasks (id, project_id, sprint_id, title, desc, status, priority, progress, completed_at, sort_order, created_at)
      VALUES (@id, @project_id, @sprint_id, @title, @desc, @status, @priority, @progress, @completed_at, @sort_order, @created_at)
    `)
    const insertSprint = db.prepare(`
      INSERT INTO sprints (id, project_id, name, end_date, goal, created_at)
      VALUES (@id, @project_id, @name, @end_date, @goal, @created_at)
    `)
    const insertComment = db.prepare(`
      INSERT INTO comments (id, task_id, content, created_at, updated_at)
      VALUES (@id, @task_id, @content, @created_at, @updated_at)
    `)

    // 迁移项目
    const projects = json.projects || []
    for (const p of projects) {
      const cols = p.columns || DEFAULT_COLUMNS.map(c => ({ ...c }))
      insertProject.run({
        id: p.id, name: p.name, sort_order: p.sort_order ?? 0,
        columns: JSON.stringify(cols),
        next_column_num: p.next_column_num || 1,
        created_at: p.created_at || new Date().toISOString()
      })
    }

    // 迁移任务
    const tasks = json.tasks || []
    for (const t of tasks) {
      insertTask.run({
        id: t.id, project_id: t.project_id, sprint_id: t.sprint_id || null,
        title: t.title, desc: t.desc || '', status: t.status || 'todo',
        priority: t.priority || 'medium',
        progress: t.progress || 0,
        completed_at: t.completed_at || null,
        sort_order: t.sort_order ?? 0,
        created_at: t.created_at || new Date().toISOString()
      })
    }

    // 迁移 Sprint
    const sprints = json.sprints || []
    for (const s of sprints) {
      insertSprint.run({
        id: s.id, project_id: s.project_id, name: s.name,
        end_date: s.end_date, goal: s.goal || '',
        created_at: s.created_at || new Date().toISOString()
      })
    }

    // 迁移评论
    const comments = json.comments || []
    for (const c of comments) {
      insertComment.run({
        id: c.id, task_id: c.task_id, content: c.content,
        created_at: c.created_at || new Date().toISOString(),
        updated_at: c.updated_at || null
      })
    }

    // 归档旧 JSON 文件
    const archivePath = JSON_PATH + '.archive'
    renameSync(JSON_PATH, archivePath)

    console.log(`✅ 数据迁移完成：${projects.length} 项目, ${tasks.length} 任务, ${sprints.length} Sprint, ${comments.length} 评论`)
    console.log(`📦 原文件已归档至: ${archivePath}`)
    return true
  } catch (err) {
    console.error('❌ 数据迁移失败:', err.message)
    return false
  }
}

// 执行迁移
migrateFromJson()

// ==================== Schema 迁移（新增字段自动补齐）====================
function migrateSchema() {
  // 检查 tasks 表是否有 due_date 列，没有则添加
  try {
    const cols = db.prepare("PRAGMA table_info(tasks)").all()
    const hasDueDate = cols.some(c => c.name === 'due_date')
    if (!hasDueDate) {
      db.exec('ALTER TABLE tasks ADD COLUMN due_date TEXT')
      console.log('✅ Schema 迁移: 已为 tasks 表添加 due_date 列')
    }
  } catch (err) {
    console.error('❌ Schema 迁移失败:', err.message)
  }
}
migrateSchema()

// 如果是全新安装且没有任何数据，创建默认项目
const projectCount = db.prepare('SELECT COUNT(*) as cnt FROM projects').get().cnt
if (projectCount === 0) {
  const defaultProjId = genId()
  db.prepare(`
    INSERT INTO projects (id, name, sort_order, columns, next_column_num, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    defaultProjId,
    '我的第一个项目',
    0,
    JSON.stringify(DEFAULT_COLUMNS.map(c => ({ ...c }))),
    1,
    new Date().toISOString()
  )
  // 创建默认 Sprint
  db.prepare(`
    INSERT INTO sprints (id, project_id, name, end_date, goal, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    genId(),
    defaultProjId,
    'Sprint-260423',
    '2026-04-23',
    '',
    new Date().toISOString()
  )
  console.log('✅ 已创建默认项目和初始 Sprint')
}

console.log(`🚀 KanLite 后端服务 (SQLite) 运行在 http://localhost:${PORT}`)
console.log(`📂 数据库路径: ${DB_PATH}`)

// ==================== 中间件 ====================
app.use(cors())
app.use(express.json())

// ==================== 辅助函数 ====================
const getProjectById = db.prepare('SELECT * FROM projects WHERE id = ?')
const getTaskById = db.prepare('SELECT * FROM tasks WHERE id = ?')
const getSprintById = db.prepare('SELECT * FROM sprints WHERE id = ?')
const getCommentById = db.prepare('SELECT * FROM comments WHERE id = ?')

// 根据 end_date 生成 Sprint 名称 Sprint-yymmdd
const sprintNameFromEndDate = (endDate) => {
  const d = new Date(endDate)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `Sprint-${String(d.getFullYear()).slice(2)}${mm}${dd}`
}

// 获取任务的评论数
const getTaskCommentCount = (taskId) => {
  return db.prepare('SELECT COUNT(*) as cnt FROM comments WHERE task_id = ?').get(taskId).cnt
}

// 附加评论数到任务列表
function attachCommentCounts(tasks) {
  return tasks.map(t => ({
    ...t,
    comment_count: getTaskCommentCount(t.id)
  }))
}

// ==================== 项目接口 ====================

// GET /api/projects - 获取所有项目
app.get('/api/projects', (req, res) => {
  const projects = db.prepare('SELECT * FROM projects ORDER BY sort_order ASC').all()
  // 解析 columns JSON 字符串为对象，前端期望数组而非字符串
  const parsed = projects.map(p => ({ ...p, columns: JSON.parse(p.columns || '[]') }))
  res.json({ success: true, data: parsed })
})

// PATCH /api/projects/reorder - 项目排序
app.patch('/api/projects/reorder', (req, res) => {
  const { orders } = req.body
  if (!Array.isArray(orders)) {
    return res.status(400).json({ success: false, message: '参数格式错误' })
  }
  const updateOrder = db.prepare('UPDATE projects SET sort_order = ? WHERE id = ?')
  for (const { id, sort_order } of orders) {
    updateOrder.run(sort_order, id)
  }
  res.json({ success: true })
})

// POST /api/projects - 新建项目
app.post('/api/projects', (req, res) => {
  const { name } = req.body
  if (!name?.trim()) {
    return res.status(400).json({ success: false, message: '项目名称不能为空' })
  }
  const id = genUniqueId()
  const now = new Date().toISOString()
  const project = {
    id,
    name: name.trim(),
    sort_order: 0,
    columns: JSON.stringify(DEFAULT_COLUMNS.map(c => ({ ...c }))),
    next_column_num: 1,
    created_at: now
  }
  db.prepare(`
    INSERT INTO projects (id, name, sort_order, columns, next_column_num, created_at)
    VALUES (@id, @name, @sort_order, @columns, @next_column_num, @created_at)
  `).run(project)

  // 返回时解析 columns 为对象
  project.columns = JSON.parse(project.columns)
  res.json({ success: true, data: project })
})

// PUT /api/projects/:id - 更新项目名
app.put('/api/projects/:id', (req, res) => {
  const id = req.params.id
  const { name } = req.body
  if (!name?.trim()) {
    return res.status(400).json({ success: false, message: '项目名称不能为空' })
  }
  const proj = getProjectById.get(id)
  if (!proj) return res.status(404).json({ success: false, message: '项目不存在' })

  db.prepare('UPDATE projects SET name = ? WHERE id = ?').run(name.trim(), id)
  const updated = getProjectById.get(id)
  res.json({ success: true, data: { ...updated, columns: JSON.parse(updated.columns || '[]') } })
})

// DELETE /api/projects/:id - 删除项目（级联删除）
app.delete('/api/projects/:id', (req, res) => {
  const id = req.params.id
  const proj = getProjectById.get(id)
  if (!proj) return res.status(404).json({ success: false, message: '项目不存在' })

  // FK CASCADE 会自动删除 tasks 和 sprints，但 comments 通过 tasks 的 FK CASCADE 也级联删除
  db.prepare('DELETE FROM projects WHERE id = ?').run(id)
  res.json({ success: true })
})

// ==================== 列接口（项目级）====================

// GET /api/projects/:id/columns - 获取项目列
app.get('/api/projects/:id/columns', (req, res) => {
  const projectId = req.params.id
  const proj = getProjectById.get(projectId)
  if (!proj) return res.status(404).json({ success: false, message: '项目不存在' })
  const columns = JSON.parse(proj.columns || '[]')
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  res.json({ success: true, data: columns })
})

// POST /api/projects/:id/columns - 新建列
app.post('/api/projects/:id/columns', (req, res) => {
  const projectId = req.params.id
  const { label, color } = req.body
  if (!label?.trim()) {
    return res.status(400).json({ success: false, message: '列名称不能为空' })
  }
  const proj = getProjectById.get(projectId)
  if (!proj) return res.status(404).json({ success: false, message: '项目不存在' })

  const columns = JSON.parse(proj.columns || '[]')
  const maxOrder = columns.reduce((m, c) => Math.max(m, c.sort_order ?? 0), -1)
  const colNum = proj.next_column_num || 0
  const colId = `col_${colNum}`

  const column = {
    id: colId,
    label: label.trim(),
    color: color || '#8b8b8b',
    sort_order: maxOrder + 1
  }
  columns.push(column)

  db.prepare('UPDATE projects SET columns = ?, next_column_num = ? WHERE id = ?')
    .run(JSON.stringify(columns), colNum + 1, projectId)

  res.json({ success: true, data: column })
})

// PUT /api/projects/:id/columns/:colId - 更新列
app.put('/api/projects/:id/columns/:colId', (req, res) => {
  const { id: projectId, colId } = req.params
  const { label, color } = req.body
  const proj = getProjectById.get(projectId)
  if (!proj) return res.status(404).json({ success: false, message: '项目不存在' })

  const columns = JSON.parse(proj.columns || '[]')
  const col = columns.find(c => c.id === colId)
  if (!col) return res.status(404).json({ success: false, message: '列不存在' })

  if (label?.trim()) col.label = label.trim()
  if (color) col.color = color

  db.prepare('UPDATE projects SET columns = ? WHERE id = ?').run(JSON.stringify(columns), projectId)
  res.json({ success: true, data: col })
})

// DELETE /api/projects/:id/columns/:colId - 删除列（级联删除该列下所有任务及评论）
app.delete('/api/projects/:id/columns/:colId', (req, res) => {
  const { id: projectId, colId } = req.params
  const proj = getProjectById.get(projectId)
  if (!proj) return res.status(404).json({ success: false, message: '项目不存在' })

  let columns = JSON.parse(proj.columns || '[]')
  columns = columns.filter(c => c.id !== colId)

  // 删除该列下所有任务（FK CASCADE 自动删除关联的 comments）
  const delTasks = db.prepare('DELETE FROM tasks WHERE project_id = ? AND status = ?').run(projectId, colId)

  db.prepare('UPDATE projects SET columns = ? WHERE id = ?').run(JSON.stringify(columns), projectId)
  res.json({ success: true, data: { deletedTasks: delTasks.changes } })
})

// PATCH /api/projects/:id/columns/reorder - 列排序
app.patch('/api/projects/:id/columns/reorder', (req, res) => {
  const projectId = req.params.id
  const { orders } = req.body
  if (!Array.isArray(orders)) {
    return res.status(400).json({ success: false, message: '参数格式错误' })
  }
  const proj = getProjectById.get(projectId)
  if (!proj) return res.status(404).json({ success: false, message: '项目不存在' })

  const columns = JSON.parse(proj.columns || '[]')
  for (const { id, sort_order } of orders) {
    const col = columns.find(c => c.id === id)
    if (col) col.sort_order = sort_order
  }

  db.prepare('UPDATE projects SET columns = ? WHERE id = ?').run(JSON.stringify(columns), projectId)
  res.json({ success: true })
})

// ==================== Sprint 接口 ====================

// GET /api/projects/:id/sprints - 获取项目所有 Sprint
app.get('/api/projects/:id/sprints', (req, res) => {
  const projectId = req.params.id
  const sprints = db.prepare(
    'SELECT * FROM sprints WHERE project_id = ? ORDER BY end_date DESC'
  ).all(projectId)
  res.json({ success: true, data: sprints })
})

// POST /api/sprints - 新建 Sprint
app.post('/api/sprints', (req, res) => {
  const { project_id, end_date, goal, name, copy_incomplete } = req.body
  if (!project_id || !end_date) {
    return res.status(400).json({ success: false, message: '项目ID和终止日期为必填' })
  }

  const sprintName = name?.trim() || sprintNameFromEndDate(end_date)

  // 去重检查：同项目下相同 end_date 的 Sprint 不允许重复创建
  const existing = db.prepare(
    'SELECT id FROM sprints WHERE project_id = ? AND end_date = ?'
  ).get(project_id, end_date)

  if (existing) {
    return res.status(409).json({
      success: false,
      message: '该 Sprint 已创建，请勿重复创建',
      duplicate: true
    })
  }

  const id = genUniqueId()
  const now = new Date().toISOString()

  db.prepare(
    'INSERT INTO sprints (id, project_id, name, end_date, goal, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, project_id, sprintName, end_date, goal || '', now)

  const sprint = { id, project_id, name: sprintName, end_date, goal: goal || '', created_at: now }

  // 复制未完成卡片
  if (copy_incomplete) {
    // 找上一 Sprint（同项目、排除当前、按 end_date 降序）
    const prevSprint = db.prepare(
      'SELECT id FROM sprints WHERE project_id = ? AND id != ? ORDER BY end_date DESC LIMIT 1'
    ).get(project_id, id)

    if (prevSprint) {
      const incompleteTasks = db.prepare(
        'SELECT * FROM tasks WHERE project_id = ? AND sprint_id = ? AND progress < 100'
      ).all(project_id, prevSprint.id)

      const insertTask = db.prepare(`
        INSERT INTO tasks (id, project_id, sprint_id, title, desc, status, priority, progress, completed_at, sort_order, created_at)
        VALUES (@id, @project_id, @sprint_id, @title, @desc, @status, @priority, @progress, @completed_at, @sort_order, @created_at)
      `)

      for (const src of incompleteTasks) {
        // 计算目标列的最大 sort_order
        const maxOrderResult = db.prepare(
          'SELECT COALESCE(MAX(sort_order), -1) as mo FROM tasks WHERE project_id = ? AND sprint_id = ? AND status = ?'
        ).get(project_id, id, src.status || 'todo')

        insertTask.run({
          id: genUniqueId(),
          project_id: project_id,
          sprint_id: id,
          title: src.title,
          desc: src.desc || '',
          status: src.status,
          priority: src.priority || 'medium',
          progress: 0,
          completed_at: null,
          sort_order: maxOrderResult.mo + 1,
          created_at: now
        })
      }
    }
  }

  res.json({ success: true, data: sprint })
})

// PUT /api/sprints/:id - 编辑 Sprint
app.put('/api/sprints/:id', (req, res) => {
  const id = req.params.id
  const { name, end_date, goal } = req.body
  const sprint = getSprintById.get(id)
  if (!sprint) return res.status(404).json({ success: false, message: 'Sprint不存在' })

  const updates = []
  const params = []
  if (name?.trim()) { updates.push('name = ?'); params.push(name.trim()) }
  if (end_date) { updates.push('end_date = ?'); params.push(end_date) }
  if (goal !== undefined) { updates.push('goal = ?'); params.push(goal) }

  if (updates.length > 0) {
    params.push(id)
    db.prepare(`UPDATE sprints SET ${updates.join(', ')} WHERE id = ?`).run(...params)
  }
  res.json({ success: true, data: getSprintById.get(id) })
})

// DELETE /api/sprints/:id - 删除 Sprint（级联删除该 Sprint 下所有任务及评论）
app.delete('/api/sprints/:id', (req, res) => {
  const id = req.params.id
  const sprint = getSprintById.get(id)
  if (!sprint) return res.status(404).json({ success: false, error: 'Sprint not found' })

  // 统计该 Sprint 下的任务数
  const taskInfo = db.prepare('SELECT COUNT(*) as cnt FROM tasks WHERE sprint_id = ?').get(id)
  const taskCount = taskInfo.cnt

  // 删除该 Sprint 下所有任务（FK CASCADE 自动删除关联的 comments）
  if (taskCount > 0) {
    db.prepare('DELETE FROM tasks WHERE sprint_id = ?').run(id)
  }

  // 删除 Sprint 本身
  db.prepare('DELETE FROM sprints WHERE id = ?').run(id)

  res.json({
    success: true,
    data: { deletedTasks: taskCount }
  })
})

// GET /api/sprints/:id/tasks - 获取某 Sprint 下所有任务
app.get('/api/sprints/:id/tasks', (req, res) => {
  const sprintId = req.params.id
  const tasks = db.prepare(
    'SELECT * FROM tasks WHERE sprint_id = ? ORDER BY sort_order ASC, created_at ASC'
  ).all(sprintId)
  res.json({ success: true, data: attachCommentCounts(tasks) })
})

// ==================== 任务接口 ====================

// GET /api/projects/:id/tasks - 获取项目任务（兼容保留）
app.get('/api/projects/:id/tasks', (req, res) => {
  const projectId = req.params.id
  const tasks = db.prepare(
    'SELECT * FROM tasks WHERE project_id = ? ORDER BY sort_order ASC, created_at ASC'
  ).all(projectId)
  res.json({ success: true, data: attachCommentCounts(tasks) })
})

// POST /api/tasks - 新建任务
app.post('/api/tasks', (req, res) => {
  const { project_id, title, desc, status, priority, progress, sprint_id, due_date } = req.body
  if (!title?.trim()) {
    return res.status(400).json({ success: false, message: '任务标题不能为空' })
  }

  const id = genUniqueId()
  const taskStatus = status || 'todo'
  const taskProgress = Math.max(0, Math.min(100, parseInt(progress) || 0))
  const now = new Date().toISOString()

  // 同列最大 sort_order
  const maxOrderResult = db.prepare(
    'SELECT COALESCE(MAX(sort_order), -1) as mo FROM tasks WHERE project_id = ? AND sprint_id = ? AND status = ?'
  ).get(project_id, sprint_id || null, taskStatus)

  const task = {
    id,
    project_id,
    sprint_id: sprint_id || null,
    title: title.trim(),
    desc: desc || '',
    status: taskStatus,
    priority: priority || 'medium',
    progress: taskProgress,
    completed_at: taskProgress >= 100 ? now : null,
    due_date: due_date || null,
    sort_order: maxOrderResult.mo + 1,
    created_at: now
  }

  db.prepare(`
    INSERT INTO tasks (id, project_id, sprint_id, title, desc, status, priority, progress, completed_at, sort_order, created_at)
    VALUES (@id, @project_id, @sprint_id, @title, @desc, @status, @priority, @progress, @completed_at, @sort_order, @created_at)
  `).run(task)

  res.json({ success: true, data: task })
})

// PUT /api/tasks/:id - 编辑任务
app.put('/api/tasks/:id', (req, res) => {
  const id = req.params.id
  const { title, desc, status, priority, progress, due_date } = req.body
  if (!title?.trim()) {
    return res.status(400).json({ success: false, message: '任务标题不能为空' })
  }

  const task = getTaskById.get(id)
  if (!task) return res.status(404).json({ success: false, message: '任务不存在' })

  const updates = ['title = ?', 'desc = ?']
  const params = [title.trim(), desc || '']

  if (status !== undefined) { updates.push('status = ?'); params.push(status) }
  if (priority !== undefined) { updates.push('priority = ?'); params.push(priority) }

  // 处理进度
  let newProgress = task.progress
  if (progress !== undefined) {
    newProgress = Math.max(0, Math.min(100, parseInt(progress) || 0))
    updates.push('progress = ?')
    params.push(newProgress)

    if (newProgress >= 100 && !task.completed_at) {
      updates.push('completed_at = ?')
      params.push(new Date().toISOString())
    } else if (newProgress < 100) {
      updates.push('completed_at = ?')
      params.push(null)
    }
  }

  // 处理计划完成时间
  if (due_date !== undefined) {
    updates.push('due_date = ?')
    params.push(due_date || null)
  }

  params.push(id)
  db.prepare(`UPDATE tasks SET ${updates.join(', ')} WHERE id = ?`).run(...params)
  res.json({ success: true, data: getTaskById.get(id) })
})

// PATCH /api/tasks/:id/status - 更新状态（拖拽）
app.patch('/api/tasks/:id/status', (req, res) => {
  const id = req.params.id
  const { status, sort_order } = req.body
  const task = getTaskById.get(id)
  if (!task) return res.status(404).json({ success: false, message: '任务不存在' })

  db.prepare('UPDATE tasks SET status = ?, sort_order = ? WHERE id = ?').run(status, sort_order ?? 0, id)
  res.json({ success: true, data: getTaskById.get(id) })
})

// PATCH /api/tasks/:id/progress - 更新任务进度
app.patch('/api/tasks/:id/progress', (req, res) => {
  const id = req.params.id
  const { progress } = req.body
  if (progress === undefined) {
    return res.status(400).json({ success: false, message: '缺少 progress 参数' })
  }

  const task = getTaskById.get(id)
  if (!task) return res.status(404).json({ success: false, message: '任务不存在' })

  const newProgress = Math.max(0, Math.min(100, parseInt(progress) || 0))
  const completedAt = newProgress >= 100 ? new Date().toISOString() : null

  db.prepare('UPDATE tasks SET progress = ?, completed_at = ? WHERE id = ?').run(newProgress, completedAt, id)
  res.json({ success: true, data: getTaskById.get(id) })
})

// PATCH /api/tasks/reorder - 批量更新排序
app.patch('/api/tasks/reorder', (req, res) => {
  const { orders } = req.body // [{id, status, sort_order}]
  if (!Array.isArray(orders)) {
    return res.status(400).json({ success: false, message: '参数格式错误' })
  }

  const updateStmt = db.prepare('UPDATE tasks SET status = ?, sort_order = ? WHERE id = ?')
  const updateMany = db.transaction((items) => {
    for (const { id, status, sort_order } of items) {
      updateStmt.run(status, sort_order, id)
    }
  })
  updateMany(orders)

  res.json({ success: true })
})

// DELETE /api/tasks/:id - 删除任务（级联删除评论）
app.delete('/api/tasks/:id', (req, res) => {
  const id = req.params.id
  const task = getTaskById.get(id)
  if (!task) return res.status(404).json({ success: false, message: '任务不存在' })

  // FK CASCADE 会自动删除 comments
  db.prepare('DELETE FROM tasks WHERE id = ?').run(id)
  res.json({ success: true })
})

// ==================== 评论接口 ====================

// GET /api/tasks/:id/comments - 获取任务评论
app.get('/api/tasks/:id/comments', (req, res) => {
  const taskId = req.params.id
  const comments = db.prepare(
    'SELECT * FROM comments WHERE task_id = ? ORDER BY created_at ASC'
  ).all(taskId)
  res.json({ success: true, data: comments })
})

// POST /api/tasks/:id/comments - 添加评论
app.post('/api/tasks/:id/comments', (req, res) => {
  const taskId = req.params.id
  const { content } = req.body
  if (!content?.trim()) {
    return res.status(400).json({ success: false, message: '评论内容不能为空' })
  }

  const task = getTaskById.get(taskId)
  if (!task) return res.status(404).json({ success: false, message: '任务不存在' })

  const id = genUniqueId()
  const now = new Date().toISOString()
  db.prepare(
    'INSERT INTO comments (id, task_id, content, created_at) VALUES (?, ?, ?, ?)'
  ).run(id, taskId, content.trim(), now)

  res.json({ success: true, data: { id, task_id: taskId, content: content.trim(), created_at: now } })
})

// PUT /api/comments/:id - 编辑评论
app.put('/api/comments/:id', (req, res) => {
  const id = req.params.id
  const { content } = req.body
  if (!content?.trim()) {
    return res.status(400).json({ success: false, message: '评论内容不能为空' })
  }

  const comment = getCommentById.get(id)
  if (!comment) return res.status(404).json({ success: false, message: '评论不存在' })

  const now = new Date().toISOString()
  db.prepare('UPDATE comments SET content = ?, updated_at = ? WHERE id = ?').run(content.trim(), now, id)
  res.json({ success: true, data: getCommentById.get(id) })
})

// DELETE /api/comments/:id - 删除评论
app.delete('/api/comments/:id', (req, res) => {
  const id = req.params.id
  db.prepare('DELETE FROM comments WHERE id = ?').run(id)
  res.json({ success: true })
})

// ==================== 导出接口 ====================

// GET /api/export - 数据导出
app.get('/api/export', (req, res) => {
  const projects = db.prepare('SELECT * FROM projects').all()
  // 解析 columns JSON
  const projectsParsed = projects.map(p => ({
    ...p,
    columns: JSON.parse(p.columns || '[]')
  }))

  const tasks = db.prepare('SELECT * FROM tasks').all()
  const sprints = db.prepare('SELECT * FROM sprints').all()
  const comments = db.prepare('SELECT * FROM comments').all()

  res.json({
    success: true,
    data: {
      projects: projectsParsed,
      tasks,
      sprints,
      comments,
      exported_at: new Date().toISOString()
    }
  })
})

// ==================== 启动服务 ====================
app.listen(PORT, () => {
  console.log(`✅ 服务已就绪，访问 http://localhost:${PORT}`)
})
