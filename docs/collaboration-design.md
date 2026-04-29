# KanLite 协作功能设计文档（未来规划）

> 状态：**规划中**（v0.16.0 完成一人一库后实施）
> 日期：2026-04-29
> 前置条件：v0.16.0 一人一库物理隔离（`docs/v0.16.0-per-user-db.md`）

---

## 一、概述

本文档描述基于一人一库架构的**项目协作功能**设计。在 v0.16.0 实现物理隔离后，每个用户拥有独立的数据库文件。协作功能在此基础上，让多个用户能够共同编辑同一个项目。

### 核心思路

> **项目永远不搬家。** Alice 创建的项目 P1 永远在 Alice 的库里。Bob 被邀请协作后，通过路由索引找到 P1 所在的库，直接在 Alice 的库里读写。

这带来两个关键设计决策：
1. 被邀请者需要一个**路由索引**来找到项目在哪个库 → `shared_projects` 表
2. 项目拥有者需要一个**成员管理表**来追踪邀请了谁、状态如何 → `project_members` 表

---

## 二、新增数据库表

在 v0.16.0 用户库 Schema 基础上，新增两张协作表：

### 2.1 `shared_projects`（被邀请者库 — 路由索引）

```sql
-- 协作项目索引（在被邀请者的库里，指向项目拥有者的库）
CREATE TABLE IF NOT EXISTS shared_projects (
  id         TEXT PRIMARY KEY,          -- 项目 ID（同 projects.id）
  db_path    TEXT NOT NULL,             -- 指向项目拥有者的 .db 文件路径
  role       TEXT NOT NULL DEFAULT 'editor',  -- 'admin' | 'editor' | 'viewer'
  owner_id   TEXT NOT NULL,             -- 项目拥有者的 user_id（便于展示）
  joined_at  TEXT NOT NULL
);
```

### 2.2 `project_members`（拥有者库 — 成员管理）

```sql
-- 项目成员管理（在项目拥有者的库里，记录邀请了谁）
CREATE TABLE IF NOT EXISTS project_members (
  project_id  TEXT NOT NULL,
  user_id     TEXT NOT NULL,            -- 被邀请者的 user_id
  role        TEXT NOT NULL DEFAULT 'editor',  -- 'admin' | 'editor' | 'viewer'
  status      TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'accepted' | 'removed'
  invited_at  TEXT NOT NULL,
  joined_at   TEXT,                     -- 接受邀请时填入
  PRIMARY KEY (project_id, user_id)
);
```

### 2.3 双向记录设计

协作涉及两个角色，各自需要在**自己库里**有独立记录：

| 表 | 在谁的库里 | 职责 |
|----|-----------|------|
| `shared_projects` | **被邀请者**（Bob） | 路由索引 — "P2 在 Alice 的库里，我有 editor 权限" |
| `project_members` | **项目拥有者**（Alice） | 成员管理 — "我邀请了 Bob，他的角色是 editor，状态是 accepted" |

两者通过同一次邀请操作**原子写入**（先写 `project_members`，再写 `shared_projects`），保证一致性。

---

## 三、工作原理

### 3.1 架构图

```
Alice (u_A1B2C3.db)                    Bob (u_D4E5F6.db)
┌──────────────────────┐              ┌──────────────────────────┐
│ projects:            │              │ projects:                 │
│   [P1, P2, P3]       │◄──────────── │ (无 P1，P1 是 Alice 的)   │
│                      │   路由转发   │                          │
│ project_members:     │              │ shared_projects:          │
│   P2 → Bob (editor,  │              │   { id: P2,               │
│        accepted)     │              │     db_path: 'u_A1B2C3.db'│
│                      │              │     role: 'editor' }      │
│ tasks/sprints...     │              │                          │
│ (P2 的实际数据)      │              │ ← Bob 读写 P2 时         │
│                      │              │   也操作 Alice 的库！      │
└──────────────────────┘              └──────────────────────────┘
```

**关键特性：**
- Alice 的 `project_members` 记录"我邀请了 Bob，他的状态是 accepted"
- Bob 的 `shared_projects` 记录"P2 在 Alice 的库，我可以 editor 权限访问"
- **Bob 对 P2 的所有读写操作，实际上都发生在 Alice 的库里**
- **Alice 的库是 P2 的唯一数据源，没有任何副本，没有同步问题**

### 3.2 项目路由中间件 `resolveProjectDb`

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

## 四、邀请流程

### 4.1 完整流程

```
1. Alice 点击「邀请成员」→ POST /api/projects/P1/invite { email: 'bob@x.com' }

2. 后端:
   a. resolveProjectDb → 确认 Alice 是 P1 的 admin
   b. 查全局库找 Bob 的 user_id
   c. 双向写入（原子操作）:
      ① Alice 的库写入 project_members:
         INSERT INTO project_members (project_id, user_id, role, status, invited_at)
         VALUES ('P1', 'D4E5F6', 'editor', 'pending', now)
      ② Bob 的库写入 shared_projects:
         INSERT INTO shared_projects (id, db_path, role, owner_id, joined_at)
         VALUES ('P1', 'users/u_A1B2C3.db', 'editor', 'A1B2C3', now)
   d. 发邮件通知 Bob

3. Bob 刷新看板 → GET /api/projects
   → 自己库里的 projects + shared_projects 里的项目合并返回
   → P1 出现在 Bob 的看板上

4. Bob 点击接受邀请 → PUT /api/projects/P1/members/me/accept
   → Alice 库的 project_members.status: 'pending' → 'accepted'
   → Alice 库的 project_members.joined_at: now
   → Bob 库的 shared_projects 不变（已经可访问）
```

### 4.2 状态流转

```
pending（已邀请，等待接受）→ accepted（已接受）→ removed（已移除）
```

- Bob 接受/拒绝邀请 → 只改 Alice 库的 `project_members.status`
- Bob 可以在接受前就看到项目（`shared_projects` 已写入），但权限由 `project_members.status` 控制：
  - `pending`：只读（等同于 viewer）
  - `accepted`：按 `role` 字段分配权限（editor / viewer）

---

## 五、API 设计

### 5.1 项目列表改造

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

### 5.2 成员管理 API

```
POST   /api/projects/:id/members              邀请成员（双向写入）
DELETE /api/projects/:id/members/:userId        移除成员（admin only）
PUT    /api/projects/:id/members/:userId        修改角色（admin only）
DELETE /api/projects/:id/members/me             主动退出
PUT    /api/projects/:id/members/me/accept      接受邀请
DELETE /api/projects/:id/members/me/decline     拒绝邀请

GET    /api/projects/:id/members                获取成员列表（Alice 视角）
GET    /api/projects/:id/invitations            获取邀请列表（Bob 视角）
```

**两个视角的区分：**
- `GET /members` → 查项目拥有者的 `project_members` 表，展示所有被邀请人及其状态
- `GET /invitations` → 查被邀请者的 `shared_projects` 表，展示自己被邀请加入的项目

---

## 六、特殊场景处理

| 场景 | 处理方式 |
|------|---------|
| 项目拥有者注销账号 | 先转让 admin 或归档，否则拒绝注销 |
| 最后一个成员退出 | 项目归拥有者，不受影响（双向删除记录） |
| 拥有者退出协作（自己创建的项目） | 不允许（admin 不能退出自己的项目，只能删除或转让） |
| admin 转让 | 新 admin 在自己库创建 shared_projects 记录，老 admin 不变（只是角色降为 editor 或移除） |
| 被邀请者拒绝邀请 | Alice 的 `project_members.status` → `removed`，Bob 的 `shared_projects` 记录删除 |
| 移除成员 | Alice 删除 `project_members` 记录 + 打开 Bob 的库删除 `shared_projects` 记录（双向清理） |
| 邀请时 Bob 还未注册 | 先存 email，Bob 注册后自动匹配（全局库 users 表关联） |

---

## 七、安全要点

| 点 | 措施 |
|----|------|
| 路径遍历攻击 | `db_path` 必须白名单校验，只允许 `users/u_*.db` 格式，绝对禁止 `../` |
| shared_projects 篡改 | db_path 写入时服务端强制生成，不接受客户端传入 |
| 删账号 | 先检查是否为其他协作项目的 admin，防止孤立协作项目 |
| 跨库权限 | `resolveProjectDb` 中间件统一管控，业务路由不再单独验证 |

---

*本文档为协作功能的完整前瞻设计。实施前需先完成 v0.16.0 一人一库物理隔离（`docs/v0.16.0-per-user-db.md`）。*
