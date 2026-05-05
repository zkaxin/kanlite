<template>
  <div class="landing-wrapper">
    <!-- 统一导航栏 -->
    <nav class="landing-nav">
      <div class="nav-inner">
        <div class="nav-logo">
          <img src="/kanlite-logo.png" alt="KanLite" class="nav-logo-img">
          <span class="logo-text">轻看板</span>
        </div>
        <div class="nav-actions">
          <!-- 版本切换 -->
          <div class="version-switcher" :class="{ 'has-open': showDropdown }" ref="switcherRef">
            <span class="switcher-label"><i class="bi bi-layers"></i></span>
            <button class="switcher-trigger" @click="showDropdown = !showDropdown">
              <span class="switcher-current">{{ currentLabel }}</span>
              <i class="bi" :class="showDropdown ? 'bi-chevron-up' : 'bi-chevron-down'"></i>
            </button>
            <!-- 自定义下拉面板 -->
            <transition name="dropdown">
              <div v-if="showDropdown" class="switcher-dropdown">
                <div
                  v-for="v in versions"
                  :key="v.key"
                  class="switcher-option"
                  :class="{ active: currentVersion === v.key }"
                  @click="selectVersion(v.key)"
                >
                  <span class="option-label">{{ v.label }}</span>
                  <i v-if="currentVersion === v.key" class="bi bi-check2 option-check"></i>
                </div>
              </div>
            </transition>
          </div>
          <!-- 进入看板 -->
          <button class="nav-btn" @click="goKanban">
            进入看板
            <i class="bi bi-arrow-right"></i>
          </button>
        </div>
      </div>
    </nav>

    <!-- 版本内容 -->
    <transition name="landing-fade" mode="out-in">
      <LandingV1 v-if="currentVersion === 'v1'" key="v1" />
      <LandingV2 v-else-if="currentVersion === 'v2'" key="v2" />
      <LandingV3 v-else-if="currentVersion === 'v3'" key="v3" />
    </transition>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import LandingV1 from '../components/LandingV1.vue'
import LandingV2 from '../components/LandingV2.vue'
import LandingV3 from '../components/LandingV3.vue'

const router = useRouter()

const currentVersion = ref('v3')
const showDropdown = ref(false)
const switcherRef = ref(null)

const versions = [
  { key: 'v3', label: 'v0.16.0 一人一库' },
  { key: 'v2', label: 'v0.7.0 Sprint 迭代' },
  { key: 'v1', label: 'v0.2.0 基础看板' }
]

const currentLabel = computed(() => {
  return versions.find(v => v.key === currentVersion.value)?.label || ''
})

const selectVersion = (key) => {
  currentVersion.value = key
  showDropdown.value = false
}

const goKanban = () => {
  router.push('/kanban')
}

// 点击外部关闭下拉
const handleClickOutside = (e) => {
  if (switcherRef.value && !switcherRef.value.contains(e.target)) {
    showDropdown.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleClickOutside)
})
</script>

<style scoped>
.landing-wrapper {
  position: relative;
}

/* ==================== 统一导航栏 ==================== */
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
  letter-spacing: -0.3px;
}

.nav-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* ==================== 版本切换（内嵌导航栏） ==================== */
.version-switcher {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 8px 5px 12px;
  background: var(--bg-main);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-pill);
}

.version-switcher.has-open {
  border-color: rgba(98, 57, 246, 0.3);
  box-shadow: 0 0 0 2px rgba(98, 57, 246, 0.08);
}

.switcher-label {
  font-size: 13px;
  color: var(--accent);
  display: flex;
  align-items: center;
}

.switcher-trigger {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 3px 6px;
  background: transparent;
  border: none;
  border-radius: var(--radius-pill);
  cursor: pointer;
  outline: none;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-primary);
  transition: var(--transition);
}

.switcher-trigger:hover {
  color: var(--accent);
}

.switcher-trigger i {
  font-size: 11px;
  color: var(--text-muted);
  transition: transform 0.2s;
}

/* 下拉面板 */
.switcher-dropdown {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  min-width: 180px;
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

.switcher-option.active {
  background: rgba(98, 57, 246, 0.06);
}

.option-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--text-primary);
}

.switcher-option.active .option-label {
  font-weight: 650;
  color: var(--accent);
}

.option-check {
  font-size: 15px;
  color: var(--accent);
}

/* 下拉动画 */
.dropdown-enter-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.dropdown-leave-active {
  transition: opacity 0.12s ease, transform 0.12s ease;
}

.dropdown-enter-from {
  opacity: 0;
  transform: translateY(-6px) scale(0.97);
}

.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}

/* ==================== 进入看板按钮 ==================== */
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

/* ==================== 版本切换动画 ==================== */
.landing-fade-enter-active,
.landing-fade-leave-active {
  transition: opacity 0.25s ease;
}

.landing-fade-enter-from,
.landing-fade-leave-to {
  opacity: 0;
}

/* ==================== 响应式 ==================== */
@media (max-width: 768px) {
  .nav-inner {
    padding: 0 16px;
  }

  .nav-actions {
    gap: 8px;
  }

  .version-switcher {
    padding: 4px 6px 4px 10px;
  }

  .switcher-label {
    font-size: 12px;
  }

  .switcher-select {
    font-size: 11.5px;
    min-width: 90px;
  }

  .nav-btn {
    padding: 7px 14px;
    font-size: 12px;
  }

  .nav-btn span.btn-label {
    display: none;
  }
}
</style>
