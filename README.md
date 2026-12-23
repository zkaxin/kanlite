<p align="center">
  <img src="frontend/public/kanlite-logo.png" alt="KanLite" height="64">
  <br>
  <strong>KanLite · 轻看板</strong>
</p>

<p align="center">
  极简个人多项目管理看板 · 多项目 / Sprint / 子卡片 / 评论
</p>

<p align="center">
  <a href="https://kanlite.xyz">在线体验</a> ·
  <a href="./CHANGELOG.md">更新日志</a> ·
  <a href="./docs/kanlite-simple-use-guide-2026-05-26.md">使用指南</a>
</p>

---

KanLite（轻看板）是一个面向个人与独立开发者的轻量级项目管理工具。以「简单、直觉、无摩擦」为设计理念，帮助用户用最少的操作成本管理多个项目的任务流转。

当前开源版本：**v1.3.0**（2026-11-30）。

## 功能特性

- **多项目管理**：独立项目空间，项目列表支持拖拽排序
- **看板列自定义**：每个项目独立列配置，支持新增、重命名、删除、拖拽排序与颜色
- **任务卡片**：标题、描述、优先级（P1/P2/P3）、进度条、截止日期、标签、子卡片
- **Sprint 迭代**：按项目创建 Sprint，设置截止日期与目标，支持按年份/Sprint 筛选
- **评论系统**：任务级评论，支持发布、编辑、删除
- **拖拽交互**：卡片跨列拖拽、列排序、子卡片排序
- **个人设置**：昵称/头像修改、修改密码、数据导出
- **登录方式**：邮箱验证码注册、邮箱密码登录、Google OAuth
- **公开内容页**：首页、关于、博客、知识库、版本更新、使用指南

## 技术栈

| 层级 | 技术 |
| --- | --- |
| 前端 | Vue 3 + Vite + Pinia + Vue Router + SortableJS + vanilla-calendar-pro |
| 后端 | Node.js（建议 22 LTS）+ Express + better-sqlite3-multiple-ciphers |
| 认证 | JWT（access token + refresh token HttpOnly Cookie）、bcryptjs、Passport Google OAuth 2.0 |
| 邮件 | Brevo API 或 SMTP（nodemailer） |
| 数据库 | SQLite（WAL 模式，一人一库） |

## 数据架构

```text
server/data/
├── global.db               # 认证库：users / refresh_tokens / email_verify_codes / access_logs
└── users/
    └── u_{userId}.db       # 用户业务库：projects / sprints / tasks / comments
```

- **一人一库**：每个用户拥有独立的业务 SQLite 文件，通过 JWT 鉴权后按 userId 打开。
- **v1.3.0 变更**：用户业务库已取消 SQLCipher 加密，改为明文 SQLite；`global.db` 保持明文。部署时请依赖服务器文件权限、磁盘加密和备份权限保护数据。
- **从旧版本升级**：v1.2.x 及更早版本的加密用户库可使用 `server/migrate-user-db-to-plaintext.js` 停服离线迁移，详见 [迁移说明](./docs/user-db-plaintext-migration-2026-11-30.md)。
- `server/data/` 下的数据库与 WAL/SHM 文件、`.env` 均不应提交到 Git。

## 项目结构

```text
.
├── frontend/                    # Vue 3 前端
│   ├── public/                  # 静态资源与公开页面素材
│   ├── src/
│   │   ├── api/                 # 请求封装与 401 刷新
│   │   ├── components/          # 看板、卡片、弹窗、侧边栏等组件
│   │   ├── content/             # 知识库 Markdown
│   │   ├── data/                # 博客/更新日志/知识库索引
│   │   ├── router/              # 路由与守卫
│   │   ├── stores/              # Pinia 状态（认证）
│   │   ├── utils/               # 管理员判断、统计、项目记忆
│   │   └── views/               # 页面视图
│   └── vite.config.js
├── server/                      # Express 后端
│   ├── index.js                 # 路由与业务逻辑
│   ├── db-factory.js            # SQLite 连接工厂（LRU 缓存、WAL）
│   ├── middleware/auth.js       # JWT 鉴权与刷新令牌
│   ├── helpers/                 # 归属校验、密钥工具
│   ├── email.js                 # Brevo / SMTP 邮件
│   ├── rate-limit.js            # 限流
│   ├── migrate-user-db-to-plaintext.js  # v1.3.0 用户库解密迁移脚本
│   └── data/                    # 运行时数据目录（已 gitignore）
├── docs/                        # 设计与部署文档
├── CHANGELOG.md
├── start.sh
└── LICENSE
```

## 快速开始

### 环境要求

- Node.js >= 20（推荐 22 LTS）
- npm

### 安装与启动

```bash
git clone https://github.com/zkaxin/kanlite.git
cd kanlite

npm run install:all

cp server/.env.example server/.env
cp frontend/.env.example frontend/.env
# 编辑 server/.env 与 frontend/.env，填入 JWT_SECRET、邮件配置等

npm start
```

访问 <http://localhost:5173>。后端默认监听 `http://localhost:3001`。

### 构建

```bash
npm run build
# 前端产物输出到 frontend/dist
```

## 环境变量

后端配置见 [`server/.env.example`](./server/.env.example)，前端配置见 [`frontend/.env.example`](./frontend/.env.example)。

| 变量 | 作用 |
| --- | --- |
| `JWT_SECRET` | JWT 签名密钥，生产环境必须设置为强随机字符串 |
| `ADMIN_EMAILS` | 后端管理员邮箱白名单，逗号分隔 |
| `BREVO_API_KEY` / `SMTP_*` | 邮件服务配置（注册、找回密码验证码） |
| `MAIL_FROM` | 发件人，例如 `KanLite <noreply@example.com>` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth，未配置则不启用 Google 登录 |
| `NODE_ENV` | `production` 时启用生产回调地址与真实发信 |
| `DATA_DIR` | 可选，数据目录，默认 `server/data` |
| `VITE_ADMIN_EMAILS` | 前端管理员入口展示白名单，仅影响界面展示，权限以后端为准 |

生产环境必须设置 `NODE_ENV=production`。当前版本 OAuth 回调与前端地址固定为 `https://kanlite.xyz`；使用其他域名部署时请修改 `server/index.js` 中的 `FRONTEND_URL` 与 `OAUTH_CALLBACK_BASE_URL`。

## 生产部署要点

1. 构建前端 `frontend/dist`，由 Nginx 提供静态文件；`/api/` 与 `/auth/` 反向代理到 `127.0.0.1:3001`，并透传 `X-Forwarded-Proto`。
2. Vue 使用 history 路由，Nginx 需配置 `try_files $uri $uri/ /index.html`。
3. 后端使用 PM2 或 systemd 守护，`server/.env` 权限设为 `600`，`3001` 端口不要直接对外暴露。
4. 详细部署说明见 [`docs/production-deployment-kanlite-xyz.md`](./docs/production-deployment-kanlite-xyz.md)。

## 安全提醒

- 不要提交 `server/.env`、`server/data/`、`.secrets/` 或任何真实密钥。
- 生产环境务必替换 `JWT_SECRET`，并正确配置 `ADMIN_EMAILS`。
- 当前版本用户数据为明文 SQLite 存储，请做好服务器访问控制、磁盘/备份加密与定期离线备份。

## 文档

- [使用指南](./docs/kanlite-simple-use-guide-2026-05-26.md)
- [生产部署文档](./docs/production-deployment-kanlite-xyz.md)
- [用户库明文迁移说明](./docs/user-db-plaintext-migration-2026-11-30.md)
- [更新日志](./CHANGELOG.md)

## License

[MIT](./LICENSE) © 2026 axin
