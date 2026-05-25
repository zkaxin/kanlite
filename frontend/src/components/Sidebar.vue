<template>
  <div class="sidebar" :class="{ collapsed }">
    <!-- Logo 区域 -->
    <div class="sidebar-logo" @click="router.push('/')">
      <img :src="collapsed ? '/kanlite-fa.png' : '/kanlite-logo.png'" alt="KanLite" class="logo-img">
      <span v-if="!collapsed" class="logo-text">轻看板</span>
    </div>

    <!-- 分割线 -->
    <div class="sidebar-divider"></div>

    <!-- 项目列表 -->
    <div class="sidebar-section">
      <div class="sidebar-section-label">
        <i class="bi bi-folder2"></i>
        <span v-if="!collapsed">我的项目</span>
      </div>
      <div ref="projectListRef" class="project-list">
        <div
          v-for="proj in projects"
          :key="proj.id"
          class="project-item"
          :class="{ active: currentProjectId === proj.id }"
          :data-id="proj.id"
          :title="collapsed ? proj.name : ''"
          @click="$emit('select', proj.id)"
        >
          <span v-if="collapsed" class="project-initial" :style="{ background: getProjectColor(proj.id) }">{{ proj.name.charAt(0) }}</span>
          <div v-else class="project-dot" :style="{ background: getProjectColor(proj.id) }"></div>
          <span v-if="!collapsed" class="project-name">{{ proj.name }}</span>
          <div v-if="!collapsed" class="project-actions" @click.stop>
            <button class="proj-btn" @click="$emit('edit', proj)" title="重命名">
              <i class="bi bi-pencil"></i>
            </button>
            <button class="proj-btn danger" @click="$emit('delete', proj)" title="删除">
              <i class="bi bi-trash"></i>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- 新建项目按钮 -->
    <div class="sidebar-footer">
      <button class="btn-new-project" :title="collapsed ? '新建项目' : ''" @click="$emit('new')">
        <i class="bi bi-plus-circle"></i>
        <span v-if="!collapsed">新建项目</span>
      </button>

      <!-- 导出备份 -->
      <button class="btn-export" :title="collapsed ? '导出备份' : ''" @click="$emit('export')">
        <i class="bi bi-download"></i>
        <span v-if="!collapsed">导出备份</span>
      </button>

      <!-- 优化与反馈 -->
      <a
        class="btn-export sidebar-feedback"
        href="https://wj.qq.com/s2/25197445/10e4/"
        target="_blank"
        rel="noopener noreferrer"
        :title="collapsed ? '优化与反馈' : ''"
      >
        <i class="bi bi-chat-square-text"></i>
        <span v-if="!collapsed">优化与反馈</span>
      </a>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import Sortable from 'sortablejs'
import { useRouter } from 'vue-router'

const props = defineProps({
  projects: { type: Array, default: () => [] },
  currentProjectId: { type: String, default: null },
  collapsed: { type: Boolean, default: false }
})

const router = useRouter()

const emit = defineEmits(['select', 'new', 'edit', 'delete', 'export', 'reorder'])

const COLORS = [
  '#6239F6', '#297AF2', '#8B5CF6', '#10B981',
  '#EC4899', '#F59E0B', '#06B6D4', '#EF4444'
]
// 基于 ID 字符串哈希取颜色（兼容字符串 ID）
const getProjectColor = (id) => {
  let hash = 0
  for (let i = 0; i < String(id).length; i++) {
    hash = ((hash << 5) - hash) + String(id).charCodeAt(i)
    hash |= 0
  }
  return COLORS[Math.abs(hash) % COLORS.length]
}

// 拖拽排序
const projectListRef = ref(null)
let sortableInstance = null

const initSortable = () => {
  if (sortableInstance) {
    sortableInstance.destroy()
    sortableInstance = null
  }
  if (!projectListRef.value) return
  sortableInstance = Sortable.create(projectListRef.value, {
    animation: 160,
    ghostClass: 'project-sortable-ghost',
    dragClass: 'project-sortable-drag',
    onEnd(evt) {
      const { oldIndex, newIndex } = evt
      if (oldIndex === newIndex) return
      // 通知父组件更新顺序
      const newOrder = [...props.projects]
      const moved = newOrder.splice(oldIndex, 1)[0]
      newOrder.splice(newIndex, 0, moved)
      emit('reorder', newOrder.map((p, i) => ({ id: p.id, sort_order: i })))
    }
  })
}

onMounted(() => {
  if (props.projects.length) initSortable()
})

watch(() => props.projects.length, (len) => {
  if (len) initSortable()
})

onBeforeUnmount(() => {
  sortableInstance?.destroy()
})
</script>

<style scoped>
.sidebar {
  width: var(--sidebar-width);
  min-width: var(--sidebar-width);
  height: 100%;
  background: var(--bg-sidebar);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-right: 1px solid var(--border-color);
  transition: width 0.25s ease, min-width 0.25s ease;
}

.sidebar.collapsed {
  width: 56px;
  min-width: 56px;
}

.sidebar-logo {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 22px 20px 18px;
  flex-shrink: 0;
  cursor: pointer;
  justify-content: center;
}

.sidebar.collapsed .sidebar-logo {
  padding: 22px 10px 18px;
}

.sidebar.collapsed .logo-img {
  height: 32px;
}

.logo-img {
  height: 36px;
  width: auto;
  object-fit: contain;
  border-radius: 6px;
  flex-shrink: 0;
}

.logo-text {
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
  letter-spacing: -0.2px;
  white-space: nowrap;
}

.sidebar-divider {
  height: 1px;
  background: var(--border-color);
  margin: 0 16px 14px;
  flex-shrink: 0;
  transition: margin 0.25s ease;
}

.sidebar.collapsed .sidebar-divider {
  margin: 0 10px 14px;
}

.sidebar-section {
  flex: 1;
  overflow-y: auto;
  padding: 0 12px;
  min-height: 0;
}

.sidebar-section-label {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text-sidebar);
  padding: 0 8px 10px;
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.sidebar.collapsed .sidebar-section-label {
  justify-content: center;
  padding: 0 4px 10px;
}

.project-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.project-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: var(--transition);
  position: relative;
}

.sidebar.collapsed .project-item {
  justify-content: center;
  padding: 9px 6px;
}

.sidebar.collapsed .project-dot {
  width: 10px;
  height: 10px;
}

.project-initial {
  width: 20px;
  height: 20px;
  border-radius: 5px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  color: #fff;
  flex-shrink: 0;
  line-height: 1;
}

.project-item.active .project-initial {
  background: var(--accent) !important;
}

.project-item:hover {
  background: var(--bg-hover);
}

.project-item.active {
  background: var(--accent-soft);
}

.project-item.active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 50%;
  background: var(--accent);
  border-radius: 0 3px 3px 0;
}

.project-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

/* 拖拽 ghost / drag 样式 */
.project-sortable-ghost {
  opacity: 0.3;
  background: var(--accent-soft) !important;
  border-radius: var(--radius-sm);
}

.project-sortable-drag {
  background: var(--bg-card) !important;
  box-shadow: 0 8px 24px rgba(30, 30, 80, 0.15) !important;
  border-radius: var(--radius-sm) !important;
  opacity: 1 !important;
}

.project-name {
  flex: 1;
  font-size: 13.5px;
  color: var(--text-sidebar);
  font-weight: 400;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  transition: var(--transition);
}

.project-item.active .project-name {
  color: var(--text-sidebar-active);
  font-weight: 600;
}

.project-actions {
  display: none;
  gap: 2px;
  align-items: center;
  flex-shrink: 0;
}

.project-item:hover .project-actions {
  display: flex;
}

.proj-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 3px 5px;
  border-radius: 5px;
  font-size: 11px;
  line-height: 1;
  transition: var(--transition);
}

.proj-btn:hover {
  background: rgba(30, 30, 80, 0.06);
  color: var(--text-secondary);
}

.proj-btn.danger:hover {
  background: rgba(239, 68, 68, 0.1);
  color: var(--priority-high);
}

.sidebar-footer {
  padding: 14px 12px 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex-shrink: 0;
  border-top: 1px solid var(--border-color);
  transition: padding 0.25s ease;
}

.sidebar.collapsed .sidebar-footer {
  padding: 14px 8px 18px;
  gap: 8px;
}

.btn-new-project {
  width: 100%;
  background: var(--accent-gradient);
  color: #fff;
  border: none;
  border-radius: var(--radius-pill);
  padding: 10px 12px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  transition: var(--transition);
  box-shadow: var(--shadow-accent);
  white-space: nowrap;
}

.btn-new-project:hover {
  background: var(--accent-gradient-hover);
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(98, 57, 246, 0.35);
}

.sidebar.collapsed .btn-new-project {
  padding: 10px;
  border-radius: 12px;
}

.btn-export {
  width: 100%;
  background: none;
  color: var(--text-muted);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-pill);
  padding: 7px 12px;
  font-size: 12px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  transition: var(--transition);
  white-space: nowrap;
  text-decoration: none;
}

.btn-export:hover {
  background: var(--bg-hover);
  color: var(--text-secondary);
  border-color: rgba(98, 57, 246, 0.2);
}

.sidebar.collapsed .btn-export {
  padding: 8px;
  border-radius: 10px;
  border-color: var(--border-color);
}

.project-item-enter-active,
.project-item-leave-active {
  transition: all 0.2s ease;
}
.project-item-enter-from,
.project-item-leave-to {
  opacity: 0;
  transform: translateX(-8px);
}
</style>
