/**
 * 用户库 SQLCipher -> 明文 SQLite 离线迁移
 *
 * 必须停服后执行：
 *   node server/migrate-user-db-to-plaintext.js --dry-run   # 只检查，不写文件
 *   node server/migrate-user-db-to-plaintext.js             # 正式迁移
 *
 * 处理逻辑：
 * 1. 先用 MASTER_KEY 解密 encrypted_user_db_key，失败再尝试 db_key_recovery / db_key_server
 * 2. 用 sqlcipher_export 导出为明文库，逐表校验行数
 * 3. 原加密库（含 WAL/SHM）移动到 users/backups/，不删除，便于回滚
 *
 * global.db 保持明文，本脚本不修改认证库任何数据。
 */
import fs from 'fs'
import path from 'path'
import net from 'net'
import crypto from 'crypto'
import dotenv from 'dotenv'
import Database from 'better-sqlite3-multiple-ciphers'
import { decryptDbKey, decryptManagedDbKey } from './helpers/db-key.js'

const SCRIPT_DIR = path.dirname(new URL(import.meta.url).pathname)
dotenv.config({ path: path.join(SCRIPT_DIR, '.env') })

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const force = args.includes('--force')
const PORT = Number(process.env.PORT || 3001)
const DATA_DIR = process.env.DATA_DIR || path.join(SCRIPT_DIR, 'data')
const USERS_DIR = path.join(DATA_DIR, 'users')
const GLOBAL_DB_PATH = path.join(DATA_DIR, 'global.db')
const BACKUP_DIR = path.join(USERS_DIR, 'backups')
const SQLITE_HEADER = Buffer.from('SQLite format 3\0')
const STAMP = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14)

function isPlaintext(dbPath) {
  if (!fs.existsSync(dbPath)) return false
  const fd = fs.openSync(dbPath, 'r')
  try {
    const head = Buffer.alloc(16)
    fs.readSync(fd, head, 0, 16, 0)
    return head.equals(SQLITE_HEADER)
  } finally {
    fs.closeSync(fd)
  }
}

function serverListening() {
  return new Promise(resolve => {
    const socket = new net.Socket()
    socket.setTimeout(600)
    socket.once('connect', () => { socket.destroy(); resolve(true) })
    socket.once('error', () => resolve(false))
    socket.once('timeout', () => { socket.destroy(); resolve(false) })
    socket.connect(PORT, '127.0.0.1')
  })
}

function getRecoveryProtectKey() {
  const secret = process.env.DB_RECOVERY_SECRET || process.env.JWT_SECRET
  if (!secret) return null
  return crypto.createHash('sha256').update(secret).digest('hex')
}

/** 按优先级收集可用于打开旧加密库的密钥 */
function candidateKeys(user) {
  const keys = []
  const push = (label, raw) => {
    if (!raw) return
    for (const part of String(raw).split(',')) {
      const key = part.trim()
      if (key) keys.push({ label, key })
    }
  }

  if (user.encrypted_user_db_key) {
    try {
      push('master_key', decryptManagedDbKey(user.encrypted_user_db_key))
    } catch (err) {
      console.warn(`  [warn] MASTER_KEY 解密失败 (${user.email}): ${err.message}`)
    }
  }

  const recoveryProtectKey = getRecoveryProtectKey()
  if (user.db_key_recovery && recoveryProtectKey) {
    try {
      push('recovery_key', decryptDbKey(user.db_key_recovery, recoveryProtectKey))
    } catch (err) {
      console.warn(`  [warn] db_key_recovery 解密失败 (${user.email}): ${err.message}`)
    }
  }

  push('server_key', user.db_key_server)
  return keys
}

function quote(value) {
  return String(value).replace(/"/g, '""')
}

function validateEncryptedDb(dbPath, key) {
  const db = new Database(dbPath)
  try {
    db.pragma(`cipher='sqlcipher'`)
    db.pragma(`key="${quote(key)}"`)
    const table = db.prepare("SELECT name FROM sqlite_master WHERE type='table' LIMIT 1").get()
    if (!table) throw new Error('密钥可打开但库中没有任何表')
    const check = db.pragma('integrity_check', { simple: true })
    if (check !== 'ok') throw new Error(`integrity_check: ${check}`)
  } finally {
    try { db.close() } catch {}
  }
}

function collectCounts(db) {
  const tables = db.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  ).all().map(row => row.name)
  const counts = {}
  for (const table of tables) {
    counts[table] = db.prepare(`SELECT COUNT(*) AS n FROM "${quote(table)}"`).get().n
  }
  return counts
}

/**
 * 逐表复制加密库 -> 明文库（当前依赖未编译 sqlcipher_export，故手工迁移）。
 * 表按依赖顺序创建，外键在复制期间关闭，索引在复制完成后重建。
 */
function exportToPlaintext(dbPath, key, newPath) {
  const src = new Database(dbPath)
  const dst = new Database(newPath)
  try {
    src.pragma(`cipher='sqlcipher'`)
    src.pragma(`key="${quote(key)}"`)
    // 切 journal mode 时 SQLite 会自动 checkpoint，避免遗漏 WAL 中的最新数据
    src.pragma('journal_mode = DELETE')
    const expected = collectCounts(src)

    dst.pragma('journal_mode = DELETE')
    dst.pragma('foreign_keys = OFF')

    const allTables = src.prepare(
      "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    ).all()
    const preferred = ['_meta', 'projects', 'sprints', 'tasks', 'comments']
    const ordered = [
      ...preferred.map(name => allTables.find(table => table.name === name)).filter(Boolean),
      ...allTables.filter(table => !preferred.includes(table.name))
    ]

    for (const table of ordered) {
      dst.exec(table.sql)
      const rows = src.prepare(`SELECT * FROM "${quote(table.name)}"`).all()
      if (!rows.length) continue
      const columns = Object.keys(rows[0])
      const placeholders = columns.map(() => '?').join(',')
      const insert = dst.prepare(
        `INSERT INTO "${quote(table.name)}" (${columns.map(col => `"${quote(col)}"`).join(',')}) VALUES (${placeholders})`
      )
      dst.transaction(allRows => {
        for (const row of allRows) insert.run(...columns.map(col => row[col]))
      })(rows)
    }

    const indexes = src.prepare(
      "SELECT sql FROM sqlite_master WHERE type='index' AND sql IS NOT NULL"
    ).all()
    for (const index of indexes) {
      try { dst.exec(index.sql) } catch (err) {
        console.warn(`  [warn] 跳过索引 ${index.sql}: ${err.message}`)
      }
    }

    dst.pragma('foreign_keys = ON')
    return expected
  } finally {
    try { dst.close() } catch {}
    try { src.close() } catch {}
  }
}

function verifyPlaintext(dbPath, expected) {
  const db = new Database(dbPath, { readonly: true })
  try {
    const check = db.pragma('integrity_check', { simple: true })
    if (check !== 'ok') throw new Error(`明文库 integrity_check: ${check}`)
    const actual = collectCounts(db)
    for (const [table, count] of Object.entries(expected)) {
      if (actual[table] !== count) {
        throw new Error(`表 ${table} 行数不一致: 源库 ${count}, 导出库 ${actual[table]}`)
      }
    }
  } finally {
    try { db.close() } catch {}
  }
}

function backupEncryptedDb(dbPath) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true })
  const backupPath = path.join(BACKUP_DIR, `${path.basename(dbPath)}.encrypted.${STAMP}`)
  fs.renameSync(dbPath, backupPath)
  for (const suffix of ['-wal', '-shm']) {
    const sidePath = `${dbPath}${suffix}`
    if (fs.existsSync(sidePath)) fs.renameSync(sidePath, `${backupPath}${suffix}`)
  }
  return backupPath
}

async function main() {
  if (!fs.existsSync(GLOBAL_DB_PATH)) throw new Error(`认证库不存在: ${GLOBAL_DB_PATH}`)
  if (!isPlaintext(GLOBAL_DB_PATH)) throw new Error('global.db 已加密；本脚本只处理用户库，请先确认认证库状态')

  if (!dryRun && !force && await serverListening()) {
    throw new Error(`检测到 ${PORT} 端口有服务在运行，请先停服后迁移（或显式使用 --force）`)
  }

  const globalDb = new Database(GLOBAL_DB_PATH, { readonly: true })
  let users
  try {
    users = globalDb.prepare(`
      SELECT id, email, encrypted_user_db_key, db_key_recovery, db_key_server
      FROM users
    `).all()
  } finally {
    globalDb.close()
  }
  const userMap = new Map(users.map(user => [user.id, user]))

  const dbFiles = fs.existsSync(USERS_DIR)
    ? fs.readdirSync(USERS_DIR).filter(name => /^u_.+\.db$/.test(name)).sort()
    : []

  const result = { total: dbFiles.length, migrated: 0, skipped: 0, failed: [] }

  console.log(`[迁移] 模式: ${dryRun ? 'dry-run（不写文件）' : '正式迁移'}`)
  console.log(`[迁移] 数据目录: ${DATA_DIR}`)
  console.log(`[迁移] 待检查用户库: ${dbFiles.length} 个\n`)

  for (const filename of dbFiles) {
    const dbPath = path.join(USERS_DIR, filename)
    const userId = filename.replace(/^u_/, '').replace(/\.db$/, '')
    const user = userMap.get(userId)

    if (isPlaintext(dbPath)) {
      console.log(`[跳过] ${filename} 已是明文库`)
      result.skipped += 1
      continue
    }

    if (!user) {
      console.error(`[失败] ${filename} 在 global.db 中找不到对应用户`)
      result.failed.push({ filename, reason: '用户不存在' })
      continue
    }

    const keys = candidateKeys(user)
    if (!keys.length) {
      console.error(`[失败] ${filename} 找不到可用密钥（${user.email}），需人工处理`)
      result.failed.push({ filename, email: user.email, reason: '无可用密钥' })
      continue
    }

    let workingKey = null
    let workingLabel = null
    for (const { label, key } of keys) {
      try {
        validateEncryptedDb(dbPath, key)
        workingKey = key
        workingLabel = label
        break
      } catch (err) {
        console.warn(`  [warn] ${filename} 密钥 ${label} 无效: ${err.message}`)
      }
    }

    if (!workingKey) {
      console.error(`[失败] ${filename} 所有候选密钥均无法打开`)
      result.failed.push({ filename, email: user.email, reason: '所有密钥无效' })
      continue
    }

    if (dryRun) {
      console.log(`[可迁移] ${filename} — 密钥来源 ${workingLabel}（${user.email}）`)
      result.skipped += 1
      continue
    }

    const newPath = `${dbPath}.plaintext.${STAMP}`
    try {
      if (fs.existsSync(newPath)) fs.rmSync(newPath, { force: true })
      const expected = exportToPlaintext(dbPath, workingKey, newPath)
      verifyPlaintext(newPath, expected)

      const plainDb = new Database(newPath)
      try {
        plainDb.prepare("INSERT OR REPLACE INTO _meta (key, value) VALUES ('encryption_mode', 'plaintext')").run()
        plainDb.prepare("INSERT OR REPLACE INTO _meta (key, value) VALUES ('plaintext_migrated_at', ?)").run(new Date().toISOString())
      } finally {
        plainDb.close()
      }

      const backupPath = backupEncryptedDb(dbPath)
      fs.renameSync(newPath, dbPath)

      console.log(`[完成] ${filename} — 密钥来源 ${workingLabel}，${Object.keys(expected).length} 张表，备份: ${path.basename(backupPath)}`)
      result.migrated += 1
    } catch (err) {
      try { fs.rmSync(newPath, { force: true }) } catch {}
      console.error(`[失败] ${filename} 迁移异常: ${err.message}`)
      result.failed.push({ filename, email: user.email, reason: err.message })
    }
  }

  console.log('\n[汇总]', JSON.stringify(result, null, 2))
  if (result.failed.length) process.exitCode = 1
}

main().catch(err => {
  console.error('[迁移] 中止:', err.message)
  process.exitCode = 1
})
