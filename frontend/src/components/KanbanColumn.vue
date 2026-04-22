<template>
  <div class="kanban-column">
    <!-- 列头 -->
    <div class="column-header">
      <div class="col-title-wrap">
        <span class="col-dot" :style="{ background: column.color }"></span>
        <!-- 编辑模式 -->
        <input
          v-if="editingTitle"
          ref="titleInput"
          v-model="editLabel"
          class="col-title-input"
          @blur="saveTitle"
          @keydown.enter="saveTitle"
          @keydown.esc="cancelEdit"
        />
        <!-- 展示模式 -->
        <span v-else class="col-label" @click="startEdit">{{ column.label }}</span>
        <span class="col-badge">{{ tasks.length }}</span>
      </div>
      <button class="col-menu-btn" @click="$emit('delete-column', column.status)" title="删除此列">
        <i class="bi bi-three-dots"></i>
      </button>
    </div>

    <!-- 任务卡片列表（可拖拽） -->
    <div
      ref="listEl"
      class="task-list"
      :data-status="column.status"
    >
      <TaskCard
        v-for="task in tasks"
        :key="task.id"
        :task="task"
        :data-id="task.id"
        @edit="$emit('edit', task)"
        @delete="$emit('delete', task)"
      />
      <!-- 空状态 -->
      <div v-if="tasks.length === 0" class="empty-col">
        <i class="bi bi-inbox" style="font-size:22px;opacity:.25;"></i>
        <span>拖拽任务到这里</span>
      </div>
    </div>

    <!-- 列底部添加卡片按钮 -->
    <button class="add-card-btn" @click="$emit('add', column.status)">
      <i class="bi bi-plus"></i>
      添加卡片
    </button>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import Sortable from 'sortablejs'
import TaskCard from './TaskCard.vue'

const props = defineProps({
  column: { type: Object, required: true },
  tasks: { type: Array, default: () => [] }
})

const emit = defineEmits(['edit', 'delete', 'add', 'reorder', 'rename-column', 'delete-column'])

const listEl = ref(null)
const titleInput = ref(null)
const editingTitle = ref(false)
const editLabel = ref('')
let sortable = null

// 列标题编辑
const startEdit = () => {
  editLabel.value = props.column.label
  editingTitle.value = true
  nextTick(() => {
    titleInput.value?.focus()
    titleInput.value?.select()
  })
}

const saveTitle = () => {
  const newLabel = editLabel.value.trim()
  if (newLabel && newLabel !== props.column.label) {
    emit('rename-column', { status: props.column.status, label: newLabel })
  }
  editingTitle.value = false
}

const cancelEdit = () => {
  editingTitle.value = false
}

// 拖拽排序
onMounted(() => {
  if (!listEl.value) return
  sortable = Sortable.create(listEl.value, {
    group: 'kanban',
    animation: 100,
    ghostClass: 'sortable-ghost',
    dragClass: 'sortable-drag',
    chosenClass: 'sortable-chosen',
    swapThreshold: 0.15,
    invertedSwapThreshold: 0.8,
    direction: 'horizontal',
    filter: '.task-card-actions, .add-card-btn, .col-menu-btn, .col-title-input',
    preventOnFilter: true,
    delay: 0,
    delayOnTouchOnly: true,
    touchStartThreshold: 3,
    onStart(evt) {
      window.__kanban_dragging = true
      document.querySelectorAll('.add-card-btn').forEach(el => el.style.pointerEvents = 'none')
      document.querySelectorAll('.empty-col').forEach(el => el.style.pointerEvents = 'none')
    },
    onMove(evt) {
      // 高亮当前悬停的列
      document.querySelectorAll('.kanban-column.drag-over').forEach(el => el.classList.remove('drag-over'))
      const targetCol = evt.to.closest('.kanban-column')
      if (targetCol) targetCol.classList.add('drag-over')
      return true
    },
    onEnd(evt) {
      document.querySelectorAll('.kanban-column.drag-over').forEach(el => el.classList.remove('drag-over'))
      document.querySelectorAll('.add-card-btn').forEach(el => el.style.pointerEvents = '')
      document.querySelectorAll('.empty-col').forEach(el => el.style.pointerEvents = '')
      setTimeout(() => { window.__kanban_dragging = false }, 50)
      const targetList = evt.to
      const targetStatus = targetList.dataset.status
      const orders = []
      targetList.querySelectorAll('[data-id]').forEach((el, index) => {
        const id = parseInt(el.dataset.id)
        if (id) {
          orders.push({ id, status: targetStatus, sort_order: index })
        }
      })
      if (evt.from !== evt.to) {
        const srcList = evt.from
        const srcStatus = srcList.dataset.status
        srcList.querySelectorAll('[data-id]').forEach((el, index) => {
          const id = parseInt(el.dataset.id)
          if (id) {
            orders.push({ id, status: srcStatus, sort_order: index })
          }
        })
      }
      emit('reorder', orders)
    }
  })
})

onBeforeUnmount(() => {
  sortable?.destroy()
})
</script>

<style scoped>
.kanban-column {
  flex: 1;
  min-width: 260px;
  max-width: 340px;
  display: flex;
  flex-direction: column;
  background: var(--bg-column);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-color);
  overflow: visible;
}

.column-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px 12px;
  border-bottom: 1px solid var(--border-color);
  flex-shrink: 0;
}

.col-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.col-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

.col-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  cursor: pointer;
  padding: 2px 4px;
  border-radius: 4px;
  transition: background 0.15s;
  white-space: nowrap;
}

.col-label:hover {
  background: var(--bg-hover);
}

.col-title-input {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  background: var(--bg-input);
  border: 1.5px solid var(--accent);
  border-radius: 6px;
  padding: 2px 6px;
  outline: none;
  box-shadow: 0 0 0 3px var(--accent-soft);
  width: 100px;
  font-family: inherit;
}

.col-badge {
  font-size: 11px;
  font-weight: 600;
  background: var(--bg-hover);
  color: var(--text-secondary);
  padding: 2px 8px;
  border-radius: 20px;
  flex-shrink: 0;
}

.col-menu-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 4px 6px;
  border-radius: 6px;
  font-size: 16px;
  line-height: 1;
  transition: var(--transition);
  flex-shrink: 0;
}

.col-menu-btn:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.task-list {
  flex: 1;
  overflow-y: auto;
  overflow-x: visible;
  padding: 12px 12px 4px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 100px;
}

.empty-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 36px 0;
  color: var(--text-muted);
  font-size: 12px;
  pointer-events: none;
}

.add-card-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px;
  margin: 4px 8px 10px;
  background: none;
  border: none;
  border-radius: var(--radius-sm);
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: var(--transition);
  text-align: left;
  width: calc(100% - 16px);
}

.add-card-btn:hover {
  background: var(--bg-hover);
  color: var(--accent);
}

.add-card-btn i {
  font-size: 15px;
}
</style>
