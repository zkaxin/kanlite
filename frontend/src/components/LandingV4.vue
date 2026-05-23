<template>
  <div class="landing-page v4">
    <section class="hero">
      <div class="section-inner hero-inner">
        <div class="hero-copy">
          <div class="hero-badge">
            <i class="bi bi-stars"></i>
            v1.0.0 正式版上线
          </div>
          <h1>
            {{ activeHeroSlide.slogan }}
          </h1>
          <p class="hero-desc">
            {{ activeHeroSlide.desc }}
          </p>
          <div class="hero-actions">
            <button class="btn-primary" @click="$emit('go-kanban')">
              <i class="bi bi-kanban"></i>
              进入看板
            </button>
            <button class="btn-outline" @click="scrollToFeatures">
              <i class="bi bi-grid-3x3-gap"></i>
              查看功能
            </button>
          </div>
          <div class="hero-dots" aria-label="首屏卖点切换">
            <button
              v-for="(slide, index) in heroSlides"
              :key="slide.slogan"
              :class="{ active: index === activeHeroIndex }"
              :aria-label="`切换到卖点 ${index + 1}`"
              @click="setHeroSlide(index)"
            ></button>
          </div>
        </div>

        <div class="product-preview" aria-label="KanLite 产品预览">
          <div class="preview-head">
            <div>
              <span>{{ activeHeroSlide.previewEyebrow }}</span>
              <strong>{{ activeHeroSlide.previewTitle }}</strong>
            </div>
            <span class="secure-pill"><i :class="activeHeroSlide.previewIcon"></i> {{ activeHeroSlide.previewPill }}</span>
          </div>
          <div class="marketing-board">
            <article
              v-for="item in activeHeroSlide.previewCards"
              :key="item.title"
              class="marketing-card"
              :class="item.tone"
            >
              <div class="marketing-icon"><i :class="item.icon"></i></div>
              <div>
                <span>{{ item.label }}</span>
                <strong>{{ item.title }}</strong>
                <p>{{ item.text }}</p>
              </div>
            </article>
          </div>
        </div>
      </div>
    </section>

    <section id="features" class="features-section">
      <div class="section-inner">
        <div class="section-header">
          <span>核心功能</span>
          <h2>轻量，但覆盖完整项目工作流</h2>
          <p>从项目拆分到任务推进，从任务详情到数据备份，KanLite 把常用能力放在顺手的位置。</p>
        </div>
        <div class="features-grid">
          <article v-for="feature in features" :key="feature.title" class="feature-card">
            <div class="feature-icon" :style="{ color: feature.color, background: feature.bg }">
              <i :class="feature.icon"></i>
            </div>
            <h3>{{ feature.title }}</h3>
            <p>{{ feature.desc }}</p>
          </article>
        </div>
      </div>
    </section>

    <section class="security-section">
      <div class="section-inner">
        <div class="section-header">
          <span>安全架构</span>
          <h2>默认隔离，默认加密</h2>
          <p>KanLite 的数据架构从个人数据归属出发，认证数据与业务数据分离，用户业务库独立存储。</p>
        </div>
        <div class="security-grid">
          <article class="security-card">
            <i class="bi bi-database-lock"></i>
            <h3>一人一库</h3>
            <p>每个用户拥有独立业务数据库文件，项目、任务、Sprint、评论互不混放。</p>
          </article>
          <article class="security-card">
            <i class="bi bi-shield-lock"></i>
            <h3>SQLCipher 加密</h3>
            <p>用户库支持 SQLCipher 加密，邮箱用户通过密码派生密钥，OAuth 用户使用服务端密钥。</p>
          </article>
          <article class="security-card">
            <i class="bi bi-key"></i>
            <h3>JWT 双 Token</h3>
            <p>Access Token 鉴权，Refresh Token 使用 HttpOnly Cookie 存储，支持会话无感续期。</p>
          </article>
          <article class="security-card">
            <i class="bi bi-person-check"></i>
            <h3>归属校验</h3>
            <p>项目、任务、Sprint、评论、子卡片操作均经后端归属校验，降低越权访问风险。</p>
          </article>
          <article class="security-card">
            <i class="bi bi-lock"></i>
            <h3>bcryptjs 密码加密</h3>
            <p>用户密码使用 bcrypt 哈希存储，验证码限时有效，降低密码明文与验证码滥用风险。</p>
          </article>
          <article class="security-card">
            <i class="bi bi-floppy2"></i>
            <h3>即时保存</h3>
            <p>编辑、拖拽、勾选等操作即时写入数据库，WAL 模式与外键约束保障数据一致性。</p>
          </article>
        </div>
      </div>
    </section>

    <section class="tech-section">
      <div class="section-inner">
        <div class="section-header">
          <span>技术栈</span>
          <h2>现代前端体验，朴素可靠的本地数据架构</h2>
          <p>用成熟工具解决明确问题，保持项目简单、可维护、可继续演进。</p>
        </div>
        <div class="tech-grid">
          <div v-for="tech in techStack" :key="tech.name" class="tech-item">
            <div class="tech-icon">{{ tech.icon }}</div>
            <div>
              <h3>{{ tech.name }}</h3>
              <p>{{ tech.desc }}</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="cta-section">
      <div class="section-inner">
        <div class="cta-box">
          <span>开始使用</span>
          <h2>开始你的第一个 Sprint</h2>
          <p>无需复杂配置，进入看板即可创建项目、管理 Sprint、拆解任务，并保护自己的数据边界。</p>
          <button class="btn-primary btn-large" @click="$emit('go-kanban')">
            <i class="bi bi-box-arrow-in-right"></i>
            进入看板
          </button>
        </div>
      </div>
    </section>

    <footer class="landing-footer">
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
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

defineEmits(['go-kanban'])

const heroSlides = [
  {
    slogan: '每个人的数据，只住在自己的库里',
    desc: 'KanLite 采用一人一库加密存储架构，每位用户的项目数据独立加密、物理隔离。没有混库风险，没有数据泄漏隐患。你的任务、你的进度、你的想法——从存储层就属于你一个人。',
    previewEyebrow: '隐私优先',
    previewTitle: '独立加密的个人工作库',
    previewPill: '一人一库',
    previewIcon: 'bi bi-database-lock',
    previewCards: [
      { label: '数据边界', title: '物理隔离', text: '每位用户拥有独立业务数据库文件，项目与任务不混放。', icon: 'bi bi-hdd-network', tone: 'secure' },
      { label: '加密存储', title: 'SQLCipher', text: '用户库加密保存，数据文件离开密钥也无法直接读取。', icon: 'bi bi-shield-lock', tone: 'secure' },
      { label: '访问控制', title: '归属校验', text: '项目、任务、评论等操作经过后端鉴权与归属检查。', icon: 'bi bi-person-check', tone: 'secure' }
    ]
  },
  {
    slogan: '工作、学习、副业，在一个地方各归各位',
    desc: 'KanLite 支持同时管理多个项目，每个项目拥有独立的看板列、Sprint 和任务体系。工作项目和个人计划互不干扰，随时切换、随时聚焦。一个工具，装下你生活里所有正在推进的事。',
    previewEyebrow: '多项目管理',
    previewTitle: '不同项目，各自有序推进',
    previewPill: '随时切换',
    previewIcon: 'bi bi-folder2-open',
    previewCards: [
      { label: '工作项目', title: '产品发布', text: '独立看板列、标签与 Sprint，承载团队协作节奏。', icon: 'bi bi-briefcase', tone: 'project' },
      { label: '学习计划', title: 'Scrum 学习', text: '课程、资料、输出任务放在同一个学习项目中。', icon: 'bi bi-journal-bookmark', tone: 'project' },
      { label: '副业推进', title: '个人产品', text: '想法、待办、迭代和复盘都能独立管理。', icon: 'bi bi-rocket-takeoff', tone: 'project' }
    ]
  },
  {
    slogan: '把大目标切成一个个可交付的迭代',
    desc: 'KanLite 内置 Sprint 迭代管理，帮你把模糊的长期目标拆成有截止日期、有具体任务的短周期冲刺。新建 Sprint、设定目标、复制未完成卡片——让每一轮迭代都有开始、有结束、有交代。',
    previewEyebrow: 'Sprint 迭代',
    previewTitle: '目标拆解成短周期冲刺',
    previewPill: '可交付',
    previewIcon: 'bi bi-lightning-charge',
    previewCards: [
      { label: '设定目标', title: 'Sprint 目标', text: '为每一轮迭代明确方向，让团队知道为什么做。', icon: 'bi bi-bullseye', tone: 'sprint' },
      { label: '拆解任务', title: '短周期推进', text: '把长期目标拆成有截止日期、有任务清单的冲刺。', icon: 'bi bi-list-check', tone: 'sprint' },
      { label: '连续迭代', title: '复制未完成', text: '未完成卡片可延续到下一轮，让节奏不断档。', icon: 'bi bi-arrow-repeat', tone: 'sprint' }
    ]
  }
]

const activeHeroIndex = ref(0)
const activeHeroSlide = computed(() => heroSlides[activeHeroIndex.value])
let heroTimer = null

const setHeroSlide = (index) => {
  activeHeroIndex.value = index
}

onMounted(() => {
  heroTimer = window.setInterval(() => {
    activeHeroIndex.value = (activeHeroIndex.value + 1) % heroSlides.length
  }, 5000)
})

onBeforeUnmount(() => {
  if (heroTimer) window.clearInterval(heroTimer)
})

const features = [
  {
    icon: 'bi bi-folder2-open',
    title: '多项目管理',
    desc: '每个项目拥有独立看板列、Sprint、任务与标签配置，适合长期维护多个上下文。',
    color: '#297AF2',
    bg: 'rgba(41, 122, 242, 0.1)'
  },
  {
    icon: 'bi bi-columns-gap',
    title: '项目级自定义列',
    desc: '按项目定制工作流，支持添加、重命名、删除与拖拽排序列。',
    color: '#8B5CF6',
    bg: 'rgba(139, 92, 246, 0.1)'
  },
  {
    icon: 'bi bi-lightning-charge',
    title: 'Sprint 迭代',
    desc: '创建 Sprint、设置截止日期与目标，按年份筛选并复制未完成任务。',
    color: '#EC4899',
    bg: 'rgba(236, 72, 153, 0.1)'
  },
  {
    icon: 'bi bi-card-checklist',
    title: '任务详情工作台',
    desc: '标题、描述、计划完成时间、优先级、标签、进度和评论集中管理。',
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.1)'
  },
  {
    icon: 'bi bi-list-check',
    title: '子卡片拆解',
    desc: '在父卡片内拆解子卡片，支持勾选完成、连续录入、删除和拖拽排序。',
    color: '#10B981',
    bg: 'rgba(16, 185, 129, 0.1)'
  },
  {
    icon: 'bi bi-tags',
    title: '项目级标签',
    desc: '颜色标签支持自定义文字、卡内编辑、就近弹出和快速清除。',
    color: '#06B6D4',
    bg: 'rgba(6, 182, 212, 0.1)'
  },
  {
    icon: 'bi bi-arrows-move',
    title: '拖拽排序',
    desc: '任务、列、项目、子卡片都支持拖拽排序，操作直觉并即时保存。',
    color: '#6239F6',
    bg: 'rgba(98, 57, 246, 0.1)'
  },
  {
    icon: 'bi bi-chat-dots',
    title: '评论协作',
    desc: '任务级评论展示作者信息，支持发布、编辑、删除和上下文沉淀。',
    color: '#F97316',
    bg: 'rgba(249, 115, 22, 0.1)'
  },
  {
    icon: 'bi bi-person-gear',
    title: '个人设置',
    desc: '头像、昵称、密码修改和登录会话管理，让个人工作区更完整。',
    color: '#64748B',
    bg: 'rgba(100, 116, 139, 0.12)'
  }
]

const techStack = [
  { icon: '🟢', name: 'Vue 3 + Vite', desc: '响应式前端与快速构建' },
  { icon: '🧭', name: 'Vue Router + Pinia', desc: '页面路由与认证状态管理' },
  { icon: '🔄', name: 'SortableJS', desc: '任务、列、项目、子卡片拖拽排序' },
  { icon: '🟦', name: 'Node.js + Express', desc: '轻量后端 API 服务' },
  { icon: '🔐', name: 'SQLCipher SQLite', desc: '一人一库加密业务数据' },
  { icon: '📅', name: 'vanilla-calendar-pro', desc: '计划完成时间选择器' },
  { icon: '🔑', name: 'JWT + bcryptjs', desc: '登录鉴权与密码保护' },
  { icon: '🌐', name: 'Google OAuth', desc: '第三方账号登录与邮箱合并' }
]

const scrollToFeatures = () => {
  document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })
}
</script>

<style scoped>
.landing-page.v4 {
  min-height: 100vh;
  padding-top: 60px;
  background: linear-gradient(180deg, #f8f9ff 0%, #ffffff 44%, #f6f8fb 100%);
  color: var(--text-primary);
}

.section-inner {
  width: min(1120px, calc(100% - 48px));
  margin: 0 auto;
}

.hero {
  min-height: calc(100vh - 60px);
  display: flex;
  align-items: center;
  padding: 64px 0 56px;
  background:
    radial-gradient(circle at 16% 12%, rgba(98, 57, 246, 0.09), transparent 30%),
    radial-gradient(circle at 86% 18%, rgba(16, 185, 129, 0.09), transparent 28%);
}

.hero-inner {
  display: grid;
  grid-template-columns: minmax(0, 0.92fr) minmax(520px, 1.08fr);
  gap: 46px;
  align-items: center;
}

.hero-badge,
.section-header span,
.cta-box span {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--accent);
  font-size: 13px;
  font-weight: 750;
}

.hero-badge {
  padding: 8px 12px;
  border: 1px solid rgba(98, 57, 246, 0.16);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.72);
}

.hero-copy h1 {
  margin: 22px 0 16px;
  font-size: 54px;
  line-height: 1.08;
  letter-spacing: 0;
  min-height: 118px;
}

.hero-desc {
  max-width: 580px;
  min-height: 156px;
  color: var(--text-secondary);
  font-size: 17px;
  line-height: 1.85;
}

.hero-actions {
  display: flex;
  gap: 12px;
  margin-top: 28px;
}

.hero-dots {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 24px;
}

.hero-dots button {
  width: 28px;
  height: 6px;
  padding: 0;
  border: none;
  border-radius: 999px;
  background: rgba(98, 57, 246, 0.16);
  cursor: pointer;
  transition: var(--transition);
}

.hero-dots button.active {
  width: 44px;
  background: var(--accent-gradient);
}

.btn-primary,
.btn-outline {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding: 0 18px;
  border-radius: 999px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
}

.btn-primary {
  border: none;
  background: var(--accent-gradient);
  color: #fff;
  box-shadow: var(--shadow-accent);
}

.btn-outline {
  background: #fff;
  color: var(--text-primary);
  border: 1px solid var(--border-color);
}

.btn-primary:hover,
.btn-outline:hover {
  transform: translateY(-1px);
}

.btn-large {
  height: 46px;
  padding: 0 24px;
}

.product-preview {
  padding: 18px;
  border: 1px solid rgba(226, 230, 240, 0.92);
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.84);
  box-shadow: 0 24px 70px rgba(31, 41, 55, 0.12);
}

.preview-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
}

.preview-head span {
  color: var(--text-muted);
  font-size: 12px;
}

.preview-head strong {
  display: block;
  margin-top: 2px;
  font-size: 18px;
}

.secure-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.1);
  color: #059669 !important;
  font-weight: 700;
}

.marketing-board {
  display: grid;
  gap: 12px;
}

.marketing-card {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr);
  gap: 14px;
  align-items: flex-start;
  min-height: 112px;
  padding: 16px;
  border: 1px solid rgba(226, 230, 240, 0.92);
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 8px 20px rgba(31, 41, 55, 0.06);
}

.marketing-icon {
  width: 42px;
  height: 42px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 19px;
}

.marketing-card.secure .marketing-icon {
  background: rgba(16, 185, 129, 0.1);
  color: #059669;
}

.marketing-card.project .marketing-icon {
  background: rgba(41, 122, 242, 0.1);
  color: #297AF2;
}

.marketing-card.sprint .marketing-icon {
  background: rgba(245, 158, 11, 0.12);
  color: #D97706;
}

.marketing-card span {
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 750;
}

.marketing-card strong {
  display: block;
  margin: 4px 0 6px;
  color: var(--text-primary);
  font-size: 16px;
}

.marketing-card p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.65;
}

.preview-board {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.preview-column {
  min-height: 308px;
  padding: 12px;
  border-radius: 12px;
  background: #f5f7fb;
}

.preview-column.active {
  background: #f1f4ff;
}

.column-title {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 10px;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 750;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.dot.purple { background: #8b5cf6; }
.dot.blue { background: #297af2; }
.dot.green { background: #10b981; }

.mini-card,
.detail-card {
  margin-bottom: 10px;
  padding: 12px;
  border: 1px solid rgba(226, 230, 240, 0.9);
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 6px 16px rgba(31, 41, 55, 0.06);
}

.mini-card strong,
.detail-card strong {
  display: block;
  margin-bottom: 8px;
  font-size: 14px;
}

.mini-card small,
.detail-card p,
.subtask-list {
  color: var(--text-secondary);
  font-size: 12px;
}

.mini-card.done {
  opacity: 0.88;
}

.detail-card p {
  line-height: 1.55;
  margin: 0 0 10px;
}

.subtask-list {
  display: grid;
  gap: 7px;
}

.subtask-list span {
  display: flex;
  align-items: center;
  gap: 7px;
}

.subtask-list .bi-check-circle-fill {
  color: #10b981;
}

.features-section,
.security-section,
.tech-section,
.cta-section {
  padding: 78px 0;
}

.security-section,
.cta-section {
  background: #f6f8fb;
}

.section-header {
  max-width: 760px;
  margin-bottom: 30px;
}

.section-header h2,
.cta-box h2 {
  margin: 8px 0 10px;
  font-size: 34px;
  line-height: 1.25;
  letter-spacing: 0;
}

.section-header p,
.cta-box p {
  color: var(--text-secondary);
  line-height: 1.7;
}

.features-grid,
.security-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.feature-card,
.security-card,
.tech-item {
  border: 1px solid var(--border-color);
  border-radius: 12px;
  background: #fff;
  padding: 18px;
}

.feature-icon,
.security-card > i {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  font-size: 18px;
}

.security-card > i {
  background: var(--accent-soft);
  color: var(--accent);
}

.feature-card h3,
.security-card h3,
.tech-item h3 {
  margin: 14px 0 8px;
  font-size: 16px;
}

.feature-card p,
.security-card p,
.tech-item p {
  margin: 0;
  color: var(--text-secondary);
  line-height: 1.65;
  font-size: 14px;
}

.tech-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.tech-item {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.tech-icon {
  font-size: 22px;
  line-height: 1;
}

.tech-item h3 {
  margin-top: 0;
}

.cta-box {
  border: 1px solid rgba(98, 57, 246, 0.12);
  border-radius: 18px;
  background: #fff;
  padding: 34px;
  text-align: center;
  box-shadow: 0 18px 50px rgba(31, 41, 55, 0.08);
}

.cta-box p {
  max-width: 640px;
  margin: 0 auto 24px;
}

.landing-footer {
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
  .hero-inner,
  .features-grid,
  .security-grid,
  .tech-grid {
    grid-template-columns: 1fr;
  }

  .hero-copy h1 {
    font-size: 42px;
    min-height: auto;
  }

  .hero-desc {
    min-height: auto;
  }

  .preview-board {
    grid-template-columns: 1fr;
  }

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
