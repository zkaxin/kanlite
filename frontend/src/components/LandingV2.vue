<template>
  <div class="landing-page v2">
    <!-- 导航栏由父组件 LandingPage 统一渲染 -->

    <!-- Hero 区域 -->
    <section class="hero">
      <div class="hero-inner">
        <div class="hero-badge">
          <i class="bi bi-lightning-charge-fill"></i>
          轻量高效的迭代管理工具
        </div>
        <h1 class="hero-title">
          用最简单的方式<br />
          <span class="gradient-text">驱动项目迭代</span>
        </h1>
        <p class="hero-desc">
          KanLite 是一款轻量级看板工具，支持 Sprint 迭代管理、项目级自定义列、
          任务进度追踪与评论协作，帮助你直观管理每一个迭代周期。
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

        <!-- 模拟看板预览 v2 — 展示5列 + 进度条 + Sprint -->
        <div class="hero-preview">
          <div class="sprint-bar">
            <div class="sprint-info">
              <i class="bi bi-flag-fill"></i>
              <span class="sprint-name">Sprint-260423</span>
              <span class="sprint-goal">完成 v0.6 列管理重构</span>
            </div>
          </div>
          <div class="preview-columns">
            <div class="preview-card">
              <div class="preview-col-header">
                <span class="preview-dot" style="background: #8B5CF6"></span>
                <span class="preview-col-label">需求池</span>
                <span class="preview-count">2</span>
              </div>
              <div class="preview-card-item" style="border-left-color: #F59E0B">
                <span class="preview-priority medium">中</span>
                <span class="preview-task-title">用户反馈整理</span>
              </div>
              <div class="preview-card-item" style="border-left-color: #9D9EA9">
                <span class="preview-priority low">低</span>
                <span class="preview-task-title">竞品分析报告</span>
              </div>
            </div>
            <div class="preview-card">
              <div class="preview-col-header">
                <span class="preview-dot" style="background: #6239F6"></span>
                <span class="preview-col-label">待办</span>
                <span class="preview-count">3</span>
              </div>
              <div class="preview-card-item" style="border-left-color: #EF4444">
                <span class="preview-priority high">高</span>
                <span class="preview-task-title">列 API 重构</span>
              </div>
              <div class="preview-card-item" style="border-left-color: #EF4444">
                <span class="preview-priority high">高</span>
                <span class="preview-task-title">数据迁移脚本</span>
              </div>
              <div class="preview-card-item" style="border-left-color: #F59E0B">
                <span class="preview-priority medium">中</span>
                <span class="preview-task-title">更新文档</span>
              </div>
            </div>
            <div class="preview-card">
              <div class="preview-col-header">
                <span class="preview-dot" style="background: #297AF2"></span>
                <span class="preview-col-label">进行中</span>
                <span class="preview-count">2</span>
              </div>
              <div class="preview-card-item" style="border-left-color: #EF4444">
                <span class="preview-priority high">高</span>
                <span class="preview-task-title">列拖拽排序修复</span>
                <div class="preview-progress-bar"><div class="preview-progress-fill" style="width: 65%; background: #297AF2;"></div></div>
              </div>
              <div class="preview-card-item" style="border-left-color: #F59E0B">
                <span class="preview-priority medium">中</span>
                <span class="preview-task-title">前端联调测试</span>
                <div class="preview-progress-bar"><div class="preview-progress-fill" style="width: 30%; background: #F59E0B;"></div></div>
              </div>
            </div>
            <div class="preview-card">
              <div class="preview-col-header">
                <span class="preview-dot" style="background: #EC4899"></span>
                <span class="preview-col-label">待审核</span>
                <span class="preview-count">1</span>
              </div>
              <div class="preview-card-item" style="border-left-color: #F59E0B">
                <span class="preview-priority medium">中</span>
                <span class="preview-task-title">项目级列管理</span>
                <div class="preview-progress-bar"><div class="preview-progress-fill" style="width: 90%; background: #8B5CF6;"></div></div>
                <span class="preview-comment-count"><i class="bi bi-chat-fill"></i> 3</span>
              </div>
            </div>
            <div class="preview-card">
              <div class="preview-col-header">
                <span class="preview-dot" style="background: #10B981"></span>
                <span class="preview-col-label">已完成</span>
                <span class="preview-count">4</span>
              </div>
              <div class="preview-card-item done" style="border-left-color: #10B981">
                <span class="preview-priority done-check"><i class="bi bi-check-circle-fill"></i></span>
                <span class="preview-task-title done-text">Sprint 筛选器</span>
              </div>
              <div class="preview-card-item done" style="border-left-color: #10B981">
                <span class="preview-priority done-check"><i class="bi bi-check-circle-fill"></i></span>
                <span class="preview-task-title done-text">列CRUD接口</span>
              </div>
            </div>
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
          <p class="section-desc">从任务追踪到迭代管理，全链路覆盖你的工作流</p>
        </div>

        <div class="features-grid">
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
            <p class="feature-desc">每个项目独立管理看板列。自由添加、重命名、删除、拖拽排序，可配置颜色，互不影响。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(98, 57, 246, 0.1); color: #6239F6;">
              <i class="bi bi-arrows-move"></i>
            </div>
            <h3 class="feature-name">拖拽排序</h3>
            <p class="feature-desc">任务卡片跨列拖拽，列与项目列表均支持拖拽重排。拖放即保存，实时更新状态。</p>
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
            <p class="feature-desc">0–100% 可拖动进度条，卡片上直观显示完成比例。进度拉到 100% 自动标记为已完成。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(245, 158, 11, 0.1); color: #F59E0B;">
              <i class="bi bi-chat-dots"></i>
            </div>
            <h3 class="feature-name">评论协作</h3>
            <p class="feature-desc">任务级评论系统，支持发布、编辑和删除。团队可以在卡片上直接讨论，上下文不丢失。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(239, 68, 68, 0.1); color: #EF4444;">
              <i class="bi bi-flag"></i>
            </div>
            <h3 class="feature-name">优先级标记</h3>
            <p class="feature-desc">高/中/低三级优先级，卡片左侧彩色边条一目了然，快速识别紧急任务。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(6, 182, 212, 0.1); color: #06B6D4;">
              <i class="bi bi-plus-circle"></i>
            </div>
            <h3 class="feature-name">行内快速添加</h3>
            <p class="feature-desc">列底部直接输入任务标题，回车即创建。无需打开弹窗，快速记录灵感。</p>
          </div>

          <div class="feature-card">
            <div class="feature-icon-wrap" style="background: rgba(236, 72, 153, 0.1); color: #EC4899;">
              <i class="bi bi-cloud-download"></i>
            </div>
            <h3 class="feature-name">数据备份</h3>
            <p class="feature-desc">一键导出 JSON 全量备份，包含项目、任务、Sprint、评论等所有数据，迁移无忧。</p>
          </div>
        </div>
      </div>
    </section>

    <!-- 数据架构 -->
    <section class="arch-section">
      <div class="section-inner">
        <div class="section-header">
          <h2 class="section-title">数据架构</h2>
          <p class="section-desc">项目级隔离，数据安全有序</p>
        </div>
        <div class="arch-grid">
          <div class="arch-card">
            <div class="arch-icon"><i class="bi bi-diagram-3"></i></div>
            <h4>项目级隔离</h4>
            <p>每个项目拥有独立的列配置、任务列表和 Sprint 周期，互不干扰。</p>
          </div>
          <div class="arch-card">
            <div class="arch-icon"><i class="bi bi-file-earmark-code"></i></div>
            <h4>JSON 文件存储</h4>
            <p>使用 SQLite 关系数据库存储，基于 better-sqlite3 驱动，支持 WAL 模式、外键级联删除，高性能且数据可靠。</p>
          </div>
          <div class="arch-card">
            <div class="arch-icon"><i class="bi bi-arrow-repeat"></i></div>
            <h4>自动数据迁移</h4>
            <p>版本升级时自动执行数据迁移，旧数据无缝转换，无需手动干预。</p>
          </div>
          <div class="arch-card">
            <div class="arch-icon"><i class="bi bi-floppy2"></i></div>
            <h4>即时保存</h4>
            <p>所有操作（拖拽、编辑、进度、评论）即时写入后端，无丢失风险。</p>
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
          <h2 class="cta-title">开始你的第一个 Sprint</h2>
          <p class="cta-desc">从看板到迭代，KanLite 让项目管理回归简单</p>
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
        <p class="footer-copy">Built with Vue 3 & Node.js &middot; v0.6.0</p>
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

.version-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  background: linear-gradient(135deg, #6239F6, #297AF2);
  color: #fff;
  border-radius: var(--radius-pill);
  letter-spacing: 0.3px;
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
  max-width: 580px;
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

/* ==================== 模拟看板预览 v2 ==================== */
.hero-preview {
  max-width: 950px;
  margin: 0 auto;
  animation: previewFadeUp 0.8s ease-out;
}

@keyframes previewFadeUp {
  from { opacity: 0; transform: translateY(30px); }
  to { opacity: 1; transform: translateY(0); }
}

.sprint-bar {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  padding: 10px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.sprint-info {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-secondary);
}

.sprint-info i {
  color: #EC4899;
  font-size: 14px;
}

.sprint-name {
  font-weight: 650;
  color: var(--text-primary);
}

.sprint-goal {
  color: var(--text-muted);
  margin-left: 4px;
}

.preview-columns {
  display: flex;
  gap: 10px;
  padding: 0 4px;
  border: 1px solid var(--border-color);
  border-top: none;
  border-radius: 0 0 var(--radius-lg) var(--radius-lg);
  background: var(--bg-main);
  overflow-x: auto;
}

.preview-card {
  flex: 1;
  min-width: 160px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  box-shadow: var(--shadow-sm);
}

.preview-col-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border-color);
}

.preview-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.preview-col-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
}

.preview-count {
  margin-left: auto;
  font-size: 10px;
  font-weight: 600;
  background: var(--bg-hover);
  color: var(--text-muted);
  padding: 1px 6px;
  border-radius: 12px;
}

.preview-card-item {
  background: var(--bg-main);
  border: 1px solid var(--border-color);
  border-left: 3px solid;
  border-radius: var(--radius-sm);
  padding: 7px 8px;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.preview-priority {
  font-size: 9.5px;
  font-weight: 600;
  padding: 1px 5px;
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
  font-size: 12px;
  background: none;
  color: #10B981;
  padding: 0;
}

.preview-task-title {
  font-size: 11px;
  color: var(--text-primary);
  font-weight: 500;
  flex: 1;
  min-width: 60px;
}

.preview-task-title.done-text {
  color: var(--text-muted);
  text-decoration: line-through;
}

.preview-card-item.done {
  opacity: 0.6;
}

/* 进度条 */
.preview-progress-bar {
  width: 100%;
  height: 4px;
  background: var(--border-color);
  border-radius: 2px;
  overflow: hidden;
  margin-top: 2px;
}

.preview-progress-fill {
  height: 100%;
  border-radius: 2px;
  transition: width 0.3s;
}

/* 评论数 */
.preview-comment-count {
  font-size: 10px;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  gap: 3px;
}

.preview-comment-count i {
  font-size: 11px;
  color: #F59E0B;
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

/* ==================== 数据架构 ==================== */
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
  grid-template-columns: repeat(6, 1fr);
  gap: 14px;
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
  .preview-columns {
    flex-direction: column;
  }
  .preview-card {
    min-width: 100%;
  }
  .features-grid {
    grid-template-columns: 1fr;
  }
  .arch-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .tech-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}
</style>
