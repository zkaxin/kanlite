const VISITOR_ID_KEY = 'kanlite_visitor_id'

function createVisitorId() {
  if (crypto?.randomUUID) {
    return crypto.randomUUID().replace(/-/g, '')
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`
}

function getVisitorId() {
  try {
    let visitorId = localStorage.getItem(VISITOR_ID_KEY)
    if (!visitorId) {
      visitorId = createVisitorId()
      localStorage.setItem(VISITOR_ID_KEY, visitorId)
    }
    return visitorId
  } catch {
    return createVisitorId()
  }
}

export function trackPageView(path) {
  const token = (() => {
    try { return sessionStorage.getItem('kanlite_token') } catch { return null }
  })()
  const payload = {
    visitor_id: getVisitorId(),
    path,
    referrer: document.referrer || ''
  }

  try {
    fetch('/api/analytics/pageview', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify(payload),
      keepalive: true,
      credentials: 'include'
    }).catch(() => {})
  } catch {}
}
