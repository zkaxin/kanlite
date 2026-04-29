# KanLite 一人一库方案设计文档

> 基准版本：v0.15.0
> 日期：2026-04-29
> 关联文档：`docs/auth-and-data-isolation-design.md`

---

## 文档索引

本方案已拆分为两个独立文档：

### 1. [v0.16.0 一人一库物理隔离](./v0.16.0-per-user-db.md) — **当前要实施的**

一人一库核心架构改造，将共享数据库拆分为全局库 + 用户独立库。

- 全局库 `global.db`：认证数据（users / refresh_tokens / email_verify_codes）
- 用户库 `u_xxx.db`：业务数据（projects / tasks / sprints / comments）
- db-factory.js 工厂 + LRU 缓存连接管理
- 认证中间件改造（注入 `req.globalDb` + `req.userDb`）
- API 层 db 实例切换（`db` → `req.userDb`）
- 数据迁移脚本（从 kanban.db 拆分到独立用户库）
- 前端零改动

### 2. [协作功能设计（未来规划）](./collaboration-design.md) — **v0.16.0 完成后实施**

基于一人一库架构的项目协作功能设计。

- `shared_projects` 表（被邀请者库 — 路由索引）
- `project_members` 表（拥有者库 — 成员管理）
- `resolveProjectDb` 中间件（跨库路由）
- 邀请/接受/拒绝流程 + 成员管理 API
- 权限控制（admin / editor / viewer）

---

## 版本路线

```
v0.15.0  共享库 + creator_id 逻辑隔离（当前版本）
    ↓
v0.16.0  一人一库物理隔离（→ v0.16.0-per-user-db.md）
    ↓
未来版本  协作功能（→ collaboration-design.md）
```
