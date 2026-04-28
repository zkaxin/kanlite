# KanLite 一人一库方案设计文档

> 状态：**规划中**（待 v0.12.0 ~ v0.15.0 完成后实施）  
> 日期：2026-04-27  
> 关联文档：`docs/auth-and-data-isolation-design.md`

---

## 一、背景与目标

### 1.1 为什么做一人一库

当前 v0.12.0 采用"共享库 + `creator_id` 字段隔离"（逻辑隔离）。虽然通过 SQL WHERE 过滤实现了数据隔离，但本质上所有用户的数据仍存储在同一个 SQLite 文件里。

**一人一库（物理隔离）的核心收益：**

| 维度 | 当前方案（逻辑隔离） | 一人一库（物理隔离） |
|------|-------------------|-------------------|
| **安全性** | SQL WHERE 过滤，若逻辑漏洞则数据泄露 | 文件级隔离，A 用户连 B 用户的文件路径都碰不到 |
| **隐私合规** | 所有人的数据在一个文件里 | 每人独立文件，物理不可见 |
| **备份** | 需要按 creator_id 筛选导出 | 复制一个 .db 文件 = 完整备份 |
| **删除账号** | 需要 DELETE + 级联清理 | 删除 .db 文件，彻底干净 |
| **性能隔离** | 用户 A 的大查询可能锁影响用户 B | 完全独立，互不干扰 |
| **技术匹配** | — | SQLite 天然单文件，一人一库开销几乎为零 |

### 1.2 目标

- 每个注册用户拥有独立的 SQLite 数据库文件
- 个人项目与协作项目均由同一套机制管理，无需迁移数据
- 与现有 JWT 认证体系无缝衔接
- 为未来团队协作预留完整的扩展路径

---

## 二、整体架构

### 2.1 文件结构

```
server/data/
├── global.db              ← 全局库（认证数据：users / refresh_tokens / email_verify_codes）
└── users/
    ├── u_A1B2C3.db        ← Alice 用户库（项目 + 任务 + Sprint + 评论 + 共享索引）
    ├── u_D4E5F6.db        ← Bob 用户库
    └── u_Kt9mPx.db        ← Charlie 用户库
```

**两种库的职责分离：**

| 库 | 内容 | 说明 |
|----|------|------|
| `global.db` | users / refresh_tokens / email_verify_codes | 登录时尚不知道用户 ID，必须在全局库查 |
| `u_xxx.db` | projects / tasks / sprints / comments / shared_projects | 登录后所有业务操作都走用户库 |

### 2.2 核心设计原则

> **库就是人，人就是库。**

- 用户创建的所有项目、任务、Sprint、评论，**永远存在该用户的库里，不移动**
- 其他人被邀请进来时，通过 `shared_projects` 索引路由到项目创建者的库去读写
- 个人项目和协作项目的区别：**只在于有没有其他人的 `shared_projects` 记录指向它**
- 没有"升级/降级/迁移"的概念

---

## 三、数据库设计

### 3.1 全局库 `global.db`

仅保留认证相关的三张表，与 v0.12.0 完全一致，**不变**：

```sql
-- 用户基本信息
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  display_name  TEXT,
  avatar_url    TEXT,
  provider      TEXT DEFAULT 'email',
  google_id     TEXT UNIQUE,
  email_verified INTEGER DEFAULT 0,
  created_at    TEXT NOT NULL,
  updated_at    TEXT
);

-- Refresh Token（HttpOnly Cookie）
CREATE TABLE IF NOT EXISTS refresh_tokens (
  token      TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 邮箱验证码
CREATE TABLE IF NOT EXISTS email_verify_codes (
  id         TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  code       TEXT NOT NULL,
  purpose    TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used       INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);
```

### 3.2 用户库 `u_xxx.db`

每个用户的专属库，包含业务数据表，**新增 `shared_projects` 表**：

```sql
-- 项目（不再需要 creator_id，因为整个库都是这个人的）
CREATE TABLE IF NOT EXISTS projects (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  color      TEXT DEFAULT '#6239F6',
  columns    TEXT DEFAULT '[]',
  sort_order INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);

-- 任务（与现有结构完全一致）
CREATE TABLE IF NOT EXISTS tasks (
  id           TEXT PRIMARY KEY,
  project_id   TEXT NOT NULL,
  sprint_id    TEXT,
  title        TEXT NOT NULL,
  description  TEXT DEFAULT '',
  status       TEXT DEFAULT 'todo',
  priority     TEXT DEFAULT 'medium',
  progress     INTEGER DEFAULT 0,
  due_date     TEXT,
  sort_order   INTEGER DEFAULT 0,
  created_at   TEXT NOT NULL,
  completed_at TEXT,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- Sprint（与现有结构完全一致）
CREATE TABLE IF NOT EXISTS sprints (
  id         TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name       TEXT NOT NULL,
  end_date   TEXT NOT NULL,
  goal       TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 评论（与现有结构完全一致）
CREATE TABLE IF NOT EXISTS comments (
  id         TEXT PRIMARY KEY,
  task_id    TEXT NOT NULL,
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

-- ★ 新增：协作项目索引（指向其他用户的库）
CREATE TABLE IF NOT EXISTS shared_projects (
  id         TEXT PRIMARY KEY,          -- 项目 ID（同 projects.id）
  db_path    TEXT NOT NULL,             -- 指向项目拥有者的 .db 文件路径
  role       TEXT NOT NULL DEFAULT 'editor',  -- 'admin' | 'editor' | 'viewer'
  owner_id   TEXT NOT NULL,             -- 项目拥有者的 user_id（便于展示）
  joined_at  TEXT NOT NULL
);
```

> **为什么去掉 `creator_id`？**  
> 整个用户库属于这个用户，库里的每条 project 天然就是这个人创建的，不需要冗余字段。

### 3.3 新旧架构对比

| 字段/表 | v0.12.0（共享库） | 一人一库 | 说明 |
|---------|-----------------|---------|------|
| `projects.creator_id` | ✅ 必须有 | ❌ 去掉 | 整个库都是这个人的，不需要 |
| `team_members` 表 | 规划中（JOIN projects） | ❌ 替换 | 用 `shared_projects` 索引表替代 |
| `shared_projects` 表 | ❌ 无 | ✅ 新增 | 协作项目的路由索引 |
| 归属校验 | `WHERE creator_id = req.userId` | 直接查，无需 WHERE | 库即用户，无需额外过滤 |

---

## 四、数据库工厂与连接管理

### 4.1 db-factory.js

```javascript
// server/db-factory.js
import Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'

const DATA_DIR = process.env.DATA_DIR || './data'
const GLOBAL_DB_PATH = path.join(DATA_DIR, 'global.db')
const USERS_DIR = path.join(DATA_DIR, 'users')

// LRU 缓存（最多同时持有 200 个连接）
const MAX_OPEN = 200
const cache = new Map()
const accessOrder = []

function lruGet(key) {
  if (!cache.has(key)) return null
  // 更新访问顺序
  const idx = accessOrder.indexOf(key)
  if (idx > -1) accessOrder.splice(idx, 1)
  accessOrder.push(key)
  return cache.get(key)
}

function lruSet(key, db) {
  if (cache.size >= MAX_OPEN) {
    // 淘汰最久未使用的连接
    const oldest = accessOrder.shift()
    const oldDb = cache.get(oldest)
    if (oldDb) oldDb.close()
    cache.delete(oldest)
  }
  cache.set(key, db)
  accessOrder.push(key)
}

/** 获取全局认证库 */
export function getGlobalDb() {
  return getDbByPath(GLOBAL_DB_PATH)
}

/** 根据 userId 获取用户库（自动创建） */
export function getUserDb(userId) {
  const dbPath = path.join(USERS_DIR, `u_${userId}.db`)
  return getDbByPath(dbPath)
}

/** 根据文件路径获取库（带缓存） */
export function getDbByPath(dbPath) {
  const cached = lruGet(dbPath)
  if (cached) return cached

  // 确保目录存在
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })

  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  // 根据路径类型初始化 Schema
  if (dbPath === GLOBAL_DB_PATH) {
    initGlobalSchema(db)
  } else {
    initUserSchema(db)
  }

  lruSet(dbPath, db)
  return db
}
```

### 4.2 中间件改造

```javascript
// middleware/auth.js（改造后）
import jwt from 'jsonwebtoken'
import { getGlobalDb, getUserDb } from '../db-factory.js'

export function authMiddleware(req, res, next) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: '未登录' })
  }
  try {
    const payload = jwt.verify(header.slice(7), process.env.JWT_SECRET)
    req.userId = payload.sub
    req.userEmail = payload.email
    req.globalDb = getGlobalDb()        // 认证相关操作
    req.userDb = getUserDb(payload.sub) // 业务数据操作
    next()
  } catch {
    res.status(401).json({ success: false, message: 'token 已过期' })
  }
}
```

### 4.3 项目路由中间件（协作核心）

```javascript
// middleware/project-db.js
import { getDbByPath } from '../db-factory.js'

/**
 * 根据 projectId 决定使用哪个 db
 * - 个人项目 → req.userDb（自己的库）
 * - 协作项目 → shared_projects 索引 → 拥有者的库
 */
export function resolveProjectDb(req, res, next) {
  const projectId = req.params.id || req.params.projectId
  if (!projectId) return next()

  // ① 先查自己的库
  let project = req.userDb
    .prepare('SELECT id FROM projects WHERE id = ?')
    .get(projectId)

  if (project) {
    req.projectDb = req.userDb
    req.projectRole = 'admin'   // 自己的项目，永远是 admin
    return next()
  }

  // ② 查 shared_projects 索引（被邀请加入的项目）
  const ref = req.userDb
    .prepare('SELECT * FROM shared_projects WHERE id = ?')
    .get(projectId)

  if (!ref) {
    return res.status(403).json({ success: false, message: '无权访问此项目' })
  }

  // ③ 打开项目拥有者的库
  req.projectDb = getDbByPath(ref.db_path)
  req.projectRole = ref.role

  // ④ viewer 只读保护
  if (!['GET', 'HEAD'].includes(req.method) && ref.role === 'viewer') {
    return res.status(403).json({ success: false, message: '您是查看者，无法修改' })
  }

  next()
}
```

---

## 五、API 层改造

### 5.1 改造幅度（很小）

从共享库迁移到一人一库后，API 层的改动只有两点：

1. **去掉所有 `WHERE creator_id = ?`** — 直接查，因为整个库都是自己的
2. **去掉归属校验** — 不需要验证 `creator_id === req.userId`，库即归属

**改造前后对比：**

```javascript
// ===== 改造前（v0.12.0 共享库）=====
app.get('/api/projects', authMiddleware, (req, res) => {
  const rows = db.prepare(
    'SELECT * FROM projects WHERE creator_id = ? ORDER BY sort_order'
  ).all(req.userId)  // ← 必须加 WHERE
  res.json({ success: true, data: rows })
})

app.delete('/api/projects/:id', authMiddleware, (req, res) => {
  // 必须先验证归属
  const project = db.prepare(
    'SELECT * FROM projects WHERE id = ? AND creator_id = ?'
  ).get(req.params.id, req.userId)
  if (!project) return res.status(403).json({ error: '无权操作' })
  db.prepare('DELETE FROM projects WHERE id = ?').run(req.params.id)
  res.json({ success: true })
})


// ===== 改造后（一人一库）=====
app.get('/api/projects', authMiddleware, (req, res) => {
  const rows = req.userDb.prepare(
    'SELECT * FROM projects ORDER BY sort_order'  // ← 无需 WHERE，库即用户
  ).all()
  res.json({ success: true, data: rows })
})

app.delete('/api/projects/:id', authMiddleware, resolveProjectDb, (req, res) => {
  // resolveProjectDb 已确保 req.projectDb 是正确的库，且 role 验证通过
  req.projectDb.prepare('DELETE FROM projects WHERE id = ?').run(req.params.id)
  res.json({ success: true })
})
```

### 5.2 认证路由改造（全局库）

```javascript
// 认证相关操作统一走全局库
app.post('/auth/login', async (req, res) => {
  const globalDb = getGlobalDb()
  const user = globalDb.prepare('SELECT * FROM users WHERE email = ?').get(req.body.email)
  // ... 验证密码、签发 token ...
})

app.post('/auth/register', async (req, res) => {
  const globalDb = getGlobalDb()
  // ... 存验证码 ...
})
```

---

## 六、协作项目详细设计

### 6.1 工作原理图

```
Alice (u_A1B2C3.db)              Bob (u_D4E5F6.db)
┌──────────────────────┐         ┌──────────────────────────┐
│ projects:            │         │ projects:                 │
│   [P1, P2, P3]       │◄────────│ (无 P1，P1 是 Alice 的)   │
│                      │  路由   │                          │
│ tasks (P1的任务)     │  转发   │ shared_projects:          │
│ sprints...           │         │   { id: P1,               │
│                      │         │     db_path: 'u_A1B2C3.db'│
│ ← Bob 读写 P1 时     │         │     role: 'editor' }      │
│   也操作这个库！      │         │                          │
└──────────────────────┘         └──────────────────────────┘
```

**关键：Bob 对 P1 的所有读写操作，实际上都发生在 Alice 的库里。**  
**Alice 的库是 P1 的唯一数据源，没有任何副本，没有同步问题。**

### 6.2 邀请流程

```
1. Alice 点击「邀请成员」→ POST /api/projects/P1/invite { email: 'bob@x.com' }

2. 后端:
   a. resolveProjectDb → 确认 Alice 是 P1 的 admin
   b. 查全局库找 Bob 的 user_id
   c. 在 Bob 的用户库写入:
      INSERT INTO shared_projects (id, db_path, role, owner_id, joined_at)
      VALUES ('P1', 'users/u_A1B2C3.db', 'editor', 'A1B2C3', now)
   d. （可选）发邮件通知 Bob

3. Bob 刷新看板 → GET /api/projects
   → 自己库里的 projects + shared_projects 里的项目合并返回
   → P1 出现在 Bob 的看板上
```

### 6.3 GET /api/projects 改造（协作后）

```javascript
app.get('/api/projects', authMiddleware, (req, res) => {
  // ① 自己的项目
  const myProjects = req.userDb
    .prepare('SELECT *, "admin" as role FROM projects ORDER BY sort_order')
    .all()

  // ② 被邀请加入的项目
  const sharedRefs = req.userDb
    .prepare('SELECT * FROM shared_projects')
    .all()

  const sharedProjects = sharedRefs.map(ref => {
    const ownerDb = getDbByPath(ref.db_path)
    const project = ownerDb
      .prepare('SELECT * FROM projects WHERE id = ?')
      .get(ref.id)
    return project ? { ...project, role: ref.role, is_shared: true } : null
  }).filter(Boolean)

  res.json({ success: true, data: [...myProjects, ...sharedProjects] })
})
```

### 6.4 成员管理 API

```
POST   /api/projects/:id/members          邀请成员
DELETE /api/projects/:id/members/:userId  移除成员（admin only）
PUT    /api/projects/:id/members/:userId  修改角色（admin only）
DELETE /api/projects/:id/members/me       主动退出

GET    /api/projects/:id/members          获取成员列表
```

### 6.5 特殊场景

| 场景 | 处理方式 |
|------|---------|
| 项目拥有者注销账号 | 先转让 admin 或归档，否则拒绝注销 |
| 最后一个成员退出 | 项目归拥有者，不受影响（只删 shared_projects 记录） |
| 拥有者退出协作（自己创建的项目） | 不允许（admin 不能退出自己的项目，只能删除或转让） |
| admin 转让 | 新 admin 在自己库创建 shared_projects 记录，老 admin 不变（只是角色降为 editor 或移除） |

---

## 七、数据迁移方案（从 v0.12.0 升级）

### 7.1 迁移内容

从共享的 `kanban.db` 拆分到独立用户库：

```
kanban.db（共享）
  ├── users           → global.db（保留）
  ├── refresh_tokens  → global.db（保留）
  ├── email_verify_codes → global.db（保留）
  ├── projects (creator_id=A) → u_A1B2C3.db（按用户拆分）
  ├── projects (creator_id=B) → u_D4E5F6.db
  ├── tasks / sprints / comments → 跟随 project 归属用户库
  └── _meta           → global.db（保留）
```

### 7.2 迁移脚本思路

```javascript
// scripts/migrate-to-per-user-db.js

async function migrate() {
  const sharedDb = new Database('./data/kanban.db')
  const globalDb = getGlobalDb()

  // 1. 迁移认证表
  const users = sharedDb.prepare('SELECT * FROM users').all()
  for (const u of users) {
    globalDb.prepare('INSERT OR IGNORE INTO users VALUES (...)').run(u)
  }
  // refresh_tokens, email_verify_codes 同理

  // 2. 按用户拆分业务数据
  const allProjects = sharedDb.prepare('SELECT * FROM projects').all()
  for (const project of allProjects) {
    const userDb = getUserDb(project.creator_id)

    // 移除 creator_id 字段再写入（用户库不需要这个字段）
    const { creator_id, ...projectData } = project
    userDb.prepare('INSERT OR IGNORE INTO projects VALUES (...)').run(projectData)

    // 跟随迁移 tasks / sprints / comments
    const tasks = sharedDb.prepare('SELECT * FROM tasks WHERE project_id = ?').all(project.id)
    for (const task of tasks) {
      userDb.prepare('INSERT OR IGNORE INTO tasks VALUES (...)').run(task)
      // 再迁移 comments...
    }
    const sprints = sharedDb.prepare('SELECT * FROM sprints WHERE project_id = ?').all(project.id)
    for (const sprint of sprints) {
      userDb.prepare('INSERT OR IGNORE INTO sprints VALUES (...)').run(sprint)
    }
  }

  // 3. 迁移完成，重命名旧库备份
  fs.renameSync('./data/kanban.db', './data/kanban.db.bak')

  console.log('✅ 迁移完成')
}
```

### 7.3 平滑升级策略

```
v0.12.0 ~ v0.15.0  继续使用共享库（逻辑隔离）
       ↓
v1.x.0（一人一库版本）
       ├── 部署前运行 migrate-to-per-user-db.js（离线迁移）
       ├── 验证数据完整性
       └── 切换后旧 kanban.db 改名备份，不立即删除
```

---

## 八、与现有规划的冲突分析

在实施一人一库时，需要注意与 `auth-and-data-isolation-design.md` 中规划的以下差异：

### 8.1 冲突一：`projects.creator_id` 字段

| 项目 | 现有规划 | 一人一库方案 |
|------|---------|------------|
| 字段 | `projects.creator_id`（必须，用于数据隔离查询） | **去掉**（整个库属于用户，不需要） |
| 查询 | `WHERE creator_id = ?` | 直接查，无需 WHERE |
| 影响版本 | v0.12.0 已实现 | 一人一库时迁移去除 |

**结论**：v0.12.0 的 `creator_id` 是过渡字段，一人一库版本迁移时可以去掉。在此之前无需修改。

### 8.2 冲突二：`team_members` 表设计

| 项目 | 现有规划 | 一人一库方案 |
|------|---------|------------|
| 表结构 | `team_members (project_id, user_id, role)` 在共享库 | 用 `shared_projects (id, db_path, role)` 在用户库 |
| 查询方式 | `JOIN projects ON ...` | 无需 JOIN，直接路由到对应用户库 |
| 数据位置 | 共享库的关联表 | 每个用户自己库里的索引表 |

**结论**：`team_members` 表规划**不再实施**，用 `shared_projects` 替代。两者功能等价，`shared_projects` 更符合一人一库的设计哲学。

### 8.3 冲突三：全局库 vs 共享库

| 项目 | 现有规划 | 一人一库方案 |
|------|---------|------------|
| 认证表归属 | 在 `kanban.db` 共享库 | **单独** `global.db` |
| 业务表归属 | 在 `kanban.db` 共享库 | 各用户的 `u_xxx.db` |
| db 实例 | 单一全局 `db` 变量 | `getGlobalDb()` + `getUserDb(userId)` 工厂函数 |

**结论**：需要将认证表从主库剥离到 `global.db`，业务数据按用户拆分。这是迁移脚本的核心工作。

### 8.4 无冲突项（可直接复用）

以下规划与一人一库完全兼容，**无需改动**：

- ✅ JWT 双 Token 策略（access_token 内存 + refresh_token httpOnly Cookie）
- ✅ 四层防刷方案（`rate-limit.js` 完全不变）
- ✅ 邮件发送（**Resend**，与数据库架构无关。免费 3,000封/月。后续升级可选 Cloudflare Email Service）
- ✅ Google OAuth 流程（只涉及 global.db）
- ✅ 前端 AuthStore、路由守卫、axios 拦截器（不感知后端 db 架构）
- ✅ 版本号策略（v0.x.x → v1.0.0）

---

## 九、版本规划

```
当前版本:  v0.12.0（共享库 + creator_id 逻辑隔离）

近期版本（继续推进现有规划）:
  v0.13.0  真实邮件发送（**Resend**）
  v0.14.0  Google OAuth
  v0.15.0  用户体验增强（头像/昵称设置页等）

一人一库版本（现有规划全部完成后）:
  v1.0.0   正式对外服务
             └── 内含：一人一库架构升级 + 数据迁移脚本

团队协作版本（v1.0.0 之后）:
  v2.0.0   团队协作
             ├── 邀请成员（shared_projects 索引）
             ├── 权限控制（admin / editor / viewer）
             ├── 成员管理页面
             └── 协作通知（新评论/任务指派）
```

---

## 十、安全要点

| 点 | 措施 |
|----|------|
| 路径遍历攻击 | `db_path` 必须白名单校验，只允许 `users/u_*.db` 格式，绝对禁止 `../` |
| 用户库文件名 | 使用 userId（随机 6 位）命名，无法通过用户名猜测路径 |
| 连接权限 | 每个用户的库文件建议设置 600 权限（仅 Node 进程可读写） |
| shared_projects 篡改 | db_path 写入时服务端强制生成，不接受客户端传入 |
| 删账号 | 先检查是否为其他协作项目的 admin，防止孤立协作项目 |

---

*本文档记录一人一库方案的完整设计，实施时间待 v0.13.0 ~ v0.15.0 完成后确定。*
