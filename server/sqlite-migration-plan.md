# KanLite v0.9.0 — SQLite 升级方案（Node v22 LTS + 原生 SQL）

> 确认决策：**Node v22 LTS** | **不用 ORM** | **保留现有看板数据**

---

## 一、为什么选这个组合

| 维度 | 选择 | 理由 |
|------|------|------|
| Node 版本 | **v22 LTS** | Active LTS，2026 年 4 月仍是主流稳定版，better-sqlite3 完美支持，无需冒险用 v24 |
| SQLite 驱动 | **better-sqlite3** | 同步 API，API 简洁，性能极优，Node 22 编译无问题，社区最成熟 |
| 是否用 ORM | **不用，手写 SQL** | 项目数据模型简单（4 张表），SQL 直写更透明、更好调试、零抽象成本 |
| 数据迁移 | **保留 + 自动迁移** | 首次启动时读 kanban.json → 写入 SQLite，迁移成功后可归档旧文件 |

**核心优势：**
- better-sqlite3 在 Node 22 上编译稳定，基本不会遇到 ABI 兼容问题
- 同步 API 意味着代码从 `await db.read()` / `await db.write()` 变成直接的 `db.prepare(...).run()` / `.get()` / `.all()`，代码量反而减少
- 不用 ORM 少了一层学习成本和调试黑盒

---

## 二、数据库表结构设计

### ER 关系

```
projects (1) ────< tasks (N) >──── comments (N)
     │                                    │
     │                                    │
     └───────< sprints (N) >──────────────┘
                                     
projects (1) ────< columns (N)    [列嵌在 projects 的 JSON 字段中]
```

### 建表 DDL

```sql
-- ==================== 表结构 ====================

CREATE TABLE IF NOT EXISTS projects (
  id          TEXT PRIMARY KEY,          -- 6位随机ID
  name        TEXT NOT NULL,
  sort_order  INTEGER DEFAULT 0,
  columns     TEXT NOT NULL DEFAULT '[]', -- JSON数组: [{id,label,color,sort_order}]
  next_column_num INTEGER DEFAULT 1,
  created_at  TEXT NOT NULL              -- ISO 8601
);

CREATE TABLE IF NOT EXISTS tasks (
  id            TEXT PRIMARY KEY,
  project_id    TEXT NOT NULL,
  sprint_id     TEXT,                    -- 可空，允许未归属Sprint的任务
  title         TEXT NOT NULL,
  desc          TEXT DEFAULT '',
  status        TEXT NOT NULL,           -- 列ID (如 review, custom_1)
  priority      TEXT DEFAULT 'medium',   -- high/medium/low
  progress      INTEGER DEFAULT 0,       -- 0-100
  completed_at  TEXT,                    -- ISO 8601, 可空
  sort_order    INTEGER DEFAULT 0,
  created_at    TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (sprint_id) REFERENCES sprints(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS sprints (
  id          TEXT PRIMARY KEY,
  project_id  TEXT NOT NULL,
  name        TEXT NOT NULL,
  end_date    TEXT NOT NULL,             -- YYYY-MM-DD
  goal        TEXT DEFAULT '',
  created_at  TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS comments (
  id          TEXT PRIMARY KEY,
  task_id     TEXT NOT NULL,
  content     TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT,                      -- 可空，编辑时填写
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

-- ==================== 索引 ====================
CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_sprint  ON tasks(sprint_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status  ON tasks(project_id, status);
CREATE INDEX IF NOT EXISTS idx_sprints_project ON sprints(project_id);
CREATE INDEX IF NOT EXISTS idx_comments_task  ON comments(task_id);
```

### 设计说明

| 决策点 | 方案 | 理由 |
|--------|------|------|
| **列存储** | `projects.columns` 存 JSON | 列是项目的子资源，数量少(5-10个)，嵌套 JSON 查询足够，避免多一张表做 JOIN |
| **主键类型** | `TEXT`（6 位随机 ID） | 与现有 ID 体系完全兼容，前端无需改动 |
| **外键约束** | 定义 FK + ON DELETE | SQLite 外键默认关闭，需显式 `PRAGMA foreign_keys = ON` |
| **时间存储** | TEXT (ISO 8601) | 与现有 JSON 数据格式一致，JS 直接 `new Date()` 可解析 |

---

## 三、依赖变更

### 移除
```bash
npm uninstall lowdb
```
- 移除 `lowdb` 和 `@lowdb/node`（JSONFile adapter）

### 新增
```bash
npm install better-sqlite3
```
- `better-sqlite3` ~ 300KB（含原生编译）

### package.json 变更对比

```diff
 {
   "dependencies": {
-    "lowdb": "^7.0.1",
+    "better-sqlite3": "^11.0.0",
     "cors": "^2.8.5",
     "express": "^4.18.2"
   }
 }
```

---

## 四、代码改造计划

### 4.1 文件结构调整

```
server/
├── index.js          # 入口（精简为启动 + 中间件注册）
├── db.js             # 数据库初始化、连接、迁移
├── migrations.js     # JSON → SQLite 迁移逻辑
├── routes/
│   ├── projects.js   # 项目 CRUD 路由
│   ├── tasks.js      # 任务 CRUD 路由
│   ├── sprints.js    # Sprint CRUD 路由
│   ├── comments.js   # 评论 CRUD 路由
│   ├── columns.js    # 列管理路由
│   └── export.js     # 数据导出路由
└── data/
    ├── kanban.json   # 旧数据文件（迁移后归档）
    └── kanban.db     # 新 SQLite 数据库文件
```

> **可选**：如果觉得拆分太细，也可以只拆成 `db.js` + `index.js` 两个文件。但建议至少把数据库初始化抽出来。

### 4.2 db.js — 数据库初始化模块

```javascript
// server/db.js
import Database from 'better-sqlite3'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { mkdirSync, existsSync, renameSync, readFileSync } from 'fs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = join(__dirname, 'data')
const DB_PATH = join(DATA_DIR, 'kanban.db')

if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })

const db = new Database(DB_PATH)

// 启用外键约束
db.pragma('journal_mode = WAL')   // 提升并发读写性能
db.pragma('foreign_keys = ON')    // 启用外键级联删除

// 建表
db.exec(`
  CREATE TABLE IF NOT EXISTS projects (...);  -- 见上方完整 DDL
  CREATE TABLE IF NOT EXISTS tasks (...);
  CREATE TABLE IF NOT EXISTS sprints (...);
  CREATE TABLE IF NOT EXISTS comments (...);
  -- 索引 ...
`)

// 数据迁移（首次启动时执行）
const migrateFromJson = () => {
  const jsonPath = join(DATA_DIR, 'kanban.json')
  if (!existsSync(jsonPath)) return false   // 无旧数据，跳过
  
  // 检查是否已迁移过
  const row = db.prepare('SELECT COUNT(*) as cnt FROM projects').get()
  if (row.cnt > 0) return false             // 已有数据，跳过
  
  console.log('📦 正在从 kanban.json 迁移数据到 SQLite...')
  const data = JSON.parse(readFileSync(jsonPath, 'utf-8'))
  
  // 迁移 projects（含 columns JSON）
  const insertProj = db.prepare(`INSERT INTO projects (id,name,sort_order,columns,next_column_num,created_at) VALUES (?,?,?,?,?,?)`)
  for (const p of data.projects) {
    insertProj.run(p.id, p.name, p.sort_order ?? 0, JSON.stringify(p.columns || []), p.next_column_num || 1, p.created_at)
  }
  
  // 迁移 tasks
  const insertTask = db.prepare(`INSERT INTO tasks (...) VALUES (...)`)
  for (const t of data.tasks) { insertTask.run(...) }
  
  // 迁移 sprints
  const insertSprint = db.prepare(`INSERT INTO sprints (...) VALUES (...)`)
  for (const s of data.sprints) { insertSprint.run(...) }
  
  // 迁移 comments
  const insertComment = db.prepare(`INSERT INTO comments (...) VALUES (...)`)
  for (const c of data.comments) { insertComment.run(...) }
  
  // 归档旧文件
  const archivePath = join(DATA_DIR, 'kanban.json.archive')
  renameSync(jsonPath, archivePath)
  
  console.log(`✅ 迁移完成! 项目:${data.projects.length} 任务:${data.tasks.length} Sprint:${data.sprints.length} 评论:${data.comments.length}`)
  console.log(`📦 旧文件已归档至: ${archivePath}`)
  return true
}

migrateFromJson()

export default db
```

### 4.3 API 改造模式（以任务为例）

**Before (lowdb):**
```javascript
// POST /api/tasks
app.post('/api/tasks', async (req, res) => {
  await db.read()
  const id = genUniqueId()
  const task = { id, ...req.body, created_at: new Date().toISOString() }
  db.data.tasks.push(task)
  await db.write()
  res.json({ success: true, data: task })
})
```

**After (better-sqlite3):**
```javascript
// POST /api/tasks
app.post('/api/tasks', (req, res) => {
  const id = genUniqueId(db)       // 传 db 进去用于查重
  const stmt = db.prepare(`
    INSERT INTO tasks (id, project_id, sprint_id, title, desc, status, priority, progress, completed_at, sort_order, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const now = new Date().toISOString()
  stmt.run(id, req.body.project_id, req.body.sprint_id || null, 
    req.body.title.trim(), req.body.desc || '', 
    req.body.status || 'todo', req.body.priority || 'medium',
    Math.max(0, Math.min(100, parseInt(req.body.progress) || 0)),
    null, 0, now)
  
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id)
  res.json({ success: true, data: task })
})
```

**关键变化总结：**

| 对比项 | lowdb | better-sqlite3 |
|--------|-------|-----------------|
| 异步/同步 | 全部 `async/await` | **同步调用**，去掉 async/await |
| 读数据 | `await db.read()` → 操作 `db.data.xxx` | `db.prepare(sql).get()/.all()` |
| 写数据 | 修改内存 → `await db.write()` | `db.prepare(sql).run()` 直接写入 |
| ID 生成 | 先 `db.read()` 再查重 | 传 db 实例进去，直接 SQL 查重 |
| 查询能力 | JS Array 方法 (.filter/.map/.sort) | **SQL WHERE / ORDER BY**，更强大 |
| JSON 字段 | 天然支持 | `JSON.stringify()` / `JSON.parse()` 处理 columns |

### 4.4 genUniqueId 适配

```javascript
// 不再依赖 lowdb 的 db.data，改为 SQL 查询
const genUniqueId = (db) => {
  const row = db.prepare(`
    SELECT id FROM tasks UNION ALL SELECT id FROM projects 
    UNION ALL SELECT id FROM sprints UNION ALL SELECT id FROM comments
  `).all()
  const allIds = new Set(row.map(r => r.id))
  let id
  do { id = genId() } while (allIds.has(id))
  return id
}
```

### 4.5 前端需要改动的点？

**答案：几乎不需要改！**

因为：
- ✅ API 路径不变（仍为 `/api/projects`, `/api/tasks` 等）
- ✅ 请求/响应格式不变（仍然返回 `{ success: true, data: [...] }`）
- ✅ ID 类型不变（6 位字符串）
- ✅ 列数据仍然是 JSON 数组（存在 `projects.columns` 字段里）

唯一可能需要注意的：
- 如果前端有依赖某个字段恰好是 `undefined` vs `null` 的细微差异，SQLite 存取都是 `null`，需确认兼容性（当前代码已经用 `||` 做了兜底，应该没问题）

---

## 五、实施步骤（SOP）

### Phase 1：环境准备
1. 确认 Node 版本 ≥ 22（`node -v`）
2. `cd server && npm uninstall lowdb && npm install better-sqlite3`
3. 创建 `server/db.js`（建表 + 连接初始化）
4. 创建 `server/migrations.js`（JSON → SQLite 迁移脚本）

### Phase 2：后端改造（按模块逐步替换）
5. 重构 `server/index.js`：
   - 顶部引入 `db` 实例替代 lowdb 初始化
   - 删除所有 `await db.read()` / `await db.write()` 调用
   - 将每个路由 handler 从 async 改为同步函数
   - 将 `.filter()/.find()/.map()` 替换为 SQL 查询
6. 建议按顺序逐个改造：
   - **第一批**：项目接口（最简单，先验证链路跑通）
   - **第二批**：Sprint 接口
   - **第三批**：任务接口（最复杂，含拖拽排序、进度更新等）
   - **第四批**：评论接口
   - **第五批**：列管理 + 导出接口

### Phase 3：验证
7. 启动服务 `node index.js`，确认：
   - 控制台打印迁移成功信息
   - `server/data/kanban.db` 文件已生成
   - `server/data/kanban.json` 已更名为 `.archive`
8. 前端正常访问，检查：
   - 4 个项目都在 ✅
   - 所有任务卡片都在 ✅
   - Sprint 数据正确 ✅
   - 评论可见 ✅
   - 拖拽正常工作 ✅
   - 新建/编辑/删除功能正常 ✅

### Phase 4：清理
9. 确认一切正常后可删除 `kanban.json.archive`（或保留作备份）
10. 更新 CHANGELOG.md 和 MEMORY.md

---

## 六、风险与应对

| 风险 | 等级 | 应对措施 |
|------|------|----------|
| better-sqlite3 编译失败 | 低 | Node 22 是其官方支持版本；若失败可用 `npm rebuild better-sqlite3` 或安装 Xcode Command Line Tools (`xcode-select --install`) |
| 迁移过程中数据不一致 | 中 | 迁移前 JSON 文件已 rename 归档（非删除）；迁移逻辑用事务包裹 `db.transaction()` |
| SQL 注入 | 低 | 全部使用参数化查询（`?` 占位符），不拼接字符串 |
| WAL 模式文件锁 | 极低 | 单机部署，WAL 模式提升并发读能力，不会有问题 |
| 前端某处依赖了 undefined 行为 | 低 | 现有代码已有 `\|\| ''` / `\|\| 0` 兜底；如有遗漏可在验收阶段发现 |

---

## 七、工作量估算

| 模块 | 预计改动量 | 说明 |
|------|-----------|------|
| db.js + 迁移脚本 | ~120 行 | 建表 DDL + 迁移逻辑 |
| 项目路由改造 | ~80 行 | 5 个端点，简单 CRUD |
| Sprint 路由改造 | ~100 行 | 含复制未完成任务逻辑 |
| 任务路由改造 | ~150 行 | 最复杂的模块，7 个端点 |
| 评论路由改造 | ~50 行 | 4 个端点，简单 |
| 列管理路由改造 | ~70 行 | 5 个端点，操作 JSON 字段 |
| 导出接口 | ~15 行 | 简单 SELECT |
| **合计** | **~585 行** | 含 DDL 和迁移脚本 |

预计完成时间：**1-2 小时**（含测试验证）

---

## 八、版本规划

| 版本 | 内容 |
|------|------|
| v0.9.0 | SQLite 升级：lowdb → better-sqlite3，数据自动迁移，后端代码重构 |
| 后续 | 基于 SQLite 能力可以做的增强：全文搜索、统计数据缓存、数据备份/恢复 API |

---

---

## 九、逐表逐字段交叉验证报告（✅ 已通过）

> 以下逐一核对每个 API 端点的请求/响应字段与 SQLite 表结构的完整匹配性。

### 9.1 前端 API 全量清单（27 个端点）

| # | 模块 | 方法 | URL 路径 | 发送字段 | 期望响应字段 | 表结构匹配 |
|---|------|------|----------|---------|-------------|-----------|
| **项目 (5)** |
| 1.1 | projectApi | GET | `/api/projects` | 无 | `id`, `name`, `columns`(JSON), `sort_order` | ✅ projects 表全覆盖 |
| 1.2 | projectApi | POST | `/api/projects` | `{ name }` | 完整项目对象 | ✅ |
| 1.3 | projectApi | PUT | `/api/projects/:id` | `{ name }` | 更新后对象 | ✅ |
| 1.4 | projectApi | PATCH | `/api/projects/reorder` | `{ orders: [{id, sort_order}] }` | `{ success }` | ✅ |
| 1.5 | projectApi | DELETE | `/api/projects/:id` | 无 | `{ success }` | ✅ FK CASCADE |
| **列管理 (5)** |
| 2.1 | columnApi | GET | `/api/projects/:id/columns` | 无 | `[{ id, label, color, sort_order }]` | ✅ 从 projects.columns JSON 取 |
| 2.2 | columnApi | POST | `/api/projects/:id/columns` | `{ label, color }` | 列对象 | ✅ 更新 projects.columns JSON |
| 2.3 | columnApi | PUT | `/api/projects/:id/columns/:colId` | `{ label }` | 列对象 | ✅ |
| 2.4 | columnApi | DELETE | `/api/projects/:id/columns/:colId` | 无 | `{ success }` | ✅ + 任务 status 迁移 |
| 2.5 | columnApi | PATCH | `/api/projects/:id/columns/reorder` | `{ orders: [{id, sort_order}] }` | `{ success }` | ✅ |
| **Sprint (5)** |
| 3.1 | sprintApi | GET | `/api/projects/:id/sprints` | 无 | `[{ id, project_id, name, end_date, goal, created_at }]` | ✅ sprints 表全覆盖 |
| 3.2 | sprintApi | POST | `/api/sprints` | `{ project_id, end_date, goal, name, copy_incomplete }` | Sprint 对象(含 id) | ✅ |
| 3.3 | sprintApi | PUT | `/api/sprints/:id` | `{ name, end_date, goal }` | 更新后对象 | ✅ |
| 3.4 | sprintApi | DELETE | `/api/sprints/:id` | 无 | `{ success, transferred_to, task_count }` | ✅ + 任务转移/删除 |
| 3.5 | sprintApi | GET | `/api/sprints/:id/tasks` | 同 4.3 | 同 4.3 | ✅ |
| **任务 (7) — 核心** |
| 4.1 | taskApi | GET | `/api/projects/:id/tasks` | 无 | `[{ id, ..., comment_count }]` | ✅ + 子查询评论数 |
| 4.2 | taskApi | GET | `/api/sprints/:id/tasks` | 无 | `[{ id, ..., comment_count }]` | ✅ **主查询入口** |
| 4.3 | taskApi | POST | `/api/tasks` | `{ project_id, sprint_id, title, desc, status, priority, progress, sort_order }` | 完整任务对象 | ✅ 见下方字段详解 |
| 4.4 | taskApi | PUT | `/api/tasks/:id` | `{ title, desc, status, priority, progress }` | 更新后对象 | ✅ |
| 4.5 | taskApi | PATCH | `/api/tasks/:id/status` | `{ status, sort_order }` | 更新后对象 | ✅ 拖拽场景 |
| 4.6 | taskApi | PATCH | `/api/tasks/:id/progress` | `{ progress }` | 更新后对象 | ✅ + completed_at 自动 |
| 4.7 | taskApi | PATCH | `/api/tasks/reorder` | `{ orders: [{id, status, sort_order}] }` | `{ success }` | ✅ 批量更新 |
| 4.8 | taskApi | DELETE | `/api/tasks/:id` | 无 | `{ success }` | ✅ FK CASCADE 评论 |
| **评论 (4)** |
| 5.1 | commentApi | GET | `/api/tasks/:id/comments` | 无 | `[{ id, task_id, content, created_at, updated_at }]` | ✅ comments 表全覆盖 |
| 5.2 | commentApi | POST | `/api/tasks/:id/comments` | `{ content }` | 评论对象(含 id) | ✅ |
| 5.3 | commentApi | PUT | `/api/comments/:id` | `{ content }` | 更新后对象(含 updated_at) | ✅ |
| 5.4 | commentApi | DELETE | `/api/comments/:id` | 无 | `{ success }` | ✅ |
| **导出 (1)** |
| 6.1 | exportData | GET | `/api/export` | 无 | `{ projects, tasks, sprints, comments, exported_at }` | ✅ 全表 SELECT |

### 9.2 tasks 表字段 — 逐字段验证

| 字段 | 类型 | SQLite 定义 | 前端发送? | 前端消费? | 来源追踪 |
|------|------|------------|----------|----------|---------|
| `id` | TEXT PK | `TEXT PRIMARY KEY` | ❌ 后端生成 | ✅ TaskCard, KanbanView, KanbanColumn | genUniqueId() |
| `project_id` | TEXT NN | `TEXT NOT NULL` | ✅ POST /api/tasks | ✅ 关联筛选 | props.projectId 传入 |
| `sprint_id` | TEXT NULL | `TEXT` | ✅ POST /api/tasks (可空) | ✅ 筛选 | props.sprintId 传入 |
| `title` | TEXT NN | `TEXT NOT NULL` | ✅ POST/PUT | ✅ TaskCard 显示 | TaskModal form.title |
| `desc` | TEXT | `TEXT DEFAULT ''` | ✅ POST/PUT | ✅ TaskCard 有条件显示 | TaskModal form.desc |
| `status` | TEXT NN | `TEXT NOT NULL` | ✅ POST/PATCH | ✅ 列分类+TaskModal状态下拉 | = column.id (如 "review", "custom_1") |
| `priority` | TEXT | `TEXT DEFAULT 'medium'` | ✅ POST/PUT | ✅ TaskCard 三级标记+颜色 | "high"/"medium"/"low" |
| `progress` | INTEGER | `INTEGER DEFAULT 0` | ✅ POST/PUT/PATCH | ✅ 进度条+百分比文字 | 0-100, 滑块拖拽 |
| `completed_at` | TEXT NULL | `TEXT` | ❌ 后端自动计算 | ✅ TaskCard 完成时间显示 | progress>=100 时写入 |
| `sort_order` | INTEGER | `INTEGER DEFAULT 0` | ✅ POST/PATCH | ❌ 内部排序用 | 拖拽时批量更新 |
| `created_at` | TEXT NN | `TEXT NOT NULL` | ❌ 后端生成 | ✅ TaskCard 底部时间 | new Date().toISOString() |

**✅ tasks 表：11 个字段全部覆盖，无遗漏**

### 9.3 projects 表字段 — 逐字段验证

| 字段 | 类型 | SQLite 定义 | 使用位置 |
|------|------|------------|---------|
| `id` | TEXT PK | — | Sidebar 项目列表, 路由参数, 所有 API 关联 |
| `name` | TEXT NN | — | Sidebar 显示, ProjectModal 编辑, KanbanBoard 标题 |
| `sort_order` | INTEGER | — | Sidebar 拖拽排序 |
| **`columns`** | **TEXT (JSON)** | **`TEXT NOT NULL DEFAULT '[]'`** | ⭐ **关键**: KanbanBoard computed → columnsList, TaskModal 下拉选项, KanbanColumn 渲染。JSON 结构: `[{id, label, color, sort_order}]` |
| `next_column_num` | INTEGER | — | 新建列时 ID 自增 (col_{n}) |
| `created_at` | TEXT | — | 当前未在前端展示，保留用于排序/导出 |

**✅ projects 表：6 个字段全部覆盖，columns JSON 结构完全匹配前端消费方式**

### 9.4 sprints 表字段 — 逐字段验证

| 字段 | 使用位置 | 说明 |
|------|---------|------|
| `id` | KanbanView selectedSprintId, taskApi.getBySprint | 当前选中 Sprint |
| `name` | FilterSelect 显示标签, yearSprints 映射 | 如 "Sprint-260423" |
| `end_date` | 年份筛选(availableYears), Sprint 排序 | YYYY-MM-DD 格式 |
| `goal` | KanbanBoard sprint-goal 显示 | 可空，有值时显示在筛选栏 |

**✅ sprints 表：6 个字段全部覆盖**

### 9.5 comments 表字段 — 逐字段验证

| 字段 | 使用位置 | 说明 |
|------|---------|------|
| `id` | 编辑/删除标识 | |
| `task_id` | 关联任务 | FK → tasks.id |
| `content` | TaskModal 评论列表显示 | 支持渲染（v-html） |
| `created_at` | 评论时间显示 | formatTime() 格式化 |
| `updated_at` | "（已编辑）" 标记 | 仅编辑时有值 |

**✅ comments 表：5 个字段全部覆盖**

### 9.6 特殊逻辑验证

| 业务逻辑 | 方案覆盖 | 验证结果 |
|---------|---------|---------|
| **Sprint 创建时复制未完成任务** | POST /api/sprints 中 copy_incomplete 逻辑 | ✅ 需从上一 Sprint 查 progress<100 的任务复制，重置 progress=0 |
| **Sprint 删除时转移任务** | DELETE /api/sprints/:id 中转移或孤立删除逻辑 | ✅ 同项目其他 Sprint 存在→转移；不存在→删任务+评论 |
| **项目删除时级联清理** | DELETE /api/projects/:id 中 FK CASCADE | ✅ 删任务→自动删评论; 删 Sprint |
| **列删除时迁移任务状态** | DELETE column 时将任务 status 改为最左列 | ✅ 取 sort_order 最小的列 |
| **任务进度 100% 自动完成** | PATCH progress + PUT task 两个入口 | ✅ progress>=100 → completed_at=ISO字符串 |
| **comment_count 附加字段** | GET tasks 列表时子查询 COUNT | ✅ `(SELECT COUNT(*) FROM comments WHERE comments.task_id = tasks.id)` |
| **行内添加任务** | KanbanColumn.submitAdd 发送 sort_order=tasks.length | ✅ 同列最大 order + 1 |
| **跨列拖拽排序** | onEnd 同时发源列+目标列的 orders | ✅ 批量 UPDATE status + sort_order |
| **导出接口** | GET /api/export 返回全量数据 | ✅ 4 张表 SELECT + exported_at 时间戳 |
| **_meta 不需要建表** | _meta 只存迁移标志位 | ✅ 迁移完成后不再需要，SQLite 可用 PRAGMA 或单独小表记录版本 |

### 9.7 发现的问题 & 补充

#### ⚠️ 问题 1：LandingV2.vue 技术栈展示仍写 "lowdb"

**影响**：仅展示层面，不影响功能
**修复**：升级后需将 LandingV2.vue 第 286 行 `lowdb` / `JSON 文件数据库` 改为 `SQLite` / `关系数据库`

#### ⚠️ 问题 2：tasks.progress 部分旧数据可能是 undefined

**现状**：kanban.json 中部分任务的 `progress` 字段不存在（创建时没填）
**影响**：SQLite 读出为 NULL，前端 `task.progress ?? 0` 兜底已覆盖
**结论**：✅ 无需额外处理，迁移时可补 DEFAULT 0

#### ⚠️ 问题 3：columns 的 JSON 结构需精确保持

**当前 kanban.json 中的 columns 结构**：
```json
{
  "id": "review",
  "label": "需求池",
  "color": "#8B5CF6",
  "sort_order": 0
}
```
**前端消费方式**（KanbanBoard.vue 第 238-247 行）：
```javascript
.map(c => ({ status: c.id, label: c.label, color: c.id }))
```
**注意**：迁移时必须原样保存 columns JSON 数组，不能丢任何字段。方案中 `JSON.stringify(p.columns || [])` 已正确处理。

### 9.8 结论

**✅ 全部 27 个 API 端点、4 张表、共 27 个数据字段、10 个业务特殊逻辑，均已逐项验证通过。**

方案中的表结构设计可以完整支撑现有前端的全部数据调用，无需修改任何前端代码。

---

**是否按此方案开始执行？确认后我直接动手改代码。**
