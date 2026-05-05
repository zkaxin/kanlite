<template>
  <div class="landing-page v3">
    <!-- 导航栏由父组件 LandingPage 统一渲染 -->

    <!-- Hero 区域 -->
    <section class="hero">
      <div class="hero-inner">
        <div class="hero-badge">
          <i class="bi bi-shield-lock-fill"></i>
          安全 · 隔离 · 高效
        </div>
        <h1 class="hero-title">
          一人一库<br />
          <span class="gradient-text">物理级数据隔离</span>
        </h1>
        <p class="hero-desc">
          KanLite 是一款轻量级看板工具，支持用户注册登录、Sprint 迭代管理、
          项目级自定义列与任务协作。一人一库架构确保每个用户的数据完全物理隔离，安全可靠。
        </p>
        <div class="hero-actions">
          <button class="btn-primary" @click="$emit('go-kanban')">
            <i class="bi bi-rocket-takeoff"></i>
            立即开始
          </button>
          <button class="btn-outline" @click="scrollToFeatures">
            <i class="bi bi-grid-3x3-gap"></i>
            了解更多
          </button>
        </div>

        <!-- 架构预览 -->
        <div class="hero-preview">
          <div class="arch-visual">
            <div class="arch-node global-node">
              <div class="node-icon"><i class="bi bi-globe2"></i></div>
              <div class="node-label">global.db</div>
              <div class="node-sub">认证 · 用户</div>
            </div>
            <div class="arch-connector">
              <div class="connector-line"></div>
              <div class="connector-line"></div>
              <div class="connector-line"></div>
            </div>
            <div class="arch-nodes-group">
              <div class="arch-node user-node">
                <div class="node-icon"><i class="bi bi-person-circle"></i></div>
                <div class="node-label">u_Alice.db</div>
                <div class="node-sub">项目 · 任务</div>
              </div>
              <div class="arch-node user-node">
                <div class="node-icon"><i class="bi bi-person-circle"></i></div>
                <div class="node-label">u_Bob.db</div>
                <div class="node-sub">项目 · 任务</div>
              </div>
              <div class="arch-node user-node">
                <div class="node-icon"><i class="bi bi-person-circle"></i></div>
                <div class="node-label">u_Carol.db</div>
                <div class="node-sub">项目 · 任务</div>
              </div>
            </div>
          </div>
          <div class="arch-legend">
            <span class="legend-item"><span class="legend-dot" style="background: #6239F6;"></span> 认证数据库</span>
            <span class="legend-item"><span class="legend-dot" style="background: #10B981;"></span> 用户业务数据库（物理隔离）</span>
          </div>
        </div>
      </div>

      <!-- 装饰背景 -->
      <div class="hero-bg-orb hero-bg-orb-1"></div>
      <div class="hero-bg-orb hero-bg-orb-2"></div>
      <div class="hero-bg-orb hero-bg-orb-3"></div>
    </section>

    <!-- 功能特性 -->
    <section id="features" class="features-section">
      <div class="section-inner">
        <div class="section-header">
          <h2 class="section-title">核心功能</h2>
          <p class="section-desc">从用户认证到数据隔离，全链路安全可靠</p>
        </div>

        <div class="features-grid">
          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(16, 185, 129, 0.1); color: #10B981;">
              <i class="bi bi-database"></i>
            </div>
            <h3 class="feature-name">一人一库隔离</h3>
            <p class="feature-desc">每个用户拥有独立的 SQLite 数据库文件。物理级数据隔离，你的项目、任务、Sprint 完全属于你。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(98, 57, 246, 0.1); color: #6239F6;">
              <i class="bi bi-person-plus"></i>
            </div>
            <h3 class="feature-name">用户注册登录</h3>
            <p class="feature-desc">邮箱 + 密码注册，6 位数字验证码邮箱验证。JWT 双 Token 鉴权，Access Token 15 分钟 + Refresh Token 7 天。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(234, 67, 53, 0.1); color: #EA4335;">
              <i class="bi bi-google"></i>
            </div>
            <h3 class="feature-name">Google OAuth</h3>
            <p class="feature-desc">支持 Google 账号一键登录，无需密码和验证码。邮箱自动合并，头像自动同步。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(236, 72, 153, 0.1); color: #EC4899;">
              <i class="bi bi-flag"></i>
            </div>
            <h3 class="feature-name">Sprint 迭代管理</h3>
            <p class="feature-desc">按项目创建 Sprint，设置截止日期与目标。支持年份筛选、一键复制未完成任务到下一个迭代。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(139, 92, 246, 0.1); color: #8B5CF6;">
              <i class="bi bi-columns-gap"></i>
            </div>
            <h3 class="feature-name">项目级自定义列</h3>
            <p class="feature-desc">每个项目独立管理看板列。自由添加、重命名、删除、拖拽排序，互不影响。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(41, 122, 242, 0.1); color: #297AF2;">
              <i class="bi bi-folder2-open"></i>
            </div>
            <h3 class="feature-name">多项目管理</h3>
            <p class="feature-desc">创建多个独立项目，侧边栏快速切换。每个项目拥有独立的看板列、任务和 Sprint 周期。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(16, 185, 129, 0.1); color: #10B981;">
              <i class="bi bi-bar-chart-line"></i>
            </div>
            <h3 class="feature-name">任务进度追踪</h3>
            <p class="feature-desc">0-100% 可拖动进度条，卡片上直观显示完成比例。支持计划完成时间，过期自动标红警告。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(245, 158, 11, 0.1); color: #F59E0B;">
              <i class="bi bi-chat-dots"></i>
            </div>
            <h3 class="feature-name">评论协作</h3>
            <p class="feature-desc">任务级评论系统，支持发布、编辑和删除。行内添加任务，回车即创建，快速记录灵感。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(6, 182, 212, 0.1); color: #06B6D4;">
              <i class="bi bi-person-gear"></i>
            </div>
            <h3 class="feature-name">个人设置</h3>
            <p class="feature-desc">18 种风格的 DiceBear 随机头像选择器，昵称行内编辑，邮箱验证码修改密码。</p>
          </div>
        </div>
      </div>
    </section>

    <!-- 安全架构 -->
    <section class="arch-section">
      <div class="section-inner">
        <div class="section-header">
          <h2 class="section-title">安全架构</h2>
          <p class="section-desc">从认证到存储，全链路安全设计</p>
        </div>
        <div class="arch-grid">
          <div class="arch-card">
            <div class="arch-icon"><i class="bi bi-key"></i></div>
            <h4>JWT 双 Token 鉴权</h4>
            <p>Access Token 15 分钟短期有效，Refresh Token 7 天 HttpOnly Cookie 存储，无感自动续期。</p>
          </div>
          <div class="arch-card">
            <div class="arch-icon"><i class="bi bi-lock"></i></div>
            <h4>bcryptjs 密码加密</h4>
            <p>用户密码使用 bcrypt 哈希存储，彩虹表不可逆。验证码 5 分钟过期，邮箱冷却防刷。</p>
          </div>
          <div class="arch-card">
            <div class="arch-icon"><i class="bi bi-diagram-3"></i></div>
            <h4>物理级数据隔离</h4>
            <p>每个用户独立 SQLite 数据库文件（users/u_{id}.db），global.db 仅存储认证信息，业务数据零交叉。</p>
          </div>
          <div class="arch-card">
            <div class="arch-icon"><i class="bi bi-floppy2"></i></div>
            <h4>即时保存</h4>
            <p>所有操作即时写入 SQLite（WAL 模式），外键级联删除保证数据一致性，LRU 缓存管理连接。</p>
          </div>
        </div>
      </div>
    </section>

    <!-- 技术栈 -->
    <section class="tech-section">
      <div class="section-inner">
        <div class="section-header">
          <h2 class="section-title">技术栈</h2>
          <p class="section-desc">现代化技术架构，简洁可靠</p>
        </div>
        <div class="tech-grid">
          <div class="tech-item">
            <div class="tech-logo">🟢</div>
            <div class="tech-info">
              <h4>Vue 3</h4>
              <p>响应式前端框架</p>
            </div>
          </div>
          <div class="tech-item">
            <div class="tech-logo">⚡</div>
            <div class="tech-info">
              <h4>Vite</h4>
              <p>极速构建工具</p>
            </div>
          </div>
          <div class="tech-item">
            <div class="tech-logo">🟟</div>
            <div class="tech-info">
              <h4>Node.js + Express</h4>
              <p>轻量后端服务</p>
            </div>
          </div>
          <div class="tech-item">
            <div class="tech-logo">🔄</div>
            <div class="tech-info">
              <h4>SortableJS</h4>
              <p>拖拽排序引擎</p>
            </div>
          </div>
          <div class="tech-item">
            <div class="tech-logo">📦</div>
            <div class="tech-info">
              <h4>SQLite</h4>
              <p>关系数据库 (better-sqlite3)</p>
            </div>
          </div>
          <div class="tech-item">
            <div class="tech-logo">🔐</div>
            <div class="tech-info">
              <h4>JWT + bcryptjs</h4>
              <p>认证与加密</p>
            </div>
          </div>
          <div class="tech-item">
            <div class="tech-logo">📧</div>
            <div class="tech-info">
              <h4>Resend</h4>
              <p>邮件发送服务</p>
            </div>
          </div>
          <div class="tech-item">
            <div class="tech-logo">📅</div>
            <div class="tech-info">
              <h4>vanilla-calendar-pro</h4>
              <p>日期选择器</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- CTA -->
    <section class="cta-section">
      <div class="section-inner">
        <div class="cta-box">
          <h2 class="cta-title">注册即用，数据完全属于你</h2>
          <p class="cta-desc">从看板到迭代，从认证到隔离，KanLite 让项目管理回归简单与安全</p>
          <button class="btn-primary btn-large" @click="$emit('go-kanban')">
            <i class="bi bi-box-arrow-in-right"></i>
            进入看板
          </button>
        </div>
      </div>
    </section>

    <!-- 页脚 -->
    <footer class="landing-footer">
      <div class="footer-inner">
        <div class="footer-brand">
          <img src="/kanlite-logo.png" alt="KanLite" class="footer-logo-img">
          <span>轻看板</span>
        </div>
        <p class="footer-copy">Built with Vue 3 & Node.js &middot; v0.16.0</p>
      </div>
    </footer>
  </div>
</template>

<script setup>
defineEmits(['go-kanban'])

const scrollToFeatures = () => {
  document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })
}
</script>

<style scoped>
/* ==================== 导航栏 ==================== */
.landing-nav {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 100;
  background: rgba(255, 255, 255, 0.82);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-bottom: 1px solid var(--border-color);
}

.nav-inner {
  max-width: 1120px;
  margin: 0 auto;
  padding: 0 32px;
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.nav-logo {
  display: flex;
  align-items: center;
  gap: 10px;
}

.nav-logo .logo-icon,
.nav-logo-img {
  height: 36px;
  width: auto;
  object-fit: contain;
  border-radius: 6px;
}

.nav-logo .logo-text {
  font-size: 17px;
  font-weight: 700;
  color: var(--text-primary);
  letter-spacing: -0.3px;
}

.nav-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 20px;
  background: var(--accent-gradient);
  color: #fff;
  border: none;
  border-radius: var(--radius-pill);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: var(--transition);
  box-shadow: var(--shadow-accent);
}

.nav-btn:hover {
  background: var(--accent-gradient-hover);
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(98, 57, 246, 0.35);
}

/* ==================== Hero ==================== */
.hero {
  padding: 140px 32px 80px;
  position: relative;
  overflow: hidden;
  text-align: center;
}

.hero-inner {
  max-width: 1120px;
  margin: 0 auto;
  position: relative;
  z-index: 1;
}

.hero-bg-orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0.35;
  pointer-events: none;
}

.hero-bg-orb-1 {
  width: 500px;
  height: 500px;
  background: radial-gradient(circle, rgba(98, 57, 246, 0.4), transparent 70%);
  top: -100px;
  left: -150px;
}

.hero-bg-orb-2 {
  width: 400px;
  height: 400px;
  background: radial-gradient(circle, rgba(41, 122, 242, 0.3), transparent 70%);
  top: 50px;
  right: -100px;
}

.hero-bg-orb-3 {
  width: 300px;
  height: 300px;
  background: radial-gradient(circle, rgba(236, 72, 153, 0.2), transparent 70%);
  bottom: -50px;
  left: 50%;
  transform: translateX(-50%);
}

.hero-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 16px;
  background: var(--accent-soft);
  border: 1px solid rgba(98, 57, 246, 0.12);
  border-radius: var(--radius-pill);
  font-size: 13px;
  font-weight: 500;
  color: var(--accent);
  margin-bottom: 24px;
}

.hero-title {
  font-size: 48px;
  font-weight: 800;
  line-height: 1.2;
  color: var(--text-primary);
  margin: 0 0 20px;
  letter-spacing: -1px;
}

.gradient-text {
  background: var(--accent-gradient);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.hero-desc {
  font-size: 17px;
  line-height: 1.7;
  color: var(--text-secondary);
  max-width: 600px;
  margin: 0 auto 32px;
}

.hero-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  margin-bottom: 48px;
}

.btn-primary {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 12px 28px;
  background: var(--accent-gradient);
  color: #fff;
  border: none;
  border-radius: var(--radius-pill);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: var(--transition);
  box-shadow: var(--shadow-accent);
}

.btn-primary:hover {
  background: var(--accent-gradient-hover);
  transform: translateY(-2px);
  box-shadow: 0 8px 28px rgba(98, 57, 246, 0.38);
}

.btn-large {
  padding: 15px 36px;
  font-size: 16px;
}

.btn-outline {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 12px 28px;
  background: #fff;
  color: var(--accent);
  border: 1.5px solid rgba(98, 57, 246, 0.2);
  border-radius: var(--radius-pill);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: var(--transition);
}

.btn-outline:hover {
  background: var(--accent-soft);
  border-color: rgba(98, 57, 246, 0.35);
  transform: translateY(-2px);
}

/* ==================== 架构预览 ==================== */
.hero-preview {
  max-width: 680px;
  margin: 0 auto;
  animation: previewFadeUp 0.8s ease-out;
}

@keyframes previewFadeUp {
  from { opacity: 0; transform: translateY(30px); }
  to { opacity: 1; transform: translateY(0); }
}

.arch-visual {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  padding: 32px 28px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
}

.global-node {
  background: linear-gradient(135deg, rgba(98, 57, 246, 0.08), rgba(41, 122, 242, 0.08));
  border: 1.5px solid rgba(98, 57, 246, 0.2);
}

.user-node {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.06), rgba(16, 185, 129, 0.03));
  border: 1.5px solid rgba(16, 185, 129, 0.2);
}

.arch-node {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 16px 24px;
  border-radius: var(--radius-lg);
  min-width: 140px;
}

.arch-node .node-icon {
  font-size: 28px;
  margin-bottom: 2px;
}

.global-node .node-icon {
  color: #6239F6;
}

.user-node .node-icon {
  color: #10B981;
}

.arch-node .node-label {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
  font-family: 'SF Mono', 'Fira Code', monospace;
}

.arch-node .node-sub {
  font-size: 11px;
  color: var(--text-muted);
}

.arch-connector {
  display: flex;
  justify-content: center;
  gap: 60px;
}

.connector-line {
  width: 2px;
  height: 24px;
  background: linear-gradient(to bottom, rgba(98, 57, 246, 0.3), rgba(16, 185, 129, 0.3));
  border-radius: 1px;
}

.arch-nodes-group {
  display: flex;
  gap: 16px;
  justify-content: center;
  flex-wrap: wrap;
}

.arch-legend {
  display: flex;
  justify-content: center;
  gap: 24px;
  padding-top: 4px;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
}

.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

/* ==================== 功能特性 ==================== */
.features-section {
  padding: 80px 32px;
  background: var(--bg-main);
}

.section-inner {
  max-width: 1120px;
  margin: 0 auto;
}

.section-header {
  text-align: center;
  margin-bottom: 52px;
}

.section-title {
  font-size: 32px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0 0 12px;
  letter-spacing: -0.5px;
}

.section-desc {
  font-size: 16px;
  color: var(--text-muted);
  margin: 0;
}

.features-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
}

.feature-card {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  padding: 28px 24px;
  transition: var(--transition);
}

.feature-card:hover {
  border-color: rgba(98, 57, 246, 0.18);
  box-shadow: 0 8px 28px rgba(30, 30, 80, 0.07);
  transform: translateY(-3px);
}

.feature-icon-wrap {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-md);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  margin-bottom: 18px;
}

.feature-name {
  font-size: 16px;
  font-weight: 650;
  color: var(--text-primary);
  margin: 0 0 8px;
}

.feature-desc {
  font-size: 13.5px;
  color: var(--text-secondary);
  line-height: 1.65;
  margin: 0;
}

/* ==================== 安全架构 ==================== */
.arch-section {
  padding: 80px 32px;
  background: #fff;
}

.arch-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
}

.arch-card {
  background: var(--bg-main);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  padding: 24px 20px;
  text-align: center;
  transition: var(--transition);
}

.arch-card:hover {
  border-color: rgba(98, 57, 246, 0.15);
  transform: translateY(-2px);
}

.arch-icon {
  font-size: 24px;
  color: var(--accent);
  margin-bottom: 14px;
}

.arch-card h4 {
  font-size: 14.5px;
  font-weight: 650;
  color: var(--text-primary);
  margin: 0 0 6px;
}

.arch-card p {
  font-size: 12.5px;
  color: var(--text-secondary);
  line-height: 1.6;
  margin: 0;
}

/* ==================== 技术栈 ==================== */
.tech-section {
  padding: 80px 32px;
  background: var(--bg-main);
}

.tech-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 12px;
}

.tech-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 18px 12px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  transition: var(--transition);
}

.tech-item:hover {
  border-color: rgba(98, 57, 246, 0.15);
  transform: translateY(-2px);
}

.tech-logo {
  font-size: 28px;
  flex-shrink: 0;
}

.tech-info {
  text-align: center;
}

.tech-info h4 {
  font-size: 13px;
  font-weight: 650;
  color: var(--text-primary);
  margin: 0 0 2px;
}

.tech-info p {
  font-size: 11px;
  color: var(--text-muted);
  margin: 0;
}

/* ==================== CTA ==================== */
.cta-section {
  padding: 80px 32px;
  background: #fff;
}

.cta-box {
  text-align: center;
  background: var(--bg-main);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-xl);
  padding: 56px 40px;
  position: relative;
  overflow: hidden;
}

.cta-box::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  background: var(--accent-gradient);
}

.cta-title {
  font-size: 28px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0 0 10px;
}

.cta-desc {
  font-size: 15px;
  color: var(--text-muted);
  margin: 0 0 28px;
}

/* ==================== 页脚 ==================== */
.landing-footer {
  padding: 32px;
  border-top: 1px solid var(--border-color);
  background: var(--bg-main);
}

.footer-inner {
  max-width: 1120px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.footer-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.footer-logo-img {
  height: 28px;
  width: auto;
  object-fit: contain;
  border-radius: 4px;
}

.footer-copy {
  font-size: 13px;
  color: var(--text-muted);
  margin: 0;
}

/* ==================== 响应式 ==================== */
@media (max-width: 768px) {
  .hero-title {
    font-size: 32px;
  }
  .hero-desc {
    font-size: 15px;
  }
  .hero-actions {
    flex-direction: column;
    gap: 10px;
  }
  .arch-nodes-group {
    flex-direction: column;
    align-items: center;
  }
  .arch-connector {
    gap: 0;
    flex-direction: column;
    align-items: center;
  }
  .connector-line {
    width: 2px;
    height: 20px;
  }
  .arch-legend {
    flex-direction: column;
    align-items: center;
    gap: 8px;
  }
  .features-grid {
    grid-template-columns: 1fr;
  }
  .arch-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .tech-grid {
    grid-template-columns: repeat(4, 1fr);
  }
}

@media (max-width: 480px) {
  .tech-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
