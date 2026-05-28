<template>
  <div class="changelog-page">
    <PublicNav />

    <main class="changelog-shell">
      <section class="changelog-hero">
        <span class="eyebrow">Release Notes</span>
        <h1>版本更新</h1>
        <p>记录 KanLite 每一次重要更新：从基础看板、Sprint、一人一库，到加密存储、任务详情和子卡片能力。</p>
      </section>

      <div class="changelog-layout">
        <aside class="release-index">
          <p>版本索引 <small>{{ pageRangeText }}</small></p>
          <a
            v-for="release in changelogVersions"
            :key="release.version"
            href="#"
            @click.prevent="jumpToRelease(release)"
          >
            <span>v{{ release.version }}</span>
            <small>{{ release.date }}</small>
          </a>
        </aside>

        <section class="release-list" aria-label="版本更新列表">
          <article
            v-for="release in pagedVersions"
            :id="`v-${release.version.replaceAll('.', '-')}`"
            :key="release.version"
            class="release-card"
          >
            <header class="release-header">
              <div>
                <div class="release-meta">
                  <span>{{ release.date }}</span>
                  <strong v-if="release.badge">{{ release.badge }}</strong>
                </div>
                <h2>v{{ release.version }}</h2>
                <p>{{ release.summary }}</p>
              </div>
            </header>
            <div class="release-content" v-html="release.html"></div>
          </article>

          <nav v-if="totalPages > 1" class="pagination" aria-label="版本更新分页">
            <button :disabled="currentPage === 1" @click="goPage(currentPage - 1)">
              <i class="bi bi-chevron-left"></i>
              上一页
            </button>
            <div class="page-list">
              <button
                v-for="page in totalPages"
                :key="page"
                :class="{ active: currentPage === page }"
                @click="goPage(page)"
              >
                {{ page }}
              </button>
            </div>
            <button :disabled="currentPage === totalPages" @click="goPage(currentPage + 1)">
              下一页
              <i class="bi bi-chevron-right"></i>
            </button>
          </nav>
        </section>
      </div>
    </main>
    <PublicFooter />
    <ContactFloat />
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { changelogVersions } from '../data/changelog.js'
import PublicNav from '../components/PublicNav.vue'
import PublicFooter from '../components/PublicFooter.vue'
import ContactFloat from '../components/ContactFloat.vue'
const pageSize = 10
const currentPage = ref(1)

const totalPages = computed(() => Math.max(1, Math.ceil(changelogVersions.length / pageSize)))

const pagedVersions = computed(() => {
  const start = (currentPage.value - 1) * pageSize
  return changelogVersions.slice(start, start + pageSize)
})

const pageRangeText = computed(() => {
  const start = (currentPage.value - 1) * pageSize + 1
  const end = Math.min(currentPage.value * pageSize, changelogVersions.length)
  return `${start}-${end} / ${changelogVersions.length}`
})

const goPage = (page) => {
  currentPage.value = Math.min(Math.max(page, 1), totalPages.value)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const jumpToRelease = async (release) => {
  const index = changelogVersions.findIndex(item => item.version === release.version)
  if (index < 0) return
  currentPage.value = Math.floor(index / pageSize) + 1
  await new Promise(resolve => requestAnimationFrame(resolve))
  document
    .getElementById(`v-${release.version.replaceAll('.', '-')}`)
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

</script>

<style scoped>
.changelog-page {
  min-height: 100vh;
  background: var(--bg-main);
  color: var(--text-primary);
}

.changelog-nav {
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
  font-weight: 750;
  cursor: pointer;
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
  cursor: pointer;
  box-shadow: var(--shadow-accent);
}

.changelog-shell {
  max-width: 1120px;
  margin: 0 auto;
  padding: 76px 32px 96px;
}

.changelog-hero {
  max-width: 760px;
  margin-bottom: 42px;
}

.eyebrow {
  color: var(--accent);
  font-size: 13px;
  font-weight: 850;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.changelog-hero h1 {
  margin: 16px 0;
  color: #101828;
  font-size: 52px;
  line-height: 1.08;
}

.changelog-hero p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 17px;
  line-height: 1.8;
}

.changelog-layout {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 36px;
  align-items: start;
}

.release-index {
  padding: 12px;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.88);
  box-shadow: var(--shadow-xs);
}

.release-index p {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0 0 10px;
  padding: 8px 8px 10px;
  border-bottom: 1px solid #EEF2FA;
  color: #101828;
  font-size: 13px;
  font-weight: 850;
}

.release-index p small {
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.release-index a {
  display: grid;
  gap: 2px;
  padding: 9px 10px;
  border-radius: 7px;
  color: var(--text-secondary);
  text-decoration: none;
  transition: var(--transition);
}

.release-index a:hover {
  background: rgba(98, 57, 246, 0.07);
  color: var(--accent);
}

.release-index span {
  font-size: 13px;
  font-weight: 800;
}

.release-index small {
  color: var(--text-muted);
  font-size: 11.5px;
}

.release-list {
  display: grid;
  gap: 18px;
}

.release-card {
  scroll-margin-top: 88px;
  padding: 24px;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
  background: #fff;
  box-shadow: var(--shadow-sm);
}

.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-top: 8px;
  padding: 18px 0 0;
}

.pagination button {
  min-width: 38px;
  height: 38px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 0 14px;
  border: 1px solid #E4E8F5;
  border-radius: var(--radius-pill);
  background: #fff;
  color: var(--text-secondary);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: var(--transition);
}

.pagination button:hover:not(:disabled),
.pagination button.active {
  border-color: rgba(98, 57, 246, 0.28);
  background: rgba(98, 57, 246, 0.07);
  color: var(--accent);
}

.pagination button:disabled {
  cursor: not-allowed;
  opacity: 0.42;
}

.page-list {
  display: flex;
  align-items: center;
  gap: 6px;
}

.page-list button {
  padding: 0;
}

.release-header {
  padding-bottom: 16px;
  border-bottom: 1px solid #EEF2FA;
}

.release-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 700;
}

.release-meta strong {
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  background: rgba(21, 196, 126, 0.1);
  color: #0B8B62;
  font-size: 12px;
}

.release-header h2 {
  margin: 10px 0 8px;
  color: #101828;
  font-size: 31px;
}

.release-header p {
  margin: 0;
  color: var(--text-secondary);
  font-size: 15px;
  line-height: 1.7;
}

.release-content {
  padding-top: 12px;
  color: #253047;
  font-size: 15.5px;
  line-height: 1.85;
}

.release-content :deep(h3) {
  margin: 22px 0 10px;
  color: #101828;
  font-size: 18px;
}

.release-content :deep(ul) {
  margin: 10px 0 0;
  padding-left: 20px;
}

.release-content :deep(li) {
  margin: 8px 0;
}

.release-content :deep(strong) {
  color: #101828;
  font-weight: 800;
}

.release-content :deep(code) {
  padding: 2px 6px;
  border-radius: 6px;
  background: #EEF2FA;
  color: #1D2B53;
  font-size: 0.92em;
}

.release-content :deep(pre) {
  margin: 16px 0;
  padding: 16px;
  overflow: auto;
  border-radius: 8px;
  background: #101828;
  color: #F8FAFC;
}

.release-content :deep(pre code) {
  padding: 0;
  background: transparent;
  color: inherit;
}

.release-content :deep(.changelog-table) {
  margin: 16px 0;
  overflow-x: auto;
  border: 1px solid #E4E8F5;
  border-radius: 8px;
}

.release-content :deep(table) {
  width: 100%;
  border-collapse: collapse;
}

.release-content :deep(th),
.release-content :deep(td) {
  padding: 12px 14px;
  border-bottom: 1px solid #EEF2FA;
  text-align: left;
  vertical-align: top;
}

.release-content :deep(th) {
  background: #F8FAFF;
  color: #101828;
  font-weight: 800;
}

@media (max-width: 860px) {
  .nav-inner,
  .changelog-shell {
    padding-left: 18px;
    padding-right: 18px;
  }

  .changelog-layout {
    grid-template-columns: 1fr;
  }

  .release-index {
    position: static;
  }

  .changelog-hero h1 {
    font-size: 38px;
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

  .release-card {
    padding: 18px;
  }

  .pagination {
    flex-wrap: wrap;
  }
}
</style>
