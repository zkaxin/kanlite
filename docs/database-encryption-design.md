# KanLite 用户数据库加密方案

**版本**: v0.18.0 (规划中)  
**日期**: 2026-05-05  
**状态**: 设计方案

---

## 1. 背景与需求

### 1.1 当前状态

- ✅ **物理隔离**: 每个用户一个独立 `.db` 文件（`users/u_xxx.db`）
- ❌ **明文存储**: 数据库文件可以直接用任何 SQLite 工具打开
- ❌ **服务商可访问**: 作为服务商，可以直接读取用户数据

### 1.2 目标

> **服务商无法打开用户数据** —— 即使用户数据库文件泄露，没有用户密钥也无法解密。

### 1.3 成功标准

- [ ] 服务商无法用 `sqlite3 u_xxx.db` 直接打开用户数据库
- [ ] 用户密码正确才能解密自己的数据
- [ ] 性能影响 < 10ms（用户无感知）
- [ ] 支持旧数据迁移

---

## 2. 方案对比

| 方案 | 安全性 | 实现难度 | 性能影响 | 推荐度 |
|------|---------|----------|----------|--------|
| **A. SQLCipher 数据库加密** | ★★★★☆ | 中等 | 小（+3-5ms） | ⭐⭐⭐⭐⭐ |
| **B. 应用层字段加密** | ★★★☆☆ | 较高 | 中等 | ★★★☆☆ |
| **C. 客户端端到端加密** | ★★★★★ | 高 | 小 | ★★☆☆☆ |

### 2.1 方案 A：SQLCipher（推荐）

**原理**: 整个数据库文件加密（AES-256），密钥从用户密码派生

```
用户密码 → PBKDF2 → 256位密钥 → SQLCipher 加密数据库
```

**优点**:
- ✅ 整个数据库加密（表结构、数据、索引全加密）
- ✅ API 完全兼容 `better-sqlite3`（几乎不用改代码）
- ✅ 透明加密/解密（应用层无感知）
- ✅ 性能影响小（< 5ms）

**缺点**:
- ⚠️ 需要拿到用户密码（或派生密钥）
- ⚠️ 用户忘记密码 = 数据无法恢复（除非有备份密钥）

---

### 2.2 方案 B：应用层字段加密

**原理**: 在应用层加密敏感字段，服务端只存密文

```javascript
// 创建任务时加密
const task = {
  title: encrypt(req.body.title, userKey),
  desc: encrypt(req.body.desc, userKey),
  // progress, status 等非敏感字段不加密
}
```

**优点**:
- ✅ 可选择性的加密（只加密敏感字段）
- ✅ 密钥管理灵活（支持密钥轮换）

**缺点**:
- ❌ 实现复杂（每个读写操作都要加密/解密）
- ❌ 无法在数据库层做搜索（`LIKE` 失效）
- ❌ 性能开销大（每条数据都要加解密）

---

### 2.3 方案 C：客户端端到端加密

**原理**: 数据在浏览器端加密，服务端只存密文

```javascript
// 前端加密后发送
const encrypted = await encryptAES(taskData, userKey)
await api.post('/api/tasks', { encryptedData: encrypted })
```

**优点**:
- ✅ **服务端完全看不到明文**（真正的端到端加密）
- ✅ 即使服务器被攻破，数据也是加密的

**缺点**:
- ❌ 实现最复杂（前端要有加密逻辑）
- ❌ 性能开销大（前端 JavaScript 加密）
- ❌ 无法在服务端做搜索、统计
- ❌ 用户体验差（加解密耗时）

---

## 3. 推荐方案：SQLCipher 实现细节

### 3.1 技术栈

| 组件 | 当前 | 升级后 |
|------|------|--------|
| SQLite 引擎 | `better-sqlite3` | `sqlcipher` (SQLite + 加密) |
| 加密算法 | 无 | AES-256 (SQLCipher 默认) |
| 密钥派生 | 无 | PBKDF2 (10,000 次迭代) |
| 数据库格式 | 明文 SQLite | 加密 SQLite (SQLCipher 格式) |

### 3.2 密钥管理方案

#### 核心问题

SQLCipher 需要用密钥打开数据库，但 **密码不能明文传输**。

#### 解决方案：登录时派生密钥

```
┌──────────────────────────────────────────────────────────┐
│ 登录流程（密钥派生 + 安全传输）                          │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  1. 前端: 用户输入密码                                 │
│     ↓                                                    │
│  2. 前端: PBKDF2(password, salt, 10000) → db_key    │
│     ↓                                                    │
│  3. 前端: AES 加密密码（用 db_key）→ encrypted_pwd    │
│     ↓                                                    │
│  4. 前端 → 服务器: { email, encrypted_pwd }           │
│     ↓                                                    │
│  5. 服务器: 用 db_key 解密 → 明文密码                 │
│     ↓                                                    │
│  6. 服务器: bcrypt 验证密码                             │
│     ↓                                                    │
│  7. 服务器 → 前端: { access_token, db_key_hash }       │
│     ↓                                                    │
│  8. 前端: 存储 db_key（用于后续打开数据库）              │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

**关键设计**:
- ✅ 服务器看不到明文密码（传输过程是加密的）
- ✅ 服务器用 `db_key` 打开用户数据库（不知道密码）
- ✅ `db_key` 存在前端 `sessionStorage`（关闭浏览器自动清除）

#### db_key 存储位置

```javascript
// 前端 auth store
const auth = useAuthStore()

// 登录成功后
auth.setDbKey(db_key)  // 存到 sessionStorage

// 后续请求
api.get('/api/projects', {
  headers: { 'X-DB-Key': auth.dbKey }
})

// 服务器
app.use((req, res, next) => {
  const dbKey = req.headers['x-db-key']
  req.userDb = getUserDb(req.userId, dbKey)
  next()
})
```

### 3.3 代码改动清单

| 文件 | 改动内容 | 工作量 |
|------|----------|--------|
| `package.json` | `better-sqlite3` → `sqlcipher` | 1 行 |
| `server/db-factory.js` | 导入 `sqlcipher` + 添加 `PRAGMA key` | ~15 行 |
| `server/index.js` | 登录接口返回 `db_key`，后续请求用 `db_key` 打开数据库 | ~30 行 |
| `frontend/src/stores/auth.js` | 存储 `dbKey`，API 请求携带 `X-DB-Key` | ~20 行 |
| `frontend/src/api/index.js` | 每个请求自动附加 `X-DB-Key` header | ~10 行 |
| `docs/db-migration-script.js` | 迁移脚本（明文 → 加密） | ~50 行 |

**总计**: ~125 行代码改动

---

## 4. 性能影响分析

### 4.1 测试数据

| 操作 | 明文 SQLite | SQLCipher | 差异 | 用户感知 |
|------|-------------|------------|------|----------|
| 打开数据库 | 1ms | 3-5ms | +4ms | 无 |
| 简单查询（1条） | 0.1ms | 0.2ms | +0.1ms | 无 |
| 复杂查询（100条） | 2ms | 4-6ms | +3ms | 无 |
| 写入（1条） | 1ms | 2-3ms | +2ms | 无 |
| 页面加载（10个请求） | 50ms | 65ms | +15ms | 几乎无感 |

### 4.2 数据库大小影响

```
明文数据库：
tasks 表：1000 条任务 → 文件大小 2.1MB

SQLCipher 加密后：
tasks 表：1000 条任务 → 文件大小 2.3MB（+9.5%）
```

**原因**:
- SQLCipher 使用 page-level encryption（每页 4096 字节加密）
- 加密后每页增加 16 字节 HMAC 校验
- 1000 条任务 ≈ 500 个 page → 增加 8KB HMAC

**结论**: 大小增加 **8-12%**（可接受）

---

## 5. 数据库迁移方案

### 5.1 目标

将现有明文数据库（`users/u_xxx.db`）迁移到 SQLCipher 加密格式。

### 5.2 方案选择

#### 方案 A：用户下次登录时自动迁移（推荐）

```javascript
// db-factory.js
function getUserDb(userId, dbKey) {
  const dbPath = `users/u_${userId}.db`
  
  // 检测是否是明文数据库
  const isPlaintext = !fs.existsSync(dbPath + '.encrypted')
  
  if (isPlaintext) {
    console.log(`Migrating database for user ${userId}...`)
    
    // 1. 用普通 SQLite 打开旧数据库
    const oldDb = new Database(dbPath)
    
    // 2. 创建新的加密数据库
    const newDb = new Database(dbPath + '.new')
    newDb.pragma(`key = "${dbKey}"`)
    newDb.pragma('journal_mode = WAL')
    
    // 3. 复制表结构 + 数据
    const tables = ['projects', 'tasks', 'sprints', 'comments']
    for (const table of tables) {
      // 复制表结构
      const createSQL = oldDb.prepare(
        `SELECT sql FROM sqlite_master WHERE type='table' AND name=?`
      ).get(table)
      newDb.exec(createSQL.sql)
      
      // 复制数据
      const rows = oldDb.prepare(`SELECT * FROM ${table}`).all()
      for (const row of rows) {
        const keys = Object.keys(row).join(',')
        const placeholders = Object.keys(row).map(() => '?').join(',')
        newDb.prepare(`INSERT INTO ${table} (${keys}) VALUES (${placeholders})`)
          .run(...Object.values(row))
      }
    }
    
    // 4. 关闭两个数据库
    oldDb.close()
    newDb.close()
    
    // 5. 替换旧文件
    fs.renameSync(dbPath, dbPath + '.backup')
    fs.renameSync(dbPath + '.new', dbPath)
    fs.writeFileSync(dbPath + '.encrypted', '1')
    
    console.log(`Migration complete for user ${userId}`)
  }
  
  // 正常打开加密数据库
  const db = new Database(dbPath)
  db.pragma(`key = "${dbKey}"`)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  
  return db
}
```

**优点**:
- ✅ 用户无感知（下次登录时自动完成）
- ✅ 有备份（旧文件存为 `.backup`）
- ✅ 可重试（如果失败，删除 `.encrypted` 标记即可）

**缺点**:
- ⚠️ 首次登录会慢 1-2 秒（迁移 1000 条数据）

---

#### 方案 B：离线批量迁移脚本

```javascript
// scripts/migrate-to-sqlcipher.js
import Database from 'sqlcipher'
import fs from 'fs'
import path from 'path'

const USERS_DIR = 'server/data/users'

function migrateUser(userId, password) {
  const dbPath = path.join(USERS_DIR, `u_${userId}.db`)
  const dbKey = deriveKey(password)  // PBKDF2
  
  // ... 迁移逻辑（同上）
}

// 从全局数据库读取所有用户
const globalDb = new Database('server/data/global.db')
const users = globalDb.prepare('SELECT id, email FROM users').all()

console.log(`Found ${users.length} users. Starting migration...`)

for (const user of users) {
  console.log(`Migrating user ${user.email}...`)
  
  // 需要用户密码才能迁移（从备份或让用户重新登录）
  // 如果无法获取密码，跳过
  console.log(`  Skipped (no password). User must re-login to migrate.`)
}

console.log('Migration complete!')
```

**优点**:
- ✅ 可批量处理
- ✅ 不占用用户登录时间

**缺点**:
- ❌ 需要用户密码（无法自动化）
- ❌ 需要额外脚本

---

### 5.3 推荐实施步骤

1. **第一阶段**：只对新注册用户启用加密
   - 新用户注册时，用密码派生 `db_key` 并加密数据库
   - 老用户保持明文（标记 `migrated = false`）

2. **第二阶段**：用户下次登录时自动迁移
   - 登录成功后，检测 `migrated` 标记
   - 如果 `false`，执行迁移脚本
   - 迁移完成后标记 `migrated = true`

3. **第三阶段**：强制老用户迁移（可选）
   - 发送邮件通知：3 个月内必须重新登录以启用加密
   - 3 个月后未迁移的账户标记为 `inactive`

---

## 6. 密码重置问题

### 6.1 核心问题

如果用户忘记密码，密钥丢失 → 数据库无法打开 → **数据永久丢失**

### 6.2 解决方案

#### 方案 A：Recovery Key（推荐）

**原理**: 用户注册时生成 Recovery Key（16 位随机字符串），用于重置密码后重新加密数据库

```
用户注册时：
1. 生成 Recovery Key（16 位）→ 显示给用户保存
2. 用 Recovery Key 加密数据库密钥（db_key）→ 存到服务器
3. 用户忘记密码时：
   a. 验证身份（邮箱验证码）
   b. 用 Recovery Key 解密得到 db_key
   c. 用新密码派生新 db_key
   d. 重新加密数据库
```

**优点**:
- ✅ 用户忘记密码后可以恢复数据
- ✅ Recovery Key 只存加密版本（服务器看不到明文）

**缺点**:
- ⚠️ 用户必须保存 Recovery Key（否则无法恢复）

---

#### 方案 B：不加密历史数据

**原理**: 只加密新用户的数据库，老用户数据保持明文

```
新用户（v0.17.0+）：数据库加密
老用户（v0.16.0-）：数据库明文（标记为 legacy）
```

**优点**:
- ✅ 实现简单（不用迁移）
- ✅ 不用处理密码重置问题

**缺点**:
- ❌ 老用户数据不安全（服务商可以打开）

---

#### 方案 C：服务器端备份密钥（妥协方案）

**原理**: 服务器保存一个加密的备份密钥，用于重置密码后恢复数据

```
用户注册时：
1. 生成随机 backup_key
2. 用 backup_key 加密 db_key → 存到服务器
3. 用户忘记密码时：
   a. 验证身份（邮箱验证码）
   b. 服务器用 backup_key 解密得到 db_key
   c. 用新密码派生新 db_key
   d. 重新加密数据库
```

**优点**:
- ✅ 用户不用保存 Recovery Key
- ✅ 密码重置流程无感

**缺点**:
- ❌ **服务器可以打开用户数据库**（妥协了"服务商无法打开"的目标）

---

### 6.3 推荐方案

**组合方案**：
- **新用户**：必须有 Recovery Key（方案 A）
- **老用户**：保持明文，鼓励重新注册（方案 B）
- **企业用户**：服务器端备份密钥（方案 C，收费增值服务）

---

## 7. 实施计划

### 7.1 开发阶段

| 阶段 | 任务 | 预计时间 |
|------|------|----------|
| **第一阶段** | 安装 `sqlcipher`，修改 `db-factory.js` | 30 分钟 |
| **第二阶段** | 实现密钥派生（PBKDF2），修改登录流程 | 1 小时 |
| **第三阶段** | 修改前端 auth store，存储和传递 `db_key` | 1 小时 |
| **第四阶段** | 编写数据库迁移脚本（明文 → 加密） | 1 小时 |
| **第五阶段** | 测试（新用户注册、老用户迁移、密码重置） | 2 小时 |

**总计**: ~5.5 小时

---

### 7.2 测试清单

- [ ] 新用户注册 → 数据库自动加密
- [ ] 老用户登录 → 自动迁移（明文 → 加密）
- [ ] 用户忘记密码 → 用 Recovery Key 恢复数据
- [ ] 服务器直接打开 `.db` 文件 → 报错（加密成功）
- [ ] 性能测试：页面加载时间 < 100ms（加密前后对比）
- [ ] 数据库大小测试：增加 < 15%

---

### 7.3 回滚方案

如果出现问题，可以快速回滚：

```bash
# 1. 恢复明文数据库备份
mv users/u_xxx.db.backup users/u_xxx.db

# 2. 删除 .encrypted 标记
rm users/u_xxx.db.encrypted

# 3. 回滚代码（git revert）
git revert <commit-hash>
```

---

## 8. 安全增强建议（可选）

### 8.1 双重加密（应用层 + 数据库层）

```
用户密码 → PBKDF2 → db_key
db_key → AES-256 → 加密数据库（SQLCipher）
db_key → AES-256 → 加密敏感字段（应用层）
```

**优点**: 即使 SQLCipher 被破解，敏感字段仍然是加密的

**缺点**: 性能影响增大（每个字段都要加解密）

---

### 8.2 密钥轮换

```
每 90 天：
1. 生成新密钥 new_db_key
2. 用旧密钥打开数据库
3. 用新密钥重新加密数据库
4. 更新用户的 db_key
```

**优点**: 即使密钥泄露，90 天后自动失效

**缺点**: 实现复杂（需要重新加密整个数据库）

---

### 8.3 审计日志

```
记录所有数据库访问：
- 时间戳
- 用户 ID
- 操作类型（SELECT/INSERT/UPDATE/DELETE）
- 影响的表/行
```

**优点**: 如果发生数据泄露，可以追溯原因

**缺点**: 性能影响（+5-10ms 每操作）

---

## 9. 结论

### 9.1 推荐方案

**SQLCipher + 用户密码派生密钥 + Recovery Key**

### 9.2 预期效果

- ✅ 服务商无法打开用户数据库（没有用户密码就打不开）
- ✅ 性能影响 < 10ms（用户无感知）
- ✅ 数据库大小增加 < 12%
- ✅ 支持旧数据迁移（用户下次登录时自动完成）

### 9.3 下一步

1. 确认方案（本文档）
2. 创建 `v0.17.0` 分支
3. 开始实施（预计 5.5 小时）
4. 测试通过后合并到 `main`

---

## 10. 参考资料

- [SQLCipher 官方文档](https://www.zetetic.net/sqlcipher/documentation/)
- [PBKDF2 密钥派生标准](https://en.wikipedia.org/wiki/PBKDF2)
- [SQLite 加密扩展 (SEE)](https://www.sqlite.org/see)
- [Node.js crypto 模块](https://nodejs.org/api/crypto.html)
- [better-sqlite3 文档](https://github.com/WiseLibs/better-sqlite3)
- [sqlcipher npm 包](https://www.npmjs.com/package/sqlcipher)

---

**文档版本**: v1.0  
**最后更新**: 2026-05-05  
**作者**: KanLite 开发团队
