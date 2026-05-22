<template>
  <div class="task-card" :class="{ 'task-completed': (task.progress ?? 0) >= 100 }" @click="handleCardClick">
    <!-- 标题 -->
    <div class="card-title" :class="{ 'title-completed': (task.progress ?? 0) >= 100 }">{{ task.title }}</div>

    <!-- 描述 -->
    <div v-if="task.desc" class="card-desc text-truncate-2">{{ task.desc }}</div>

    <!-- 进度条 -->
    <div v-if="(task.progress ?? 0) > 0" class="card-progress">
      <div class="progress-bar-bg">
        <div
          class="progress-bar-fill"
          :class="{ 'progress-100': (task.progress ?? 0) >= 100 }"
          :style="{ width: `${task.progress}%` }"
        ></div>
      </div>
    </div>

    <!-- 进度百分比 + 评论数 -->
    <div v-if="(task.progress ?? 0) > 0 || (task.comment_count ?? 0) > 0" class="card-info-row">
      <span v-if="(task.progress ?? 0) > 0" class="info-tag progress-info">
        <i class="bi bi-bar-chart"></i> {{ task.progress >= 100 ? '已完成' : `${task.progress}%` }}
      </span>
      <span v-if="(task.comment_count ?? 0) > 0" class="info-tag comment-info">
        <i class="bi bi-chat-dots"></i> {{ task.comment_count }}
      </span>
    </div>

    <!-- 优先级 + 标签行 -->
    <div v-if="task.priority || parsedTags.length" class="card-tags">
      <span v-if="task.priority" class="priority-badge" :class="`priority-${task.priority.toLowerCase()}`">
        {{ task.priority }}
      </span>
      <span
        v-for="tag in parsedTags"
        :key="tag"
        class="card-tag-chip"
        :style="{ background: tag }"
      >{{ tagLabel(tag) }}</span>
    </div>

    <!-- 底部时间 -->
    <div class="card-time-row">
      <span class="card-time"><i class="bi bi-calendar3"></i> {{ formatDate(task.created_at) }}</span>
      <div class="time-right">
        <span v-if="task.due_date && !((task.progress ?? 0) >= 100 && task.completed_at)" class="due-date" :class="{ 'due-overdue': isOverdue(task.due_date) }">
          <i :class="isOverdue(task.due_date) ? 'bi bi-exclamation-triangle-fill' : 'bi bi-calendar-check'"></i>
          {{ formatDueDate(task.due_date) }}
        </span>
        <span v-if="task.completed_at && (task.progress ?? 0) >= 100" class="completed-time-inline">
          <i class="bi bi-check-circle"></i> {{ formatCompletedTime(task.completed_at) }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  task: { type: Object, required: true },
  projectTagLabels: { type: Object, default: () => ({}) }
})

const emit = defineEmits(['edit', 'delete'])

const handleCardClick = () => {
  if (window.__kanban_dragging) return
  emit('edit', props.task)
}

// 解析 tags 字段（后端存 JSON 字符串）
const parsedTags = computed(() => {
  try {
    const raw = props.task.tags
    if (!raw) return []
    const arr = Array.isArray(raw) ? raw : JSON.parse(raw)
    // 过滤无效值：只保留非空字符串且以 # 开头的颜色值
    return Array.isArray(arr) ? arr.filter(t => t && typeof t === 'string' && t.startsWith('#')) : []
  } catch { return [] }
})

// 获取颜色对应的标签文字
const tagLabel = (color) => {
  return props.projectTagLabels?.[color] || ''
}

const formatDate = (dt) => {
  if (!dt) return ''
  const d = new Date(dt)
  const pad = n => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const formatCompletedTime = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = n => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const formatDueDate = (dateStr) => {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  const pad = n => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}/${d.getDate()}`
}

const isOverdue = (dateStr) => {
  if (!dateStr || !dateStr.trim()) return false
  const due = new Date(dateStr)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return due < today
}
</script>

<style scoped>
.task-card {
  background: var(--bg-card);
  border-radius: var(--radius-md);
  padding: 14px 14px 12px;
  cursor: grab;
  position: relative;
  border: 1px solid var(--border-color);
  border-left: 3px solid transparent;
  user-select: none;
  -webkit-user-drag: element;
}

.task-card.task-completed {
  opacity: 0.85;
}

.task-card.task-completed:hover {
  opacity: 1;
}

.task-card:hover {
  border-color: rgba(98, 57, 246, 0.2);
  box-shadow: 0 2px 8px rgba(30, 30, 80, 0.06);
}

.sortable-chosen .task-card,
.sortable-ghost,
.sortable-drag {
  transition: none !important;
  transform: none !important;
}

.task-card:active {
  cursor: grabbing;
}

.title-completed {
  text-decoration: line-through;
  color: var(--text-muted);
}

.card-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text-primary);
  line-height: 1.45;
  margin-bottom: 6px;
}

.card-desc {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.55;
  margin-bottom: 8px;
}

.card-progress {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.progress-bar-bg {
  flex: 1;
  height: 4px;
  background: var(--bg-hover);
  border-radius: 4px;
  overflow: hidden;
}

.progress-bar-fill {
  height: 100%;
  border-radius: 4px;
  background: var(--accent-gradient);
  transition: width 0.3s ease;
}

.progress-bar-fill.progress-100 {
  background: linear-gradient(90deg, #10B981, #34D399);
}

.card-info-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.info-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10.5px;
  font-weight: 500;
}

.info-tag i {
  font-size: 11px;
}

.progress-info {
  color: var(--accent);
}

.comment-info {
  color: var(--text-secondary);
}

.card-tags {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.priority-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 20px;
}

.priority-p0 {
  background: #FEE2E2;
  color: #DC2626;
}

.priority-p1 {
  background: #FEE2E2;
  color: #EF4444;
}

.priority-p2 {
  background: #FEF3C7;
  color: #F59E0B;
}

.priority-p3 {
  background: #F0FDF4;
  color: #22C55E;
}

.footer-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10.5px;
  font-weight: 500;
  color: var(--text-muted);
}

.footer-tag i {
  font-size: 11px;
}

.comment-tag {
  color: var(--text-secondary);
}

.card-time-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.time-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.card-time {
  font-size: 10.5px;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.completed-time-inline {
  font-size: 10.5px;
  color: #10B981;
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.due-date {
  font-size: 10.5px;
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.due-date i {
  font-size: 11px;
}

.due-overdue {
  color: var(--priority-high);
  font-weight: 600;
}

/* 卡片中的颜色标签 */
.card-tag-chip {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 600;
  color: rgba(255,255,255,0.95);
  text-shadow: 0 1px 2px rgba(0,0,0,0.2);
  white-space: nowrap;
  min-width: 18px;
}
</style>
