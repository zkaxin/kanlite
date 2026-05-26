<template>
  <div class="kanban-board">
    <!-- 顶部标题栏 -->
    <div class="board-header">
      <div class="board-left">
        <div class="board-title">
          <h1>{{ project?.name || '请选择项目' }}</h1>
          <span class="task-count">{{ tasks.length }} 个任务</span>
        </div>
        <div class="board-filters">
          <!-- 年份选择 -->
          <FilterSelect
            :model-value="selectedYear"
            :options="availableYears.map(y => ({ value: y, label: String(y) }))"
            prefix-icon="bi bi-calendar3"
            @update:model-value="$emit('change-year', Number($event))"
          />
          <!-- Sprint 选择 -->
          <FilterSelect
            :model-value="selectedSprintId"
            :options="yearSprints.map(s => ({ value: s.id, label: s.name }))"
            prefix-icon="bi bi-lightning"
            deletable
            @update:model-value="$emit('change-sprint', $event)"
            @delete-item="handleDeleteSprint"
          />
          <!-- Sprint 目标（可点击编辑） -->
          <span
            v-if="!editingGoal"
            class="sprint-goal"
            :class="{ 'is-empty': !currentSprintGoal }"
            :title="currentSprintGoal ? '点击编辑目标' : '点击添加Sprint目标'"
            @click="startEditGoal"
          >{{ currentSprintGoal || '点击添加Sprint目标' }}</span>
          <input
            v-else
            ref="goalInputRef"
            v-model="editingGoalText"
            class="sprint-goal-input"
            placeholder="输入 Sprint 目标..."
            :style="{ width: goalInputWidth + 'px' }"
            @input="resizeGoalInput"
            @blur="saveGoal"
            @keydown.enter="saveGoal"
            @keydown.escape="cancelEditGoal"
          />
          <button
            v-if="!editingGoal"
            class="btn-edit-goal"
            title="编辑目标"
            @click="startEditGoal"
          >
            <i class="bi bi-pencil"></i>
          </button>
        </div>
      </div>
      <button class="btn-add-sprint" @click="showSprintModal = true">
        <i class="bi bi-plus-lg"></i>
        新建Sprint
      </button>

      <!-- 用户头像 + 下拉菜单 -->
      <div class="user-avatar-wrapper" ref="userMenuRef">
        <div
          class="user-avatar"
          :style="userAvatarStyle"
          @click.stop="toggleUserMenu"
          :title="displayName"
        >
          <img v-if="userAvatarUrl" :src="userAvatarUrl" class="user-avatar-img" @error="handleAvatarError($event)" />
          <span v-else>{{ avatarLetter }}</span>
        </div>
        <!-- 下拉菜单 -->
        <Transition name="dropdown">
          <div v-if="showUserMenu" class="user-menu">
            <div class="user-menu-header">
              <div
                class="user-menu-avatar"
                :style="userAvatarStyle"
              >
                <img v-if="userAvatarUrl" :src="userAvatarUrl" class="user-avatar-img" @error="handleAvatarError($event)" />
                <span v-else>{{ avatarLetter }}</span>
              </div>
              <div class="user-menu-info">
                <span class="user-menu-name">{{ displayName }}</span>
                <span class="user-menu-email">{{ userEmail }}</span>
              </div>
            </div>
            <div class="user-menu-divider"></div>
            <button class="user-menu-item" @click="goSettings">
              <i class="bi bi-gear"></i>
              个人设置
            </button>
            <button v-if="isAdminUser" class="user-menu-item" @click="goAdminDashboard">
              <i class="bi bi-speedometer2"></i>
              管理员 Dashboard
            </button>
            <button class="user-menu-item logout" @click="handleLogout">
              <i class="bi bi-box-arrow-right"></i>
              退出登录
            </button>
          </div>
        </Transition>
      </div>
    </div>

    <!-- 看板列区域 -->
    <div ref="columnsWrapper" class="columns-wrapper">
      <KanbanColumn
        v-for="col in columnsList"
        :key="col.status"
        :column="col"
        :tasks="getTasksByStatus(col.status)"
        :projectId="project?.id"
        :sprintId="selectedSprintId"
        :projectTagLabels="projectTagLabels"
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

    <!-- 新建 Sprint 弹窗 -->
    <Teleport to="body">
      <Transition name="fade">
        <div v-if="showSprintModal" class="modal-backdrop-custom" @click.self="showSprintModal = false">
          <Transition name="slide-up">
            <div v-if="showSprintModal" class="add-sprint-modal">
              <div class="modal-head">
                <h3>新建 Sprint</h3>
                <button class="modal-close" @click="showSprintModal = false">
                  <i class="bi bi-x-lg"></i>
                </button>
              </div>
              <div class="modal-body">
                <div class="form-group">
                  <label>结束日期 <span class="required">*</span></label>
                  <div class="date-input-wrapper">
                    <input
                      ref="sprintDateInput"
                      :value="sprintForm.end_date"
                      type="text"
                      class="form-ctrl"
                      readonly
                      placeholder="请选择日期"
                      @click="toggleDatePicker"
                    />
                    <i class="bi bi-calendar3 date-icon" @click="toggleDatePicker"></i>
                    <div v-if="datePickerVisible" class="calendar-dropdown">
                      <div ref="calendarEl" class="vcal-container"></div>
                    </div>
                  </div>
                </div>
                <div class="form-group">
                  <label>Sprint 名称</label>
                  <input
                    v-model="sprintForm.name"
                    class="form-ctrl"
                    placeholder="留空自动生成"
                  />
                </div>
                <div class="form-group">
                  <label>Sprint 目标</label>
                  <textarea
                    v-model="sprintForm.goal"
                    class="form-ctrl"
                    placeholder="描述本次 Sprint 的目标..."
                    rows="2"
                  ></textarea>
                </div>
                <div class="form-group">
                  <label class="toggle-label">
                    <span>复制未完成卡片</span>
                    <div class="toggle-switch" :class="{ active: sprintForm.copy_incomplete }" @click="sprintForm.copy_incomplete = !sprintForm.copy_incomplete">
                      <div class="toggle-thumb"></div>
                    </div>
                  </label>
                  <span class="toggle-hint">从上一个 Sprint 复制所有未完成的任务</span>
                </div>
              </div>
              <div class="modal-footer">
                <button class="btn-cancel" @click="showSprintModal = false">取消</button>
                <button class="btn-submit" :disabled="!sprintForm.end_date" @click="createSprint">
                  创建
                </button>
              </div>
            </div>
          </Transition>
        </div>
      </Transition>
    </Teleport>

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

  <!-- 删除列确认弹窗 -->
  <ConfirmModal
    :visible="confirmModal.visible"
    :title="confirmModal.title"
    :message="confirmModal.message"
    :confirmText="confirmModal.confirmText"
    @confirm="confirmModal.onConfirm && confirmModal.onConfirm()"
    @cancel="confirmModal.visible = false"
  />
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch, reactive } from 'vue'
import { useRouter } from 'vue-router'
import Sortable from 'sortablejs'
import KanbanColumn from './KanbanColumn.vue'
import { useAuthStore } from '../stores/auth.js'
import { isAdminEmail } from '../utils/admin.js'

const router = useRouter()
const auth = useAuthStore()

// ==================== 用户头像 ====================
const avatarColors = computed(() => auth.avatarColors)
const avatarLetter = computed(() => auth.avatarLetter)
const displayName = computed(() => auth.displayName)
const userEmail = computed(() => auth.user?.email || '')
const userAvatarUrl = computed(() => auth.user?.avatar_url || '')
const isAdminUser = computed(() => isAdminEmail(userEmail.value))

const userAvatarStyle = computed(() => ({
  background: userAvatarUrl.value ? 'none' : `linear-gradient(135deg, ${avatarColors.value[0]}, ${avatarColors.value[1]})`
}))

function handleAvatarError(e) {
  e.target.style.display = 'none'
}

const showUserMenu = ref(false)
const userMenuRef = ref(null)

const toggleUserMenu = () => {
  showUserMenu.value = !showUserMenu.value
}

const handleClickOutside = (e) => {
  if (userMenuRef.value && !userMenuRef.value.contains(e.target)) {
    showUserMenu.value = false
  }
}

const handleLogout = async () => {
  showUserMenu.value = false
  await auth.logout()
  router.push('/login')
}

const goSettings = () => {
  showUserMenu.value = false
  router.push('/settings')
}

const goAdminDashboard = () => {
  showUserMenu.value = false
  router.push('/admin/dashboard')
}

import ConfirmModal from './ConfirmModal.vue'
import FilterSelect from './FilterSelect.vue'
import { columnApi } from '../api'
import { Calendar } from 'vanilla-calendar-pro'
import 'vanilla-calendar-pro/styles/index.css'
import 'vanilla-calendar-pro/styles/layout.css'

const props = defineProps({
  project: { type: Object, default: null },
  tasks: { type: Array, default: () => [] },
  sprints: { type: Array, default: () => [] },
  selectedSprintId: { type: String, default: null },
  selectedYear: { type: Number, default: new Date().getFullYear() },
  availableYears: { type: Array, default: () => [] },
  sprintColumns: { type: Array, default: () => [] }
})

const emit = defineEmits([
  'add-task', 'edit-task', 'delete-task', 'reorder', 'task-created',
  'change-year', 'change-sprint', 'create-sprint', 'delete-sprint', 'columns-changed',
  'update-sprint-goal'
])

// 通用确认弹窗状态
const confirmModal = reactive({
  visible: false,
  title: '',
  message: '',
  confirmText: '确定',
  onConfirm: null
})

// 当前年份的 Sprint 列表
const yearSprints = computed(() =>
  props.sprints.filter(s => new Date(s.end_date).getFullYear() === props.selectedYear)
)

// 项目级标签文字（从 project.tag_labels 字段解析）
const projectTagLabels = computed(() => {
  try {
    const raw = props.project?.tag_labels
    if (!raw) return {}
    return typeof raw === 'object' ? raw : JSON.parse(raw)
  } catch { return {} }
})

// 当前选中 Sprint 的目标
const currentSprintGoal = computed(() => {
  const s = props.sprints.find(sp => sp.id === props.selectedSprintId)
  return s?.goal?.trim() || ''
})

// 列数据由当前 Sprint 独立持有。
const columns = computed(() => {
  if (!props.sprintColumns?.length) return []
  return [...props.sprintColumns]
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map(c => ({
      status: c.id,
      label: c.label,
      color: c.color
    }))
})

// 列数据可变副本（用于拖拽乐观更新）
const columnsList = ref([])

const syncColumnsToList = () => {
  columnsList.value = columns.value.map(c => ({ ...c }))
}

const loadColumns = async () => {
  if (props.sprintColumns?.length) {
    syncColumnsToList()
    return
  }
  if (!props.selectedSprintId) {
    columnsList.value = []
    return
  }
  try {
    const { data } = await columnApi.getAll(props.selectedSprintId)
    columnsList.value = data.data.map(c => ({
      status: c.id,
      label: c.label,
      color: c.color
    }))
  } catch {
    columnsList.value = []
  }
}

const columnsWrapper = ref(null)
let columnSortable = null

onMounted(() => {
  loadColumns()
  document.addEventListener('click', closeDatePicker)
  document.addEventListener('click', handleClickOutside)
})

// 列级拖拽排序
watch(columnsList, async (val) => {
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
    filter: 'input, textarea, button, .inline-add-card, .add-card-area, .task-card-actions, .col-menu-btn, .col-title-input, .add-column-trigger',
    // Nested column controls remain interactive while column dragging stays available elsewhere.
    preventOnFilter: false,
    delay: 0,
    delayOnTouchOnly: true,
    onEnd(evt) {
      const { oldIndex, newIndex } = evt
      if (oldIndex === newIndex) return
      // 乐观更新本地顺序
      const moved = columnsList.value.splice(oldIndex, 1)[0]
      columnsList.value.splice(newIndex, 0, moved)
      // 同步后端
      const orders = columnsList.value.map((c, i) => ({
        id: c.status,
        sort_order: i
      }))
      columnApi.reorder(props.selectedSprintId, orders).catch(() => loadColumns())
    }
  })
}

onBeforeUnmount(() => {
  columnSortable?.destroy()
  document.removeEventListener('click', closeDatePicker)
  document.removeEventListener('click', handleClickOutside)
  destroyCalendar()
})

// ==================== 新建 Sprint 弹窗 ====================
const showSprintModal = ref(false)
const sprintDateInput = ref(null)
const calendarEl = ref(null)
const datePickerVisible = ref(false)
let calendarInstance = null

const sprintForm = ref({
  end_date: '',
  name: '',
  goal: '',
  copy_incomplete: false
})

// 根据 end_date 自动生成名称
const generateSprintName = (dateStr) => {
  if (!dateStr) return
  const d = new Date(dateStr)
  const yy = String(d.getFullYear()).slice(2)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  sprintForm.value.name = `Sprint-${yy}${mm}${dd}`
}

const formatDate = (d) => {
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const toggleDatePicker = async () => {
  datePickerVisible.value = !datePickerVisible.value
  if (datePickerVisible.value) {
    await nextTick()
    initCalendar()
  } else {
    destroyCalendar()
  }
}

const initCalendar = () => {
  destroyCalendar()
  if (!calendarEl.value) return

  const initialDate = sprintForm.value.end_date

  calendarInstance = new Calendar(calendarEl.value, {
    locale: 'zh',
    type: 'default',
    disableDatesPast: true,
    selectedTheme: 'light',
    selectedDates: initialDate ? [initialDate] : [],
    onClickDate(self, e) {
      const date = self.context.selectedDates[0]
      if (!date) return
      const formatted = formatDate(new Date(date))
      sprintForm.value.end_date = formatted
      generateSprintName(formatted)
      datePickerVisible.value = false
      destroyCalendar()
    }
  })
  calendarInstance.init()
}

const destroyCalendar = () => {
  if (calendarInstance) {
    calendarInstance.destroy()
    calendarInstance = null
  }
}

const closeDatePicker = (e) => {
  const wrapper = e.target.closest('.date-input-wrapper')
  if (!wrapper) {
    datePickerVisible.value = false
    destroyCalendar()
  }
}

watch(showSprintModal, async (val) => {
  if (val) {
    sprintForm.value = { end_date: '', name: '', goal: '', copy_incomplete: false }
    datePickerVisible.value = false
    destroyCalendar()
    await nextTick()
    sprintDateInput.value?.focus()
  } else {
    datePickerVisible.value = false
    destroyCalendar()
  }
})

// ==================== Sprint 目标即时编辑 ====================
const editingGoal = ref(false)
const editingGoalText = ref('')
const goalInputRef = ref(null)
const goalInputWidth = ref(300) // 默认宽度
const GOAL_INPUT_MIN_W = 300
const GOAL_INPUT_MAX_W = 600

// 基于 input 自身的 scrollWidth 测量内容实际渲染宽度，动态调整
const resizeGoalInput = () => {
  const el = goalInputRef.value
  if (!el) return
  // scrollWidth 反映内容的真实渲染宽度（含文字 + padding）
  const contentW = el.scrollWidth
  let w = Math.max(GOAL_INPUT_MIN_W, contentW)
  if (w > GOAL_INPUT_MAX_W) w = GOAL_INPUT_MAX_W
  goalInputWidth.value = w
}

const startEditGoal = () => {
  const s = props.sprints.find(sp => sp.id === props.selectedSprintId)
  editingGoalText.value = s?.goal?.trim() || ''
  // 先设为默认宽度，下一帧测量后修正
  goalInputWidth.value = GOAL_INPUT_MIN_W
  editingGoal.value = true
  nextTick(() => {
    goalInputRef.value?.focus()
    // 渲染后根据实际内容重新计算宽度
    resizeGoalInput()
  })
}

const saveGoal = async () => {
  if (!editingGoal.value) return
  const newText = editingGoalText.value.trim()
  // 调用 sprintApi 更新 goal（通过 emit 到父组件）
  emit('update-sprint-goal', { id: props.selectedSprintId, goal: newText })
  editingGoal.value = false
}

const cancelEditGoal = () => {
  editingGoal.value = false
}

const createSprint = () => {
  if (!sprintForm.value.end_date) return
  emit('create-sprint', { ...sprintForm.value })
  showSprintModal.value = false
}

// ==================== 添加列 ====================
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
  if (!newColumnName.value.trim() || !props.selectedSprintId) return
  try {
    await columnApi.create(props.selectedSprintId, newColumnName.value.trim(), newColumnColor.value)
    emit('columns-changed')
    showAddColumn.value = false
  } catch {
    showAddColumn.value = false
  }
}

// 重命名列
const handleRenameColumn = async ({ status, label }) => {
  if (!props.selectedSprintId) return
  try {
    await columnApi.update(props.selectedSprintId, status, { label })
    emit('columns-changed')
  } catch { /* 静默失败 */ }
}

// 删除列
const handleDeleteColumn = (status) => {
  const col = columnsList.value.find(c => c.status === status)
  const label = col?.label || '此'
  confirmModal.title = '删除列'
  confirmModal.message = `确定删除「${label}」列？该列中的所有卡片将一并删除，操作不可撤销。`
  confirmModal.confirmText = '删除'
  confirmModal.onConfirm = async () => {
    confirmModal.visible = false
    try {
      await columnApi.delete(props.selectedSprintId, status)
      emit('columns-changed')
    } catch { /* 静默失败 */ }
  }
  confirmModal.visible = true
}

// 删除 Sprint
const handleDeleteSprint = (sprintOpt) => {
  const sprintName = sprintOpt.label || '该'
  const sprintId = sprintOpt.value
  // 查该 Sprint 下的任务数
  const taskCount = props.tasks.filter(t => t.sprint_id === sprintId).length
  confirmModal.title = '删除 Sprint'
  confirmModal.message = `确定删除「${sprintName}」？该迭代下的 ${taskCount} 张卡片将全部删除，操作不可撤销。`
  confirmModal.confirmText = '删除'
  confirmModal.onConfirm = async () => {
    confirmModal.visible = false
    emit('delete-sprint', { id: sprintId, name: sprintName })
  }
  confirmModal.visible = true
}

const getTasksByStatus = (status) =>
  props.tasks.filter(t => t.status === status).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))

const handleReorder = (orders) => emit('reorder', orders)

// 列变更后同步列表
watch(() => [props.selectedSprintId, props.sprintColumns], () => {
  syncColumnsToList()
}, { deep: true })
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

.board-left {
  display: flex;
  align-items: center;
  gap: 16px;
  flex: 1;
  min-width: 0;
}

.board-title {
  display: flex;
  align-items: baseline;
  gap: 12px;
  flex-shrink: 0;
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

/* 筛选栏 */
.board-filters {
  display: flex;
  align-items: center;
  gap: 6px;
}

.sprint-goal {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--text-muted);
  max-width: 600px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 4px 10px 4px 10px;
  border-left: 2px solid var(--border-color);
  margin-left: 2px;
  cursor: pointer;
  transition: all 0.15s;
}

/* 空目标态：保持 300px 热区 */
.sprint-goal.is-empty {
  min-width: 300px;
  font-style: italic;
  color: var(--text-tertiary);
}

.sprint-goal:hover {
  color: var(--text-secondary);
  background: var(--bg-hover);
  border-left-color: var(--accent);
}

.sprint-goal-input {
  display: inline-flex;
  align-items: center;
  font-size: 12px;
  padding: 3px 8px;
  border: 1.5px solid var(--accent);
  border-radius: 6px;
  outline: none;
  min-width: 300px;
  max-width: 600px;
  margin-left: 2px;
  font-family: inherit;
  color: var(--text-primary);
  background: #fff;
  box-shadow: 0 0 0 2px var(--accent-soft, #f0edff);
}

.sprint-goal-input::placeholder {
  color: var(--text-tertiary);
}

.btn-edit-goal {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--text-tertiary);
  cursor: pointer;
  font-size: 12px;
  transition: all 0.15s;
  flex-shrink: 0;
  opacity: 0;
}

/* 悬浮在目标热区上时显示编辑按钮 */
.sprint-goal:hover ~ .btn-edit-goal,
.btn-edit-goal:hover {
  opacity: 1 !important;
  color: var(--accent);
  background: var(--accent-soft, #f0edff);
}

.btn-add-sprint {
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
  flex-shrink: 0;
}

.btn-add-sprint:hover {
  background: var(--accent-gradient-hover);
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(98, 57, 246, 0.35);
}

/* ==================== 用户头像 ==================== */
.user-avatar-wrapper {
  position: relative;
  margin-left: 12px;
  flex-shrink: 0;
}

.user-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: transform 0.15s, box-shadow 0.15s;
  box-shadow: 0 4px 12px rgba(98, 57, 246, 0.2);
  user-select: none;
  overflow: hidden;
}

.user-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.user-avatar:hover {
  transform: scale(1.08);
  box-shadow: 0 6px 18px rgba(98, 57, 246, 0.3);
}

.user-menu {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 220px;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.06);
  z-index: 1000;
  overflow: hidden;
}

.user-menu-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
}

.user-menu-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
}

.user-menu-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.user-menu-name {
  font-size: 14px;
  font-weight: 600;
  color: #333;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.user-menu-email {
  font-size: 11px;
  color: #999;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.user-menu-divider {
  height: 1px;
  background: #f0f0f0;
  margin: 0 12px;
}

.user-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 10px 16px;
  border: none;
  background: none;
  font-size: 13px;
  color: #555;
  cursor: pointer;
  transition: background 0.15s;
}

.user-menu-item:hover {
  background: #f8f8f8;
}

.user-menu-item.logout {
  color: #e74c3c;
}

.user-menu-item.logout:hover {
  background: #fef2f2;
}

/* 下拉菜单动画 */
.dropdown-enter-active,
.dropdown-leave-active {
  transition: opacity 0.15s, transform 0.15s;
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.95);
}

.columns-wrapper {
  flex: 1;
  display: flex;
  gap: 16px;
  padding: 8px 30px 24px;
  overflow-x: auto;
  overflow-y: hidden;
  align-items: stretch;
  min-height: 0;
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

/* 弹窗通用 */
.modal-backdrop-custom {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  backdrop-filter: blur(2px);
}

.add-sprint-modal,
.add-column-modal {
  background: var(--bg-card);
  border-radius: var(--radius-xl);
  width: 420px;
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

.date-input-wrapper {
  position: relative;
}

.date-input-wrapper .form-ctrl {
  width: 100%;
  padding-right: 36px;
  cursor: pointer;
  background: var(--bg-input);
}

.date-icon {
  position: absolute;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-tertiary);
  font-size: 16px;
  cursor: pointer;
  pointer-events: auto;
  z-index: 2;
}

.calendar-dropdown {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 100;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.08);
  padding: 8px;
  animation: calendarFadeIn 0.2s ease;
}

@keyframes calendarFadeIn {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}

/* Vanilla Calendar 样式定制 */
.vcal-container :deep(.vc) {
  --vc-font-family: inherit;
  width: 290px;
}

.vcal-container :deep(.vc-header) {
  padding: 4px 2px 8px;
}

.vcal-container :deep(.vc-header__content) {
  font-weight: 700;
  font-size: 14px;
  color: var(--text-primary);
}

.vcal-container :deep(.vc-day) {
  border-radius: 8px;
  font-size: 13px;
  transition: all 0.15s;
}

.vcal-container :deep(.vc-day:hover) {
  background: var(--accent-soft, #f0edff);
}

.vcal-container :deep(.vc-day--selected) {
  background: var(--accent-gradient, linear-gradient(135deg, #6239F6, #297AF2));
  color: #fff;
  font-weight: 600;
}

.vcal-container :deep(.vc-day--disabled) {
  opacity: 0.35;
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

/* Toggle 开关 */
.toggle-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.toggle-switch {
  width: 40px;
  height: 22px;
  border-radius: 11px;
  background: var(--border-color);
  cursor: pointer;
  position: relative;
  transition: background 0.2s;
  flex-shrink: 0;
}

.toggle-switch.active {
  background: var(--accent);
}

.toggle-thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  position: absolute;
  top: 2px;
  left: 2px;
  transition: transform 0.2s;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15);
}

.toggle-switch.active .toggle-thumb {
  transform: translateX(18px);
}

.toggle-hint {
  font-size: 11px;
  color: var(--text-muted);
  margin-top: -2px;
}
</style>
