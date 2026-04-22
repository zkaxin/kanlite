<template>
  <div class="task-card" :class="[`priority-border-${task.priority}`, { 'task-completed': (task.progress ?? 0) >= 100 }]" @click="handleCardClick">
    <!-- 优先级标签 -->
    <div class="card-meta">
      <span class="priority-badge" :class="`priority-${task.priority}`">
        <i :class="priorityIcon[task.priority]"></i>
        {{ priorityMap[task.priority] }}
      </span>
      <span v-if="(task.progress ?? 0) >= 100" class="completed-badge">
        <i class="bi bi-check-circle-fill"></i> 已完成
      </span>
      <span v-else-if="task.progress > 0" class="progress-text">{{ task.progress }}%</span>
      <span class="card-time">{{ formatDate(task.created_at) }}</span>
    </div>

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

    <!-- 完成时间 -->
    <div v-if="task.completed_at && (task.progress ?? 0) >= 100" class="completed-time">
      <i class="bi bi-clock"></i> 完成于 {{ formatCompletedTime(task.completed_at) }}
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
  return `${d.getMonth() + 1}/${d.getDate()}`
}

const formatCompletedTime = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = n => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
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

.card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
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

.card-time {
  font-size: 10.5px;
  color: var(--text-muted);
}

.completed-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10.5px;
  font-weight: 600;
  color: #10B981;
  background: rgba(16, 185, 129, 0.1);
  padding: 1px 7px;
  border-radius: 20px;
}

.progress-text {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--accent);
  background: var(--accent-soft);
  padding: 1px 7px;
  border-radius: 20px;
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
  margin-bottom: 6px;
}

.progress-bar-bg {
  width: 100%;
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

.completed-time {
  font-size: 10.5px;
  color: #10B981;
  display: flex;
  align-items: center;
  gap: 3px;
  margin-bottom: 6px;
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
