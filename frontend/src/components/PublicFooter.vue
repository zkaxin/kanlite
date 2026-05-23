<template>
  <footer class="public-footer">
    <div class="footer-inner">
      <div class="footer-brand">
        <img src="/kanlite-logo.png" alt="KanLite" class="footer-logo-img">
        <span>轻看板</span>
      </div>
      <div class="footer-links">
        <p>© 2026 KanLite · v1.0.0</p>
        <a href="https://wj.qq.com/s2/25197445/10e4/" target="_blank" rel="noopener noreferrer">优化与反馈</a>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.public-footer {
  padding: 28px 0;
  border-top: 1px solid var(--border-color);
  background: #fff;
}

.footer-inner {
  width: min(1120px, calc(100% - 48px));
  margin: 0 auto;
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: var(--text-muted);
  font-size: 13px;
}

.footer-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--text-primary);
  font-weight: 750;
}

.footer-logo-img {
  height: 32px;
  width: auto;
}

.footer-links {
  display: flex;
  align-items: center;
  gap: 14px;
}

.footer-links p {
  margin: 0;
}

.footer-links a {
  color: var(--text-muted);
  font-weight: 650;
  text-decoration: none;
  transition: color 0.15s ease;
}

.footer-links a:hover {
  color: var(--accent);
}

@media (max-width: 960px) {
  .footer-inner {
    flex-direction: column;
    gap: 10px;
  }

  .footer-links {
    flex-wrap: wrap;
    justify-content: center;
  }
}
</style>
