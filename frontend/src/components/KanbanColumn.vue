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
      <div class="col-menu-wrap" ref="menuRef">
        <button class="col-menu-btn" @click.stop="toggleMenu" title="更多操作">
          <i class="bi bi-three-dots"></i>
        </button>
        <Transition name="col-menu">
          <div v-if="menuOpen" class="col-dropdown">
            <button
              class="col-dropdown-item danger"
              @click.stop="handleDelete"
            >
              <i class="bi bi-trash3"></i>
              删除此列
            </button>
          </div>
        </Transition>
      </div>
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
        :projectTagLabels="projectTagLabels"
        :data-id="task.id"
        @edit="$emit('edit', task)"
        @delete="$emit('delete', task)"
      />
      <!-- 空状态 -->
      <div v-if="tasks.length === 0" class="empty-col">
        <i class="bi bi-inbox" style="font-size:22px;opacity:.25;"></i>
        <span>拖拽任务到这里</span>
      </div>
      <!-- 列底部添加卡片 -->
      <div class="add-card-area" :class="{ 'is-active': isAdding }">
        <!-- 编辑态：行内输入框 -->
        <div v-if="isAdding" class="inline-add-card">
          <textarea
            ref="addInput"
            v-model="newTitle"
            class="inline-add-input"
            placeholder="输入任务标题，Enter 添加…"
            rows="1"
            @keydown="onAddKeydown"
            @input="autoResize"
            @focusout="onAddFocusOut"
          />
        </div>
        <!-- 展开态：点击按钮 -->
        <button v-else class="add-card-btn" @click="startAdd">
          <i class="bi bi-plus"></i>
          添加卡片
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import Sortable from 'sortablejs'
import TaskCard from './TaskCard.vue'
import { taskApi } from '../api'

const props = defineProps({
  column: { type: Object, required: true },
  tasks: { type: Array, default: () => [] },
  projectId: { type: String, default: null },
  sprintId: { type: String, default: null },
  projectTagLabels: { type: Object, default: () => ({}) }
})

const emit = defineEmits(['edit', 'delete', 'add', 'reorder', 'rename-column', 'delete-column', 'task-created'])

const listEl = ref(null)
const titleInput = ref(null)
const addInput = ref(null)
const menuRef = ref(null)
const editingTitle = ref(false)
const editLabel = ref('')
const isAdding = ref(false)
const newTitle = ref('')
const menuOpen = ref(false)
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

// 列菜单
const toggleMenu = () => {
  menuOpen.value = !menuOpen.value
}

const closeMenu = () => {
  menuOpen.value = false
}

const handleDelete = () => {
  closeMenu()
  emit('delete-column', props.column.status)
}

// 点击外部关闭菜单
onMounted(() => {
  document.addEventListener('click', (e) => {
    if (menuRef.value && !menuRef.value.contains(e.target)) {
      closeMenu()
    }
  })
})

// 行内添加任务
const startAdd = () => {
  isAdding.value = true
  newTitle.value = ''
  nextTick(() => {
    addInput.value?.focus()
    // 确保激活状态的文本框完全可见（浏览器绘制后滚动）
    requestAnimationFrame(() => {
      if (listEl.value) {
        listEl.value.scrollTop = listEl.value.scrollHeight - listEl.value.clientHeight
      }
    })
  })
}

const cancelAdd = () => {
  isAdding.value = false
  newTitle.value = ''
}

const autoResize = () => {
  const el = addInput.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = Math.min(el.scrollHeight, 120) + 'px'
}

const onAddKeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    submitAdd()
  } else if (e.key === 'Escape') {
    e.preventDefault()
    cancelAdd()
  }
}

const onAddFocusOut = (e) => {
  // 延迟检测，避免点击 textarea 内部触发 blur 后误关
  setTimeout(() => {
    // 如果焦点还在编辑区内则不关闭
    if (addInput.value === document.activeElement) return
    // 有内容则提交，否则直接取消
    if (newTitle.value.trim()) {
      submitAdd()
    } else {
      cancelAdd()
    }
  }, 100)
}

const submitAdd = async () => {
  const title = newTitle.value.trim().replace(/\n/g, ' ')
  if (!title) return
  try {
    const sort_order = props.tasks.length
    const { data } = await taskApi.create({
      project_id: props.projectId,
      sprint_id: props.sprintId,
      title,
      status: props.column.status,
      sort_order
    })
    emit('task-created', data.data)
    isAdding.value = false
    newTitle.value = ''
  } catch {
    // 创建失败，保留编辑态让用户重试
  }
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
    direction: 'vertical',
    filter: 'input, textarea, button, .task-card-actions, .add-card-btn, .add-card-area, .col-menu-btn, .col-title-input, .inline-add-card',
    // Filter form controls out of dragging without preventing their native focus/input events.
    preventOnFilter: false,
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
        const id = el.dataset.id
        if (id) {
          orders.push({ id, status: targetStatus, sort_order: index })
        }
      })
      if (evt.from !== evt.to) {
        const srcList = evt.from
        const srcStatus = srcList.dataset.status
        srcList.querySelectorAll('[data-id]').forEach((el, index) => {
          const id = el.dataset.id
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
  overflow: hidden;
  min-height: 0;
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

/* 列菜单下拉 */
.col-menu-wrap {
  position: relative;
  flex-shrink: 0;
}

.col-dropdown {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  min-width: 140px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
  z-index: 300;
  overflow: hidden;
  padding: 4px;
}

.col-dropdown-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 12px;
  border: none;
  border-radius: 6px;
  background: none;
  font-size: 13px;
  font-weight: 500;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.15s;
  text-align: left;
  white-space: nowrap;
}

.col-dropdown-item:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.col-dropdown-item.danger:hover {
  background: rgba(239, 68, 68, 0.08);
  color: var(--priority-high);
}

.col-dropdown-item i {
  font-size: 14px;
}

/* 菜单动画 */
.col-menu-enter-active,
.col-menu-leave-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
  transform-origin: top right;
}

.col-menu-enter-from,
.col-menu-leave-to {
  opacity: 0;
  transform: scaleY(0.9) translateY(-4px);
}

.task-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: visible;
  padding: 12px 12px 4px;
  display: flex;
  flex-direction: column;
  gap: 6px;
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

.add-card-area {
  padding: 4px 0 0;
}

.add-card-area.is-active {
  padding-bottom: 5px;
}

.add-card-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 12px;
  background: none;
  border: none;
  border-radius: var(--radius-sm);
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: var(--transition);
  text-align: left;
  width: 100%;
}

.add-card-btn:hover {
  background: var(--bg-hover);
  color: var(--accent);
}

.add-card-btn i {
  font-size: 15px;
}

/* 行内添加编辑区 */
.inline-add-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px;
  background: var(--bg-card);
  border: 1.5px solid var(--accent);
  border-radius: var(--radius-sm);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.inline-add-input {
  width: 100%;
  border: none;
  outline: none;
  font-size: 13px;
  font-family: inherit;
  color: var(--text-primary);
  background: transparent;
  resize: none;
  line-height: 1.5;
  min-height: 36px;
  max-height: 120px;
  overflow-y: auto;
}

.inline-add-input::placeholder {
  color: var(--text-muted);
}
</style>
