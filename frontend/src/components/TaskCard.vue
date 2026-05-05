<template>
  <div class="task-card" :class="[`priority-border-${task.priority}`, { 'task-completed': (task.progress ?? 0) >= 100 }]" @click="handleCardClick">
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

    <!-- 优先级 -->
    <div class="card-tags">
      <span class="priority-badge" :class="`priority-${task.priority}`">
        <i :class="priorityIcon[task.priority]"></i>
        {{ priorityMap[task.priority] }}
      </span>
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

    <!-- 操作按钮 -->
    <div class="task-card-actions">
      <button class="card-btn" @click.stop="$emit('edit', task)" title="编辑">
        <i class="bi bi-pencil"></i>
      </button>
      <button class="card-btn danger" @click.stop="$emit('delete', task)" title="删除">
        <i class="bi bi-trash"></i>
      </button>
    </div>
  </div>
</template>

<script setup>
const props = defineProps({
  task: { type: Object, required: true }
})

const emit = defineEmits(['edit', 'delete'])

const handleCardClick = () => {
  if (window.__kanban_dragging) return
  emit('edit', props.task)
}

const priorityMap = { high: '高', medium: '中', low: '低' }
const priorityIcon = {
  high: 'bi bi-exclamation-circle-fill',
  medium: 'bi bi-dash-circle-fill',
  low: 'bi bi-arrow-down-circle'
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

.task-card.priority-border-high   { border-left-color: var(--priority-high); }
.task-card.priority-border-medium { border-left-color: var(--priority-medium); }
.task-card.priority-border-low    { border-left-color: var(--priority-low); }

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

.priority-high {
  background: rgba(239, 68, 68, 0.1);
  color: var(--priority-high);
}

.priority-medium {
  background: rgba(245, 158, 11, 0.1);
  color: var(--priority-medium);
}

.priority-low {
  background: rgba(157, 158, 169, 0.12);
  color: var(--priority-low);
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

.task-card-actions {
  display: none;
  gap: 4px;
  justify-content: flex-end;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--border-color);
}

.task-card:hover .task-card-actions {
  display: flex;
}

.card-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 3px 7px;
  border-radius: 6px;
  font-size: 11.5px;
  transition: var(--transition);
}

.card-btn:hover {
  background: var(--accent-soft);
  color: var(--accent);
}

.card-btn.danger:hover {
  background: rgba(239, 68, 68, 0.1);
  color: var(--priority-high);
}
</style>
