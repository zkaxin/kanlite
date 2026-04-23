# KanLite · 轻看板

> 极简个人多项目管理看板工具

KanLite 是一款面向个人开发者和独立工作者的轻量级看板工具。以「简单、直觉、无摩擦」为设计理念，帮助用户用最少的操作成本管理多个项目的任务流转。

---

## 目录

- [产品概述](#产品概述)
- [页面结构](#页面结构)
- [功能详解](#功能详解)
  - [多项目管理](#1-多项目管理)
  - [看板列管理](#2-看板列管理)
  - [任务卡片](#3-任务卡片)
  - [拖拽交互](#4-拖拽交互)
  - [Sprint 迭代管理](#5-sprint-迭代管理)
  - [任务进度条](#6-任务进度条)
  - [评论系统](#7-评论系统)
  - [数据备份](#8-数据备份)
  - [侧边栏](#9-侧边栏)
- [交互规范](#交互规范)
- [数据模型](#数据模型)
- [技术架构](#技术架构)
- [快捷操作一览](#快捷操作一览)

---

## 产品概述

| 属性 | 说明 |
|------|------|
| **产品名** | KanLite（轻看板） |
| **定位** | 个人轻量级多项目看板 |
| **设计风格** | PartnerShare 科技紫蓝风（渐变 #6239F6→#297AF2，冷色底 #F5F7FD） |
| **核心交互** | 拖拽 |
| **数据存储** | SQLite 关系数据库（better-sqlite3），WAL 模式 |
| **版本** | v0.9.0 |

### 设计原则

1. **零学习成本** — 打开即用，所有操作符合看板直觉
2. **即时反馈** — 编辑即保存，拖拽即生效，无需手动点保存
3. **项目隔离** — 每个项目拥有独立的列配置和 Sprint 周期
4. **渐进增强** — 核心只需拖拽，进阶可使用 Sprint、评论、进度等

---

## 页面结构

```
/                  → Landing Page（产品介绍页）
/kanban            → 看板主页面
/kanban/:projectId → 参数化路由，刷新保持项目上下文
```

### Landing Page（`/`）

产品介绍页，支持多版本切换：

- **导航栏** — Logo + 「进入看板」按钮（固定顶部，毛玻璃背景）
- **Hero 区域** — 标题、描述、CTA 按钮、模拟看板预览图
- **核心功能** — 6 宫格功能卡片（拖拽排序、多项目、自定义列、优先级、备份、响应式）
- **技术栈** — Vue 3 / Vite / SQLite / Node.js / SortableJS
- **CTA 区域** — 再次引导进入看板
- **页脚** — Logo + 技术信息

**LandingV1 / LandingV2 切换：** 右上角浮窗下拉菜单可切换两个版本的介绍页。

### 看板页面（`/kanban`）

主操作页面，布局为：

```
┌─────────┬──────────────────────────────────────┐
│         │  项目名          年份▼ Sprint▼ [新建Sprint] │
│  侧边栏  │──────────────────────────────────────│
│         │  需求池 │ 待办 │ 进行中 │ 待审核 │ 已完成 │ [添加列] │
│  Logo   │  ┌────┐ │ ┌──┐ │  ┌──┐  │       │       │        │
│  ─────  │  │卡片│ │ │卡片│  │  │卡片│  │       │       │        │
│  我的项目 │  │    │ │ │   │  │  │   │  │       │       │        │
│  ○ 项目A │  └────┘ │ └──┘ │  └──┘  │       │       │        │
│  ● 项目B │  [+添加]│ [+添加]│[+添加] │[+添加]│[+添加]│        │
│  ○ 项目C │        │       │        │       │       │        │
│  ─────  │                                        │
│ [+新建] │                                        │
│ [导出备份]│                                        │
└─────────┴──────────────────────────────────────┘
```

---

## 功能详解

### 1. 多项目管理

每个项目是独立的工作空间，拥有独立的列配置、任务列表和 Sprint。

| 操作 | 方式 | 说明 |
|------|------|------|
| 创建项目 | 侧边栏底部「新建项目」按钮 | 弹窗输入名称，自动创建 5 个默认列 |
| 切换项目 | 点击侧边栏项目名 | 自动加载该项目 Sprint 和任务 |
| 重命名项目 | 项目上 hover → ✏️ 按钮 | 弹窗输入新名称 |
| 删除项目 | 项目上 hover → 🗑️ 按钮 | 二次确认后删除，FK CASCADE 级联清除任务、Sprint、评论 |
| 项目排序 | 拖拽侧边栏项目 | 乐观更新，失败自动回滚 |

**新建项目默认列：**

| 列 ID | 默认名称 | 颜色 |
|--------|---------|------|
| review | 需求池 | #8B5CF6 |
| custom_1 | 待办 | #297AF2 |
| custom_4 | 进行中 | #297AF2 |
| custom_6 | 待审核 | #8b5cf6 |
| custom_5 | 已完成 | #10B981 |

> 注：列 ID 沿用了从 lowdb 迁移时的原始 ID 命名（早期全局列 ID），新建自定义列使用 `col_N` 格式递增。

**路由参数化：** 切换项目时 URL 更新为 `/kanban/:projectId`，刷新页面保持当前项目上下文，支持浏览器前进/后退。

### 2. 看板列管理

列是项目级的，每个项目拥有独立的列配置，以 JSON 数组形式存储在 `projects.columns` 字段中。

| 操作 | 方式 | 说明 |
|------|------|------|
| 添加列 | 看板右侧「添加列」虚线框 | 弹窗输入名称 + 选择颜色（8 种预设色） |
| 重命名列 | 点击列标题文字 | 行内编辑，Enter/blur 保存，Esc 取消 |
| 删除列 | 列标题右侧 ⋮ 按钮 | 二次确认，该列任务自动移至最左侧列 |
| 列排序 | 拖拽列头 | 乐观更新本地顺序，同步后端持久化 |

**自定义列 ID 规则：** 用户添加的列自动递增命名为 `col_1`、`col_2`...

**预设颜色选项：** 🔴 #ef4444 | 🟡 #f59e0b | 🟢 #10b981 | 🔵 #6366f1 | 🟣 #8b5cf6 | 🩷 #ec4899 | 🩵 #06b6d4 | ⚪ #8b8b8b

### 3. 任务卡片

#### 卡片信息展示

卡片从上到下依次展示：

1. **标题** — 加粗，进度 100% 时加删除线
2. **描述** — 最多两行截断
3. **进度条** — 仅在有进度时显示（>0%）
4. **进度百分比 + 评论数** — 标签形式
5. **优先级** — 高🔴 / 中🟡 / 低⚪ 药丸徽章
6. **创建时间 + 完成时间** — 底部灰色小字

#### 优先级视觉

| 优先级 | 左侧边条颜色 | 卡片标签 |
|--------|------------|---------|
| 高 (high) | 🔴 红色 #EF4444 | 红底红字 |
| 中 (medium) | 🟡 橙色 #F59E0B | 橙底橙字 |
| 低 (low) | ⚪ 灰色 #9D9EA9 | 灰底灰字 |

#### 创建任务

**方式一：行内快速添加**

点击列底部「添加卡片」→ 出现行内 textarea 编辑区

| 快捷键 | 功能 |
|--------|------|
| Enter | 提交任务 |
| Shift + Enter | 换行 |
| 点击外部 | 有内容则提交，无内容则取消 |

**方式二：任务弹窗新建**

点击列底部「添加卡片」按钮（某些入口）→ 弹出 TaskModal → 输入标题后 Enter 创建

#### 编辑任务

点击卡片打开 TaskModal，编辑模式下各字段即时保存：

| 字段 | 保存时机 | 说明 |
|------|---------|------|
| 标题 | blur（失焦）/ Enter | 通栏大字体输入框 |
| 描述 | blur | textarea，最多 500 字 |
| 状态 | change | 下拉选择当前项目所有列 |
| 优先级 | change | 高/中/低 三档 |
| 进度 | 拖拽结束 | 拖拽过程中 150ms 防抖实时保存 |

#### 删除任务

卡片 hover → 显示编辑/删除按钮 → 删除 → 二次确认弹窗（FK CASCADE 自动删除关联评论）

### 4. 拖拽交互

基于 SortableJS 实现，三处可拖拽：

#### 任务卡片拖拽

- **跨列拖拽** — 任务可在任意列之间移动，自动更新状态
- **列内排序** — 同列内拖拽调整顺序
- **视觉反馈** — 拖拽目标列高亮（drag-over）、ghost 占位、拖拽阴影
- **乐观更新** — 拖拽立即生效，后端同步失败自动回滚
- **触摸支持** — 移动端可拖拽（`delayOnTouchOnly: true`，`touchStartThreshold: 3`）

#### 列拖拽排序

- 拖拽列头可调整列的显示顺序
- 「添加列」按钮不可拖入（`filter: '.add-column-trigger'`）
- 乐观更新 + 后端持久化

#### 项目拖拽排序

- 侧边栏项目列表支持拖拽排序
- 乐观更新 + 后端持久化

### 5. Sprint 迭代管理

Sprint 是**项目级**的，每个项目拥有独立的 Sprint 列表。

#### Sprint 数据模型

| 字段 | 类型 | 说明 |
|------|------|------|
| id | TEXT PK | 6 位随机字符串 |
| project_id | TEXT NN (FK) | 所属项目 ID |
| name | TEXT NN | Sprint 名称（自动生成格式：Sprint-yymmdd） |
| end_date | TEXT NN | 截止日期 (YYYY-MM-DD) |
| goal | TEXT | Sprint 目标描述 |
| created_at | TEXT NN | 创建时间 |

#### Sprint 筛选栏

看板 header 区域的筛选控件：

```
项目名    [2026 ▼]  [Sprint-260430 ▼]  目标描述文字...  [+ 新建Sprint]
```

| 控件 | 功能 |
|------|------|
| 年份下拉 (FilterSelect) | 过滤显示该年份的 Sprint，降序排列 |
| Sprint 下拉 (FilterSelect) | 选择查看的 Sprint，切换后加载该 Sprint 的任务 |
| 目标显示 | 当前选中 Sprint 的目标描述（有则显示） |
| 新建 Sprint | 打开创建弹窗 |

**筛选规则：** 必须选择某个 Sprint，不支持查看全部任务。按 `end_date` 归属年份，按 `end_date` 降序排列。切换项目时自动重置并选中最新 Sprint。

#### 新建 Sprint

弹窗表单：

| 字段 | 必填 | 说明 |
|------|------|------|
| 结束日期 | ✅ | 日历选择器（vanilla-calendar-pro v3），禁选过去日期 |
| Sprint 名称 | ❌ | 留空自动根据截止日期生成（如 Sprint-260423） |
| Sprint 目标 | ❌ | 描述本次 Sprint 目标 |
| 复制未完成卡片 | ❌ | 开关，开启后从上一个 Sprint 复制 progress <100% 的任务（进度重置为 0） |

创建后自动选中新建的 Sprint。

#### 删除 Sprint

- 若同项目存在其他 Sprint → 该 Sprint 的任务自动转移到最新 Sprint
- 若无其他 Sprint → 孤立任务及关联评论一同删除

#### 任务归属

- 每条任务必须归属某个 Sprint（`task.sprint_id`，允许为 NULL）
- 行内快速添加的任务默认归属当前选中的 Sprint
- Sprint 之间任务隔离，不会跨 Sprint 显示

### 6. 任务进度条

#### 卡片上的进度条

- 仅在进度 > 0% 时显示
- 进度 100% 时变为绿色，卡片标题加删除线，显示「已完成」标签
- 进度 100% 时记录 `completed_at` 时间，卡片底部显示完成时间

#### TaskModal 中的进度条

- 可拖拽滑块，支持鼠标和触摸操作
- 拖拽过程中 150ms 防抖实时保存到后端
- 进度值实时显示（如 `65%`），100% 显示 ✅ 已完成
- 拖到 100% 自动标记完成，回退则清除完成状态

### 7. 评论系统

#### 发表评论

- TaskModal 编辑模式下底部评论区
- Enter 发布，Shift+Enter 换行
- 发送按钮（📋 图标）

#### 编辑评论

- 点击评论右侧 ✏️ 按钮
- 行内编辑，Enter 保存，Esc 取消
- 编辑后显示「(已编辑)」标记（`updated_at` 字段）

#### 删除评论

- 点击评论右侧 🗑️ 按钮 → 变为 ✅ 确认态（红色闪烁）
- 再次点击确认删除
- 不点击则自动取消（点击其他区域）

#### 评论数

- 卡片列表显示评论数（SQL 子查询 `comment_count`）
- TaskModal 评论标题显示 `(3)` 计数

### 8. 数据备份

侧边栏底部「导出备份」按钮：

- 导出所有项目、任务、Sprint、评论数据为 JSON 文件
- 文件名格式：`axin-kanban-backup-YYYY-MM-DD.json`
- 列数据内嵌在各项目中（columns JSON 字段已解析为数组）

### 9. 侧边栏

#### 折叠/展开

| 操作 | 效果 |
|------|------|
| 手动点击折叠按钮 | 切换折叠状态 |
| 手动点击展开 | 锁定展开状态，hover 移出不收回 |
| hover 悬浮（折叠状态） | 自动展开，移出 300ms 后收回 |
| 刚手动收起后 | 500ms 内忽略 hover，防止误触 |

#### 折叠状态

- 侧边栏宽度从 240px 缩至 56px
- Logo 显示简化图标（kanlite-fa.png）
- 项目名以彩色首字方块展示（20×20，基于 ID 哈希取色）
- 按钮只显示图标，tooltip 提示文字

#### 项目颜色

每个项目自动分配颜色（基于 ID 字符串哈希）：

```
可选颜色: #6239F6 #297AF2 #8B5CF6 #10B981 #EC4899 #F59E0B #06B6D4 #EF4444
```

---

## 交互规范

### 即时保存

TaskModal 编辑模式下，所有字段编辑后自动保存，无手动「保存」按钮：

- **文本字段**（标题、描述）→ blur 时保存
- **下拉字段**（状态、优先级）→ change 时保存
- **进度条** → 拖拽结束保存（拖拽中 150ms 防抖实时保存）

### 乐观更新

拖拽操作采用乐观更新策略：

1. 用户拖拽 → 立即更新本地 UI
2. 后台发送 API 请求
3. 请求失败 → 回滚本地数据，重新从后端加载

### 二次确认

以下操作需要二次确认：

| 操作 | 确认方式 |
|------|---------|
| 删除项目 | ConfirmModal 弹窗 |
| 删除任务 | ConfirmModal 弹窗 |
| 删除列 | ConfirmModal 弹窗 |
| 删除评论 | 内联两步确认（首次点击变确认态，再次点击执行） |

### Toast 消息

操作结果通过 Toast 提示反馈：

| 类型 | 场景 |
|------|------|
| success（绿） | 创建/更新/导出成功 |
| info（蓝） | 删除操作 |
| error（红） | 操作失败、后端未启动 |

---

## 数据模型

### SQLite 表结构

```
projects 表
├── id          TEXT PRIMARY KEY      -- 6位随机字符串
├── name        TEXT NOT NULL         -- 项目名称
├── sort_order  INTEGER DEFAULT 0     -- 排序序号
├── columns     TEXT NOT NULL         -- 列配置 JSON: [{id, label, color, sort_order}]
├── next_column_num INTEGER DEFAULT 1 -- 自定义列计数器
└── created_at  TEXT NOT NULL         -- 创建时间 (ISO 8601)

tasks 表
├── id            TEXT PRIMARY KEY
├── project_id    TEXT NOT NULL (FK → projects.id ON DELETE CASCADE)
├── sprint_id     TEXT (FK → sprints.id, 可为空)
├── title         TEXT NOT NULL
├── desc          TEXT DEFAULT ''
├── status        TEXT NOT NULL        -- 列ID (如 "review", "custom_1")
├── priority      TEXT DEFAULT 'medium' -- high/medium/low
├── progress      INTEGER DEFAULT 0   -- 0-100
├── completed_at  TEXT                 -- 完成时间 (可为空)
├── sort_order    INTEGER DEFAULT 0
└── created_at    TEXT NOT NULL

sprints 表
├── id          TEXT PRIMARY KEY
├── project_id  TEXT NOT NULL (FK → projects.id ON DELETE CASCADE)
├── name        TEXT NOT NULL
├── end_date    TEXT NOT NULL
├── goal        TEXT DEFAULT ''
└── created_at  TEXT NOT NULL

comments 表
├── id          TEXT PRIMARY KEY
├── task_id     TEXT NOT NULL (FK → tasks.id ON DELETE CASCADE)
├── content     TEXT NOT NULL
├── created_at  TEXT NOT NULL
└── updated_at  TEXT                 -- 编辑时间 (可为空)
```

### 核心实体关系

```
Project（项目）1 ── N Task（任务）
Project（项目）1 ── N Sprint（迭代）
  Sprint（迭代）1 ── N Task（任务）
  Task（任务）1 ── N Comment（评论）
```

### ID 体系

所有实体使用 6 位字母+数字随机字符串（如 `Hvi4DD`），容量约 62⁶ ≈ 568 亿。`genUniqueId()` 函数查询已有 ID 后确保不碰撞。

### 数据迁移历史

| 版本 | 迁移内容 | 说明 |
|------|---------|------|
| v0.5.0 | 为无 Sprint 的项目创建默认 Sprint | 归入无归属任务 |
| v0.6.0 | 全局 columns 迁移到各项目内嵌 | lowdb 时代迁移 |
| **v0.9.0** | **lowdb (JSON) → better-sqlite3 (SQLite)** | **首次启动自动迁移：读 kanban.json → INSERT 4张表 → 归档旧文件** |

---

## 技术架构

### 前端

| 技术 | 用途 |
|------|------|
| Vue 3 (Composition API) | 响应式框架 |
| Vite | 构建工具 |
| Vue Router | 路由管理（`/`、`/kanban/:projectId?`） |
| SortableJS | 拖拽排序引擎 |
| vanilla-calendar-pro v3 | Sprint 日期选择器（导出名 `Calendar`） |
| Bootstrap Icons | 图标库 |
| 自定义 CSS | 科技紫蓝设计风格 |

### 后端

| 技术 | 用途 |
|------|------|
| Node.js v22 LTS + Express | HTTP 服务（端口 3001） |
| **better-sqlite3** | **SQLite 同步数据库驱动** |
| WAL 模式 | 提升并发读性能 |
| 外键级联删除 (FK CASCADE) | 自动清理关联数据（删项目→删任务/Sprint；删任务→删评论） |

### 数据文件

| 文件 | 说明 |
|------|------|
| `server/data/kanban.db` | SQLite 主数据库文件 |
| `server/data/kanban.json.archive` | 原 lowdb JSON 数据归档（v0.9.0 迁移后自动生成） |

### API 概览

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/projects` | 获取所有项目（含解析后的 columns 数组） |
| POST | `/api/projects` | 创建项目（自动创建 5 默认列） |
| PUT | `/api/projects/:id` | 重命名项目 |
| DELETE | `/api/projects/:id` | 删除项目（FK CASCADE） |
| PATCH | `/api/projects/reorder` | 项目排序 |
| GET | `/api/projects/:id/columns` | 获取项目列（从 columns JSON 解析） |
| POST | `/api/projects/:id/columns` | 添加列（更新 projects.columns JSON） |
| PUT | `/api/projects/:id/columns/:colId` | 重命名列 |
| DELETE | `/api/projects/:id/columns/:colId` | 删除列（任务迁移至最左列） |
| PATCH | `/api/projects/:id/columns/reorder` | 列排序 |
| GET | `/api/projects/:id/sprints` | 获取项目 Sprint 列表 |
| POST | `/api/sprints` | 创建 Sprint（支持复制未完成任务） |
| PUT | `/api/sprints/:id` | 更新 Sprint |
| DELETE | `/api/sprints/:id` | 删除 Sprint（转移或孤立删除任务） |
| GET | `/api/sprints/:id/tasks` | 获取 Sprint 下所有任务（含 comment_count 子查询） |
| POST | `/api/tasks` | 创建任务 |
| PUT | `/api/tasks/:id` | 更新任务 |
| DELETE | `/api/tasks/:id` | 删除任务（FK CASCADE → 删评论） |
| PATCH | `/api/tasks/:id/status` | 更新状态（拖拽场景） |
| PATCH | `/api/tasks/:id/progress` | 更新进度（自动处理 completed_at） |
| PATCH | `/api/tasks/reorder` | 批量更新任务排序（transaction） |
| GET | `/api/tasks/:taskId/comments` | 获取任务评论 |
| POST | `/api/tasks/:taskId/comments` | 发表评论 |
| PUT | `/api/comments/:id` | 编辑评论 |
| DELETE | `/api/comments/:id` | 删除评论 |
| GET | `/api/export` | 导出全部数据（columns 已解析为数组） |

---

## 快捷操作一览

### 任务卡片

| 操作 | 方式 |
|------|------|
| 打开编辑 | 点击卡片 / 点击 ✏️ 按钮 |
| 删除 | hover → 🗑️ 按钮 → 确认 |
| 拖拽移动 | 拖拽卡片到目标列 |

### 行内添加任务

| 快捷键 | 功能 |
|--------|------|
| Enter | 提交 |
| Shift + Enter | 换行 |
| Esc | 取消 |
| blur | 有内容则提交，无内容则取消 |

### 列标题

| 操作 | 方式 |
|------|------|
| 重命名 | 点击列标题文字 → 编辑 → Enter/blur 保存 |
| 取消编辑 | Esc |
| 删除列 | 点击 ⋮ 按钮 → 确认 |

### TaskModal

| 快捷键 | 功能 |
|--------|------|
| Enter（标题框） | 新建模式：创建任务 / 编辑模式：保存标题 |
| Shift + Enter（评论框） | 换行 |
| Enter（评论框） | 发布评论 |
| Esc（评论编辑） | 取消编辑 |

### Sprint

| 操作 | 方式 |
|------|------|
| 切换 Sprint | 下拉选择 → 自动加载任务 |
| 切换年份 | 年份下拉 → 自动选中该年最新 Sprint |
| 新建 Sprint | 「新建 Sprint」按钮 → 填写表单 → 创建 |

### 侧边栏

| 操作 | 方式 |
|------|------|
| 切换项目 | 点击项目名 |
| 折叠/展开 | 点击顶部切换按钮 |
| 重命名项目 | hover → ✏️ |
| 删除项目 | hover → 🗑️ |
| 项目排序 | 拖拽项目 |
| 导出备份 | 底部「导出备份」按钮 |

---

*最后更新：v0.9.0 · 2026-04-23 · SQLite 数据库*
