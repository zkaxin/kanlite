/**
 * 数据库密钥工具函数
 *
 * 提供 PBKDF2 密钥派生（服务端版本，与前端对称）
 * 以及 AES-256-GCM 加密/解密（用于 Recovery Key 保护 db_key）
 */
import crypto from 'crypto'

const PBKDF2_ITERATIONS = 10000
const PBKDF2_KEYLEN = 32  // 256 位
const PBKDF2_DIGEST = 'sha256'

/**
 * 从密码 + salt 派生 db_key（PBKDF2，与前端 SubtleCrypto 逻辑对称）
 * @param {string} password - 用户明文密码
 * @param {string} salt     - 存储在 users.db_key_salt 的 hex 字符串（16 字节）
 * @returns {string}        - 64 字符 hex 字符串（32 字节 = 256 位密钥）
 */
export function deriveKey(password, salt) {
  const saltBuf = Buffer.from(salt, 'hex')
  const key = crypto.pbkdf2Sync(password, saltBuf, PBKDF2_ITERATIONS, PBKDF2_KEYLEN, PBKDF2_DIGEST)
  return key.toString('hex')
}

/**
 * 生成随机 salt（用于新用户注册时）
 * @returns {string} 32 字符 hex（16 字节）
 */
export function generateSalt() {
  return crypto.randomBytes(16).toString('hex')
}

/**
 * 生成随机 db_key（用于 Google OAuth 用户）
 * @returns {string} 64 字符 hex（32 字节）
 */
export function generateDbKey() {
  return crypto.randomBytes(32).toString('hex')
}

/**
 * 用 AES-256-GCM 加密 db_key（用于存储 Recovery Key 保护的副本）
 * @param {string} dbKey      - 要加密的 db_key（hex 字符串）
 * @param {string} protectKey - 保护密钥（hex 字符串，Recovery Key 派生）
 * @returns {string}          - JSON 序列化的密文 { iv, authTag, ciphertext }（base64）
 */
export function encryptDbKey(dbKey, protectKey) {
  const key = Buffer.from(protectKey, 'hex').slice(0, 32)
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(dbKey, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return JSON.stringify({
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: ciphertext.toString('base64')
  })
}

/**
 * AES-256-GCM 解密 db_key
 * @param {string} encrypted  - encryptDbKey 输出的 JSON 字符串
 * @param {string} protectKey - 保护密钥（hex 字符串）
 * @returns {string}          - 解密后的 db_key（hex 字符串）
 */
export function decryptDbKey(encrypted, protectKey) {
  const { iv, authTag, ciphertext } = JSON.parse(encrypted)
  const key = Buffer.from(protectKey, 'hex').slice(0, 32)
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'))
  decipher.setAuthTag(Buffer.from(authTag, 'base64'))
  const plain = Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64')), decipher.final()])
  return plain.toString('utf8')
}

/**
 * 服务端托管用户库密钥的保护密钥。
 * 生产环境建议单独配置 MASTER_KEY/DB_MASTER_KEY；本地开发允许回退到 JWT_SECRET。
 */
export function getManagedDbKeyProtectKey() {
  const material = process.env.MASTER_KEY || process.env.DB_MASTER_KEY || process.env.JWT_SECRET
  if (!material) {
    throw new Error('缺少 MASTER_KEY/DB_MASTER_KEY，无法保护用户数据库密钥')
  }
  return crypto.createHash('sha256').update(`kanlite-managed-db-key:${material}`).digest('hex')
}

export function encryptManagedDbKey(dbKey) {
  return encryptDbKey(dbKey, getManagedDbKeyProtectKey())
}

export function decryptManagedDbKey(encrypted) {
  return decryptDbKey(encrypted, getManagedDbKeyProtectKey())
}
