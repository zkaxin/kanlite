# KanLite 用户体系 & 数据隔离 完整方案

> 版本：v0.12.0 ~ v0.15.0 规划（正式对外服务时发布 v1.0.0）
> 日期：2026-04-27  
> 栈：Node.js + Express + better-sqlite3 + Vue 3  
> 作者：KanLite Team  

---

## 一、整体架构

```
┌──────────────────────────────────────────────────────────┐
│                      前端 (Vue 3)                         │
│  /login  /register  /kanban/:projectId?                   │
│  AuthStore (Pinia)  →  axios interceptor (Bearer token)  │
└───────────────────────────┬──────────────────────────────┘
                            │ HTTPS
┌───────────────────────────▼──────────────────────────────┐
│                   后端 (Express 3001)                     │
│                                                          │
│  POST /auth/register          邮箱注册（发验证码）         │
│  POST /auth/verify-email      验证邮箱验证码               │
│  POST /auth/login             邮箱+密码登录                │
│  GET  /auth/google            跳转 Google OAuth           │
│  GET  /auth/google/callback   Google 回调，返回 JWT        │
│  POST /auth/refresh           刷新 access token          │
│  POST /auth/logout            注销（revoke refresh）      │
│  GET  /auth/me                获取当前用户信息             │
│  POST /auth/claim-legacy      继承历史数据                 │
│                                                          │
│  中间件: authMiddleware (JWT 鉴权)                        │
│  → 所有 /api/* 路由自动注入 req.userId                    │
│  → 所有数据查询自动加 WHERE creator_id = req.userId         │
└───────────────────────────┬──────────────────────────────┘
                            │
           ┌────────────────┼──────────────────┐
           ▼                ▼                  ▼
      SQLite DB       Cloudflare Email     Google OAuth
    (5 表 + 3 新表)   Service (REST API)    (passport.js)
```

---

## 二、数据库设计

### 2.1 现有表结构（4 张）

```sql
-- projects: 项目（改造：新增 creator_id 列——项目创建人）
-- tasks:    任务（通过 project_id → projects.creator_id 间接归属创建人）
-- sprints:  迭代（通过 project_id → projects.creator_id 间接归属创建人）
-- comments: 评论（通过 task_id → tasks.project_id → projects.creator_id 间接归属创建人）

-- 命名约定：
--   creator_id = 项目创建者（唯一、不可变），语义是"谁创建了它"
--   后期 team_members 表 = 团队成员（可多个），语义是"谁能访问它"
--   两者的职责完全不同，不存在字段重命名问题
```

### 2.2 新增表（3 张）

#### users 表

```sql
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,           -- 6位随机ID（同现有体系）
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT,                       -- bcrypt，OAuth用户可为NULL
  display_name  TEXT,
  avatar_url    TEXT,
  provider      TEXT DEFAULT 'email',       -- 'email' | 'google'
  google_id     TEXT UNIQUE,               -- Google sub
  email_verified INTEGER DEFAULT 0,        -- 0=未验证 1=已验证
  created_at    TEXT NOT NULL,
  updated_at    TEXT
);
```

#### refresh_tokens 表

```sql
CREATE TABLE IF NOT EXISTS refresh_tokens (
  token         TEXT PRIMARY KEY,           -- 随机生成的 token（128位hex）
  user_id       TEXT NOT NULL,
  expires_at    TEXT NOT NULL,              -- ISO时间，30天后过期
  created_at    TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

#### email_verify_codes 表

```sql
CREATE TABLE IF NOT EXISTS email_verify_codes (
  id          TEXT PRIMARY KEY,
  email       TEXT NOT NULL,
  code        TEXT NOT NULL,               -- 6位数字验证码
  purpose     TEXT NOT NULL,              -- 'register' | 'login' | 'reset_pwd'
  expires_at  TEXT NOT NULL,              -- 10分钟过期
  used        INTEGER DEFAULT 0,
  created_at  TEXT NOT NULL
);
```

### 2.3 现有表改造

#### projects 表新增 creator_id 列

```sql
ALTER TABLE projects ADD COLUMN creator_id TEXT REFERENCES users(id);
```

**设计决策**：字段命名为 `creator_id`（创建人 ID），而非 `user_id` 或 `owner_id`。

**命名理由**：

| 字段名 | 问题 |
|--------|------|
| `user_id` | 太泛，不知道是"当前操作者"还是"拥有者"，后期团队协作时语义混乱 |
| `owner_id` | 听起来像"所有者"，但后期要支持多人协作时，这个字段到底存谁？owner 变成 team lead？需要改名 |
| **`creator_id`** ✅ | 语义明确——**谁创建了这个项目**。唯一、不可变、不随权限变化 |

**只改 projects 表加 `creator_id`**，tasks / sprints / comments **不加**用户字段。

理由：
- 数据归属链路清晰：`creator(creator_id) → projects → tasks/sprints → comments`，全部通过 `project_id` 追溯到 `projects.creator_id`
- 避免数据冗余（若 tasks 也加用户字段，则需保证与 project 一致，增加维护成本）
- 查询时 JOIN 一次即可获取归属，SQLite JOIN 性能足够
- **团队协作时无需改此字段**：`creator_id` 永远是创建人不变；团队成员通过独立的 `team_members` 关联表管理

**索引优化**（数据隔离后查询频繁）：

```sql
CREATE INDEX IF NOT EXISTS idx_projects_creator_id ON projects(creator_id);
CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_sprints_project_id ON sprints(project_id);
CREATE INDEX IF NOT EXISTS idx_comments_task_id ON comments(task_id);
```

### 2.4 完整 ER 关系

```
users
  │
  │ 1:N (创建)
  ▼
projects (creator_id FK → users.id)     ← creator_id: 唯一创建人，不可变
  │
  ├── 1:N ──► sprints (project_id FK)
  │
  └── 1:N ──► tasks (project_id FK)
                  │
                  └── 1:N ──► comments (task_id FK)

  （未来：team_members 关联表连接 users ↔ projects）
  （team_members 管理团队成员，与 creator_id 完全独立、互不干扰）
```

---

## 三、数据隔离设计（核心）

### 3.1 隔离原则

| 规则 | 说明 |
|------|------|
| **所有数据归属创建人** | 每条 project 必须有 `creator_id`，创建时自动注入当前用户 ID |
| **只看自己的** | 所有查询自动加 `WHERE creator_id = ?`，只能看到自己创建的项目 |
| **不能操作别人的** | 更新/删除前先验证归属（`creator_id === req.userId`），否则返回 403 |
| **团队协作预留** | `creator_id` 永远不变（谁创建的）；团队成员通过独立的 `team_members` 关联表管理。两者职责分离，互不干扰 |

### 3.2 归属验证辅助函数

为避免每个路由重复写验证逻辑，封装辅助函数：

```javascript
// helpers/ownership.js

/** 验证 project 归属当前用户，返回 project 或 null */
function verifyProjectOwner(projectId, userId) {
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId)
  if (!project || project.creator_id !== userId) return null
  return project
}

/** 通过 task 追溯验证项目归属 */
function verifyTaskOwner(taskId, userId) {
  const task = db.prepare(`
    SELECT t.*, p.creator_id FROM tasks t
    JOIN projects p ON t.project_id = p.id
    WHERE t.id = ?
  `).get(taskId)
  if (!task || task.creator_id !== userId) return null
  return task
}

/** 通过 sprint 追溯验证项目归属 */
function verifySprintOwner(sprintId, userId) {
  const sprint = db.prepare(`
    SELECT s.*, p.creator_id FROM sprints s
    JOIN projects p ON s.project_id = p.id
    WHERE s.id = ?
  `).get(sprintId)
  if (!sprint || sprint.creator_id !== userId) return null
  return sprint
}

/** 通过 comment 追溯验证项目归属 */
function verifyCommentOwner(commentId, userId) {
  const comment = db.prepare(`
    SELECT c.*, p.creator_id FROM comments c
    JOIN tasks t ON c.task_id = t.id
    JOIN projects p ON t.project_id = p.id
    WHERE c.id = ?
  `).get(commentId)
  if (!comment || comment.creator_id !== userId) return null
  return comment
}
```

### 3.3 27 个 API 路由改造清单

#### A. 查询类 — 加 `WHERE creator_id = ?`（5 个）

| 路由 | 改造前 | 改造后 |
|------|--------|--------|
| `GET /api/projects` | `SELECT * FROM projects ORDER BY sort_order` | `SELECT * FROM projects WHERE creator_id = ? ORDER BY sort_order` |
| `GET /api/projects/:id/columns` | 直接取 project | 先验证 `project.creator_id === req.userId` |
| `GET /api/projects/:id/sprints` | 直接取 sprints | 先验证 project 归属 |
| `GET /api/projects/:id/tasks` | 直接取 tasks | 先验证 project 归属 |
| `GET /api/export` | 全量导出 | 加 `WHERE creator_id = ?` 只导出用户自己的数据 |

#### B. 创建类 — 自动注入 `creator_id` 或验证归属（3 个）

| 路由 | 改造点 |
|------|--------|
| `POST /api/projects` | `INSERT` 时加入 `creator_id: req.userId`（创建人=当前用户） |
| `POST /api/sprints` | 先验证 `project_id` 归属当前用户 |
| `POST /api/tasks` | 先验证 `project_id` 归属当前用户 |

#### C. 更新/删除类 — 先验归属再操作（19 个）

| 路由 | 改造点 |
|------|--------|
| `PATCH /api/projects/reorder` | 验证所有涉及 project 的 creator_id |
| `PUT /api/projects/:id` | 验证归属 |
| `DELETE /api/projects/:id` | 验证归属 |
| `POST /api/projects/:id/columns` | 验证归属 |
| `PUT /api/projects/:id/columns/:colId` | 验证归属 |
| `DELETE /api/projects/:id/columns/:colId` | 验证归属 |
| `PATCH /api/projects/:id/columns/reorder` | 验证归属 |
| `PUT /api/sprints/:id` | 通过 sprint → project 验证归属 |
| `DELETE /api/sprints/:id` | 同上 |
| `GET /api/sprints/:id/tasks` | 同上 |
| `PUT /api/tasks/:id` | 通过 task → project 验证归属 |
| `PATCH /api/tasks/:id/status` | 同上 |
| `PATCH /api/tasks/:id/progress` | 同上 |
| `PATCH /api/tasks/reorder` | 验证所有涉及 task 的项目归属 |
| `DELETE /api/tasks/:id` | 验证归属 |
| `GET /api/tasks/:id/comments` | 通过 comment → task → project 验证 |
| `POST /api/tasks/:id/comments` | 同上 |
| `PUT /api/comments/:id` | 同上 |
| `DELETE /api/comments/:id` | 同上 |

---

## 四、认证方式详解

### 4.1 邮箱注册流程

```
前端                        后端                       邮件服务
  │                          │                              │
  ├─POST /auth/register ────►│                              │
  │  { email, password }     │  1. 检查邮箱是否已注册        │
  │                          │  2. 生成6位验证码             │
  │                          │  3. 存入 email_verify_codes  │
  │                          ├──── 发送验证邮件 ────────────►│
  │◄── { message: "验证码已发送" }                           │
  │                          │                              │
  ├─POST /auth/verify-email ►│                              │
  │  { email, code }         │  1. 验证码匹配 + 未过期       │
  │                          │  2. 创建 user（bcrypt hash）  │
  │                          │  3. 标记 email_verified=1    │
  │                          │  4. 签发 access_token(1h)    │
  │                          │     + refresh_token(30d)     │
  │◄── { access_token, user }│                              │
```

### 4.2 邮箱+密码登录流程

```
前端                        后端
  │                          │
  ├─POST /auth/login ───────►│
  │  { email, password }     │  1. 查用户 by email
  │                          │  2. bcrypt.compare
  │                          │  3. 检查 email_verified=1
  │                          │  4. 签发 token
  │◄── { access_token, user }│
```

### 4.3 Google OAuth 流程

```
前端                    后端                      Google
  │                      │                          │
  ├─ 点击 Google登录     │                          │
  ├─GET /auth/google ───►│                          │
  │                      ├─── redirect ────────────►│
  │                      │                          │  用户授权
  │◄──────────────────── │ ◄── callback(code) ─────│
  │  (redirect /login    │  1. 换取 profile         │
  │   ?token=xxx)        │  2. upsert user          │
  │                      │  3. 签发 token           │
  │                      │─── redirect前端 ─────────│
```

Google OAuth 回调后重定向到前端 `/login?token=xxx&refresh=xxx`，前端 JS 取出 token 存储。

---

## 五、JWT 方案

### Token 结构

```json
// access_token（短效，1小时）
{
  "sub": "userId",
  "email": "user@example.com",
  "name": "display_name",
  "exp": 1714220000
}
```

### 双 Token 策略

| Token | 存储位置 | 有效期 | 用途 |
|-------|---------|--------|------|
| access_token | 内存（Pinia） | 1小时 | 每个 API 请求携带 |
| refresh_token | httpOnly cookie | 30天 | 刷新 access_token |

> **refresh_token 存 httpOnly cookie**，XSS 无法读取；access_token 存内存，页面刷新后由 /auth/refresh 自动续期。

---

## 六、邮件发送方案

### 方案：Cloudflare Email Service（推荐，自定义域名原生支持）

> **背景**：Cloudflare 于 2026年4月16日开放 Email Sending 公测，支持 REST API + Workers binding 两种发送方式。
> 用户拥有自定义域名并已在 Cloudflare DNS 管理下，可直接使用此方案。

#### 架构

```
发信流程：
后端 Express → HTTP POST → Cloudflare Email Service REST API → 用户邮箱

无需额外部署 Worker！直接调用 Cloudflare API 即可。
SPF / DKIM / DMARC 由 Cloudflare 自动配置（域名需在 CF DNS 管理下）。
```

#### 发送方式对比

| 方式 | 适用场景 | 是否需要部署 Worker |
|------|---------|-------------------|
| **REST API** ✅ 推荐 | 后端 Express 直接调用 | ❌ 不需要 |
| Workers binding | 已有 Worker 且需边缘发信 | ✅ 需要 |

> **选择 REST API 的理由**：KanLite 后端是 Express，直接 HTTP 调用 Cloudflare API 最简单，
> 无需额外维护 Worker 代码。Workers binding 适合纯 Worker 项目。

#### 6.1 REST API 发送邮件

**端点**：
```
POST https://api.cloudflare.com/client/v4/accounts/{account_id}/email/sending/send
```

**认证**：`Authorization: Bearer <CF_API_TOKEN>`（需创建有 Email Sending 权限的 API Token）

**后端封装**：

```javascript
// server/email.js
const CF_ACCOUNT_ID = process.env.CF_ACCOUNT_ID
const CF_API_TOKEN  = process.env.CF_API_TOKEN

async function sendEmail({ to, subject, html, text }) {
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/email/sending/send`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${CF_API_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        to,
        from: {
          address: process.env.MAIL_FROM || 'noreply@yourdomain.com',
          name: 'KanLite'
        },
        subject,
        html,
        text  // 纯文本 fallback
      })
    }
  )

  const result = await response.json()

  if (!result.success) {
    console.error('邮件发送失败:', result.errors)
    throw new Error('邮件发送失败: ' + result.errors[0]?.message)
  }

  return result
}

/**
 * 发送验证码邮件
 */
export async function sendVerificationEmail(email, code) {
  const html = `
    <div style="font-family:sans-serif;max-width:480px;margin:40px auto">
      <h2 style="color:#6239F6">KanLite 验证码</h2>
      <p>您的验证码是：</p>
      <div style="font-size:36px;font-weight:bold;letter-spacing:8px;
                  color:#6239F6;padding:20px;background:#f5f7fd;
                  border-radius:12px;text-align:center">${code}</div>
      <p style="color:#888;font-size:13px">验证码10分钟内有效，请勿泄露给他人。</p>
    </div>
  `
  const text = `您的 KanLite 验证码是：${code}，10分钟内有效。`

  return sendEmail({ to: email, subject: '【KanLite】您的验证码', html, text })
}
```

#### 6.2 DNS 配置（一次性）

域名在 Cloudflare DNS 管理下时，SPF / DKIM / DMARC **自动配置**，无需手动添加记录。

**验证步骤**：
1. 登录 Cloudflare Dashboard → Email → Email Routing
2. 添加自定义域名（如 yourdomain.com）
3. Cloudflare 自动添加所需 DNS 记录
4. 在 Email → Email Sending 中验证域名已启用

> ⚠️ 如果域名不在 Cloudflare DNS 下，需要手动配置 SPF/DKIM/DMARC 记录（详见 Cloudflare 文档）。

#### 6.3 API Token 创建

1. 登录 Cloudflare Dashboard → My Profile → API Tokens
2. 创建 Token → 选择 **Email Sending** 权限模板
3. 限制 Zone 范围为你的域名
4. 保存 Token 到 `.env`

#### 6.4 定价与限制

| 项目 | 说明 |
|------|------|
| **前置条件** | Workers Paid 计划（$5/月） |
| **免费额度** | 3,000 封/月 |
| **超出费用** | $0.35 / 1,000 封 |
| **收件人限制** | 每封邮件最多 50 个收件人（to+cc+bcc 合计） |
| **邮件大小** | 最大 5 MiB（含附件） |
| **主题行** | 最长 998 字符 |

> 💡 3,000 封/月对 KanLite 验证码场景绰绰有余（假设每天 100 个注册也只 3,000 封/月）。

#### 6.5 本地开发

开发环境可跳过真实邮件发送，直接 console.log 验证码：

```javascript
// server/email.js
export async function sendVerificationEmail(email, code) {
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[DEV] 验证码发送到 ${email}: ${code}`)
    return { success: true }
  }
  // 生产环境走 Cloudflare Email Service
  return sendEmail({ ... })
}
```

#### 6.6 错误处理

```javascript
// Cloudflare API 错误码映射
const CF_EMAIL_ERRORS = {
  10001: '请求格式无效',
  10200: '邮件内容无效',
  10203: '发送功能已禁用（请检查域名配置）',
  10004: '发送频率超限，请稍后再试',
  10002: '服务器内部错误，请稍后再试'
}

function handleEmailError(errors) {
  const err = errors[0]
  const msg = CF_EMAIL_ERRORS[err.code] || err.message
  throw new Error(`邮件发送失败: ${msg}`)
}
```

### 6.7 验证码防刷方案

> **核心原则**：多维度防护，不依赖单一手段。攻击者可能换 IP、批量注册邮箱、暴力猜码，
> 每一层防护针对一种攻击模式。

#### 攻击面分析

| 攻击方式 | 目标 | 应对层 |
|---------|------|--------|
| 同一 IP 疯狂请求 `POST /auth/register`（发验证码） | 耗尽邮件配额 / 垃圾邮箱 | **IP 限频** |
| 用不同代理 IP 对**同一邮箱**轰炸 | 骚扰用户 | **邮箱维度冷却** |
| 自动化脚本批量注册小号 | 大量垃圾账号 | **图形验证码 / 人机校验** |
| 对同一验证码暴力穷举（6 位 = 100 万次） | 猜中验证码登录他人账号 | **错误次数限制 + 锁定** |
| 同一 IP 尝试不同密码登录 | 撞库 | **登录频率限制** |

#### 方案设计：四层防护

##### 第一层：IP 维度速率限制（最外层）

```
拦截位置：Express 中间件，所有 /auth/* 路由之前
存储方式：内存 Map（单进程够用），生产环境可升级到 Redis
```

```javascript
// server/rate-limit.js

/**
 * 内存型滑动窗口限流器
 * 无需额外依赖（不用 Redis），适合 KanLite 单实例部署
 */
class SlidingWindowLimiter {
  /**
   * @param {Object} options
   * @param {number} options.windowMs    - 时间窗口（毫秒）
   * @param {number} options.maxRequests - 窗口内最大请求数
   * @param {string} options.keyPrefix   - 键前缀（区分接口）
   */
  constructor({ windowMs, maxRequests, keyPrefix }) {
    this.windowMs = windowMs
    this.maxRequests = maxRequests
    this.keyPrefix = keyPrefix
    // key → [timestamp1, timestamp2, ...]
    this.requests = new Map()
    // 定期清理过期条目，防止内存泄漏
    setInterval(() => this.cleanup(), 60_000)
  }

  check(key) {
    const now = Date.now()
    const fullKey = `${this.keyPrefix}:${key}`
    let timestamps = this.requests.get(fullKey)

    if (!timestamps) {
      this.requests.set(fullKey, [now])
      return { allowed: true, remaining: this.maxRequests - 1 }
    }

    // 移除窗口外的旧记录
    timestamps = timestamps.filter(t => now - t < this.windowMs)
    this.requests.set(fullKey, timestamps)

    if (timestamps.length >= this.maxRequests) {
      // 计算剩余等待时间
      const oldest = timestamps[0]
      const retryAfter = Math.ceil((oldest + this.windowMs - now) / 1000)
      return { allowed: false, retryAfter }
    }

    timestamps.push(now)
    return { allowed: true, remaining: this.maxRequests - timestamps.length - 1 }
  }

  cleanup() {
    const cutoff = Date.now() - this.windowMs
    for (const [key, timestamps] of this.requests) {
      const filtered = timestamps.filter(t => t > cutoff)
      if (filtered.length === 0) this.requests.delete(key)
      else this.requests.set(key, filtered)
    }
  }
}

// ---- 实例化：不同接口独立限速 ----

// 发送验证码：每 IP 每 60s 最多 3 次（严格）
const sendCodeLimiter = new SlidingWindowLimiter({
  windowMs: 60_000,
  maxRequests: 3,
  keyPrefix: 'send-code'
})

// 登录/验证：每 IP 每 60s 最多 10 次（宽松，正常用户不会超）
const authLimiter = new SlidingWindowLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  keyPrefix: 'auth'
})

// 全局兜底：每 IP 每 60s 最多 30 次（防止整体滥用）
const globalLimiter = new SlidingWindowLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  keyPrefix: 'global'
})

/**
 * Express 中间件工厂
 */
function createRateLimitMiddleware(limiter) {
  return (req, res, next) => {
    // 从 CF 连接头获取真实 IP（如果部署在 CF 后面）
    const ip = req.headers['cf-connecting-ip']
              || req.headers['x-forwarded-for']?.split(',')[0]?.trim()
              || req.ip
              || 'unknown'

    const result = limiter.check(ip)

    if (!result.allowed) {
      res.setHeader('Retry-After', result.retryAfter)
      res.status(429).json({
        error: 'Too Many Requests',
        message: `操作过于频繁，请 ${result.retryAfter} 秒后重试`,
        retryAfter: result.retryAfter
      })
      return
    }

    res.setHeader('X-RateLimit-Remaining', result.remaining)
    next()
  }
}

module.exports = {
  sendCodeLimiter: createRateLimitMiddleware(sendCodeLimiter),
  authLimiter: createRateLimitMiddleware(authLimiter),
  globalLimiter: createRateLimitMiddleware(globalLimiter),
  SlidingWindowLimiter  // 导出类供其他地方复用
}
```

**路由挂载**：

```javascript
const { sendCodeLimiter, authLimiter, globalLimiter } = require('./rate-limit')

// 所有 /auth/* 先过全局限频
app.use('/auth', globalLimiter)

// 发送验证码接口 — 最严格的限制
app.post('/auth/register', sendCodeLimiter, (req, res) => { ... })

// 其他认证接口 — 标准限制
app.post('/auth/login',          authLimiter, (req, res) => { ... })
app.post('/auth/verify-email',   authLimiter, (req, res) => { ... })
app.post('/auth/refresh',        authLimiter, (req, res) => { ... })
```

**IP 限频配置表**：

| 接口 | 窗口 | 次数 | 说明 |
|------|------|------|------|
| `POST /auth/register`（发验证码） | 60s | **3 次** | 最严，直接控制发信量 |
| `POST /auth/login` | 60s | 10 次 | 防撞库 |
| `POST /auth/verify-email` | 60s | 10 次 | 正常用户只调用一次 |
| `POST /auth/refresh` | 60s | 10 次 | token 刷新 |
| 全局兜底 `/auth/*` | 60s | 30 次 | 防止整体扫描 |

##### 第二层：邮箱维度冷却（防同邮箱被骚扰）

```javascript
// server/email.js 中集成

// 发送前检查：同一邮箱是否刚发过
function checkEmailCooldown(email) {
  const row = db.prepare(`
    SELECT created_at FROM email_verify_codes
    WHERE email = ?
    ORDER BY created_at DESC LIMIT 1
  `).get(email)

  if (row) {
    const lastSent = new Date(row.created_at).getTime()
    const elapsed = Date.now() - lastSent
    const cooldown = 60_000  // 60秒冷却

    if (elapsed < cooldown) {
      const remaining = Math.ceil((cooldown - elapsed) / 1000)
      throw new Error(`验证码已发送，请 ${remaining} 秒后再试`)
    }
  }
}

// 发送前同时清理该邮箱的未使用旧验证码
function invalidateOldCodes(email) {
  db.prepare(`
    UPDATE email_verify_codes SET used = 1
    WHERE email = ? AND used = 0
  `).run(email)
}
```

**完整流程**：

```javascript
app.post('/auth/register', sendCodeLimiter, async (req, res) => {
  const { email } = req.body

  try {
    // ① 格式校验
    if (!email || !isValidEmail(email)) return res.status(400).json({ error: '邮箱格式无效' })

    // ② 第二层：邮箱冷却检查
    checkEmailCooldown(email)  // ← 60s 内不能重复发

    // ③ 第三层：人机校验（可选，见下方）
    // await verifyCaptcha(req.body.captchaToken)

    // ④ 生成 + 存储验证码
    invalidateOldCodes(email)  // 清除旧验证码
    const code = generateCode(6)  // 安全随机数（非 Math.random）
    storeCode(email, code, 'register')

    // ⑤ 发送邮件
    await sendVerificationEmail(email, code)

    res.json({ message: '验证码已发送' })
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})
```

##### 第三层：验证码暴力破解防护（验证环节）

```javascript
app.post('/auth/verify-email', authLimiter, (req, res) => {
  const { email, code } = req.body

  // ① 基础校验：格式
  if (!code || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: '验证码为6位数字' })
  }

  // ② 查询验证码记录
  const record = db.prepare(`
    SELECT * FROM email_verify_codes
    WHERE email = ? AND used = 0
    ORDER BY created_at DESC LIMIT 1
  `).get(email)

  if (!record) return res.status(400).json({ error: '验证码不存在或已使用' })

  // ③ 过期检查
  if (Date.now() - new Date(record.expires_at).getTime() > 0) {
    db.prepare('UPDATE email_verify_codes SET used = 1 WHERE id = ?').run(record.id)
    return res.status(400).json({ error: '验证码已过期，请重新获取' })
  }

  // ④ 错误次数检查（第四层核心）
  const attemptsKey = `verify-attempt:${email}`
  const attempts = getAttempts(attemptsKey)  // 内存或 DB 计数
  if (attempts >= 5) {
    // 该邮箱已连续错5次，锁定15分钟
    lockEmail(email, 900)  // 900s = 15min
    return res.status(429).json({ error: '尝试次数过多，请15分钟后重试' })
  }

  // ⑤ 验证比对（安全比较：防时序攻击）
  if (!safeCompare(record.code, code)) {
    incrementAttempts(attemptsKey)  // 错误+1
    const remaining = 5 - attempts - 1
    return res.status(400).json({
      error: `验证码错误，还剩 ${remaining} 次机会`
    })
  }

  // ✅ 验证成功
  clearAttempts(attemptsKey)       // 清除错误计数
  db.prepare('UPDATE email_verify_codes SET used = 1 WHERE id = ?').run(record.id)

  // 继续后续流程：创建用户 / 返回 token ...
})
```

**安全比较函数**（防时序攻击 Timing Attack）：

```javascript
const crypto = require('crypto')

/**
 * 常量时间字符串比较
 * 防止攻击者通过响应时间差异推断正确字符
 */
function safeCompare(a, b) {
  // 先比长度，不等则立即返回（长度信息不算敏感）
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))
}
```

##### 第四层：人机校验（可选升级）

当检测到异常行为时可启用，正常用户无感：

| 触发条件 | 措施 |
|---------|------|
| 同一 IP 一天内发送验证码超过 20 次 | 下一次要求输入图形验证码 |
| 同一邮箱收到验证码超过 10 次/天 | 标记可疑，管理员通知 |
| 新注册账号 24 小时内有异常操作 | 要求二次验证 |

**轻量实现方案**（无需第三方服务）：

```javascript
// 简单算术题验证码（纯前端生成，服务端验证答案即可）
// 不依赖 reCAPTCHA 等外部服务，适合小规模应用

// 前端生成题目：Math.floor(Math.random() * 10) + Math.floor(Math.random() * 10)
// 服务端只需校验 answer 是否等于预期值

// 更安全的方案（后期可选）：
// - Cloudflare Turnstile（免费，与 Email Service 同生态）
// - hCaptcha（隐私友好替代 reCAPTCHA）
```

#### 四层防护总结

```
请求进入
    │
    ▼
┌─────────────────────────────────┐
│ 第一层：IP 限频（内存滑动窗口）   │ ← 拦截 99% 的简单脚本
│  同 IP 60s 内最多 3 次发验证码    │
└──────────────┬──────────────────┘
               │ 通过
               ▼
┌─────────────────────────────────┐
│ 第二层：邮箱冷却（DB 查询）       │ ← 防换 IP 轰炸同一邮箱
│  同一邮箱 60s 内只能发 1 次       │
│  发送前清除旧未用验证码            │
└──────────────┬──────────────────┘
               │ 通过
               ▼
┌─────────────────────────────────┐
│ 第三层：暴力破解防护              │ ← 验证环节防猜码
│  单邮箱连续错 5 次锁 15 分钟     │
│  timingSafeCompare 安全比较       │
│  验证码过期/使用即失效             │
└──────────────┬──────────────────┘
               │ 通过
               ▼
┌─────────────────────────────────┐
│ 第四层：人机校验（按需触发）       │ ← 高级场景可选启用
│  IP 日发 >20 次需过图形验证       │
│  可接 Cloudflare Turnstile       │
└─────────────────────────────────┘
```

#### 验证码生成安全性

```javascript
const crypto = require('crypto')

/**
 * 生成 N 位数字验证码
 * 使用 crypto.randomInt（加密安全随机数）
 * 绝对不要用 Math.random()
 */
function generateCode(digits = 6) {
  let code = ''
  for (let i = 0; i < digits; i++) {
    code += crypto.randomInt(0, 10).toString()
  }
  return code
}

// 熵值分析：
// 6位数字 = 10^6 = 1,000,000 种组合
// 配合 IP 限频（3次/分钟）+ 邮箱冷却（60s），
// 攻击者每分钟最多尝试 3 次 → 穷举需要 ~231 天
// 再配合错误5次锁定 → 实际上不可能暴破
```

---

## 七、后端关键中间件

### JWT 鉴权中间件

```javascript
// middleware/auth.js
import jwt from 'jsonwebtoken'

export function authMiddleware(req, res, next) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: '未登录' })
  }
  try {
    const payload = jwt.verify(header.slice(7), process.env.JWT_SECRET)
    req.userId = payload.sub
    req.userEmail = payload.email
    next()
  } catch {
    res.status(401).json({ success: false, message: 'token 已过期' })
  }
}
```

### 路由隔离策略

```javascript
// 认证路由（无需鉴权）
app.use('/auth', authRouter)

// 所有 /api/* 路由统一鉴权
app.use('/api', authMiddleware, apiRouter)
```

---

## 八、前端改造

### 8.1 新增路由

```javascript
// router/index.js 新增
{ path: '/login',    name: 'Login',    component: LoginView },
{ path: '/register', name: 'Register', component: RegisterView },

// 守卫：未登录跳转 /login
router.beforeEach((to, from, next) => {
  const auth = useAuthStore()
  if (to.name === 'Kanban' && !auth.token) next('/login')
  else next()
})
```

### 8.2 AuthStore（Pinia）

```javascript
// stores/auth.js
import { defineStore } from 'pinia'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    token: null,        // access_token（内存）
    user: null,
  }),
  actions: {
    async refresh() {
      // POST /auth/refresh → cookie 自动携带 refresh_token
      const { data } = await http.post('/auth/refresh')
      this.token = data.access_token
      this.user  = data.user
    },
    logout() {
      this.token = null
      this.user  = null
      http.post('/auth/logout')
    }
  }
})
```

### 8.3 axios 拦截器

```javascript
// api/index.js 新增
http.interceptors.request.use(cfg => {
  const auth = useAuthStore()
  if (auth.token) cfg.headers.Authorization = `Bearer ${auth.token}`
  return cfg
})

http.interceptors.response.use(null, async err => {
  if (err.response?.status === 401 && !err.config._retry) {
    err.config._retry = true
    await useAuthStore().refresh()   // 用 refresh_token 续期
    return http(err.config)
  }
  return Promise.reject(err)
})
```

### 8.4 页面结构

```
views/
  LoginView.vue        邮箱+密码登录 / Google 登录按钮
  RegisterView.vue     邮箱注册 → 验证码 → 设置密码
components/
  OAuthButton.vue      Google 一键登录按钮
```

### 8.5 LandingPage / KanbanView 改造

- **LandingPage**：登录后显示用户头像/名称，未登录显示「登录」按钮
- **KanbanView**：加载时自动获取当前用户项目列表（已有 `/api/projects` 改造后自动隔离）

---

## 九、版本升级与数据兼容（核心章节）

### 9.1 核心问题

升级到用户体系后，**现有数据库中的 projects 全部没有 `creator_id`**，如果直接加鉴权：
- 所有 `WHERE creator_id = ?` 查不到旧数据
- 用户登录后看到空白看板，所有历史数据"消失"

### 9.2 迁移策略：虚拟用户 `_legacy`

**核心思路**：为所有旧数据创建一个虚拟的 `_legacy` 用户，升级后首次注册的用户自动继承这些数据。

#### 迁移流程

```
启动时 migrateSchema() 检测
       │
       ▼
projects 表有 creator_id 列？──No──► ALTER TABLE 加列 + 创建索引
       │
      Yes
       │
       ▼
存在 creator_id 为 NULL 的项目？──No──► 无需迁移，正常启动
       │
      Yes
       │
       ▼
创建 _legacy 用户（如已存在则复用）
       │
       ▼
UPDATE projects SET creator_id = '_legacy' WHERE creator_id IS NULL
       │
       ▼
在 _meta 表记录迁移标记
```

#### `_legacy` 用户定义

```sql
-- 虚拟用户，不在正常登录流程中出现
INSERT OR IGNORE INTO users (id, email, display_name, provider, email_verified, created_at)
VALUES ('_legacy', 'legacy@kanlite.local', '历史数据', 'system', 1, '2026-04-27T00:00:00Z');
```

#### 迁移代码

```javascript
function migrateSchema() {
  // ---- 1. 添加 projects.creator_id 列 ----
  try {
    const cols = db.prepare("PRAGMA table_info(projects)").all()
    const hasCreatorId = cols.some(c => c.name === 'creator_id')
    if (!hasCreatorId) {
      db.exec('ALTER TABLE projects ADD COLUMN creator_id TEXT REFERENCES users(id)')
      console.log('✅ Schema 迁移: 已为 projects 表添加 creator_id 列')
    }
    }
  } catch (err) {
    console.error('❌ Schema 迁移失败:', err.message)
  }

  // ---- 2. 旧数据归属迁移 ----
  try {
    const orphanCount = db.prepare(
      "SELECT COUNT(*) as cnt FROM projects WHERE creator_id IS NULL"
    ).get().cnt

    if (orphanCount > 0) {
      // 确保 _legacy 用户存在
      db.prepare(`
        INSERT OR IGNORE INTO users (id, email, display_name, provider, email_verified, created_at)
        VALUES ('_legacy', 'legacy@kanlite.local', '历史数据', 'system', 1, ?)
      `).run(new Date().toISOString())

      // 归属所有无主项目
      db.prepare("UPDATE projects SET creator_id = '_legacy' WHERE creator_id IS NULL").run()
      console.log(`✅ 数据迁移: ${orphanCount} 个历史项目已归属 _legacy 用户`)
    }
  } catch (err) {
    console.error('❌ 数据归属迁移失败:', err.message)
  }

  // ---- 3. 添加索引 ----
  try {
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_projects_creator_id ON projects(creator_id);
      CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
      CREATE INDEX IF NOT EXISTS idx_sprints_project_id ON sprints(project_id);
      CREATE INDEX IF NOT EXISTS idx_comments_task_id ON comments(task_id);
    `)
  } catch (err) {
    console.error('❌ 索引创建失败:', err.message)
  }

  // ---- 4. 原有迁移（due_date）保持不变 ----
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
```

### 9.3 旧数据继承：首次注册用户接管

当系统检测到 `_legacy` 用户有数据，且**第一个真实用户**注册时，提供「继承历史数据」选项：

```
┌─────────────────────────────────────┐
│       🎉 注册成功！                  │
│                                     │
│  检测到系统存在历史项目数据。         │
│  是否将这些数据归属到您的账户？       │
│                                     │
│  ┌───────────┐  ┌───────────┐       │
│  │  继承数据  │  │  不继承   │       │
│  └───────────┘  └───────────┘       │
└─────────────────────────────────────┘
```

后端实现：

```javascript
// POST /auth/claim-legacy
// 首次注册用户可调用此接口接管 _legacy 数据
app.post('/auth/claim-legacy', authMiddleware, (req, res) => {
  // 只有第一个真实用户可以继承
  const realUserCount = db.prepare(
    "SELECT COUNT(*) as cnt FROM users WHERE id != '_legacy' AND provider != 'system'"
  ).get().cnt

  if (realUserCount > 1) {
    return res.status(400).json({ 
      success: false, 
      message: '历史数据已被其他用户继承' 
    })
  }

  const result = db.prepare(
    "UPDATE projects SET creator_id = ? WHERE creator_id = '_legacy'"
  ).run(req.userId)

  res.json({ 
    success: true, 
    claimed: result.changes,
    message: `已继承 ${result.changes} 个历史项目` 
  })
})
```

### 9.4 兼容性保障策略

| 场景 | 处理方式 |
|------|---------|
| 全新安装（无旧数据） | 正常流程，注册即用 |
| 旧版本升级（有旧数据） | `migrateSchema()` 自动处理，旧数据归 `_legacy` |
| 首个注册用户 | 前端提示「继承历史数据」，一键接管 |
| 后续注册用户 | 看不到 `_legacy` 数据，各自独立 |
| 回滚到旧版本 | `creator_id` 列为 NULLABLE，旧代码忽略该列不受影响 |
| `_legacy` 用户数据无人继承 | 系统仍正常运行，`_legacy` 数据不可见但不丢失 |

### 9.5 数据完整性保障

```javascript
// 创建项目时强制注入 creator_id（NOT NULL 约束应用后）
app.post('/api/projects', authMiddleware, (req, res) => {
  const userId = req.userId  // 从 JWT 解析
  // ... INSERT 时 creator_id = userId（创建人=当前用户）
})

// 查询时双重保障：SQL WHERE + 中间件校验
// 即使 SQL 漏了 WHERE，中间件也会做归属验证
```

### 9.6 数据库版本标记

在 `_meta` KV 表中记录迁移版本，避免重复迁移：

```sql
CREATE TABLE IF NOT EXISTS _meta (key TEXT PRIMARY KEY, value TEXT);

-- 迁移完成后
INSERT OR REPLACE INTO _meta (key, value) VALUES ('schema_version', '0.12.0');
INSERT OR REPLACE INTO _meta (key, value) VALUES ('legacy_migrated', '1');
```

启动时检查：

```javascript
const meta = db.prepare("SELECT value FROM _meta WHERE key = 'schema_version'").get()
if (!meta || meta.value < '0.12.0') {
  // 执行 0.12.0 迁移逻辑
  migrateToV120()
}
```

---

## 十、前端登录/注册页面设计

### 10.1 LoginView

```
┌──────────────────────────────────────┐
│                                      │
│           📋 KanLite                 │
│         轻量看板，高效协作             │
│                                      │
│  ┌──────────────────────────────┐    │
│  │  📧 邮箱                     │    │
│  └──────────────────────────────┘    │
│  ┌──────────────────────────────┐    │
│  │  🔒 密码                     │    │
│  └──────────────────────────────┘    │
│                                      │
│  ┌──────────────────────────────┐    │
│  │          登  录              │    │  ← 紫蓝渐变主按钮
│  └──────────────────────────────┘    │
│                                      │
│  ─────────── 或 ───────────          │
│                                      │
│  ┌──────────────────────────────┐    │
│  │  🔵 使用 Google 登录         │    │  ← 白底+Google图标
│  └──────────────────────────────┘    │
│                                      │
│  还没有账户？ 立即注册               │
│                                      │
└──────────────────────────────────────┘
```

### 10.2 RegisterView

```
┌──────────────────────────────────────┐
│                                      │
│           📋 KanLite                 │
│         创建您的账户                  │
│                                      │
│  Step 1: 输入邮箱                    │
│  ┌──────────────────────────────┐    │
│  │  📧 邮箱地址                 │    │
│  └──────────────────────────────┘    │
│  ┌──────────────────────────────┐    │
│  │  🔒 设置密码                 │    │
│  └──────────────────────────────┘    │
│  ┌──────────────────────────────┐    │
│  │  🔒 确认密码                 │    │
│  └──────────────────────────────┘    │
│                                      │
│  ┌──────────────────────────────┐    │
│  │       发送验证码              │    │
│  └──────────────────────────────┘    │
│                                      │
│  Step 2: 输入验证码（发送后显示）     │
│  ┌───┐┌───┐┌───┐┌───┐┌───┐┌───┐    │
│  │   ││   ││   ││   ││   ││   │    │  ← 6位独立输入框
│  └───┘└───┘└───┘└───┘└───┘└───┘    │
│                                      │
│  ┌──────────────────────────────┐    │
│  │       注册并登录              │    │
│  └──────────────────────────────┘    │
│                                      │
│  已有账户？ 立即登录                 │
│                                      │
└──────────────────────────────────────┘
```

---

## 十一、依赖包清单

### 后端新增

```bash
npm install jsonwebtoken bcryptjs passport passport-google-oauth20 cookie-parser dotenv
```

| 包 | 用途 |
|---|---|
| `jsonwebtoken` | 签发 / 验证 JWT |
| `bcryptjs` | 密码哈希（纯 JS，无原生依赖） |
| `passport` | OAuth 框架 |
| `passport-google-oauth20` | Google OAuth 2.0 策略 |
| `cookie-parser` | 读取 httpOnly cookie 中的 refresh_token |
| `dotenv` | 环境变量管理 |

> **邮件发送**：使用 Cloudflare Email Service REST API，无需安装额外 npm 包，原生 fetch 即可。

### 前端新增

```bash
npm install pinia
```

---

## 十二、环境变量

```env
# .env（加入 .gitignore）
JWT_SECRET=随机64位字符串
JWT_ACCESS_EXPIRES=1h
JWT_REFRESH_EXPIRES=30d

# Google OAuth
GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=xxx
GOOGLE_CALLBACK_URL=http://localhost:3001/auth/google/callback

# 邮件（Cloudflare Email Service）
CF_ACCOUNT_ID=your_cloudflare_account_id
CF_API_TOKEN=your_email_sending_api_token
MAIL_FROM=noreply@yourdomain.com

# 前端地址（OAuth 回调重定向用）
FRONTEND_URL=http://localhost:5173
```

---

## 十三、安全要点

| 点 | 措施 |
|---|---|
| 密码 | bcrypt salt rounds=12 |
| access_token | 内存存储，1小时过期，不持久化 |
| refresh_token | httpOnly; Secure; SameSite=Strict cookie |
| 验证码 | 10分钟过期 + 使用后立即标记 used=1 |
| 速率限制 | **四层防护**：①IP滑动窗口限频(发验证码3次/分) ②邮箱冷却(60s) ③错误5次锁15min ④按需人机校验 |
| SQL注入 | 全程 prepared statement（already done） |
| CORS | 仅允许前端域名 + 携带 credentials |
| 数据隔离 | 查询 WHERE creator_id + 操作前归属校验，双重保障 |
| 横向越权 | 更新/删除操作先查 creator_id 匹配，不匹配返回 403 |

---

## 十四、版本规划与分步交付

### v0.12.0 — 用户体系基础 + 数据隔离

**目标**：跑通注册/登录 + 所有数据归属用户 + 旧数据兼容

1. 建表：`users` / `refresh_tokens` / `email_verify_codes`
2. `migrateSchema()`：projects 加 `creator_id` 列 + 索引 + 旧数据归 `_legacy`
3. 实现 `POST /auth/register` → 发验证码（先 console.log）+ **四层防刷**
4. 实现 `POST /auth/verify-email` → 创建用户，返回 JWT + **安全比较 + 错误锁定**
5. 实现 `POST /auth/login` → 密码校验，返回 JWT
6. 实现 `POST /auth/refresh` / `POST /auth/logout` / `GET /auth/me`
7. 实现 JWT 鉴权中间件，接入所有 `/api/*` 路由
8. 实现归属验证辅助函数 + 改造 27 个 API 路由
9. 实现 `POST /auth/claim-legacy`（历史数据继承）
10. 前端：LoginView + RegisterView + AuthStore + axios 拦截器 + 路由守卫
11. 前端：KanbanView 加载时自动鉴权

### v0.13.0 — 真实邮件发送（Cloudflare Email Service）

12. 在 Cloudflare Dashboard 创建 API Token（Email Sending 权限）
13. 配置 `.env`：`CF_ACCOUNT_ID` / `CF_API_TOKEN` / `MAIL_FROM`
14. 验证域名 DNS 记录（SPF/DKIM/DMARC 自动配置）
15. 替换 console.log 为 Cloudflare REST API 真实发邮件
16. 验证码邮件模板（KanLite 品牌风格）
17. 验证码重发 / 过期提示

### v0.14.0 — Google OAuth

16. 注册 Google Cloud Console 应用，获取 Client ID/Secret
17. 安装 passport-google-oauth20，实现 `/auth/google` 回调
18. 前端 Google 登录按钮（OAuthButton.vue）
19. OAuth 回调后用户信息补全（设置 display_name）

### v0.15.0 — 用户体验增强

20. 用户头像/昵称显示（顶部导航栏）
21. 个人设置页（修改昵称/头像/密码）
22. 登录状态持久化优化
23. 可选：Cloudflare Workers binding 方式发邮件（边缘计算场景）

---

## 十五、后期扩展预留（团队协作）

当前阶段不考虑，但设计上预留扩展空间。

### 核心设计原则：creator_id 与 team_members 职责分离

```
┌─────────────────────────────────────────────────────────┐
│  projects.creator_id                                     │
│  ├── 语义：谁创建了这个项目（不可变）                      │
│  ├── 设置时机：项目创建时自动注入                          │
│  ├── 后期是否改名：❌ 不改，永远叫 creator_id              │
│  └── 后期是否可变：❌ 不可变                               │
│                                                          │
│  team_members 表（未来新增）                              │
│  ├── 语义：谁可以访问/编辑这个项目（可增删）                │
│  ├── 设置时机：创建者邀请时加入                            │
│  ├── 后期是否改名：❌ 不改                                │
│  └── 后期是否可变：✅ 随时增删成员                         │
│                                                          │
│  两者完全独立，互不干扰！                                  │
└─────────────────────────────────────────────────────────┘
```

### team_members 表（未来）

```sql
CREATE TABLE IF NOT EXISTS team_members (
  id          TEXT PRIMARY KEY,               -- 6位随机ID
  project_id  TEXT NOT NULL,
  user_id     TEXT NOT NULL,                 -- 被邀请的用户
  role        TEXT DEFAULT 'editor',         -- 'admin' | 'editor' | 'viewer'
  invited_by  TEXT NOT NULL,                 -- 邀请人（通常是 creator）
  joined_at   TEXT NOT NULL,
  PRIMARY KEY (project_id, user_id),         -- 一个用户在一个项目中只有一条记录
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (invited_by) REFERENCES users(id)
);
```

### 权限模型演进

| 阶段 | 权限判断 | 说明 |
|------|---------|------|
| **当前（v0.12.0）** | `creator_id === req.userId` | 二元：创建者可操作 / 其他人不可 |
| **未来（团队协作）** | `creator_id === req.userId` **或** `team_members 中有记录` | 三级权限：admin / editor / viewer |

### 角色权限定义（未来）

| 权限 | admin | editor | viewer | 说明 |
|------|-------|--------|--------|------|
| 查看项目/任务 | ✅ | ✅ | ✅ | 所有人可看 |
| 创建/编辑任务 | ✅ | ✅ | ❌ | editor 以上可编辑 |
| 管理列/Sprint | ✅ | ✅ | ❌ | editor 以上可管理 |
| 邀请成员 | ✅ | ❌ | ❌ | 仅 admin 可邀请 |
| 删除项目 | ✅ | ❌ | ❌ | 仅 admin（= creator）可删除 |
| 转让项目 | ✅ | ❌ | ❌ | 仅 admin 可转让 creator_id |

> **admin = creator**：项目创建者自动成为 admin，`creator_id` 永远是 admin，不可转让（除非主动转让）。
> **与 creator_id 的关系**：creator 天然是 admin，不需要在 team_members 中额外插一条记录。

### 查询逻辑演进

```javascript
// 当前（v0.12.0）：只看自己创建的
SELECT * FROM projects WHERE creator_id = ?

// 未来（团队协作）：看自己创建的 + 被邀请加入的
SELECT DISTINCT p.* FROM projects p
LEFT JOIN team_members tm ON p.id = tm.project_id
WHERE p.creator_id = ? OR tm.user_id = ?
ORDER BY p.sort_order

// 未来：判断某用户是否有编辑权限
function canEdit(projectId, userId) {
  const project = db.prepare('SELECT creator_id FROM projects WHERE id = ?').get(projectId)
  if (project.creator_id === userId) return true  // creator = admin
  const member = db.prepare(
    'SELECT role FROM team_members WHERE project_id = ? AND user_id = ?'
  ).get(projectId, userId)
  return member?.role === 'admin' || member?.role === 'editor'
}
```

### 扩展路线图

| 版本 | 变更 | creator_id 是否改动 |
|------|------|---------------------|
| v0.12.0 | 加 `creator_id` 字段 | — （首次添加） |
| v2.x.0 | 加 `team_members` 表 | ❌ 不改 |
| v2.x.0 | 查询逻辑加 OR | ❌ 不改 |
| v2.x.0 | 邀请/接受/移除成员 API | ❌ 不改 |
| v2.x.0 | 权限中间件升级 | ❌ 不改 |

> **结论**：`creator_id` 从 v0.12.0 到团队协作版本，**一次命名、永久不变**，不存在重命名或语义漂移的问题。
