<template>
  <nav class="public-nav">
    <div class="nav-inner">
      <div class="nav-left">
        <button class="nav-logo" title="首页" @click="goHome">
          <img src="/kanlite-logo.png" alt="KanLite" class="nav-logo-img">
          <span class="logo-text">轻看板</span>
        </button>
        <div class="nav-menu">
          <button class="nav-link nav-link-button" @click="goHome">首页</button>
          <router-link to="/blog" class="nav-link">博客</router-link>
          <div
            class="knowledge-switcher"
            :class="{ 'has-open': showKnowledgeDropdown }"
            @mouseenter="showKnowledgeDropdown = true"
            @mouseleave="showKnowledgeDropdown = false"
          >
            <button class="nav-link nav-link-button" @focus="showKnowledgeDropdown = true">
              知识库
            </button>
            <transition name="dropdown">
              <div v-if="showKnowledgeDropdown" class="knowledge-dropdown">
                <div class="switcher-option" @click="goKnowledgeArticle('what-is-scrum')">
                  <span class="option-label">什么是Scrum？</span>
                  <i class="bi bi-arrow-right-short option-check"></i>
                </div>
              </div>
            </transition>
          </div>
          <router-link to="/changelog" class="nav-link">版本更新</router-link>
          <router-link to="/about" class="nav-link">关于</router-link>
        </div>
      </div>
      <div class="nav-actions">
        <button class="nav-btn" @click="goKanban">
          进入看板
          <i class="bi bi-arrow-right"></i>
        </button>
      </div>
    </div>
  </nav>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const showKnowledgeDropdown = ref(false)

const goHome = () => {
  showKnowledgeDropdown.value = false
  router.push('/')
}

const goKanban = () => {
  router.push('/kanban')
}

const goKnowledgeArticle = (slug) => {
  showKnowledgeDropdown.value = false
  router.push(`/knowledge/${slug}`)
}
</script>

<style scoped>
.public-nav {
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
  gap: 24px;
}

.nav-left {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 44px;
}

.nav-logo {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  font-family: inherit;
}

.nav-logo:hover .logo-text {
  color: var(--accent);
}

.nav-logo-img {
  height: 36px;
  width: auto;
  object-fit: contain;
  border-radius: 6px;
}

.logo-text {
  font-size: 17px;
  font-weight: 700;
  color: var(--text-primary);
}

.nav-menu,
.nav-actions {
  display: flex;
  align-items: center;
}

.nav-menu {
  gap: 4px;
}

.nav-actions {
  gap: 12px;
  margin-left: auto;
}

.nav-link {
  display: inline-flex;
  align-items: center;
  min-height: 34px;
  padding: 0 12px;
  border-radius: var(--radius-pill);
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 650;
  line-height: 1;
  text-decoration: none;
  transition: var(--transition);
}

.nav-link:hover {
  background: rgba(98, 57, 246, 0.06);
  color: var(--accent);
}

.nav-link-button {
  border: none;
  background: transparent;
  cursor: pointer;
  font-family: inherit;
}

.knowledge-switcher {
  position: relative;
  display: flex;
  align-items: center;
}

.knowledge-switcher::after {
  content: "";
  position: absolute;
  left: -8px;
  right: -8px;
  top: 100%;
  height: 14px;
}

.knowledge-dropdown {
  position: absolute;
  top: calc(100% + 8px);
  left: 50%;
  min-width: 178px;
  transform: translateX(-50%);
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.1), 0 2px 8px rgba(0, 0, 0, 0.04);
  padding: 6px;
  z-index: 300;
}

.switcher-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: var(--transition);
}

.switcher-option:hover {
  background: var(--accent-soft);
}

.option-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
}

.option-check {
  font-size: 15px;
  color: var(--accent);
}

.dropdown-enter-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.dropdown-leave-active {
  transition: opacity 0.12s ease, transform 0.12s ease;
}

.knowledge-dropdown.dropdown-enter-from {
  opacity: 0;
  transform: translateX(-50%) translateY(-6px) scale(0.97);
}

.knowledge-dropdown.dropdown-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(-4px) scale(0.98);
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

@media (max-width: 768px) {
  .nav-inner {
    padding: 0 16px;
  }

  .logo-text {
    display: none;
  }

  .nav-left {
    gap: 18px;
  }

  .nav-menu {
    display: none;
  }

  .nav-btn {
    padding: 7px 14px;
    font-size: 12px;
  }
}
</style>
