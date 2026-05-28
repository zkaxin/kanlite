<template>
  <div class="blog-page">
    <PublicNav />

    <main v-if="!activePost" class="blog-shell">
      <section class="blog-hero">
        <div class="hero-copy">
          <span class="eyebrow">KanLite Blog</span>
          <h1>从安全开始，记录 KanLite 的每一次认真生长</h1>
          <p>这里会沉淀 KanLite 的产品设计、安全架构、工程实现和版本思考。第一篇，我们先聊隐私保护和安全第一。</p>
        </div>
        <div class="hero-panel" aria-hidden="true">
          <div class="panel-row">
            <span></span>
            <span></span>
            <span></span>
          </div>
          <div class="panel-lock">
            <i class="bi bi-shield-lock"></i>
          </div>
          <div class="panel-lines">
            <span></span>
            <span></span>
            <span></span>
          </div>
        </div>
      </section>

      <section class="post-list" aria-label="博客文章列表">
        <article v-for="post in blogPosts" :key="post.slug" class="post-card" @click="openPost(post.slug)">
          <img :src="post.cover" :alt="post.title" class="post-thumb">
          <div class="post-body">
            <div class="post-meta">
              <span>{{ post.category }}</span>
              <span>{{ formatDate(post.date) }}</span>
              <span>{{ post.readingMinutes }} 分钟阅读</span>
            </div>
            <h2>{{ post.title }}</h2>
            <p>{{ post.excerpt }}</p>
            <div class="post-foot">
              <div class="tag-list">
                <span v-for="tag in post.tags" :key="tag">{{ tag }}</span>
              </div>
              <button class="read-link" @click.stop="openPost(post.slug)">
                阅读全文
                <i class="bi bi-arrow-right"></i>
              </button>
            </div>
          </div>
        </article>
      </section>
    </main>

    <main v-else class="article-shell">
      <button class="back-link" @click="goBlog">
        <i class="bi bi-arrow-left"></i>
        返回博客
      </button>

      <article class="article">
        <header class="article-header">
          <div class="article-meta">
            <span>{{ activePost.category }}</span>
            <span>{{ formatDate(activePost.date) }}</span>
            <span>{{ activePost.readingMinutes }} 分钟阅读</span>
          </div>
          <h1>{{ activePost.title }}</h1>
          <p>{{ activePost.excerpt }}</p>
          <img :src="activePost.cover" :alt="activePost.title" class="article-cover">
        </header>
        <div class="article-content" v-html="articleHtml"></div>
      </article>
    </main>
    <PublicFooter />
    <ContactFloat />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { blogPosts, markdownToHtml } from '../data/blog.js'
import PublicNav from '../components/PublicNav.vue'
import PublicFooter from '../components/PublicFooter.vue'
import ContactFloat from '../components/ContactFloat.vue'

const route = useRoute()
const router = useRouter()

const activePost = computed(() => {
  const slug = route.params.slug
  if (!slug) return null
  return blogPosts.find(post => post.slug === slug) || null
})

const articleHtml = computed(() => {
  if (!activePost.value) return ''
  return markdownToHtml(activePost.value.content)
})

const formatDate = (value) => {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  }).format(new Date(value))
}

const openPost = (slug) => {
  router.push(`/blog/${slug}`)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const goBlog = () => {
  router.push('/blog')
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

</script>

<style scoped>
.blog-page {
  min-height: 100vh;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.9) 0%, rgba(245, 247, 253, 0.96) 360px),
    var(--bg-main);
}

.blog-nav {
  position: sticky;
  top: 0;
  z-index: 50;
  background: rgba(255, 255, 255, 0.84);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-bottom: 1px solid var(--border-color);
}

.blog-nav-inner {
  max-width: 1120px;
  height: 60px;
  margin: 0 auto;
  padding: 0 32px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.brand-link {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--text-primary);
  font: inherit;
  font-size: 17px;
  font-weight: 700;
  cursor: pointer;
}

.brand-logo {
  width: auto;
  height: 36px;
  border-radius: 6px;
}

.blog-nav-actions {
  display: flex;
  align-items: center;
  gap: 18px;
}

.text-link {
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  transition: var(--transition);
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
  font-weight: 650;
  cursor: pointer;
  box-shadow: var(--shadow-accent);
}

.blog-shell {
  max-width: 1120px;
  margin: 0 auto;
  padding: 72px 32px 96px;
}

.blog-hero {
  min-height: 360px;
  display: grid;
  grid-template-columns: minmax(0, 1.12fr) minmax(340px, 0.88fr);
  gap: 56px;
  align-items: center;
}

.eyebrow {
  display: inline-flex;
  align-items: center;
  margin-bottom: 18px;
  color: #0B8B62;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.hero-copy h1 {
  max-width: 680px;
  margin: 0;
  color: #101828;
  font-size: 52px;
  line-height: 1.08;
  font-weight: 800;
}

.hero-copy p {
  max-width: 620px;
  margin: 22px 0 0;
  color: var(--text-secondary);
  font-size: 17px;
  line-height: 1.8;
}

.hero-panel {
  min-height: 300px;
  padding: 28px;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: #fff;
  box-shadow: var(--shadow-lg);
}

.panel-row {
  display: flex;
  gap: 10px;
  margin-bottom: 46px;
}

.panel-row span {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #E4E8F5;
}

.panel-row span:nth-child(1) {
  background: #15C47E;
}

.panel-row span:nth-child(2) {
  background: #F5B14C;
}

.panel-row span:nth-child(3) {
  background: #F06464;
}

.panel-lock {
  width: 96px;
  height: 96px;
  margin: 0 auto 36px;
  display: grid;
  place-items: center;
  border-radius: 28px;
  background: rgba(21, 196, 126, 0.1);
  color: #0B8B62;
  font-size: 42px;
}

.panel-lines {
  display: grid;
  gap: 14px;
}

.panel-lines span {
  height: 14px;
  border-radius: 999px;
  background: #EEF2FA;
}

.panel-lines span:nth-child(1) {
  width: 86%;
}

.panel-lines span:nth-child(2) {
  width: 68%;
}

.panel-lines span:nth-child(3) {
  width: 48%;
}

.post-list {
  display: grid;
  gap: 22px;
  margin-top: 28px;
}

.post-card {
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  gap: 28px;
  padding: 18px;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: #fff;
  box-shadow: var(--shadow-sm);
  cursor: pointer;
  transition: var(--transition);
}

.post-card:hover {
  transform: translateY(-3px);
  box-shadow: var(--shadow-lg);
  border-color: rgba(21, 196, 126, 0.32);
}

.post-thumb {
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  border-radius: 6px;
  background: #F5F7FD;
}

.post-body {
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.post-meta,
.article-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 650;
}

.post-meta span:not(:last-child)::after,
.article-meta span:not(:last-child)::after {
  content: "/";
  margin-left: 10px;
  color: #D0D5DD;
}

.post-body h2 {
  margin: 14px 0 10px;
  color: #101828;
  font-size: 25px;
  line-height: 1.28;
}

.post-body p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 15px;
  line-height: 1.75;
}

.post-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin-top: 22px;
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tag-list span {
  padding: 5px 10px;
  border-radius: var(--radius-pill);
  background: rgba(21, 196, 126, 0.1);
  color: #0B8B62;
  font-size: 12px;
  font-weight: 700;
}

.read-link,
.back-link {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: none;
  background: transparent;
  color: var(--accent);
  font: inherit;
  font-size: 14px;
  font-weight: 750;
  cursor: pointer;
  white-space: nowrap;
}

.article-shell {
  max-width: 940px;
  margin: 0 auto;
  padding: 48px 32px 96px;
}

.article {
  margin-top: 24px;
}

.article-header {
  padding-bottom: 28px;
}

.article-header h1 {
  margin: 18px 0 18px;
  color: #101828;
  font-size: 46px;
  line-height: 1.14;
  font-weight: 850;
}

.article-header p {
  max-width: 780px;
  margin: 0;
  color: var(--text-secondary);
  font-size: 18px;
  line-height: 1.78;
}

.article-cover {
  width: 100%;
  margin-top: 34px;
  border-radius: 8px;
  border: 1px solid #E4E8F5;
  box-shadow: var(--shadow-md);
}

.article-content {
  color: #253047;
  font-size: 16.5px;
  line-height: 1.9;
}

.article-content :deep(h1) {
  display: none;
}

.article-content :deep(h2) {
  margin: 48px 0 14px;
  color: #101828;
  font-size: 28px;
  line-height: 1.32;
}

.article-content :deep(h3) {
  margin: 34px 0 12px;
  color: #101828;
  font-size: 21px;
}

.article-content :deep(p) {
  margin: 16px 0;
}

.article-content :deep(ul),
.article-content :deep(ol) {
  margin: 16px 0;
  padding-left: 24px;
}

.article-content :deep(li) {
  margin: 8px 0;
}

.article-content :deep(blockquote) {
  margin: 24px 0;
  padding: 18px 22px;
  border-left: 4px solid #15C47E;
  background: rgba(21, 196, 126, 0.08);
  color: #0E5F45;
  border-radius: 0 8px 8px 0;
  font-weight: 700;
}

.article-content :deep(code) {
  padding: 2px 6px;
  border-radius: 6px;
  background: #EEF2FA;
  color: #1D2B53;
  font-size: 0.92em;
}

.article-content :deep(pre) {
  margin: 20px 0;
  padding: 18px;
  overflow: auto;
  border-radius: 8px;
  background: #101828;
  color: #F8FAFC;
}

.article-content :deep(pre code) {
  padding: 0;
  background: transparent;
  color: inherit;
}

.article-content :deep(strong) {
  color: #101828;
}

.article-content :deep(.article-image) {
  margin: 28px 0;
}

.article-content :deep(.article-image img) {
  display: block;
  width: 100%;
  height: auto;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  box-shadow: var(--shadow-sm);
}

@media (max-width: 860px) {
  .blog-nav-inner,
  .blog-shell,
  .article-shell {
    padding-left: 18px;
    padding-right: 18px;
  }

  .blog-hero {
    grid-template-columns: 1fr;
    gap: 30px;
    padding-top: 8px;
  }

  .hero-copy h1 {
    font-size: 38px;
  }

  .hero-panel {
    min-height: 240px;
  }

  .post-card {
    grid-template-columns: 1fr;
  }

  .post-foot {
    align-items: flex-start;
    flex-direction: column;
  }

  .article-header h1 {
    font-size: 34px;
  }

  .blog-nav-actions {
    gap: 12px;
  }
}

@media (max-width: 560px) {
  .blog-nav-inner {
    height: 56px;
  }

  .text-link {
    display: none;
  }

  .nav-btn {
    padding: 7px 13px;
    font-size: 12px;
  }

  .brand-link span {
    font-size: 16px;
  }

  .blog-shell {
    padding-top: 46px;
  }

  .hero-copy h1 {
    font-size: 32px;
  }

  .hero-copy p,
  .article-header p {
    font-size: 16px;
  }
}
</style>
