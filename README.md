<p align="center">
  <img src="frontend/public/kanlite-logo.png" alt="KanLite" height="64">
  <br>
  <strong>KanLite · 轻看板</strong>
</p>

<p align="center">
  极简个人多项目管理看板
</p>

---

## ✨ 功能特性

- **📋 任务管理** — 创建、编辑、删除任务卡片，支持描述、优先级和评论
- **🔀 拖拽排序** — 任务卡片跨列拖拽，列与项目列表均支持拖拽重排
- **📁 多项目管理** — 独立的项目空间，自由切换
- **🎨 项目级自定义列** — 每个项目独立管理看板列，添加、重命名、删除、拖拽排序，可配置颜色
- **🏁 Sprint 迭代管理** — 按项目创建 Sprint，设置截止日期和目标，支持筛选和复制未完成任务
- **💬 评论系统** — 任务级评论，支持发布、编辑、删除
- **📊 任务进度条** — 0–100% 可拖动进度条，拖到 100% 自动标记完成
- **🔴 优先级标记** — 高/中/低三级优先级，左侧色条直观区分
- **💾 数据导出** — 一键备份看板数据为 JSON 文件
- **📱 响应式布局** — 侧边栏可折叠，适配不同屏幕
- **🌐 Web 首页** — 项目介绍 Landing Page

## 🛠 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | Vue 3 + Vite + Vue Router + SortableJS |
| 后端 | Node.js + Express + lowdb |
| 样式 | Bootstrap Icons + 自定义 CSS（PartnerShare 科技紫蓝风） |
| 日期 | vanilla-calendar-pro v3 |

## 🚀 快速开始

### 环境要求

- Node.js >= 18

### 安装

```bash
# 克隆项目
git clone <repo-url>
cd axin-kanban

# 安装所有依赖（前端 + 后端）
npm run install:all
```

### 启动

```bash
# 方式一：同时启动前后端
npm start

# 方式二：分别启动
npm run dev:server   # 后端 http://localhost:3001
npm run dev:frontend # 前端 http://localhost:5173
```

启动后访问 [http://localhost:5173](http://localhost:5173) 进入首页。

### 构建

```bash
npm run build
# 构建产物在 frontend/dist/
```

## 📁 项目结构

```
axin-kanban/
├── frontend/                # 前端
│   ├── public/              # 静态资源（Logo、Favicon）
│   ├── src/
│   │   ├── api/             # API 请求封装
│   │   ├── components/      # 组件
│   │   │   ├── KanbanBoard.vue   # 看板主体（列 + 卡片容器）
│   │   │   ├── KanbanColumn.vue  # 看板列
│   │   │   ├── TaskCard.vue      # 任务卡片
│   │   │   ├── TaskModal.vue     # 任务编辑弹窗
│   │   │   ├── Sidebar.vue       # 侧边栏（项目列表）
│   │   │   ├── ProjectModal.vue  # 项目编辑弹窗
│   │   │   ├── ConfirmModal.vue  # 确认对话框
│   │   │   └── Toast.vue         # 消息提示
│   │   ├── views/           # 页面
│   │   │   ├── LandingPage.vue   # 首页
│   │   │   └── KanbanView.vue    # 看板页
│   │   ├── router/          # 路由配置
│   │   ├── style.css        # 全局样式
│   │   └── main.js          # 入口
│   └── vite.config.js       # Vite 配置
├── server/                  # 后端
│   ├── data/                # 数据存储（JSON 文件）
│   └── index.js             # Express 服务
├── CHANGELOG.md             # 更新日志
└── README.md                # 本文件
```

## 🗂 数据存储

数据存储在 `server/data/kanban.json`，使用 [lowdb](https://github.com/typicode/lowdb) 管理。包含：

- **projects** — 项目列表（含独立列配置、拖拽排序）
- **tasks** — 任务卡片（所属项目、Sprint、状态、优先级、进度、排序）
- **sprints** — Sprint 迭代（所属项目、截止日期、目标）
- **comments** — 任务评论

## 📝 更新日志

查看 [CHANGELOG.md](./CHANGELOG.md) 获取版本历史和需求清单。

## 📄 License

MIT
