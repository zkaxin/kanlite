<template>
  <div class="landing-page">
    <!-- 导航栏 -->
    <nav class="landing-nav">
      <div class="nav-inner">
        <div class="nav-logo">
          <img src="/kanlite-logo.png" alt="KanLite" class="nav-logo-img">
          <span class="logo-text">轻看板</span>
        </div>
        <button class="nav-btn" @click="goKanban">
          进入看板
          <i class="bi bi-arrow-right"></i>
        </button>
      </div>
    </nav>

    <!-- Hero 区域 -->
    <section class="hero">
      <div class="hero-inner">
        <div class="hero-badge">
          <i class="bi bi-lightning-charge-fill"></i>
          轻量高效的项目管理工具
        </div>
        <h1 class="hero-title">
          用最简单的方式<br />
          <span class="gradient-text">管理你的项目</span>
        </h1>
        <p class="hero-desc">
          KanLite 是一款轻量级的看板工具，支持多项目管理、拖拽排序、自定义列，
          帮助你直观地追踪任务进度，提升团队协作效率。
        </p>
        <div class="hero-actions">
          <button class="btn-primary" @click="goKanban">
            <i class="bi bi-rocket-takeoff"></i>
            立即开始
          </button>
          <button class="btn-outline" @click="scrollToFeatures">
            <i class="bi bi-grid-3x3-gap"></i>
            了解更多
          </button>
        </div>

        <!-- 模拟看板预览 -->
        <div class="hero-preview">
          <div class="preview-card col-todo">
            <div class="preview-col-header">
              <span class="preview-dot" style="background: #6239F6"></span>
              <span class="preview-col-label">待办</span>
              <span class="preview-count">3</span>
            </div>
            <div class="preview-card-item" style="border-left-color: #EF4444">
              <span class="preview-priority high">高</span>
              <span class="preview-task-title">完成首页设计稿</span>
            </div>
            <div class="preview-card-item" style="border-left-color: #F59E0B">
              <span class="preview-priority medium">中</span>
              <span class="preview-task-title">编写接口文档</span>
            </div>
            <div class="preview-card-item" style="border-left-color: #9D9EA9">
              <span class="preview-priority low">低</span>
              <span class="preview-task-title">更新依赖版本</span>
            </div>
          </div>
          <div class="preview-card col-doing">
            <div class="preview-col-header">
              <span class="preview-dot" style="background: #297AF2"></span>
              <span class="preview-col-label">进行中</span>
              <span class="preview-count">2</span>
            </div>
            <div class="preview-card-item" style="border-left-color: #EF4444">
              <span class="preview-priority high">高</span>
              <span class="preview-task-title">开发用户认证模块</span>
            </div>
            <div class="preview-card-item" style="border-left-color: #F59E0B">
              <span class="preview-priority medium">中</span>
              <span class="preview-task-title">优化数据库查询</span>
            </div>
          </div>
          <div class="preview-card col-review">
            <div class="preview-col-header">
              <span class="preview-dot" style="background: #8B5CF6"></span>
              <span class="preview-col-label">待审核</span>
              <span class="preview-count">1</span>
            </div>
            <div class="preview-card-item" style="border-left-color: #F59E0B">
              <span class="preview-priority medium">中</span>
              <span class="preview-task-title">修复分页样式问题</span>
            </div>
          </div>
          <div class="preview-card col-done">
            <div class="preview-col-header">
              <span class="preview-dot" style="background: #10B981"></span>
              <span class="preview-col-label">已完成</span>
              <span class="preview-count">4</span>
            </div>
            <div class="preview-card-item done" style="border-left-color: #10B981">
              <span class="preview-priority done-check"><i class="bi bi-check-circle-fill"></i></span>
              <span class="preview-task-title done-text">项目初始化配置</span>
            </div>
            <div class="preview-card-item done" style="border-left-color: #10B981">
              <span class="preview-priority done-check"><i class="bi bi-check-circle-fill"></i></span>
              <span class="preview-task-title done-text">搭建 CI/CD 流水线</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 装饰背景 -->
      <div class="hero-bg-orb hero-bg-orb-1"></div>
      <div class="hero-bg-orb hero-bg-orb-2"></div>
    </section>

    <!-- 功能特性 -->
    <section id="features" class="features-section">
      <div class="section-inner">
        <div class="section-header">
          <h2 class="section-title">核心功能</h2>
          <p class="section-desc">简洁而强大的功能，让你的项目管理更高效</p>
        </div>

        <div class="features-grid">
          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(98, 57, 246, 0.1); color: #6239F6;">
              <i class="bi bi-arrows-move"></i>
            </div>
            <h3 class="feature-name">拖拽排序</h3>
            <p class="feature-desc">直觉化的拖拽交互，在列与列之间自由移动任务卡片，实时更新任务状态。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(41, 122, 242, 0.1); color: #297AF2;">
              <i class="bi bi-folder2-open"></i>
            </div>
            <h3 class="feature-name">多项目管理</h3>
            <p class="feature-desc">支持创建多个独立项目，左侧边栏快速切换，每个项目拥有独立的任务看板。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(139, 92, 246, 0.1); color: #8B5CF6;">
              <i class="bi bi-palette"></i>
            </div>
            <h3 class="feature-name">自定义列</h3>
            <p class="feature-desc">自由添加、重命名、删除看板列，按你的工作流程定制任务流转阶段。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(16, 185, 129, 0.1); color: #10B981;">
              <i class="bi bi-flag"></i>
            </div>
            <h3 class="feature-name">优先级标记</h3>
            <p class="feature-desc">高/中/低三级优先级，卡片左侧彩色边条一目了然，快速识别紧急任务。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(236, 72, 153, 0.1); color: #EC4899;">
              <i class="bi bi-cloud-download"></i>
            </div>
            <h3 class="feature-name">数据备份</h3>
            <p class="feature-desc">一键导出 JSON 数据备份，随时保护你的项目数据安全，迁移无忧。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(245, 158, 11, 0.1); color: #F59E0B;">
              <i class="bi bi-phone"></i>
            </div>
            <h3 class="feature-name">响应式设计</h3>
            <p class="feature-desc">适配各种屏幕尺寸，无论桌面端还是移动端，都能获得流畅的操作体验。</p>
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
        </div>
      </div>
    </section>

    <!-- CTA -->
    <section class="cta-section">
      <div class="section-inner">
        <div class="cta-box">
          <h2 class="cta-title">准备好了吗？</h2>
          <p class="cta-desc">开始使用 KanLite，让你的项目管理井井有条</p>
          <button class="btn-primary btn-large" @click="goKanban">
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
        <p class="footer-copy">Built with Vue 3 & Node.js</p>
      </div>
    </footer>
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router'

const router = useRouter()

const goKanban = () => {
  router.push('/kanban')
}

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
  max-width: 560px;
  margin: 0 auto 32px;
}

.hero-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  margin-bottom: 64px;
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

/* ==================== 模拟看板预览 ==================== */
.hero-preview {
  display: flex;
  gap: 16px;
  max-width: 900px;
  margin: 0 auto;
  justify-content: center;
  animation: previewFadeUp 0.8s ease-out;
}

@keyframes previewFadeUp {
  from { opacity: 0; transform: translateY(30px); }
  to { opacity: 1; transform: translateY(0); }
}

.preview-card {
  flex: 1;
  max-width: 210px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-shadow: var(--shadow-sm);
}

.preview-col-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border-color);
}

.preview-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.preview-col-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-primary);
}

.preview-count {
  margin-left: auto;
  font-size: 10.5px;
  font-weight: 600;
  background: var(--bg-hover);
  color: var(--text-muted);
  padding: 1px 8px;
  border-radius: 12px;
}

.preview-card-item {
  background: var(--bg-main);
  border: 1px solid var(--border-color);
  border-left: 3px solid;
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.preview-priority {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 10px;
  flex-shrink: 0;
}

.preview-priority.high {
  background: rgba(239, 68, 68, 0.1);
  color: #EF4444;
}

.preview-priority.medium {
  background: rgba(245, 158, 11, 0.1);
  color: #F59E0B;
}

.preview-priority.low {
  background: rgba(157, 158, 169, 0.12);
  color: #9D9EA9;
}

.preview-priority.done-check {
  font-size: 13px;
  background: none;
  color: #10B981;
  padding: 0;
}

.preview-task-title {
  font-size: 12px;
  color: var(--text-primary);
  font-weight: 500;
}

.preview-task-title.done-text {
  color: var(--text-muted);
}

.preview-card-item.done {
  opacity: 0.6;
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

/* ==================== 技术栈 ==================== */
.tech-section {
  padding: 80px 32px;
  background: #fff;
}

.tech-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px;
}

.tech-item {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 20px 24px;
  background: var(--bg-main);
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

.tech-info h4 {
  font-size: 14.5px;
  font-weight: 650;
  color: var(--text-primary);
  margin: 0 0 2px;
}

.tech-info p {
  font-size: 12.5px;
  color: var(--text-muted);
  margin: 0;
}

/* ==================== CTA ==================== */
.cta-section {
  padding: 80px 32px;
  background: var(--bg-main);
}

.cta-box {
  text-align: center;
  background: var(--bg-card);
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
  background: #fff;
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
  .hero-preview {
    flex-direction: column;
    align-items: center;
  }
  .preview-card {
    max-width: 100%;
    width: 100%;
  }
  .features-grid {
    grid-template-columns: 1fr;
  }
  .tech-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
