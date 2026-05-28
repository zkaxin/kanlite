<template>
  <div class="knowledge-page">
    <PublicNav />

    <main v-if="!activeArticle" class="knowledge-shell">
      <section class="knowledge-hero">
        <span class="eyebrow">Knowledge Base</span>
        <h1>把敏捷知识放进工作流里</h1>
        <p>这里沉淀 KanLite 的项目管理方法、Scrum 实践和团队协作知识。第一篇，从“什么是Scrum？”开始。</p>
      </section>

      <div class="knowledge-main-layout">
        <KnowledgeDirectory :groups="knowledgeGroups" @open="openArticle" />

        <section class="knowledge-groups" aria-label="知识库文章列表">
          <section v-for="group in knowledgeGroups" :id="group.key" :key="group.key" class="knowledge-group">
            <div class="group-heading">
              <span>{{ group.articles.length }} 篇</span>
              <h2>{{ group.title }}</h2>
              <p>{{ group.description }}</p>
            </div>

            <div class="article-list">
              <article
                v-for="item in group.articles"
                :key="item.slug"
                class="article-card"
                :class="{ primary: item.slug === 'what-is-scrum' }"
                @click="openArticle(item.slug)"
              >
                <div>
                  <div class="meta-row">
                    <span>{{ item.category }}</span>
                    <span>{{ item.readingMinutes }} 分钟阅读</span>
                  </div>
                  <h3>{{ item.title }}</h3>
                  <p>{{ item.excerpt }}</p>
                </div>
                <i class="bi bi-arrow-right-short"></i>
              </article>
            </div>
          </section>
        </section>
      </div>
    </main>

    <main v-else class="article-layout">
      <aside class="toc">
        <button class="back-link" @click="goKnowledge">
          <i class="bi bi-arrow-left"></i>
          返回知识库
        </button>
        <KnowledgeDirectory :groups="knowledgeGroups" compact :active-slug="route.params.slug" @open="openArticle" />
      </aside>

      <article class="knowledge-article">
        <header class="article-header">
          <div class="meta-row">
            <span>{{ activeArticle.category }}</span>
            <span>{{ activeArticle.readingMinutes }} 分钟阅读</span>
            <span>{{ activeArticle.sourceDate }}</span>
          </div>
          <h1>{{ activeArticle.title }}</h1>
          <p>{{ activeArticle.subtitle }}</p>
          <img :src="activeArticle.cover" :alt="activeArticle.title" class="article-cover">
        </header>

        <div class="markdown-article" v-html="activeArticle.html"></div>
      </article>
    </main>
    <PublicFooter />
    <ContactFloat />
  </div>
</template>

<script setup>
import { computed, defineComponent, h } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { knowledgeGroups, getKnowledgeArticle, getKnowledgeSummary } from '../data/knowledge.js'
import PublicNav from '../components/PublicNav.vue'
import PublicFooter from '../components/PublicFooter.vue'
import ContactFloat from '../components/ContactFloat.vue'

const KnowledgeDirectory = defineComponent({
  name: 'KnowledgeDirectory',
  props: {
    groups: { type: Array, required: true },
    compact: { type: Boolean, default: false },
    activeSlug: { type: String, default: '' }
  },
  emits: ['open'],
  setup(props, { emit }) {
    return () => h('nav', {
      class: ['knowledge-directory', { compact: props.compact }],
      'aria-label': '知识库目录'
    }, [
      h('p', { class: 'directory-title' }, [
        h('i', { class: 'bi bi-journal-bookmark' }),
        h('span', '知识库目录')
      ]),
      ...props.groups.map(group => h('div', { class: 'directory-group', key: group.key }, [
        h('a', {
          class: [
            'directory-group-title',
            { active: group.articles.some(article => article.slug === props.activeSlug) }
          ],
          href: `#${group.key}`
        }, [
          h('span', group.title),
          h('small', `${group.articles.length}`)
        ]),
        h('div', { class: 'directory-articles' }, group.articles.map(article => h('button', {
          key: article.slug,
          type: 'button',
          class: { active: article.slug === props.activeSlug },
          onClick: () => emit('open', article.slug)
        }, article.title)))
      ]))
    ])
  }
})

const route = useRoute()
const router = useRouter()

const activeArticle = computed(() => {
  const slug = route.params.slug
  if (!slug) return null
  const article = getKnowledgeArticle(slug)
  if (article) return article

  const summary = getKnowledgeSummary(slug)
  if (!summary) return null
  return {
    slug: summary.slug,
    title: summary.title,
    subtitle: summary.excerpt,
    category: summary.category,
    sourceDate: '2026-05-19',
    readingMinutes: summary.readingMinutes,
    cover: '/knowledge/scrum-sprint-flow.png',
    excerpt: summary.excerpt,
    sections: [],
    isComplete: false
  }
})

const openArticle = (slug) => {
  router.push(`/knowledge/${slug}`)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const goKnowledge = () => {
  router.push('/knowledge')
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

</script>

<style scoped>
.knowledge-page {
  min-height: 100vh;
  background: var(--bg-main);
  color: var(--text-primary);
}

.knowledge-nav {
  position: sticky;
  top: 0;
  z-index: 50;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-bottom: 1px solid var(--border-color);
}

.nav-inner {
  max-width: 1120px;
  height: 60px;
  margin: 0 auto;
  padding: 0 32px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.brand-link,
.nav-btn,
.read-link,
.back-link {
  font: inherit;
  cursor: pointer;
}

.brand-link {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--text-primary);
  font-size: 17px;
  font-weight: 750;
}

.brand-logo {
  width: auto;
  height: 36px;
  border-radius: 6px;
}

.nav-actions {
  display: flex;
  align-items: center;
  gap: 18px;
}

.text-link {
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 650;
  text-decoration: none;
}

.text-link:hover {
  color: var(--accent);
}

.nav-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 18px;
  border: none;
  border-radius: var(--radius-pill);
  background: var(--accent-gradient);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  box-shadow: var(--shadow-accent);
}

.knowledge-shell {
  max-width: 1120px;
  margin: 0 auto;
  padding: 76px 32px 96px;
}

.knowledge-hero {
  max-width: 760px;
  padding-bottom: 40px;
}

.eyebrow {
  color: #0B8B62;
  font-size: 13px;
  font-weight: 850;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.knowledge-hero h1 {
  margin: 18px 0;
  color: #101828;
  font-size: 52px;
  line-height: 1.08;
}

.knowledge-hero p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 17px;
  line-height: 1.8;
}

.knowledge-main-layout {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 34px;
  align-items: start;
}

.knowledge-directory {
  overflow: visible;
  padding: 12px;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.86);
  box-shadow: var(--shadow-xs);
}

.knowledge-directory.compact {
  margin-top: 24px;
}

.directory-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 10px;
  padding: 8px 8px 10px;
  border-bottom: 1px solid #EEF2FA;
  color: #101828;
  font-size: 13px;
  font-weight: 850;
}

.directory-title i {
  color: var(--accent);
  font-size: 15px;
}

.directory-group {
  padding: 6px 0;
}

.directory-group:last-child {
  padding-bottom: 0;
}

.directory-group-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 5px;
  padding: 8px 9px;
  border-radius: 7px;
  color: #101828;
  font-size: 14px;
  font-weight: 800;
  text-decoration: none;
  transition: var(--transition);
}

.directory-group-title:hover,
.directory-group-title.active {
  background: rgba(98, 57, 246, 0.07);
  color: var(--accent);
}

.directory-group-title small {
  min-width: 20px;
  height: 20px;
  display: inline-grid;
  place-items: center;
  border-radius: var(--radius-pill);
  background: #EEF2FA;
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 800;
}

.directory-group-title.active small {
  background: rgba(98, 57, 246, 0.12);
  color: var(--accent);
}

.directory-articles {
  display: grid;
  gap: 2px;
  padding-left: 8px;
}

.directory-articles button {
  position: relative;
  width: 100%;
  padding: 7px 9px 7px 14px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 12.5px;
  line-height: 1.35;
  text-align: left;
  cursor: pointer;
  transition: var(--transition);
}

.directory-articles button::before {
  content: "";
  position: absolute;
  left: 4px;
  top: 50%;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #CBD3E4;
  transform: translateY(-50%);
}

.directory-articles button:hover,
.directory-articles button.active {
  background: rgba(98, 57, 246, 0.06);
  color: var(--accent);
  font-weight: 700;
}

.directory-articles button.active::before {
  width: 3px;
  height: 18px;
  border-radius: 999px;
  background: var(--accent);
}

.knowledge-directory :deep(.directory-title) {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 10px;
  padding: 8px 8px 10px;
  border-bottom: 1px solid #EEF2FA;
  color: #101828;
  font-size: 13px;
  font-weight: 850;
  line-height: 1.2;
}

.knowledge-directory :deep(.directory-title i) {
  color: var(--accent);
  font-size: 15px;
}

.knowledge-directory :deep(.directory-group) {
  padding: 6px 0;
}

.knowledge-directory :deep(.directory-group-title) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 5px;
  padding: 8px 9px;
  border-radius: 7px;
  color: #101828;
  font-size: 14px;
  font-weight: 800;
  line-height: 1.3;
  text-decoration: none;
  transition: var(--transition);
}

.knowledge-directory :deep(.directory-group-title:hover),
.knowledge-directory :deep(.directory-group-title.active) {
  background: rgba(98, 57, 246, 0.07);
  color: var(--accent);
}

.knowledge-directory :deep(.directory-group-title small) {
  min-width: 20px;
  height: 20px;
  display: inline-grid;
  place-items: center;
  border-radius: var(--radius-pill);
  background: #EEF2FA;
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
}

.knowledge-directory :deep(.directory-group-title.active small) {
  background: rgba(98, 57, 246, 0.12);
  color: var(--accent);
}

.knowledge-directory :deep(.directory-articles) {
  display: grid;
  gap: 2px;
  padding-left: 8px;
}

.knowledge-directory :deep(.directory-articles button) {
  position: relative;
  width: 100%;
  min-height: 30px;
  padding: 7px 9px 7px 14px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.35;
  text-align: left;
  cursor: pointer;
  appearance: none;
  transition: var(--transition);
}

.knowledge-directory :deep(.directory-articles button::before) {
  content: "";
  position: absolute;
  left: 4px;
  top: 50%;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #CBD3E4;
  transform: translateY(-50%);
}

.knowledge-directory :deep(.directory-articles button:hover),
.knowledge-directory :deep(.directory-articles button.active) {
  background: rgba(98, 57, 246, 0.06);
  color: var(--accent);
  font-weight: 700;
}

.knowledge-directory :deep(.directory-articles button.active::before) {
  width: 3px;
  height: 18px;
  border-radius: 999px;
  background: var(--accent);
}

.knowledge-groups {
  display: grid;
  gap: 34px;
}

.knowledge-group {
  scroll-margin-top: 88px;
}

.group-heading {
  margin-bottom: 14px;
}

.group-heading span {
  color: #0B8B62;
  font-size: 12px;
  font-weight: 850;
}

.group-heading h2 {
  margin: 6px 0 8px;
  color: #101828;
  font-size: 30px;
}

.group-heading p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 15px;
  line-height: 1.7;
}

.article-list {
  display: grid;
  gap: 12px;
}

.article-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 26px;
  gap: 16px;
  align-items: center;
  padding: 18px 18px 18px 20px;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: #fff;
  box-shadow: var(--shadow-xs);
  cursor: pointer;
  transition: var(--transition);
}

.article-card.primary {
  border-color: rgba(98, 57, 246, 0.26);
  background: linear-gradient(180deg, #fff 0%, #FBFAFF 100%);
}

.article-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-md);
  border-color: rgba(98, 57, 246, 0.32);
}

.article-card h3 {
  margin: 10px 0 6px;
  color: #101828;
  font-size: 20px;
}

.article-card p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 14.5px;
  line-height: 1.7;
}

.article-card > i {
  color: var(--accent);
  font-size: 24px;
}

.meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 700;
}

.meta-row span:not(:last-child)::after {
  content: "/";
  margin-left: 10px;
  color: #D0D5DD;
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  margin-top: 22px;
}

.tag-list,
.value-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tag-list span,
.value-list span {
  padding: 5px 10px;
  border-radius: var(--radius-pill);
  background: rgba(98, 57, 246, 0.08);
  color: var(--accent);
  font-size: 12px;
  font-weight: 750;
}

.read-link,
.back-link {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--accent);
  font-size: 14px;
  font-weight: 800;
  white-space: nowrap;
}

.article-layout {
  max-width: 1160px;
  margin: 0 auto;
  padding: 48px 32px 96px;
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 46px;
}

.toc {
  align-self: start;
}

.toc-panel {
  margin-top: 24px;
  padding: 18px;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: #fff;
}

.toc-panel p {
  margin: 0 0 12px;
  color: #101828;
  font-size: 13px;
  font-weight: 850;
}

.toc-panel a {
  display: block;
  padding: 8px 0;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.4;
  text-decoration: none;
}

.toc-panel a:hover {
  color: var(--accent);
}

.knowledge-article {
  min-width: 0;
}

.article-header {
  padding-bottom: 30px;
}

.article-header h1 {
  margin: 18px 0 14px;
  color: #101828;
  font-size: 48px;
  line-height: 1.12;
}

.article-header p {
  max-width: 760px;
  margin: 0;
  color: var(--text-secondary);
  font-size: 18px;
  line-height: 1.75;
}

.article-cover {
  width: 100%;
  max-height: 480px;
  margin-top: 32px;
  object-fit: contain;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: #fff;
  box-shadow: var(--shadow-md);
}

.article-section {
  scroll-margin-top: 88px;
  padding: 34px 0;
  border-top: 1px solid #E4E8F5;
}

.markdown-article {
  padding-top: 18px;
  border-top: 1px solid #E4E8F5;
  color: #253047;
  font-size: 16px;
  line-height: 1.9;
}

.markdown-article :deep(h2) {
  margin: 36px 0 14px;
  color: #101828;
  font-size: 28px;
  line-height: 1.3;
}

.markdown-article :deep(h3) {
  margin: 28px 0 10px;
  color: #101828;
  font-size: 21px;
  line-height: 1.35;
}

.markdown-article :deep(h4) {
  margin: 22px 0 8px;
  color: #101828;
  font-size: 17px;
}

.markdown-article :deep(p) {
  margin: 14px 0;
}

.markdown-article :deep(ul),
.markdown-article :deep(ol) {
  margin: 14px 0;
  padding-left: 24px;
}

.markdown-article :deep(li) {
  margin: 7px 0;
}

.markdown-article :deep(strong) {
  color: #101828;
  font-weight: 800;
}

.markdown-article :deep(a) {
  color: var(--accent);
  font-weight: 700;
  text-decoration: none;
}

.markdown-article :deep(blockquote) {
  margin: 24px 0;
  padding: 18px 22px;
  border-left: 4px solid #0B8B62;
  border-radius: 0 8px 8px 0;
  background: rgba(21, 196, 126, 0.08);
  color: #0E5F45;
  font-weight: 750;
}

.markdown-article :deep(img) {
  display: block;
  max-width: 100%;
  max-height: 560px;
  margin: 24px auto;
  object-fit: contain;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: #fff;
  box-shadow: var(--shadow-sm);
}

.markdown-article :deep(code) {
  padding: 2px 6px;
  border-radius: 6px;
  background: #EEF2FA;
  color: #1D2B53;
  font-size: 0.92em;
}

.markdown-article :deep(pre) {
  margin: 20px 0;
  padding: 18px;
  overflow: auto;
  border-radius: 8px;
  background: #101828;
  color: #F8FAFC;
}

.markdown-article :deep(pre code) {
  padding: 0;
  background: transparent;
  color: inherit;
}

.markdown-article :deep(.md-table-wrap) {
  margin: 20px 0;
  overflow-x: auto;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: #fff;
}

.markdown-article :deep(table) {
  width: 100%;
  border-collapse: collapse;
}

.markdown-article :deep(th),
.markdown-article :deep(td) {
  padding: 13px 15px;
  border-bottom: 1px solid #EEF2FA;
  text-align: left;
  vertical-align: top;
  font-size: 14.5px;
  line-height: 1.65;
}

.markdown-article :deep(th) {
  background: #F8FAFF;
  color: #101828;
  font-weight: 800;
}

.markdown-article :deep(tr:last-child td) {
  border-bottom: none;
}

.article-section h2,
.source-box h2 {
  margin: 0 0 16px;
  color: #101828;
  font-size: 30px;
  line-height: 1.25;
}

.article-section > p,
.source-box p,
.source-box li {
  color: #253047;
  font-size: 16px;
  line-height: 1.9;
}

blockquote {
  margin: 22px 0;
  padding: 18px 22px;
  border-left: 4px solid #0B8B62;
  border-radius: 0 8px 8px 0;
  background: rgba(21, 196, 126, 0.08);
  color: #0E5F45;
  font-weight: 750;
  line-height: 1.8;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-top: 20px;
}

.info-card {
  padding: 18px;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: #fff;
}

.info-card h3,
.timeline-item h3 {
  margin: 0 0 8px;
  color: #101828;
  font-size: 17px;
}

.info-card p,
.timeline-item p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 14.5px;
  line-height: 1.75;
}

.section-image {
  margin: 26px 0 0;
}

.section-image img {
  width: 100%;
  max-height: 520px;
  object-fit: contain;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: #fff;
  box-shadow: var(--shadow-sm);
}

.section-image figcaption {
  margin-top: 10px;
  color: var(--text-muted);
  font-size: 13px;
  text-align: center;
}

.timeline {
  display: grid;
  gap: 12px;
  margin-top: 22px;
}

.timeline-item {
  display: grid;
  grid-template-columns: 16px minmax(0, 1fr);
  gap: 14px;
  padding: 16px;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: #fff;
}

.timeline-item > span {
  width: 12px;
  height: 12px;
  margin-top: 5px;
  border-radius: 50%;
  background: var(--accent-gradient);
}

.table-wrap {
  margin-top: 22px;
  overflow-x: auto;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: #fff;
}

table {
  width: 100%;
  border-collapse: collapse;
}

th,
td {
  padding: 14px 16px;
  border-bottom: 1px solid #EEF2FA;
  text-align: left;
  vertical-align: top;
  font-size: 14.5px;
  line-height: 1.7;
}

th {
  background: #F8FAFF;
  color: #101828;
  font-weight: 800;
}

td {
  color: #253047;
}

tr:last-child td {
  border-bottom: none;
}

.pending-note {
  margin-top: 28px;
  padding: 22px;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: #fff;
}

.pending-note h2 {
  margin: 0 0 10px;
  color: #101828;
  font-size: 24px;
}

.pending-note p {
  margin: 0;
  color: var(--text-secondary);
  line-height: 1.8;
}

@media (max-width: 920px) {
  .knowledge-shell,
  .nav-inner,
  .article-layout {
    padding-left: 18px;
    padding-right: 18px;
  }

  .knowledge-main-layout,
  .article-layout {
    grid-template-columns: 1fr;
  }

  .toc,
  .knowledge-directory {
    position: static;
  }

  .toc-panel {
    display: none;
  }

  .info-grid {
    grid-template-columns: 1fr;
  }

  .knowledge-hero h1,
  .article-header h1 {
    font-size: 36px;
  }
}

@media (max-width: 560px) {
  .text-link {
    display: none;
  }

  .nav-inner {
    height: 56px;
  }

  .nav-btn {
    padding: 7px 13px;
    font-size: 12px;
  }

  .knowledge-shell {
    padding-top: 48px;
  }

  .card-footer {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
