# KanLite 数据库安全调整方案

> 日期：2026-06-02
> 文档状态：已按 v1.2.0 实施
> 适用背景：为解决多页面、多设备访问与数据库静默升级体验问题，规划调整用户库密钥管理与 global.db 保护方式

## 一、调整背景

KanLite 当前采用“一人一库 + SQLCipher 加密”的数据保护方案：

- 每个用户拥有独立业务库：`users/u_{userId}.db`。
- 用户业务库保存项目、Sprint、任务、子卡片、评论、标签等业务数据。
- 用户业务库使用 SQLCipher 加密。
- `global.db` 保存账号、会话、验证码和数据库密钥相关元信息。

当前邮箱登录用户和 Google 授权登录用户的数据库密钥来源不同：

| 用户类型 | 当前密钥来源 | 主要特点 |
| --- | --- | --- |
| 邮箱密码用户 | 前端通过用户密码和 `db_key_salt` 派生 `db_key` | 服务端不长期直接持有邮箱用户库密钥，隐私边界更强，但多页面、多设备和静默升级复杂 |
| Google 授权用户 | 服务端生成随机 `db_key_server` | 多页面、多设备和静默升级更容易，但服务端具备托管密钥能力 |

这个差异带来几个实际问题：

1. **多标签页问题**：邮箱用户的 `db_key` 当前只保存在单个标签页的 `sessionStorage` 中，新开页面可以通过 refresh token 恢复身份，但拿不到用户库密钥，导致项目加载失败。
2. **多设备问题**：不同浏览器或不同设备无法共享前端派生出的 `db_key`，每个设备都需要重新输入密码。
3. **数据库升级问题**：如果某个版本涉及用户库 schema 迁移，服务端必须拿到正确用户库密钥才能打开数据库。用户长期保持登录状态时，可能出现无法静默迁移。
4. **密码修改复杂度**：邮箱用户密码变化会影响数据库密钥派生，需要执行 SQLCipher rekey，流程复杂且容易引发数据访问问题。

因此，本方案计划将邮箱密码用户的数据库密钥管理方式调整为与 Google 授权用户一致：**用户库密钥由服务端托管，但仍保持每个用户独立密钥，并对密钥进行加密存储**。

## 二、调整目标

本次调整的目标不是降低数据库安全性，而是在明确安全边界变化的前提下，提升系统可用性和长期维护能力。

### 2.1 产品体验目标

- 支持同一账号在多个标签页同时打开 KanLite。
- 支持同一账号在不同浏览器、不同设备中登录使用。
- 用户刷新页面、重新打开页面时，不因缺少 `db_key` 导致项目加载失败。
- 涉及用户数据库 schema 的版本升级可以服务端静默执行。
- 密码修改不再触发用户业务库 rekey，降低数据访问异常风险。
- 用户不需要感知数据库升级过程。

### 2.2 安全目标

- 继续保持“一人一库”的物理隔离。
- 继续保持每个用户业务库使用独立 SQLCipher 密钥。
- 绝不使用所有用户共用的统一数据库密钥。
- 不在 `global.db` 中明文保存用户业务库密钥。
- 使用服务端主密钥加密用户业务库密钥。
- 进一步评估并实施 `global.db` 整库加密，减少认证库文件泄露风险。

## 三、核心原则

### 3.1 每个用户仍然拥有独立数据库密钥

调整后不是所有用户共用一个密钥，而是：

```text
用户 A -> user_db_key_A -> users/u_A.db
用户 B -> user_db_key_B -> users/u_B.db
用户 C -> user_db_key_C -> users/u_C.db
```

明确不采用：

```text
所有用户 -> same_db_key -> 所有用户库
```

所有用户共用密钥的风险过高。一旦统一密钥泄露，所有用户业务库都会同时失守。因此必须保持“每个用户一个独立随机密钥”。

### 3.2 密钥由服务端托管，但不能明文落库

新的密钥保存方式应为：

```text
用户独立 user_db_key
        ↓
使用服务端 MASTER_KEY 加密
        ↓
encrypted_user_db_key 保存到 global.db
```

打开用户库时：

```text
读取 encrypted_user_db_key
        ↓
使用 MASTER_KEY 解密
        ↓
得到用户独立 user_db_key
        ↓
打开 users/u_{userId}.db
```

这样即使 `global.db` 单独泄露，攻击者也无法直接得到用户业务库密钥。

### 3.3 邮箱密码只负责认证，不再负责业务库解密

调整后：

- 邮箱密码继续用于登录认证。
- 密码仍使用 bcrypt 哈希存储。
- 密码复杂度要求继续保留。
- 用户业务库密钥不再由邮箱密码派生。
- 修改密码不再改变用户业务库密钥。

这样可以显著降低密码修改、忘记密码、多设备登录和数据库升级之间的耦合。

### 3.4 安全表述需要同步调整

当前邮箱密码派生密钥方案更接近“用户密码参与控制数据库解密”。调整为服务端托管密钥后，安全边界会变化：

- 仍然是数据库文件级加密。
- 仍然是一人一库物理隔离。
- 仍然是每个用户独立密钥。
- 但服务端在运行时具备打开用户业务库的能力。

因此，后续公开安全文案应避免暗示“平台技术上完全无法打开邮箱用户业务库”。更准确的表述应为：

> KanLite 采用一人一库物理隔离和 SQLCipher 加密存储，每个用户业务库使用独立密钥；用户库密钥由服务端主密钥加密保护，并通过严格鉴权、权限校验和运行环境安全措施控制访问。

如果未来要实现“平台方技术上无法读取用户数据”的端到端加密，需要另行设计客户端密钥、设备密钥、恢复密钥和多设备同步机制，不在本方案范围内。

## 四、推荐目标架构

### 4.1 数据库文件结构

```text
server/data/
├── global.db                  # 建议后续改为 SQLCipher 加密
└── users/
    ├── u_{userA}.db            # SQLCipher，加密密钥为 user_db_key_A
    ├── u_{userB}.db            # SQLCipher，加密密钥为 user_db_key_B
    └── ...
```

### 4.2 密钥分层

| 层级 | 名称 | 保存位置 | 用途 |
| --- | --- | --- | --- |
| 服务端主密钥 | `MASTER_KEY` | 服务器环境变量或密钥管理服务 | 加密和解密每个用户的业务库密钥 |
| 用户业务库密钥 | `user_db_key` | 不明文落库，只在运行时解密使用 | 打开对应用户的 SQLCipher 业务库 |
| 加密后的用户业务库密钥 | `encrypted_user_db_key` | `global.db.users` | 存储用户业务库密钥的密文 |
| global.db 加密密钥 | `GLOBAL_DB_KEY` | 服务器环境变量或由 `MASTER_KEY` 派生 | 打开 SQLCipher 加密后的 global.db |

### 4.3 推荐字段调整

当前 `users` 表已有密钥相关字段：

- `db_key_salt`
- `db_key_server`
- `db_key_recovery`

建议逐步演进为更明确的字段：

```sql
ALTER TABLE users ADD COLUMN encrypted_user_db_key TEXT;
ALTER TABLE users ADD COLUMN key_mode TEXT DEFAULT 'server_managed';
ALTER TABLE users ADD COLUMN key_migrated_at TEXT;
```

字段说明：

| 字段 | 说明 |
| --- | --- |
| `encrypted_user_db_key` | 使用 `MASTER_KEY` 加密后的用户业务库密钥 |
| `key_mode` | 密钥模式，例如 `password_derived`、`server_managed` |
| `key_migrated_at` | 用户密钥模式迁移完成时间 |

后续在确认所有用户迁移完成后，再评估是否废弃旧字段：

- `db_key_salt`
- `db_key_server`
- `db_key_recovery`

不建议在第一阶段直接删除旧字段，以免影响历史用户恢复。

## 五、global.db 是否需要加密

### 5.1 当前状态

当前 `global.db` 是明文 SQLite 数据库。

它保存的信息包括：

- 用户邮箱、昵称、头像、登录方式。
- `password_hash`。
- refresh token。
- 邮箱验证码记录。
- 访问统计。
- `db_key_salt`、`db_key_server`、`db_key_recovery` 等密钥相关字段。

如果后续将邮箱用户也改为服务端托管密钥，那么 `global.db` 的安全级别必须同步提高。

### 5.2 必须先做：用户库密钥加密存储

最低要求是：**不在 `global.db` 明文保存任何用户业务库密钥**。

即使 `global.db` 暂时仍是明文 SQLite，也必须保存：

```text
encrypted_user_db_key
```

而不是：

```text
user_db_key
```

这样 `global.db` 单独泄露时，攻击者无法直接打开用户业务库。

### 5.3 建议进一步做：global.db 整库加密

更稳妥的方案是将 `global.db` 也改为 SQLCipher 加密库。

```text
global.db
    使用 GLOBAL_DB_KEY 加密

users/u_xxx.db
    使用每个用户独立 user_db_key 加密

encrypted_user_db_key
    使用 MASTER_KEY 加密后存入 global.db
```

这样可以形成更强的分层保护：

| 泄露场景 | 风险 |
| --- | --- |
| 只泄露某个用户库文件 | 没有对应 user_db_key，无法打开 |
| 只泄露 global.db 文件 | 如果 global.db 已加密，无法读取；即使读取到 encrypted_user_db_key，也没有 MASTER_KEY |
| 只泄露服务器代码 | 没有数据库文件和环境密钥，无法直接读取数据 |
| 泄露数据库文件和服务器环境密钥 | 风险显著扩大，需要依赖服务器运维安全和密钥轮换 |

### 5.4 MASTER_KEY 与 GLOBAL_DB_KEY 的关系

可以有两种方案：

**方案 A：两个独立环境变量**

```text
MASTER_KEY
GLOBAL_DB_KEY
```

优点：职责清晰，便于独立轮换。

缺点：部署参数更多。

**方案 B：从 MASTER_KEY 派生 GLOBAL_DB_KEY**

```text
GLOBAL_DB_KEY = HKDF(MASTER_KEY, 'kanlite-global-db')
```

优点：部署参数较少。

缺点：主密钥泄露后，两层密钥同时受影响。

建议生产环境优先使用方案 A。开发环境可以提供派生方案降低配置复杂度。

## 六、调整后的关键流程

### 6.1 新用户注册

调整后邮箱注册流程：

```text
用户提交邮箱、密码、验证码
        ↓
服务端校验验证码和密码复杂度
        ↓
bcrypt 生成 password_hash
        ↓
服务端生成随机 user_db_key
        ↓
使用 MASTER_KEY 加密 user_db_key，得到 encrypted_user_db_key
        ↓
写入 users 表
        ↓
使用 user_db_key 创建 SQLCipher 用户业务库
        ↓
签发 access token 和 refresh token
```

前端不再需要根据密码派生 `db_key`，也不需要在请求头中长期携带 `X-DB-Key`。

### 6.2 邮箱密码登录

```text
用户输入邮箱和密码
        ↓
服务端 bcrypt.compare 校验密码
        ↓
校验通过，签发 access token 和 refresh token
        ↓
业务接口根据用户身份读取 encrypted_user_db_key
        ↓
服务端解密 user_db_key 并打开用户业务库
```

### 6.3 Google 授权登录

Google 用户也使用同一套密钥管理：

```text
首次 Google 登录
        ↓
服务端生成随机 user_db_key
        ↓
保存 encrypted_user_db_key
        ↓
创建用户业务库
```

已有 Google 用户的 `db_key_server` 应迁移为 `encrypted_user_db_key`。

### 6.4 修改密码

调整后修改密码不再 rekey 用户业务库：

```text
用户申请修改密码
        ↓
邮箱验证码校验
        ↓
新密码复杂度校验
        ↓
更新 password_hash
        ↓
按策略清理 refresh token
        ↓
用户重新登录或保持当前会话
```

用户业务库密钥保持不变，因此不会因为密码修改导致项目内容消失或打不开。

### 6.5 忘记密码

忘记密码流程也不再依赖 `db_key_recovery` 重建数据库密钥：

```text
用户验证邮箱验证码
        ↓
设置新密码
        ↓
更新 password_hash
        ↓
用户业务库密钥不变
```

这会明显降低早期用户忘记密码恢复失败的概率。

### 6.6 数据库 schema 静默升级

调整后可以改为服务端静默升级：

```text
用户访问业务接口
        ↓
服务端通过用户身份读取 encrypted_user_db_key
        ↓
解密 user_db_key
        ↓
打开用户业务库
        ↓
检测 schema version
        ↓
若落后，执行迁移
        ↓
写入新 schema version
        ↓
继续返回接口数据
```

用户无需退出重新登录。

如果迁移失败，应返回明确错误并停止写入，不能写入“升级完成”标记。

## 七、历史用户迁移方案

### 7.1 用户类型划分

历史用户可能分为几类：

| 类型 | 当前状态 | 迁移方式 |
| --- | --- | --- |
| 新版邮箱用户，有 `db_key_recovery` | 服务端可恢复当前用户库密钥 | 可后台静默迁移 |
| 早期邮箱用户，无 `db_key_recovery` | 服务端无法直接恢复当前用户库密钥 | 需要用户登录一次，拿到旧 `db_key` 后迁移 |
| Google 用户，有 `db_key_server` | 服务端已有明文用户库密钥 | 可迁移为 `encrypted_user_db_key` |
| 明文用户库历史用户 | 需要先完成 SQLCipher 加密迁移 | 登录或维护任务中处理 |

### 7.2 可静默迁移用户

如果用户已有可恢复密钥：

```text
读取 db_key_recovery 或 db_key_server
        ↓
得到当前可用 user_db_key_old
        ↓
生成 user_db_key_new
        ↓
使用旧密钥打开用户库
        ↓
SQLCipher rekey 到新密钥
        ↓
使用 MASTER_KEY 加密新密钥
        ↓
写入 encrypted_user_db_key
        ↓
标记 key_mode = server_managed
```

是否必须生成新密钥可进一步决定：

- 保守做法：生成新密钥并 rekey。
- 简化做法：沿用旧可用密钥，只是加密保存为 `encrypted_user_db_key`。

建议采用保守做法，但实施前需要完整备份与回滚方案。

### 7.3 需要用户登录一次的用户

对于没有 `db_key_recovery` 的早期邮箱用户：

```text
用户使用原密码登录
        ↓
前端按旧方案派生旧 db_key
        ↓
服务端使用旧 db_key 打开用户库
        ↓
生成新的 user_db_key
        ↓
rekey 用户库
        ↓
写入 encrypted_user_db_key
        ↓
以后不再依赖密码派生 db_key
```

这类用户在迁移完成前仍可能需要一次重新登录提示。迁移完成后，以后数据库升级即可静默执行。

### 7.4 发布安全调整版本时的用户交互

发布密钥管理安全调整版本时，建议对历史邮箱用户采用一次性强制重新登录策略。

原因是：部分历史邮箱用户没有 `db_key_recovery`，服务端无法在用户保持旧登录会话的情况下恢复旧用户库密钥。只有用户重新输入邮箱密码后，系统才能按旧方案派生出可用旧 `db_key`，再完成服务端托管密钥迁移。

推荐交互如下：

```text
安全调整版本上线
        ↓
旧邮箱用户 refresh token 被置为失效
        ↓
用户刷新页面
        ↓
前端恢复会话失败，返回登录页
        ↓
用户使用邮箱密码重新登录
        ↓
服务端拿到旧用户库可用密钥
        ↓
完成 encrypted_user_db_key 迁移
        ↓
用户进入看板，之后多页面、多设备和数据库升级均可无感使用
```

如果用户在版本发布后一直不刷新页面，旧 access token 可能仍会在短时间内有效。为避免旧会话继续写入未迁移用户库，后端业务接口应增加密钥模式拦截：

```text
如果用户 provider = email
并且 key_mode != server_managed
        ↓
业务接口拒绝继续访问
        ↓
返回“请重新登录以完成安全升级”
```

这样无论用户是刷新页面，还是在旧页面继续操作，都会被引导到重新登录流程。

会话清理采用策略 A：清理所有邮箱用户会话。

这是本次安全调整版本的明确实施策略。

```sql
DELETE FROM refresh_tokens
WHERE user_id IN (
  SELECT id FROM users
  WHERE provider = 'email'
);
```

选择原因：

- 安全模型发生重要变化，统一重新登录一次更容易向用户解释。
- 避免根据历史字段状态做复杂判断，减少遗漏边界用户的风险。
- 确保没有完成密钥模式迁移的旧邮箱会话不会继续访问业务接口。
- 让所有邮箱用户在新版本中通过一次明确登录进入新的服务端托管密钥模式。

代价是所有邮箱用户都需要重新登录一次，包括已经具备静默迁移条件的用户。考虑到这是一次数据库安全模型调整，该代价可以接受。

不采用“只清理未完成密钥迁移用户会话”的精细策略。该策略虽然影响范围更小，但依赖 `key_mode` 已准确写入，不适合作为首次安全模型调整的上线策略。

用户侧提示文案建议为：

> 为完成本次数据安全升级，请重新登录。登录成功后将自动完成加密密钥迁移，后续多页面、多设备和版本升级将不再受影响。

### 7.5 迁移标记

建议增加迁移标记：

```sql
key_mode TEXT DEFAULT 'password_derived';
key_migrated_at TEXT;
```

迁移完成后：

```text
key_mode = server_managed
key_migrated_at = 当前时间
```

## 八、实施阶段建议

### Phase 1：准备主密钥与密钥加密工具

- 新增 `MASTER_KEY` 生产环境变量。
- 实现 AES-256-GCM 加密和解密用户业务库密钥。
- 增加 `encrypted_user_db_key`、`key_mode`、`key_migrated_at` 字段。
- 保持旧字段不删除。

### Phase 2：新用户走服务端托管密钥

- 邮箱注册不再生成 `db_key_salt` 作为业务库密钥派生依据。
- 服务端生成用户独立 `user_db_key`。
- 写入 `encrypted_user_db_key`。
- 前端登录后不再派生 `db_key`。
- API 不再依赖前端传 `X-DB-Key`。

### Phase 3：迁移 Google 用户和可恢复邮箱用户

- Google 用户从 `db_key_server` 迁移到 `encrypted_user_db_key`。
- 有 `db_key_recovery` 的邮箱用户迁移到服务端托管密钥。
- 迁移过程记录日志和结果。
- 迁移失败不影响原有登录方式。

### Phase 4：兼容迁移早期邮箱用户

- 登录时如果用户仍为 `password_derived`，保留旧前端派生逻辑。
- 用户成功登录后完成 key mode 迁移。
- 迁移成功后切换为 `server_managed`。

### Phase 5：改造用户库打开逻辑

当前：

```text
authMiddleware 从 X-DB-Key 读取密钥
```

目标：

```text
authMiddleware 根据 userId 从 global.db 读取 encrypted_user_db_key
        ↓
用 MASTER_KEY 解密
        ↓
打开用户业务库
```

对于尚未迁移的历史用户，保留兼容分支。

### Phase 6：启用静默 schema 升级

- 移除“数据库升级必须退出重新登录”的默认策略。
- 用户访问业务接口时自动检查 schema version。
- 使用服务端托管密钥静默迁移用户库。
- 失败时展示准确错误，而不是误报后端未启动。

### Phase 7：global.db 整库加密

- 新增 `GLOBAL_DB_KEY`。
- 将 `global.db` 迁移为 SQLCipher 加密库。
- 启动时使用 `GLOBAL_DB_KEY` 打开认证库。
- 生产部署文档补充 `GLOBAL_DB_KEY` 和 `MASTER_KEY` 配置。
- 建立 global.db 加密迁移和回滚流程。

## 九、风险与取舍

### 9.1 可用性收益

- 多标签页、多浏览器、多设备访问更稳定。
- 不再因为 `sessionStorage` 缺少 `db_key` 导致项目加载失败。
- 数据库升级可以静默执行。
- 修改密码和忘记密码不再影响业务库解密。
- 为未来桌面客户端和离线同步降低密钥管理复杂度。

### 9.2 安全边界变化

调整后，平台服务端托管用户业务库密钥。服务端运行时具备在授权逻辑下打开用户业务库的能力。

这意味着：

- 方案仍是数据库加密存储，不是端到端加密。
- 安全重点从“用户密码控制数据库密钥”转为“服务端密钥保护 + 鉴权授权 + 运行环境安全”。
- 必须严格保护 `MASTER_KEY`、`GLOBAL_DB_KEY`、服务器权限和备份权限。

### 9.3 新增风险

| 风险 | 控制措施 |
| --- | --- |
| `MASTER_KEY` 泄露 | 使用强随机密钥、环境变量管理、限制服务器访问、定期备份与轮换预案 |
| global.db 泄露 | 用户业务库密钥加密存储，后续将 global.db 整库加密 |
| 迁移 rekey 失败 | 迁移前备份，失败不写完成标记，保留旧密钥路径 |
| 历史用户状态复杂 | 按 `key_mode` 分支兼容，分批迁移 |
| 安全文案不准确 | 更新安全设计文章和产品介绍，明确不是端到端加密 |

## 十、测试清单

实施前后需要覆盖以下测试：

### 10.1 密钥管理测试

- 新邮箱用户注册后生成独立 `user_db_key`。
- 不同用户的 `user_db_key` 不相同。
- `global.db` 中不出现明文用户库密钥。
- `MASTER_KEY` 错误时无法解密用户库密钥。
- 单独复制用户库文件无法打开。

### 10.2 登录与多端测试

- 邮箱用户同一浏览器多标签页同时访问。
- 邮箱用户不同浏览器同时登录。
- 邮箱用户不同设备同时登录。
- Google 用户登录流程不受影响。
- refresh token 恢复会话后可以正常加载项目。
- 安全调整版本发布后，历史邮箱用户刷新页面会返回登录页。
- 历史邮箱用户在旧页面继续操作时，会被提示重新登录完成安全升级。
- 历史邮箱用户重新登录后完成 `key_mode = server_managed` 迁移。

### 10.3 密码流程测试

- 修改密码后项目数据仍可访问。
- 忘记密码重置后项目数据仍可访问。
- 旧密码不能登录。
- 已失效 refresh token 不能继续换取 access token。

### 10.4 数据库升级测试

- 新用户库 schema 静默升级。
- 历史用户库 schema 静默升级。
- 迁移失败时不写入完成版本号。
- 多个页面同时触发升级时不会重复破坏性迁移。

### 10.5 global.db 加密测试

- 使用正确 `GLOBAL_DB_KEY` 能启动服务。
- 使用错误 `GLOBAL_DB_KEY` 无法读取认证库。
- 加密迁移后账号、refresh token、验证码和访问统计不丢失。

## 十一、需要确认的产品与安全决策

实施前需要确认：

1. 是否接受“服务端托管用户业务库密钥”的安全边界变化？
2. 是否同步更新公开安全文案，避免端到端加密误解？
3. `MASTER_KEY` 和 `GLOBAL_DB_KEY` 是否使用两个独立环境变量？
4. 历史用户迁移是否允许先采用“登录时迁移”，再逐步后台补齐？
5. global.db 整库加密是否与密钥托管方案同版本实施，还是分两个版本上线？
6. 生产环境是否建立密钥备份机制？如果 `MASTER_KEY` 丢失，用户业务库将无法恢复。

## 十二、建议结论

建议采用以下目标方案：

```text
每个用户一个独立随机 user_db_key
        ↓
user_db_key 使用 MASTER_KEY 加密
        ↓
encrypted_user_db_key 保存到 global.db
        ↓
用户业务库继续使用 SQLCipher 加密
        ↓
global.db 后续也迁移为 SQLCipher 加密库
```

这套方案能解决当前邮箱用户多页面、多设备和数据库静默升级的问题，同时继续保持用户库之间的独立密钥和物理隔离。

需要明确的是：该方案不是端到端加密方案，而是面向 SaaS 可用性和数据库文件泄露防护的服务端托管密钥方案。它更适合 KanLite 当前阶段的产品目标，也更利于后续团队版和桌面客户端的发展。
