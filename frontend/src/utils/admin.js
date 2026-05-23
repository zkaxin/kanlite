export const ADMIN_EMAILS = [
  '378917043@qq.com',
  'mydoto@gmail.com'
]

export function isAdminEmail(email) {
  return ADMIN_EMAILS.includes(String(email || '').trim().toLowerCase())
}
