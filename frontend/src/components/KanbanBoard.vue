<template>
  <div class="kanban-board">
    <!-- 顶部标题栏 -->
    <div class="board-header">
      <div class="board-title">
        <h1>{{ project?.name || '请选择项目' }}</h1>
        <span class="task-count">{{ tasks.length }} 个任务</span>
      </div>
      <div class="board-actions">
        <button class="btn-add-task" @click="$emit('add-task')">
          <i class="bi bi-plus-lg"></i>
          新建任务
        </button>
      </div>
    </div>

    <!-- 看板列区域 -->
    <div ref="columnsWrapper" class="columns-wrapper">
      <KanbanColumn
        v-for="col in columns"
        :key="col.status"
        :column="col"
        :tasks="getTasksByStatus(col.status)"
        :projectId="project?.id"
        @edit="$emit('edit-task', $event)"
        @delete="$emit('delete-task', $event)"
        @add="(status) => $emit('add-task', status)"
        @task-created="$emit('task-created', $event)"
        @reorder="handleReorder"
        @rename-column="handleRenameColumn"
        @delete-column="handleDeleteColumn"
      />

      <!-- 添加列按钮 -->
      <div class="add-column-trigger" @click="showAddColumn = true">
        <i class="bi bi-plus"></i>
        <span>添加列</span>
      </div>
    </div>

    <!-- 添加列弹窗 -->
    <Teleport to="body">
      <Transition name="fade">
        <div v-if="showAddColumn" class="modal-backdrop-custom" @click.self="showAddColumn = false">
          <Transition name="slide-up">
            <div v-if="showAddColumn" class="add-column-modal">
              <div class="modal-head">
                <h3>添加新列</h3>
                <button class="modal-close" @click="showAddColumn = false">
                  <i class="bi bi-x-lg"></i>
                </button>
              </div>
              <div class="modal-body">
                <div class="form-group">
                  <label>列名称 <span class="required">*</span></label>
                  <input
                    ref="colNameInput"
                    v-model="newColumnName"
                    class="form-ctrl"
                    placeholder="例如：规划中、测试..."
                    maxlength="20"
                    @keydown.enter="createColumn"
                  />
                </div>
                <div class="form-group">
                  <label>颜色</label>
                  <div class="color-picker">
                    <button
                      v-for="c in presetColors"
                      :key="c"
                      class="color-dot"
                      :class="{ active: newColumnColor === c }"
                      :style="{ background: c }"
                      @click="newColumnColor = c"
                    />
                  </div>
                </div>
              </div>
              <div class="modal-footer">
                <button class="btn-cancel" @click="showAddColumn = false">取消</button>
                <button class="btn-submit" :disabled="!newColumnName.trim()" @click="createColumn">
                  添加
                </button>
              </div>
            </div>
          </Transition>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import Sortable from 'sortablejs'
import KanbanColumn from './KanbanColumn.vue'
import { columnApi } from '../api'

const props = defineProps({
  project: { type: Object, default: null },
  tasks: { type: Array, default: () => [] }
})

const emit = defineEmits(['add-task', 'edit-task', 'delete-task', 'reorder', 'task-created'])

// 列数据（从后端获取）
const columns = ref([])

const loadColumns = async () => {
  try {
    const { data } = await columnApi.getAll()
    columns.value = data.data.map(c => ({
      status: c.id,
      label: c.label,
      color: c.color
    }))
  } catch {
    // 后端不可用时 fallback 到默认列
    columns.value = [
      { status: 'todo',   label: '待办',   color: '#6239F6' },
      { status: 'doing',  label: '进行中', color: '#297AF2' },
      { status: 'review', label: '待审核', color: '#8B5CF6' },
      { status: 'done',   label: '已完成', color: '#10B981' }
    ]
  }
}

const columnsWrapper = ref(null)
let columnSortable = null

onMounted(loadColumns)

// 列级拖拽排序
watch(columns, async (val) => {
  if (val.length && columnsWrapper.value) {
    await nextTick()
    initColumnSortable()
  }
})

const initColumnSortable = () => {
  if (columnSortable) {
    columnSortable.destroy()
    columnSortable = null
  }
  if (!columnsWrapper.value) return
  columnSortable = Sortable.create(columnsWrapper.value, {
    animation: 180,
    ghostClass: 'column-sortable-ghost',
    dragClass: 'column-sortable-drag',
    filter: '.add-column-trigger',
    preventOnFilter: true,
    delay: 0,
    delayOnTouchOnly: true,
    onEnd(evt) {
      const { oldIndex, newIndex } = evt
      if (oldIndex === newIndex) return
      // 乐观更新本地顺序
      const moved = columns.value.splice(oldIndex, 1)[0]
      columns.value.splice(newIndex, 0, moved)
      // 同步后端
      const orders = columns.value.map((c, i) => ({
        id: c.status,
        sort_order: i
      }))
      columnApi.reorder(orders).catch(() => loadColumns())
    }
  })
}

onBeforeUnmount(() => {
  columnSortable?.destroy()
})

// 添加列
const showAddColumn = ref(false)
const newColumnName = ref('')
const newColumnColor = ref('#8b8b8b')
const colNameInput = ref(null)
const presetColors = ['#ef4444', '#f59e0b', '#10b981', '#6366f1', '#8b5cf6', '#ec4899', '#06b6d4', '#8b8b8b']

watch(showAddColumn, async (val) => {
  if (val) {
    newColumnName.value = ''
    newColumnColor.value = '#8b8b8b'
    await nextTick()
    colNameInput.value?.focus()
  }
})

const createColumn = async () => {
  if (!newColumnName.value.trim()) return
  try {
    const { data } = await columnApi.create(newColumnName.value.trim(), newColumnColor.value)
    columns.value.push({
      status: data.data.id,
      label: data.data.label,
      color: data.data.color
    })
    showAddColumn.value = false
  } catch {
    // fallback：本地添加
    columns.value.push({
      status: `local_${Date.now()}`,
      label: newColumnName.value.trim(),
      color: newColumnColor.value
    })
    showAddColumn.value = false
  }
}

// 重命名列
const handleRenameColumn = async ({ status, label }) => {
  try {
    await columnApi.update(status, { label })
    const col = columns.value.find(c => c.status === status)
    if (col) col.label = label
  } catch { /* 静默失败 */ }
}

// 删除列
const handleDeleteColumn = async (status) => {
  if (!confirm('确定删除此列？列中的任务将移到「待办」。')) return
  try {
    await columnApi.delete(status)
    columns.value = columns.value.filter(c => c.status !== status)
  } catch {
    columns.value = columns.value.filter(c => c.status !== status)
  }
}

const getTasksByStatus = (status) =>
  props.tasks.filter(t => t.status === status)

const handleReorder = (orders) => emit('reorder', orders)
</script>

<style scoped>
.kanban-board {
  flex: 1;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  padding: 0;
}

.board-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22px 30px 18px 56px;
  background: transparent;
  flex-shrink: 0;
}

.board-title {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.board-title h1 {
  font-size: 20px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
  line-height: 1.2;
}

.task-count {
  font-size: 12px;
  color: var(--text-muted);
  background: var(--bg-hover);
  padding: 3px 10px;
  border-radius: 20px;
  font-weight: 500;
}

.board-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}

.btn-add-task {
  background: var(--accent-gradient);
  color: #fff;
  border: none;
  border-radius: var(--radius-pill);
  padding: 8px 20px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
  transition: var(--transition);
  box-shadow: var(--shadow-accent);
}

.btn-add-task:hover {
  background: var(--accent-gradient-hover);
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(98, 57, 246, 0.35);
}

.columns-wrapper {
  flex: 1;
  display: flex;
  gap: 16px;
  padding: 8px 30px 24px;
  overflow-x: auto;
  overflow-y: hidden;
  align-items: flex-start;
}

.columns-wrapper::-webkit-scrollbar {
  height: 4px;
}

/* 列拖拽样式 */
.column-sortable-ghost {
  opacity: 0.4 !important;
  border: 2px dashed var(--accent) !important;
  box-shadow: none !important;
}

.column-sortable-drag {
  box-shadow: 0 16px 40px rgba(30, 30, 80, 0.18) !important;
  cursor: grabbing !important;
  z-index: 9999 !important;
  transition: none !important;
  transform: rotate(2deg) !important;
}

/* 添加列按钮 */
.add-column-trigger {
  min-width: 200px;
  max-width: 280px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 14px;
  border-radius: var(--radius-md);
  border: 2px dashed var(--border-color);
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: var(--transition);
  background: transparent;
  height: fit-content;
}

.add-column-trigger:hover {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--accent-soft);
}

.add-column-trigger i {
  font-size: 18px;
}

/* 添加列弹窗 */
.add-column-modal {
  background: var(--bg-card);
  border-radius: var(--radius-xl);
  width: 400px;
  max-width: 95vw;
  box-shadow: var(--shadow-lg);
  overflow: hidden;
  border: 1px solid var(--border-color);
}

.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px 16px;
  border-bottom: 1px solid var(--border-color);
}

.modal-head h3 {
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
}

.modal-close {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 5px 7px;
  border-radius: 8px;
  font-size: 14px;
  transition: var(--transition);
}

.modal-close:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.modal-body {
  padding: 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-group label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-secondary);
}

.required {
  color: var(--priority-high);
}

.form-ctrl {
  padding: 10px 13px;
  border: 1.5px solid var(--border-color);
  border-radius: var(--radius-sm);
  font-size: 13.5px;
  color: var(--text-primary);
  background: var(--bg-input);
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
  font-family: inherit;
}

.form-ctrl:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
  background: #fff;
}

.color-picker {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.color-dot {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 3px solid transparent;
  cursor: pointer;
  transition: transform 0.15s, border-color 0.15s;
  padding: 0;
}

.color-dot:hover {
  transform: scale(1.15);
}

.color-dot.active {
  border-color: var(--text-primary);
  transform: scale(1.15);
}

.modal-footer {
  padding: 14px 24px 20px;
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  border-top: 1px solid var(--border-color);
}

.btn-cancel {
  background: var(--bg-hover);
  color: var(--text-secondary);
  border: none;
  border-radius: var(--radius-pill);
  padding: 9px 18px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: var(--transition);
}

.btn-cancel:hover {
  background: var(--border-color);
}

.btn-submit {
  background: var(--accent-gradient);
  color: #fff;
  border: none;
  border-radius: var(--radius-pill);
  padding: 9px 22px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: var(--transition);
  box-shadow: var(--shadow-accent);
}

.btn-submit:hover:not(:disabled) {
  background: var(--accent-gradient-hover);
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(98, 57, 246, 0.35);
}

.btn-submit:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
