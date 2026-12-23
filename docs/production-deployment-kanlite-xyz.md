# KanLite 生产环境部署文档（kanlite.xyz）

本文档用于 KanLite 生产环境部署（v1.0.0 起，v1.3.0 已更新用户库为明文存储），生产域名为：

```text
https://kanlite.xyz
```

## 1. 部署操作第一原则

**只有在用户明确提出“部署到生产环境”后，才允许将本地代码、构建产物、配置或数据同步到生产服务器。**

- 本地开发、修复、构建、测试、提交 Git 版本均不等于生产部署授权。
- 用户未明确提出部署时，不得上传文件到生产服务器，不得替换线上目录，不得重启或切换生产服务。
- 即使改动已经在本地验证通过，也必须等待用户明确提出部署后，才能执行生产发布步骤。

## 2. 部署架构

KanLite 当前采用前后端分离部署：

- 前端：Vue 3 + Vite，构建后产物在 `frontend/dist`
- 后端：Node.js + Express，默认监听 `3001`
- 数据库：SQLite，一人一库模式（v1.3.0 起用户业务库为明文，`global.db` 保持明文认证库）
- 推荐访问方式：所有用户访问 `https://kanlite.xyz`，由 Nginx 或部署平台反向代理：
  - `/` 访问前端静态文件
  - `/api/*` 转发到后端 `http://127.0.0.1:3001/api/*`
  - `/auth/*` 转发到后端 `http://127.0.0.1:3001/auth/*`

不建议生产环境直接暴露 `3001` 端口。

## 3. 构建与启动

### 安装依赖

```bash
npm run install:all
```

### 构建前端

```bash
npm run build
```

构建产物：

```text
frontend/dist
```

### 启动后端

```bash
cd server
npm start
```

后端默认监听：

```text
http://127.0.0.1:3001
```

## 4. 生产环境变量

生产环境变量由后端读取。开发环境可放在：

```text
server/.env
```

生产环境建议在部署平台、进程管理器或服务器环境变量中配置，不要把真实密钥提交到 Git。

### 必填配置

```env
NODE_ENV=production
JWT_SECRET=请替换为至少32字节以上的强随机字符串
BREVO_API_KEY=你的 Brevo API Key
MAIL_FROM=KanLite <noreply@kanlite.xyz>
GOOGLE_CLIENT_ID=你的 Google OAuth Client ID
GOOGLE_CLIENT_SECRET=你的 Google OAuth Client Secret
ADMIN_EMAILS=admin@example.com,admin2@example.com
HTTPS=true
PROTOCOL=https
```

### 可选配置

```env
DATA_DIR=/var/lib/kanlite/data
JWT_ACCESS_EXPIRES=1h
JWT_REFRESH_EXPIRES=30d
```

## 5. 配置项说明

| 配置项 | 是否必填 | 说明 |
| --- | --- | --- |
| `NODE_ENV` | 是 | 环境开关。`development` 使用本地地址，`production` 使用 `https://kanlite.xyz`，并启用真实邮件发送。 |
| `JWT_SECRET` | 是 | JWT 签名密钥，必须使用强随机值，不要使用代码里的开发默认值。 |
| `BREVO_API_KEY` | 是 | Brevo 邮件服务密钥，用于注册、重置密码验证码。兼容 `BREVOAPIKEY` / `brevoapikey` 写法。 |
| `MAIL_FROM` | 是 | 邮件发件人，例如 `KanLite <noreply@kanlite.xyz>`。 |
| `GOOGLE_CLIENT_ID` | 是 | Google OAuth 客户端 ID。 |
| `GOOGLE_CLIENT_SECRET` | 是 | Google OAuth 客户端密钥。 |
| `ADMIN_EMAILS` | 是 | 管理员邮箱白名单，多个邮箱用英文逗号分隔。 |
| `HTTPS` | 建议 | 设置为 `true` 后 refresh token cookie 使用 `secure`。 |
| `PROTOCOL` | 建议 | 设置为 `https`，与 `HTTPS=true` 二选一或同时配置。 |
| `DATA_DIR` | 建议 | 数据库存储目录。生产环境建议配置到持久化磁盘，不使用代码目录。 |
| `JWT_ACCESS_EXPIRES` | 可选 | Access Token 有效期，默认 `1h`。 |
| `JWT_REFRESH_EXPIRES` | 可选 | Refresh Token 有效期，默认 `30d`。 |

## 6. Google OAuth 配置

在 Google Cloud Console 的 OAuth Client 中配置：

### Authorized JavaScript origins

```text
http://localhost:5173
https://kanlite.xyz
```

### Authorized redirect URIs

```text
http://localhost:3001/auth/google/callback
https://kanlite.xyz/auth/google/callback
```

开发环境与生产环境需要明确分离：

```env
# 开发环境 server/.env
NODE_ENV=development

# 生产环境
NODE_ENV=production
```

后端根据 `NODE_ENV` 自动选择 Google OAuth 地址：

```text
development -> http://localhost:3001/auth/google/callback
production  -> https://kanlite.xyz/auth/google/callback
```

Google Cloud Console 中的 Authorized redirect URIs 必须包含以上对应地址，并逐字一致。

## 7. 数据目录与备份

KanLite 数据库使用一人一库：

```text
global.db                # 账号、refresh token、邮箱验证码等认证元数据
users/u_{userId}.db      # 每个用户独立的加密业务库
```

生产环境建议配置：

```env
DATA_DIR=/var/lib/kanlite/data
```

并确保：

- 后端进程对 `DATA_DIR` 有读写权限
- `DATA_DIR` 位于持久化磁盘
- 定期备份整个 `DATA_DIR`
- 备份时包含 `global.db`、`global.db-wal`、`global.db-shm`、`users/` 目录下所有文件

## 8. Nginx 参考配置

以下为单域名部署参考：

```nginx
server {
    listen 80;
    server_name kanlite.xyz www.kanlite.xyz;
    return 301 https://kanlite.xyz$request_uri;
}

server {
    listen 443 ssl http2;
    server_name kanlite.xyz;

    ssl_certificate     /etc/letsencrypt/live/kanlite.xyz/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/kanlite.xyz/privkey.pem;

    root /var/www/kanlite/frontend/dist;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:3001/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }

    location /auth/ {
        proxy_pass http://127.0.0.1:3001/auth/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

如果使用宝塔、1Panel、PM2 面板、Render、Railway、Fly.io 等平台，配置思路相同：前端静态文件托管，`/api` 与 `/auth` 反代到 Node 后端。

## 9. PM2 参考启动

```bash
cd /var/www/kanlite/server
pm2 start index.js --name kanlite-server
pm2 save
```

查看日志：

```bash
pm2 logs kanlite-server
```

重启：

```bash
pm2 restart kanlite-server
```

## 10. 上线前检查清单

### 代码与构建

```bash
npm run build
node --check server/index.js
node --check server/middleware/auth.js
```

### 依赖安全

```bash
cd frontend
npm audit --audit-level=high

cd ../server
npm audit --audit-level=high
```

说明：当前前端 Vite/esbuild 可能存在 dev server 相关 `moderate` 审计提示，主要影响本地开发服务器，不影响生产构建产物。正式上线前重点不能存在 `high` 或 `critical`。

### 环境变量

- `JWT_SECRET` 已替换为强随机值
- `FRONTEND_URL=https://kanlite.xyz`
- `NODE_ENV=production`
- `HTTPS=true` 或 `PROTOCOL=https`
- `BREVO_API_KEY` 可用
- `MAIL_FROM` 发件域名已验证
- Google OAuth 回调地址已配置
- `DATA_DIR` 指向持久化目录
- `ADMIN_EMAILS` 已配置管理员邮箱

### 功能验证

- 首页可访问：`https://kanlite.xyz`
- 注册验证码可正常收到
- 邮箱登录可正常使用
- Google 登录可正常回跳
- 创建项目、创建卡片、刷新页面后数据仍存在
- 看板返回时能恢复上次项目
- 博客、知识库、版本更新、关于页面可访问
- 反馈链接可打开

## 11. 重要注意事项

- 不要提交 `server/.env`、真实 API Key、Google Secret、JWT Secret。
- 不要把生产数据库放在会被部署覆盖的代码目录里。
- 不要直接开放 `3001` 端口给公网。
- 如果部署平台终止 HTTPS 后再反代到 Node，仍需要配置 `HTTPS=true` 或 `PROTOCOL=https`，确保 refresh token cookie 使用安全策略。
- 如果将来改成前后端不同域名，需要重新设计 CORS 和 Cookie SameSite 策略；当前推荐同域名部署。
