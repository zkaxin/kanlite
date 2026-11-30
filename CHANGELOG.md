# KanLite 更新日志

所有重要更改均记录在此文件中。

格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/)，
版本管理遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

---

## [1.3.0] - 2026-11-30

### 变更

- **用户库取消 SQLCipher 加密**：所有用户业务库改为明文 SQLite，运行时不再派生、保存或解密用户库密钥；`global.db` 认证库保持现状不变。
- **离线迁移脚本**：新增 `server/migrate-user-db-to-plaintext.js`，停服后按 `MASTER_KEY` / 历史恢复字段解析旧密钥，逐表导出为明文库并校验行数，原加密库自动备份到 `users/backups/` 支持回滚。
- **认证链路精简**：移除 refresh token 与登录流程中的用户库密钥校验、rekey 逻辑；`global.db` 历史密钥字段保留仅用于回滚。

---

## [1.2.1] - 2026-06-03

### 优化

- **看板首屏聚合加载**：新增 `/api/kanban/bootstrap` 聚合接口，一次返回项目列表、当前项目 Sprint、默认 Sprint 任务与列配置，减少生产公网环境下多接口串行请求带来的等待时间。
- **项目切换加载优化**：切换项目时复用聚合接口同步项目、Sprint、任务和列配置，降低跨公网请求次数。
- **任务评论数批量统计**：任务列表评论数从逐任务查询调整为批量统计，任务数量较多时减少数据库查询次数。

---

## [1.2.0] - 2026-06-02

### 新增

- **服务端托管独立用户库密钥**：邮箱用户与 Google 用户统一使用服务端托管的独立用户库密钥，每个用户仍保持一人一库、一库一密钥，密钥以 `MASTER_KEY` 加密后保存，不再由浏览器派生、存储或传输用户库密钥。
- **历史邮箱用户安全迁移**：早期邮箱用户在下一次密码登录时自动迁移到新的密钥托管模式，保留原有项目、Sprint、任务、子卡片、标签等业务数据。

### 优化

- **多标签页与多设备访问体验**：前端请求不再依赖单标签页 `sessionStorage` 中的数据库密钥，刷新页面、多标签页打开、不同设备登录时可由服务端稳定打开用户库。
- **数据库升级体验**：涉及用户库结构升级时，服务端可在鉴权后静默打开并升级用户库，减少用户刷新页面后因缺少数据库密钥导致的加载失败。
- **修改密码安全流程**：修改密码与找回密码不再触发用户业务库 rekey，密码只作为认证凭据更新，降低改密后项目数据不可见的风险。

### 安全

- **浏览器侧密钥退出**：移除登录、注册、OAuth 回调、请求拦截器中的 `db_key` 派生、保存与 `X-DB-Key` 传输逻辑，降低前端运行环境泄露用户库密钥的风险。
- **旧会话升级策略**：发布安全调整版本后，旧邮箱用户 refresh token 会被清理，需要重新登录以完成密钥迁移，避免旧会话继续在旧密钥模型下访问数据。

---

## [1.1.6] - 2026-05-28

### 新增

- **悬浮扫码进群组件（ContactFloat）**：首页、关于、博客、知识库、版本更新五个公共页面右下角统一展示悬浮扫码入口，鼠标悬浮展示「KanLite 客户交流群」二维码卡片，支持 enter/leave 动画和移动端自适应。

### 修复

- **错误提示文案优化**：看板「加载项目失败，请确认后端服务已启动」改为按错误类型区分——401/403 认证过期提示「登录已过期，请重新登录」并自动跳转登录页，网络不通提示「无法连接服务器」，其他错误显示具体状态码。
- **多 Tab 并发 refresh 竞争**：API 拦截器新增模块级 `_refreshLock` Promise 锁，同一 Tab 内多个请求同时 401 只触发一次 `refresh()`，其余请求等待同一 Promise，避免并发刷新导致认证失败。
- **Cloudflare 代理 Cookie 失效**：后端 `isSecure()` 改为接收 `req` 参数并检测 `X-Forwarded-Proto: https` 头；新增 `getCookieOpts(req)` 工厂函数，HTTPS 下 `SameSite=None`（Cloudflare 代理必须），HTTP 下 `SameSite=Lax`；Express 新增 `trust proxy` 配置信任反向代理头。

### 变更

- **关于页文案**：「一名产品经理」更新为「Kanlite的产品经理」。

---

## [1.1.5] - 2026-05-27

### 新增

- **用户库升级强制重登录机制**：后端新增 `USER_DB_SCHEMA_VERSION` 版本字段，发布包含数据库迁移的版本时，旧会话在刷新 token 或调用 API 时会收到 `USER_DB_UPGRADE_LOGIN_REQUIRED` 信号，前端弹出不可关闭的升级提示弹窗，引导用户退出后重新登录完成迁移，避免旧会话操作未升级的数据库。
- **空状态页账户入口**：看板无项目的空状态页右上角新增头像入口，点击展开下拉菜单，提供个人设置、管理员 Dashboard（仅管理员可见）和退出登录功能。

### 优化

- **ConfirmModal 支持不可取消模式**：新增 `cancellable` prop（默认 `true`），设为 `false` 时隐藏取消按钮且点击遮罩层不关闭弹窗，适用于需要强制操作的场景（如升级重登录提示）。

---

## [1.1.4] - 2026-05-26

### 新增

- **KanLite 简单使用教程**：博客新增入门教程文章，结合产品截图介绍创建项目、添加卡片、编辑任务详情和使用 Sprint 的基础流程。

### 修复

- **Sprint 列配置隔离**：列配置改为按 Sprint 独立保存；在当前 Sprint 删除、调整或新增列不再影响同项目中的其他 Sprint，并兼容历史数据自动初始化列配置。

---

## [1.1.3] - 2026-05-25

### 新增

- **看板反馈入口**：在看板左侧边栏新增「优化与反馈」入口，支持直接打开反馈问卷；侧栏折叠时保留图标与悬浮提示。

### 修复

- **添加卡片输入框偶发不可编辑**：修复添加卡片文本框与卡片/列拖拽事件冲突导致的偶发无法聚焦输入问题，确保行内新增卡片可稳定编辑。

---

## [1.1.2] - 2026-05-25


### 优化

- **看板刷新加载体验**：项目与 Sprint 信息尚未加载完成时展示明确的加载状态，不再短暂误显示「创建第一个项目」空状态。
- **移动端导航品牌展示**：首页、博客、知识库、版本更新与关于页面在移动端导航中只展示 Logo，减少顶部空间占用。

### 维护

- **敏感配置隔离**：忽略本地 `.secrets/` 目录，避免生产服务器及面板凭证进入版本管理。

---

## [1.1.1] - 2026-05-24

### 优化

- **修改密码体验**：个人设置修改密码时，确认密码与新密码不一致会在输入框下方实时显示红色提示。
- **找回密码文案**：找回密码模式标题调整为更明确的重置密码提示。

### 维护

- **清理历史数据归档**：移除已不再使用的旧版 `kanban.json.archive` 数据归档文件，避免发布包混入历史本地数据。

---

## [1.1.0] - 2026-05-24

### 新增

- **忘记密码**：登录页新增「忘记密码？」入口，支持通过邮箱验证码重置密码；完整流程：发送验证码 → 验证码确认 → 新密码设置，服务端同步执行数据库密钥轮换（`rekeyUserDb`）
- **登录/注册切换标签**：登录页和注册页顶部新增「登录 / 注册」切换标签（胶囊形），Logo 改为可点击链接返回首页
- **注册验证码粘贴支持**：注册流程 Step 2 验证码输入框支持粘贴，自动填充 6 位数字
- **db_key_recovery 恢复密钥**：注册时服务端同步写入 `db_key_recovery`（加密存储当前 db_key），用于忘记密码场景下的数据库密钥恢复
- **旧用户恢复密钥补齐**：旧用户首次登录时若无 `db_key_recovery`，自动通过密码派生密钥并写入，完成历史账号数据补齐

### 修复

- **db-factory.js 多密钥降级**：`getUserDb()` 支持逗号分隔的多密钥格式（`newKey,oldKey`），依次尝试，实现旧用户 PBKDF2 兼容密钥自动降级（解决 v1.0.2 前注册用户升级后无法解密的问题）
- **migrateToEncrypted backup 路径冲突**：新增 `getAvailableBackupPath()` 函数，`.backup` 已存在时自动追加数字后缀（`.backup.1` / `.backup.2`），避免因备份文件残留导致迁移跳过
- **生产环境 OAuth/URL 硬编码**：`FRONTEND_URL` 和 `OAUTH_CALLBACK_BASE_URL` 不再依赖环境变量，`IS_PRODUCTION` 判断后分别硬编码为 `https://kanlite.xyz` 和正确 callback 路径

### 变更

- **密码提示文案优化**：注册、设置页「新密码」输入框下方新增 `form-hint`（至少 8 位，需同时包含大小写字母和数字）
- **SettingsView 兼容旧密钥**：`deriveDbKey()` 同时派生新密钥（hex 编码 salt）和旧密钥（UTF-8 编码 salt），以逗号拼接传入 `X-DB-Key`，实现无缝向后兼容

---

## [1.0.2] - 2026-05-24

### 修复

- **PBKDF2 盐值编码对齐**：前端 `deriveDbKey()` 中 `enc.encode(salt)` 改为 `hexToBytes(salt)`，与服务端 `Buffer.from(salt, 'hex')` 对齐，解决新用户注册后无法解密数据库的问题（LoginView / RegisterView / SettingsView 三处）
- **db-factory.js pragma 顺序**：`getUserDb()` 中加密数据库先设 `cipher`+`key` 再设 `WAL`，避免 SQLCipher 加密库读取失败
- **auth.js 错误码区分**：`authMiddleware` / `identityMiddleware` 的 catch 块区分 JWT 错误（401）和数据库错误（500），避免误导性 401 导致前端 refresh 无限循环
- **db-factory.js 资源泄漏修复**：`isDbEncrypted()` 的 catch 块中添加 `testDb.close()`，避免数据库连接泄漏
- **email.js 邮件 purpose 参数**：`send-reset-code` 端点调用 `sendVerificationEmail` 时补充 `{ purpose: 'reset' }` 参数
- **index.js normalizeEmail**：注册/登录/验证码校验时统一 `normalizeEmail()`，避免邮箱大小写不一致导致的问题
- **index.js Google OAuth callback URL**：支持环境变量 `OAUTH_CALLBACK_BASE_URL` 动态配置回调地址，避免生产环境 callback URL 不匹配

### 变更

- **新账号初始化为空看板**：`initNewUserDb()` 仅初始化用户库 Schema，不再自动创建“我的第一个项目”和默认 Sprint；注册或 OAuth 新用户进入看板后由用户手动创建第一个项目。

---

## [1.0.1] - 2026-05-23

### 新增

- **生产部署文档**：新增 `docs/production-deployment-kanlite-xyz.md`，补充 `kanlite.xyz` 生产环境部署架构、环境变量、Nginx、PM2、Google OAuth、数据目录和上线检查清单。

### 变更

- **邮件服务切换为 Brevo**：生产环境验证码邮件改为使用 Brevo Transactional Email API，环境变量更换为 `BREVO_API_KEY`，并兼容 `BREVOAPIKEY` / `brevoapikey` 写法。
- **移除 Resend 依赖**：后端删除 `resend` npm 依赖，减少生产依赖面。

### 优化

- **版本号更新**：根项目、前端、后端包版本升级为 `1.0.1`。

## [1.0.0] - 2026-05-23

### 新增

- **正式版首页 v4**：首页升级为完整产品全貌展示，首屏轮播呈现一人一库、多项目管理与 Sprint 迭代三类核心卖点。
- **关于页面**：新增 `/about` 页面，介绍 KanLite 的产品理念、Scrum 管理思想、安全设计、社区共建与联系方式。
- **优化与反馈入口**：首页与公共页页脚新增“优化与反馈”链接，连接腾讯问卷反馈表。

### 优化

- **版本统一**：根项目、前端、后端包版本统一升级为 `1.0.0`，与首页正式版展示和 Git 版本号保持一致。
- **依赖安全**：前端修复 `axios` 高危审计项，后端依赖审计修复至 0 漏洞。

## [0.21.0] - 2026-05-23

### 新增

- **博客页面**：新增 `/blog` 与文章详情页，发布首篇安全设计文章《KanLite 安全设计方案：把隐私保护放在产品架构的第一层》，支持文章缩略图、摘要、标签与 Markdown 正文渲染。
- **知识库页面**：新增 `/knowledge` 与 Scrum 知识库详情页，按“什么是Scrum？ / Scrum团队 / Scrum事件 / Scrum工件”组织目录，并接入本地 Scrum 学习资料正文与配图。
- **版本更新页面**：新增 `/changelog` 页面，基于 `CHANGELOG.md` 自动解析版本记录，支持版本索引、分页展示与版本内容渲染。
- **公共导航与页脚**：新增 `PublicNav` 与 `PublicFooter`，博客、知识库、版本更新页面统一使用与首页一致的导航和页脚。

### 优化

- **首页 v4 首屏轮播**：首屏升级为营销卖点轮播，每 5 秒切换一版内容，聚焦一人一库、多项目管理与 Sprint 迭代三类核心价值。
- **首页导航规范化**：导航项调整为“首页、博客、知识库、版本更新”，居左展示；知识库下拉改为鼠标悬浮展示，并优化下拉误收回问题。
- **知识库阅读体验**：优化左侧目录视觉样式，去除独立滚动条与来源信息，正文支持 Markdown 标题、列表、引用、表格和图片渲染。
- **版本更新分页**：版本更新内容每页展示 10 条记录，左侧保留完整版本索引，点击版本号可自动跳转到对应分页和版本位置。

### 修复

- **返回看板项目记忆**：从博客、知识库、版本更新、设置等页面返回看板时，自动恢复用户离开看板前所在项目；若项目不存在则回退到可用项目。

---

## [0.20.0] - 2026-05-22

### 新增

- **子卡片功能**：任务详情支持添加、编辑、删除、勾选完成与拖拽排序子卡片；子卡片作为独立任务记录存储，通过 `parent_card_id` 关联父卡片，并从看板主列表中过滤隐藏。
- **子卡片 API**：新增子卡片查询、创建、标题更新、完成状态切换、排序和删除接口。

### 优化

- **任务详情布局**：详情弹窗宽度增加约 15%，头部固定、内容区滚动；描述框自动撑高以展示完整文本。
- **任务详情字段视觉**：描述、子卡片、计划完成时间、优先级、标签标题增加图标。
- **标签交互**：标签颜色卡改为详情区弹出，标签文字支持卡内编辑；已选标签默认按文字自适应宽度，悬浮时再展示清除按钮。
- **弹层定位**：计划完成时间选择器与标签颜色卡按触发来源就近弹出，并支持顶层展示、视口边界贴边与上下智能翻转。

### 修复

- **子卡片连续录入**：回车保存子卡片后可自动追加下一条待编辑子卡片，编辑已有子卡片回车后同样可继续追加。
- **子卡片拖拽视觉**：拖动排序时仅当前拖动项保留阴影效果，避免邻近卡片重影干扰。

---

## [0.19.2] - 2026-05-22

### 变更

- **版本基线标签**：新增 `v0.19.2` Git 标签，锚定在子卡片功能实施前的稳定代码基线（commit: `a4adb7b`）。

---

## [0.19.1] - 2026-05-20

### 修复

- **添加卡片文本框截断**：列滚动到最底部时点击"添加卡片"，激活态文本框被截断；修复为 `nextTick + requestAnimationFrame` 后滚动到底部
- **删除卡片后弹窗未关闭**：在卡片详情页删除卡片后，TaskModal 未自动关闭且列表中卡片未同步消失；修复为删除后自动关闭弹窗并通知父组件刷新

### 优化

- **添加卡片按钮布局**：`.add-card-area` 移入 `.task-list` 可滚动区域，按钮随卡片列表滚动，不再固定底部；激活态（`.is-active`）增加 `padding-bottom: 5px`
- **SortableJS filter 更新**：新增 `.add-card-area` 到拖拽过滤列表，避免触发拖拽

---

## [0.19.0] - 2026-05-19

### 新增

- **任务详情操作图标** — 标题下方新增 4 个操作图标：计划完成时间（日历）、优先级（旗帜）、标签、子任务；悬浮显示功能提示
- **优先级体系重构** — 优先级从 high/medium/low 升级为 P0（红）/P1（橙）/P2（黄）/P3（绿）；卡片详情和卡片列表统一使用新标识
- **优先级默认值变更** — 新建任务不再默认分配优先级，需手动选择；优先级内容仅在选择后显示，支持清除（悬浮时显示清除按钮）
- **计划完成时间优化** — 仅在选择日期后显示，支持悬浮清除；优先级与计划完成时间同行展示

### 修复

- **下拉菜单点击外部关闭** — 日历和优先级下拉菜单改为 mousedown 捕获阶段监听，解决 vanilla-calendar-pro 阻止事件冒泡导致的关闭失败问题
- **数据库优先级自动迁移** — 所有用户库首次打开时自动将 high→P1、medium→P2、low→P3（_meta 标志防重复执行）

---

## [0.18.2] - 2026-05-19

### 新增

- **评论作者信息展示** — 评论区显示每条评论的发布者头像和用户名；comments 表新增 `user_id` 列（含自动迁移）；后端批量查询 global.db 用户信息，避免 N+1 查询

### 优化

- **评论 UI 重构** — 用户名不加粗、评论内容加粗；编辑/删除图标默认隐藏，鼠标悬浮时显示在发布时间右下方；编辑支持自动保存（失焦或 Enter），Escape 取消；删除前弹出确认弹窗（"确认删除评论吗？删除后不可恢复。"）
- **默认 Sprint 名称** — 新建项目时自动创建的 Sprint 名称由日期格式（Sprint-yymmdd）改为"默认Sprint"
- **ProjectModal 精简** — 移除新建项目时的首个 Sprint 结束日期选择器，后端自动创建默认 Sprint

---

## [0.18.1] - 2026-05-13

### 修复

- **设置页修改头像后刷新丢失** — 根因：`/auth/login` 和 `verifyRefreshToken` 返回的 user 对象缺少 `avatar_url` 字段，导致登录/刷新页面时前端拿到的用户信息无头像地址

---

## [0.18.0] - 2026-05-13  🔒 重大更新

### 新增

- **用户数据库加密（SQLCipher）**：基于 better-sqlite3-multiple-ciphers 实现 AES-256 加密，每个用户数据库独立加密存储，物理隔离 + 传输安全双重保障
- **密钥管理双路径**：
  - **邮箱用户**：注册时生成随机 `db_key_salt`，前端通过 Web Crypto PBKDF2（10000 次 SHA-256）从密码派生 `db_key`，经 `X-DB-Key` HTTP header 传入后端
  - **OAuth 用户**：服务端生成随机 `db_key`（`db_key_server`），通过 OAuth 回调安全传递至前端
- **db-key.js 工具模块**：新增 `server/helpers/db-key.js`，提供 `deriveKey`、`generateSalt`、`generateDbKey`、`encryptDbKey`、`decryptDbKey` 五个密钥管理函数
- **X-DB-Key 请求头**：所有已认证 API 请求自动携带数据库解密密钥，axios 请求拦截器统一注入
- **明文→加密自动迁移**：`getUserDb()` 检测到未加密旧库时，自动以 `PRAGMA rekey` 加密，无需手动干预
- **evictUserCache()**：LRU 缓存驱逐函数，密码修改后清除旧密钥缓存防止数据访问异常

### 变更

- **better-sqlite3 → better-sqlite3-multiple-ciphers**：数据库驱动替换为支持 SQLCipher 加密的版本
- **db-factory.js 重构**：`getUserDb()` 新增 `dbKey` 参数，缓存键包含密钥前缀；新增明文检测 + 自动迁移逻辑；新增 `isDbEncrypted()` 辅助函数
- **Auth 中间件**：`authMiddleware` 从 `X-DB-Key` header 读取密钥；`verifyRefreshToken` 返回 `db_key_salt` / `db_key_server` 供前端恢复密钥
- **Auth Store (Pinia)**：新增 `dbKey` state + `setDbKey()` / `clearAuth()` 清理逻辑，密钥存入 sessionStorage 实现页面刷新恢复
- **登录/注册/OAuth/改密全链路**：四个认证入口均完成密钥派生与注入闭环
- **密码修改后加密密钥轮换**：`PRAGMA rekey` 重新加密数据库 + 生成新 salt + 前端同步派生新密钥，无需重新登录

### 优化

- **TaskCard 优先级样式**：移除左侧彩色边框（`priority-border-*`），优先级改为标签背景色展示（红/黄/蓝），视觉更清晰
- **TaskModal 优先级下拉框**：自定义 select 样式（圆角、hover、focus 态），统一样式语言
- **RegisterView Logo**：移除固定宽度，仅保留高度约束，自适应显示

---

## [0.17.0] - 2026-05-05

### 新增

- **LandingPage v3**：新增 `LandingV3.vue` 组件，展示一人一库架构介绍，设为默认版本；版本选择器同步更新（v3/v2/v1 切换）
- **用户库加密设计方案**：新增 `docs/database-encryption-design.md`，详细对比 SQLCipher / 应用层加密 / 端到端加密三种方案，含密钥管理、性能影响、迁移方案和 Recovery Key 恢复机制
- **LogoIcon SVG 组件**：新增 `frontend/src/components/LogoIcon.vue`（备用 SVG Logo 组件）

### 变更

- **密码策略升级**：注册和修改密码时密码要求升级为至少 8 位 + 大小写字母 + 数字，正则 `/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/`
- **bcrypt cost 调整**：从 12 降为 10，在安全性和登录性能间取得更好平衡
- **登录/注册页 Logo 替换**：标题文字替换为 `kanlite-logo.png` 图片展示（public/kanlite-logo.png）
- **TaskCard 截止日期优化**：已完成任务（progress≥100 且有 completed_at）隐藏截止日期显示，避免已完成卡片显示过期警告

### 修复

- **SettingsView 返回按钮样式**：按钮文字颜色 `#ccc` → `#999`，禁用状态统一，样式一致

---

## [0.16.0] - 2026-04-29

### 重大变更

- **一人一库物理隔离**：数据库架构从单库（kanban.db）升级为 global.db（认证）+ users/u_{userId}.db（业务），每个用户拥有独立的 SQLite 数据库文件，实现物理级数据隔离

### 新增

- **db-factory.js 数据库工厂**：统一数据库连接管理入口，导出 `getGlobalDb()`、`getUserDb(userId)`、`getDbByPath(dbPath)`、`closeAll()`、`initNewUserDb(userId)`
- **LRU 连接缓存**：最多缓存 200 个用户数据库连接，基于 Map + accessOrder 实现，超限时自动关闭最久未使用的连接
- **initNewUserDb(userId)**：新用户注册后自动创建独立用户库，含完整 Schema 初始化和默认项目 + Sprint 创建
- **数据迁移脚本**：`server/migrate-to-per-user-db.js`，幂等迁移：检测 global.db 是否已存在、按 creator_id 拆分项目及关联数据到用户库、备份旧库为 `.bak.{timestamp}`
- **v0.16.0 实施文档**：`docs/v0.16.0-per-user-db.md`，完整架构设计、核心模块、API 变更、迁移方案
- **协作功能设计文档**：`docs/collaboration-design.md`，未来版本协作功能规划（shared_projects + project_members + resolveProjectDb）

### 变更

- **auth 中间件改造**：`authMiddleware` 新增注入 `req.globalDb`（认证库）和 `req.userDb`（当前用户业务库），所有认证相关函数（storeRefreshToken / revokeRefreshToken / verifyRefreshToken）内部自动获取 globalDb，不再接受 db 参数
- **ownership 辅助函数**：参数名从 `db` 改为 `userDb`，逻辑完全不变
- **server/index.js 核心改造**（103 处 db 引用）：
  - 移除全局 `const db = new Database(DB_PATH)` 和整个 `db.exec(CREATE TABLE)` / migrateFromJson() / migrateSchema() / 默认项目创建逻辑
  - `genUniqueId` 从闭包改为接受 `userDb` 参数（因为每个用户库不同）
  - 预编译查询常量改为函数（`getProjectById` → `getProject(userDb, id)` 等 4 个辅助函数）
  - `attachCommentCounts` / `getTaskCommentCount` 增加 `userDb` 参数
  - 邮箱验证码函数（checkEmailCooldown / invalidateOldCodes / storeCode）内部 `const db = getGlobalDb()`
  - 认证路由用 `const globalDb = getGlobalDb()` 或 `req.globalDb`
  - 用户设置路由用 `req.globalDb`
  - 业务路由（projects/tasks/sprints/comments/export）全部用 `req.userDb`
  - Google OAuth Strategy 内部获取 globalDb，新用户创建后调用 `initNewUserDb(userId)`
  - claim-legacy 路由简化返回 `{"success":true,"claimed":0,"message":"历史数据已在系统升级时自动完成迁移"}`
- **.gitignore 更新**：`server/data/kanban.db` 规则泛化为 `server/data/*.db`，新增 `server/data/users/` 排除规则

### 迁移结果

| 项目 | 数据量 |
|------|--------|
| 用户 | 7 个（含 1 个 _legacy 占位） |
| 用户库 | 4 个（仅含项目的用户创建独立库） |
| 项目 | 9 个 |
| 任务 | 32 个 |
| Sprint | 9 个 |
| 评论 | 3 个 |

---

## [0.15.0] - 2026-04-28

### 新增

- **个人设置页**：新增 `/settings` 路由，标签页结构（个人资料 / 修改密码），导航栏头像下拉菜单入口
- **DiceBear 头像选择器**：点击头像弹出随机头像选择弹窗（18 种风格，4×3 网格），支持换一批和头像地址手动输入
- **昵称行内编辑**：点击昵称直接进入编辑态，回车/失焦自动保存，Escape 取消
- **修改密码（邮箱验证码）**：发送邮箱验证码 → 60s 按钮倒计时 → 验证码 + 新密码 → 提交完成，无需输入原密码
- **发送验证码 API**：`POST /api/user/send-reset-code`，支持 `purpose` 过滤的验证码体系

### 修复

- **昵称一致性**：DB 中 `display_name` 为纯数字时（注册默认 email 前缀），设置页和看板页统一展示 auth store 生成的随机昵称
- **头像一致性**：看板页导航栏新增 `avatar_url` 图片渲染支持，头像字母计算统一使用随机昵称首字母
- **头像下拉菜单**：阴影统一为紫色系，与整体设计风格一致

### 变更

- **修改密码 API 改造**：`PUT /api/user/password` 从「原密码 + 新密码」改为「邮箱验证码 + 新密码」
- **`invalidateOldCodes` 函数**：新增可选 `purpose` 参数，支持按用途过滤作废旧验证码
- **前端提示统一**：修改密码页操作提示从内联消息改为全局 Toast（与看板页一致）
- **个人资料页**：移除注册方式信息行，仅保留邮箱和注册时间

---

## [0.14.0] - 2026-04-28

### 新增

- **Google OAuth 登录**：支持通过 Google 账号一键登录，无需密码和验证码
- **Passport.js 集成**：引入 `passport` + `passport-google-oauth20` 策略处理 OAuth 2.0 认证流程
- **OAuthButton 组件**：登录/注册页面新增「使用 Google 账号登录」按钮（带 Google 官方 SVG 图标）
- **OAuthCallback 页面**：新增 `/oauth/callback` 回调页面处理 OAuth 重定向中的 token 和用户信息
- **Google OAuth 状态接口**：`GET /auth/google/status` 返回是否已配置 Google OAuth（前端据此显示/隐藏按钮）
- **邮箱自动合并**：若用户已有同邮箱的账号（邮箱注册），首次 Google 登录时自动关联 `google_id`，不创建重复账号
- **头像同步**：从 Google Profile 同步头像 URL 到 `users.avatar_url`
- **OAuth 用户自动标记已验证**：Google 登录用户 `email_verified=1`

### 变更

- **后端依赖新增**：`passport@0.7+`, `passport-google-oauth20@2.0+`
- **server/.env 新增字段**：`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- **路由新增**：`/auth/google`, `/auth/google/callback`, `/auth/google/status`, `/oauth/callback`

### 配置说明

在 Google Cloud Console 创建 OAuth 2.0 Client ID 后，填写 `server/.env`：
```
GOOGLE_CLIENT_ID=<your-client-id>
GOOGLE_CLIENT_SECRET=<your-client-secret>
```
回调 URI 设置为：`http://localhost:3001/auth/google/callback`（开发环境）

---

## [0.13.1] - 2026-04-28

### 修复

- **[关键] 刷新页面退出登录**：根因是 `verifyRefreshToken` 返回 `accessToken`（驼峰命名），但前端 `_doRestore()` 取 `payload.data.access_token`（下划线命名）→ token 为 undefined → `isLoggedIn` 永远 false → 路由守卫跳转登录页。统一后端返回字段为 `access_token`，前端加兼容读取 `accessToken || access_token`
- **Token 轮换自毁**：`verifyRefreshToken` 成功后 `revokeRefreshToken` 删除旧 token，并发 refresh 请求用旧 token 找不到 → 401。移除轮换，refresh 不删除 token，仅在 logout 或过期时清除
- **路由守卫与组件并发竞态**：页面刷新时 `restoreSession()` 和 `onMounted` API 请求并发执行，token 未恢复就发请求 → 401 → 拦截器重复刷新。新增 `_restorePromise` 缓存 Promise 防重复调用，401 拦截器感知 in-flight restorePromise
- **清理 debug 日志**：移除路由守卫、auth store、server refresh route 中的临时调试日志

---

## [0.13.0] - 2026-04-28

### 新增

- **Resend 邮件集成**：生产环境通过 Resend API 发送真实验证码邮件，替代原 Cloudflare Email Service 方案
- **Resend SDK**：`resend` npm 包作为邮件发送依赖，支持结构化错误处理和发送日志

### 变更

- **邮件服务重构**：`server/email.js` 生产环境从 Cloudflare API 切换为 Resend SDK（`Resend.emails.send()`）
- **环境变量调整**：`CF_ACCOUNT_ID`/`CF_API_TOKEN` → `RESEND_API_KEY`
- **默认发件地址**：开发/测试环境可使用 Resend 免费提供的 `onboarding@resend.dev`
- **Cookie 安全策略优化**：refresh_token 的 `secure` 标志改为基于实际 HTTPS 协议判断，而非仅看 `NODE_ENV`（修复本地 http 环境下 cookie 无法写入导致刷新后跳转登录的问题）
- **Cookie 统一管理**：3 处 cookie 设置统一为 `COOKIE_OPTS` 常量
- **注册流程简化**：移除历史数据继承弹窗（新用户注册即为空账户，无需继承 _legacy 数据）

### 修复

- **刷新页面跳转登录**：`NODE_ENV=production` 时 cookie 设 `secure=true`，本地 http 环境浏览器拒绝写入，导致 refresh_token 丢失，页面刷新后无法恢复会话
- **数据归属**：5 个历史 `_legacy` 项目归属给 `378917043@qq.com` 用户

---

## [0.12.0] - 2026-04-27

### 重大变更

- **用户体系与数据隔离**：新增完整的用户注册/登录/JWT 鉴权体系，所有项目、任务、Sprint、评论按用户隔离，不同用户数据完全不可见

### 新增

- **用户注册**：邮箱 + 密码注册，6 位数字验证码邮箱验证，验证码 5 分钟过期
- **用户登录**：邮箱 + 密码登录，返回 access_token（15min）+ refresh_token（7d，HttpOnly Cookie）
- **Token 自动刷新**：access_token 过期时自动使用 refresh_token 换取新 token，无感续期
- **JWT 鉴权中间件**：`server/middleware/auth.js`，所有 /api/* 路由强制认证
- **归属验证辅助**：`server/helpers/ownership.js`，项目/任务/Sprint 级别归属校验（requireProjectOwner / requireTaskOwner 等）
- **四层防刷机制**：`server/rate-limit.js`，滑动窗口全局限流 + 邮箱冷却 + 验证码暴力破解防护
- **邮件服务**：`server/email.js`，开发环境控制台输出验证码，生产环境支持 Cloudflare Email Service
- **Pinia AuthStore**：`frontend/src/stores/auth.js`，token 管理、登录注册、随机头像生成、随机昵称
- **登录页面**：`frontend/src/views/LoginView.vue`，支持登录 + 跳转注册
- **注册页面**：`frontend/src/views/RegisterView.vue`，邮箱 + 验证码 + 密码注册流程
- **用户头像**：看板顶部右侧显示圆形渐变头像（10 种配色方案），取用户名首字或邮箱首字
- **随机昵称**：首次注册自动生成随机中文昵称（姓 + 名字组合）
- **头像下拉菜单**：点击头像弹出菜单，显示昵称、邮箱、退出登录选项，点击外部自动关闭
- **路由守卫**：未登录访问 /kanban 自动跳转 /login，已登录访问 /login 自动跳转 /kanban
- **axios 双实例**：`http`（普通请求）+ `authHttp`（认证请求 withCredentials），统一拦截器
- **Vite 代理**：新增 `/auth` 代理规则，与 `/api` 代理并列
- **3 张新数据表**：users / refresh_tokens / email_verify_codes，外键关联已有表

### 变更

- **server/index.js 全面改造**：新增 /auth/* 路由组（注册/验证/登录/刷新/登出），全部 27 个 /api/* 路由增加鉴权 + 数据隔离（WHERE user_id=?）
- **数据迁移**：首次启动为已有数据创建默认用户（legacy@kanlite.local），全部数据归入该用户，`_meta._user_migrated` 标志防重复
- **KanbanBoard 顶部栏**：用户头像放置于新建 Sprint 按钮右侧
- **cookie sameSite**：开发环境 `'lax'`（跨端口兼容），生产环境 `'strict'`
- **前端 package.json**：新增 pinia 依赖
- **后端 package.json**：新增 bcryptjs / jsonwebtoken / cookie-parser / dotenv 依赖

### 修复

- **[关键] 登录响应解包错误**：后端返回 `{ data: { access_token, user } }`，前端误用解构 `const { data }` 导致 token 为 undefined，改为 `response.data.data.access_token`
- **[高] 循环依赖导致静默失败**：api/index.js ↔ stores/auth.js 互引导致 Vite ESM 加载异常，拦截器改用 sessionStorage + 动态 import()
- **[中] Cookie 跨端口被拒**：sameSite 从 `'strict'` 改为 `'lax'`（开发环境）
- **[中] import 路径错误**：stores/auth.js 引用 api 从 `'./api/index.js'` 改为 `'../api/index.js'`

---

## [0.11.0] - 2026-04-26

### 新增

- **任务计划完成时间 (due_date)**：任务卡片新增「计划完成时间」字段，新建/编辑时均可通过 vanilla-calendar-pro 日历选择器设置
- **TaskCard 到期时间展示**：卡片底部右侧显示计划完成时间（`MM/DD` 格式），已过期标红 + ⚠ 警告图标，未过期灰色 + ✓ 对勾图标
- **新建项目首个 Sprint 结束日期**：创建项目时必须填写首个 Sprint 的结束日期，提交后自动创建该 Sprint（无需手动再建）
- **ProjectModal 日期选择器美化**：将原生 `input[type=date]` 替换为 vanilla-calendar-pro 自定义日历，与新建 Sprint 弹窗样式完全一致（紫蓝渐变选中态、悬浮高亮、淡入动画）

### 变更

- **TaskModal 隐藏状态选项**：编辑模式不再显示状态下拉框，任务状态由拖拽到哪列自动决定
- **TaskModal 新建模式增强**：新建时也展示计划完成时间字段，不再仅支持标题回车创建
- **日历智能定位**：日期选择器检测视口下方空间不足时自动向上弹出（`.calendar-up`），确保不被裁剪
- **弹窗 overflow 调整**：`.task-modal` 改为 `overflow: visible`，日历弹出层可超出弹窗边界
- **Sprint 去重规则简化**：从「同项目下相同 end_date + 相同 name」去重改为仅按 `end_date` 去重（同一天只允许一个 Sprint）
- **Schema 自动迁移**：新增 `migrateSchema()` 函数，启动时自动检测并补齐缺失的数据库列（如 `due_date`），无需手动 ALTER TABLE

### 修复

- **[中] 日期选择器被弹窗裁剪**：`.task-modal` 从 `overflow: hidden` 改为 `overflow: visible`，配合智能向上弹出逻辑彻底解决

---

## [0.10.0] - 2026-04-25

### 新增

- **列头三点菜单**：自定义列的 ⋮ 按钮点击弹出下拉菜单（含删除项），Transition 动画，点击外部自动关闭
- **Sprint 删除功能**：FilterSelect Sprint 下拉每项右侧 ✗ 删除按钮，确认后级联删除该 Sprint 下全部任务和评论
- **新建 Sprint 去重检查**：同项目下相同 end_date + 相同 name 时返回 409 提示"该 Sprint 已创建，请勿重复创建"
- **Sprint 目标即时编辑**：看板 header 目标区域点击即可进入编辑模式，回车或失焦自动保存（调用 PUT /api/sprints/:id），ESC 取消；编辑框随内容自动撑宽（min 300px / max 600px），展示区最多显示约 30 个中文字符

### 变更

- **ConfirmModal v2 全新设计**：顶部彩色渐变装饰条、图标放大 + hover 动效、渐变按钮 + 阴影、scale-in 弹性入场动画，新增 info 类型
- **删除列逻辑变更**：从"任务移至第一列"改为"一并删除该列所有任务及评论"
- **Sprint 展示区**：空目标时显示斜体占位文字"点击添加Sprint目标"，300px 固定热区宽度；编辑图标悬浮热区时才浮现

### 修复

- **[中] 删除列后卡片残留**：改为直接 DELETE FROM tasks WHERE status=colId，FK CASCADE 自动清评论
- **[中] Sprint 目标编辑框宽度不准**：从隐藏 span 方案改用 input 自身 scrollWidth 测量，字体/padding 完全匹配
- **[低] Sprint 展示区截断过早**：max-width 从 200px 放宽至 600px 与编辑框对齐

---

## [0.9.0] - 2026-04-23

### 重大变更

- **数据库从 lowdb (JSON 文件) 迁移至 SQLite (better-sqlite3)**：后端存储引擎全面升级，数据可靠性大幅提升

### 新增

- **SQLite 数据库**：4 张表设计（projects / tasks / sprints / comments），WAL 模式提升并发读性能
- **外键级联删除 (FK CASCADE)**：删项目→自动清理任务+Sprint+评论；删任务→自动删除关联评论
- **数据自动迁移**：首次启动检测 `kanban.json` 并自动导入 SQLite，原文件归档为 `.archive`，零手动操作
- **批量排序事务**：`PATCH /api/tasks/reorder` 使用 better-sqlite3 `transaction()` 保证原子性
- **SQL 子查询**：`GET tasks` 列表通过 `SELECT COUNT(*) FROM comments WHERE task_id = ?` 附加 comment_count
- **迁移方案文档**：新增 `server/sqlite-migration-plan.md`，含完整 DDL、迁移脚本、27 端点逐字段交叉验证报告

### 变更

- **后端 API 全部同步化**：better-sqlite3 同步 API 替代 lowdb 异步 read/write，消除所有 async/await
- **GET /api/projects 返回值**：columns 字段自动 JSON.parse 解析为数组（SQLite 存 TEXT，前端期望 Array）
- **GET /api/export 返回值**：导出时 columns 已解析为数组对象
- **LandingV2.vue 技术栈文案**：lowdb/JSON文件数据库 → SQLite/关系数据库

### 修复

- **[关键] 空白列问题**：修复 GET /api/projects 返回 columns 为 JSON 字符串导致前端列渲染异常的 bug

### 技术细节

| 项目 | 变更前 | 变更后 |
|------|--------|--------|
| 数据库驱动 | lowdb (JSONFile) | better-sqlite3 |
| 存储格式 | 单个 kanban.json | SQLite (kanban.db) |
| API 模式 | async/await + db.read()/db.write() | 同步 .prepare().run()/.get()/.all() |
| 外键约束 | 无（手动级联） | FK CASCADE |
| 前端改动 | - | 零改动，API 完全兼容 |

---

## [0.8.0] - 2026-04-23

### 修复
- **[高] 新环境启动崩溃**：`genUniqueId` 函数由 `const` 声明改为在 `genId` 之后定义，消除数据迁移阶段 `ReferenceError` 风险
- **[高] 删除 Sprint 后任务永久不可见**：删除 Sprint 时将该 Sprint 下的任务自动转移至同一项目的最新 Sprint；若无其他 Sprint 则同步删除关联任务和评论，不再产生孤立数据
- **[中] 任务拖拽方向错误**：KanbanColumn.vue 中 SortableJS `direction` 从 `'horizontal'` 改为 `'vertical'`，修复移动端触摸拖拽判断错误
- **[中] 评论删除确认态缺少取消操作**：TaskModal.vue 新增 ✗ 取消按钮并绑定 `cancelDeleteComment`，补充 `.cancel-del` 灰色样式

### 优化
- **删除列确认弹窗统一**：`handleDeleteColumn` 改用 `ConfirmModal` 组件，风格与其他删除操作一致，不再使用原生 `confirm()`
- **无用变量清理**：移除 `createColumn` 函数中未使用的 `data` 解构赋值
- **移除无用依赖**：从 `frontend/package.json` 中移除从未使用的 `@vueuse/core`（共 6 个包）

### 新增
- **自定义筛选下拉 `FilterSelect.vue`**：看板头部年份 / Sprint 筛选框改为新组件，胶囊形边框、图标前缀（📅 / ⚡）、选中圆点、展开箭头旋转动画、点击外部自动收起，替换原生 `<select>`

---

## [0.7.0] - 2026-04-23

### 新增
- **Landing Page 多版本架构**：将首页拆分为 v1（基础看板）和 v2（Sprint 迭代）两个独立组件，通过导航栏下拉菜单切换
- **v2 首页全新设计**：展示 5 列模型（需求池/待办/进行中/待审核/已完成）、Sprint 信息条、任务进度条、评论数
- **自定义下拉组件**：取代原生 select，带圆角面板、选中标记、悬停高亮、展开/收起动画、点击外部自动关闭
- **数据架构板块**：v2 新增项目级隔离、JSON 存储、自动迁移、即时保存四大特性展示
- **完整产品文档**：新增 kanlite.md，涵盖产品概述、页面结构、功能详解、交互规范、数据模型、技术架构、API 端点

### 变更
- **导航栏统一管理**：LandingPage.vue 作为版本切换容器，统一渲染导航栏（logo + 版本切换 + 进入看板按钮）
- **v1/v2 子组件去除独立导航栏**：切换时只替换内容区域，导航栏保持稳定不闪烁
- **README 功能特性更新**：从 8 项扩充到 11 项，补充 Sprint、评论、进度条，列管理标注"项目级"
- **README 技术栈补充**：新增 vanilla-calendar-pro v3
- **README 数据存储更新**：移除全局 columns，更新为 projects（含内嵌列）、tasks、sprints、comments

---

## [0.6.0] - 2026-04-23

### 新增
- **项目级列管理**：列（columns）从全局共享改为项目级独立管理，每个项目拥有独立的列配置（ID、标签、颜色、排序）
- **新建项目自动创建默认列**：新项目自动创建 5 列——需求池（col_review）、待办（col_todo）、进行中（col_doing）、待审核（col_verify）、已完成（col_done）
- **动态列 ID 体系**：自定义列自动递增命名（col_1、col_2...），`next_column_num` 计数器持久化
- **列变更实时同步**：添加/重命名/删除列后通过 `columns-changed` 事件刷新父组件，无需手动刷新页面
- **数据自动迁移**：首次启动时将全局 `columns` 数据迁移到各项目，确保老数据兼容，`_meta._columns_migrated` 标志防止重复迁移

### 变更
- **列 API 路径重构**：所有列接口从 `/api/columns/*` 改为 `/api/projects/:id/columns/*`，前后端同步更新
- **列数据嵌入项目**：`GET /api/projects` 返回每个项目的 `columns` 数组，前端从 `project.columns` 读取，不再单独请求列接口
- **KanbanBoard 列拖拽修复**：新增 `columnsList` ref 作为列的可变副本（computed 只读不可 splice），拖拽乐观更新改用 `columnsList`
- **TaskModal 状态下拉更新**：`fallbackColumns` 匹配新的 5 列默认 ID（col_* 前缀）
- **导出格式调整**：`/api/export` 不再返回全局 `columns`，列数据已内嵌在各项目中

### 修复
- **列拖拽排序静默失败**：`columns` 改为 `computed` 后 `splice()` 不生效，新增 `columnsList` ref 解决
- **新项目列下拉为空**：`fallbackColumns` 使用旧 ID 导致新项目任务弹窗状态列表不匹配，已更新为新默认列 ID
- **删除列任务迁移范围错误**：删除列时只迁移该项目下该列的任务，不影响其他项目

---

## [0.5.0] - 2026-04-23

### 新增
- **Sprint 迭代管理**：支持按项目创建和管理 Sprint，每个 Sprint 独立设置名称、截止日期和目标
- **Sprint 筛选栏**：看板 header 增加年份下拉 + Sprint 下拉筛选，按 end_date 归属年份、按 end_date 降序排列
- **Sprint 自动命名**：新建 Sprint 自动根据截止日期生成名称（如 `Sprint-260423`），支持编辑
- **vanilla-calendar-pro v3 日期选择器**：新建 Sprint 时使用日历组件选择截止日期
- **复制未完成任务**：新建 Sprint 支持从上一个 Sprint 复制进度 <100% 的任务，进度重置为 0
- **任务归属 Sprint**：每条任务必须归属某个 Sprint，创建任务默认归属当前 Sprint
- **6 位随机 ID 体系**：所有实体（project/task/sprint/comment）ID 改为 6 位字母+数字随机字符串（如 `Hvi4DD`），容量约 568 亿
- **ID 防碰撞机制**：`genUniqueId()` 函数确保生成的 ID 唯一
- **Sprint 专用 API**：新增 `/api/projects/:id/sprints`、`/api/sprints`、`/api/sprints/:id`、`/api/sprints/:id/tasks` 四个端点
- **数据自动迁移**：首次启动时为无 Sprint 的项目创建默认 Sprint，将无归属任务归入，`_meta._sprint_migrated` 标志防止重复迁移

### 变更
- **项目删除级联清理**：删除项目时同步清除关联的 Sprint、任务和评论
- **后端接口重构**：server/index.js 新增 236 行代码，新增 Sprint 路由组

---

## [0.4.0] - 2026-04-23

### 新增
- **行内快速添加任务**：列底部"添加卡片"改为行内 textarea 编辑区，Enter 提交、Shift+Enter 换行、点击外部自动提交/取消
- **侧边栏折叠显示项目首字**：折叠状态下项目名以彩色首字方块展示（20×20），保留颜色标识
- **卡片评论数与进度展示**：卡片列表底部显示评论数和进度百分比标签
- **任务列表评论数**：后端任务列表接口返回 `comment_count` 字段，支持批量查询
- **进度实时保存接口**：新增 `PATCH /api/tasks/:id/progress` 专用接口，拖拽过程中 150ms 防抖保存

### 变更
- **卡片布局重构**：标题 → 描述 → 进度条 → 进度百分比+评论数 → 优先级 → 创建时间+完成时间
- **时间格式统一**：卡片创建时间增加时分，与完成时间格式一致（`M/D HH:mm`）
- **URL 路由参数化**：看板路由改为 `/kanban/:projectId?`，刷新页面保持当前项目，支持浏览器前进/后退
- **侧边栏 hover 展开**：折叠侧边栏鼠标悬浮自动展开，移出 300ms 后收回
- **侧边栏手动展开锁定**：点击展开按钮后锁定状态，hover 离开不再自动收回
- **折叠/展开按钮对齐**：按钮与看板标题同行显示，标题左内边距调整避免遮挡

### 修复
- **进度条不保存**：后端未重启导致 PATCH 路由未生效，重启后修复
- **评论数丢失**：`handleTaskUpdated` 用后端返回值直接覆盖 task 对象导致 `comment_count` 丢失，改为合并更新

---

## [0.3.0] - 2026-04-22

### 新增
- **评论编辑**：支持对已发布的评论进行行内编辑，显示"(已编辑)"标记
- **评论删除二次确认**：删除评论需两步确认，避免误删（内联确认态，无弹窗）
- **任务进度条**：任务卡片和编辑弹窗中显示 0–100% 可拖动进度条，支持鼠标和触摸操作
- **任务完成标记**：进度拖到 100% 自动标记"已完成"并记录完成时间，回退则清除

### 变更
- **TaskModal 即时保存**：去掉底部"保存修改"/"取消"按钮，各字段编辑后即时自动保存（标题 blur、下拉 change、进度拖拽结束）
- **弹窗标题编辑优化**：标题输入框通栏宽度、字体加大加粗，去掉 label 标注
- **弹窗描述编辑优化**：描述输入框通栏宽度
- **弹窗宽度增大**：从 480px 增加到 576px
- **侧边栏收起 Logo**：收起状态只显示 `kanlite-fa.png` 图形，适配窄栏

---

## [0.2.0] - 2026-04-21

### 新增
- **Web 首页（Landing Page）**：项目介绍页，包含 Hero 区域、功能特性展示、技术栈介绍、CTA 入口
- **Vue Router 路由系统**：`/` 首页、`/kanban` 看板页面
- **列拖拽排序**：支持通过拖拽调整看板列的顺序，持久化到后端
- **项目列表拖拽排序**：侧边栏项目支持拖拽调整顺序，持久化到后端
- **Favicon**：使用专用图标 `kanlite-fa.png`

### 变更
- **品牌更名为 KanLite（轻看板）**：全站项目名称、Logo、描述统一更新
- **Logo 替换**：所有位置（侧边栏、导航栏、页脚、空状态）使用 `kanlite-logo.png` 图片
- **架构调整**：App.vue 简化为路由出口，看板逻辑迁移至 `views/KanbanView.vue`

### 修复
- **删除列时卡片丢失**：卡片不再写死移至 `todo`，改为动态转移到最左侧列（按 `sort_order`）
- **列标题编辑不生效**：重命名列后同步更新本地 `columns` 数组，界面即时刷新

---

## [0.1.0] - 2026-04-20

### 新增
- **看板核心功能**：任务卡片 CRUD、拖拽排序（SortableJS）、优先级标记（高/中/低）
- **多项目管理**：支持创建、重命名、删除多个项目，项目间切换
- **自定义列**：支持添加、重命名、删除看板列，列可配置颜色和排序
- **数据备份/导出**：一键导出看板数据为 JSON 文件
- **响应式侧边栏**：可折叠/展开的侧边栏导航
- **Toast 消息提示**：操作成功/失败的友好反馈
- **PartnerShare 科技紫蓝设计风格**：渐变色（#6239F6→#297AF2）、冷色底（#F5F7FD）、药丸形按钮
