# 用户库取消加密迁移说明（2026-11-30）

## 一、变更范围

| 数据库 | 变更前 | 变更后 |
| --- | --- | --- |
| `users/u_{userId}.db` | SQLCipher 加密，密钥由 `MASTER_KEY` 加密后存于 `global.db` | 明文 SQLite，不再使用任何密钥 |
| `global.db`（认证库 / 索引库） | 明文 | 明文，不变 |

代码侧同步移除：

- `db-factory.js`：`cipher` / `key` pragma、密钥托管与 rekey、明文转加密自动迁移；用户库按路径缓存。
- `middleware/auth.js`：refresh 时对 `encrypted_user_db_key` 的校验与 `DB_KEY_MIGRATION_REQUIRED` 拦截。
- `index.js`：注册、邮箱登录、Google OAuth、找回密码中的密钥生成与 rekey 流程。
- 依赖 `better-sqlite3-multiple-ciphers` 保留（不设置 cipher pragma 即为明文），避免 native 重建。
- `global.db.users` 中的 `db_key_salt` / `db_key_recovery` / `encrypted_user_db_key` 等历史字段保留，用于迁移回滚，不参与运行逻辑。

## 二、迁移脚本

`server/migrate-user-db-to-plaintext.js`，必须停服后执行：

```bash
cd /www/wwwroot/kanlite/server   # 生产目录；本地为项目 server/
pm2 stop kanlite-server          # 生产环境；本地直接停掉 node 进程

node migrate-user-db-to-plaintext.js --dry-run   # 只检查密钥可用性，不写文件
node migrate-user-db-to-plaintext.js             # 正式迁移
```

脚本行为：

1. 校验 `global.db` 是明文；若不是则中止。
2. 只包含 `u_*.db` 文件，已是明文库的自动跳过，可重复执行。
3. 按 `encrypted_user_db_key` → `db_key_recovery` → `db_key_server` 顺序尝试密钥，逐个验证能否打开并读取表。
4. 逐表复制数据并重建索引（`sqlcipher_export` 在当前依赖版本不可用），逐表校验行数。
5. 原加密库连同 `-wal` / `-shm` 移入 `users/backups/u_xxx.db.encrypted.<时间戳>/`，**不删除**。
6. 新明文库写入 `_meta.encryption_mode = 'plaintext'` 与迁移时间标记。

密钥来源失败的用户会在汇总中列出，不会中断其他用户迁移。若某用户没有任何可用密钥，只能人工处理（早期未做 v1.2.0 迁移的邮箱账号）。

## 三、回滚

```bash
pm2 stop kanlite-server
cd /www/wwwroot/kanlite/server/data/users
# 对每个需要回滚的用户：
mv u_xxx.db u_xxx.db.plaintext.failed
cp backups/u_xxx.db.encrypted.<时间戳> u_xxx.db
cp backups/u_xxx.db.encrypted.<时间戳>-wal u_xxx.db-wal
cp backups/u_xxx.db.encrypted.<时间戳>-shm u_xxx.db-shm
# 同时把 server 代码切回迁移前版本
pm2 start kanlite-server
```

## 四、验证清单

- 所有 `u_*.db` 文件头前 16 字节为 `SQLite format 3`。
- 迁移汇总中 `failed` 为空；`migrated + skipped == 用户库总数`。
- 抽查用户库的项目 / Sprint / 任务 / 评论行数与迁移前一致。
- 注册、密码登录、refresh token、看板 bootstrap 接口均返回成功。
- `global.db` 文件头仍为 `SQLite format 3`，账号数与迁移前一致。

## 五、本地验证结果（2026-11-30）

- 4 个用户库全部迁移成功（2 个用 `master_key`，2 个用 `recovery_key`）；`failed = 0`。
- 迁移后行数抽查：`Q8SpxK` 5 项目 / 6 Sprint / 66 任务 / 21 评论，与迁移前一致。
- 端到端验证：验证码注册、密码登录、refresh token、`/api/kanban/bootstrap`、`/api/user` 均成功；测试账号已清理，账号数恢复为 4。
- 数据备份：`/tmp/kanlite-data-backup-20261130-095213`（本地临时目录）；每个库另有 `server/data/users/backups/` 下的加密副本。
