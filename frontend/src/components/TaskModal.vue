<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="visible" class="modal-backdrop-custom" @click.self="handleClose">
        <Transition name="slide-up">
          <div v-if="visible" class="task-modal">
            <!-- 弹窗头 -->
            <div class="modal-head">
              <h3>{{ isEdit ? '任务详情' : '新建任务' }}</h3>
              <button class="modal-close" @click="handleClose">
                <i class="bi bi-x-lg"></i>
              </button>
            </div>

            <!-- 新建模式：标题 + 计划完成时间 + 回车创建 -->
            <div v-if="!isEdit" class="modal-body">
              <div class="form-group title-group">
                <input
                  ref="titleInput"
                  v-model="form.title"
                  class="form-ctrl title-input"
                  placeholder="输入任务标题后回车创建..."
                  maxlength="100"
                  @keydown.enter.prevent="createTask"
                />
                <span v-if="errors.title" class="err-msg">{{ errors.title }}</span>
              </div>

              <!-- 新建时也显示计划完成时间 -->
              <div class="form-group">
                <label>计划完成时间</label>
                <div class="date-input-wrapper">
                  <input
                    :value="form.due_date"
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
            </div>

            <!-- 编辑模式：各字段即时保存 -->
            <div v-else class="modal-body">
              <!-- 标题（blur 保存） -->
              <div class="form-group title-group">
                <div class="inline-edit-wrap">
                  <input
                    ref="titleInput"
                    v-model="form.title"
                    class="form-ctrl title-input"
                    placeholder="输入任务标题..."
                    maxlength="100"
                    @blur="saveField('title')"
                    @keydown.enter="$event.target.blur()"
                  />
                  <span v-if="savingField === 'title'" class="field-saving field-saving-title"><i class="bi bi-arrow-clockwise spin"></i></span>
                </div>
              </div>

              <!-- 描述（blur 保存） -->
              <div class="form-group">
                <label>描述</label>
                <div class="inline-edit-wrap">
                  <textarea
                    v-model="form.desc"
                    class="form-ctrl desc-input"
                    placeholder="任务描述、备注..."
                    rows="3"
                    maxlength="500"
                    @blur="saveField('desc')"
                  ></textarea>
                </div>
              </div>

              <!-- 计划完成时间 + 优先级（change 即时保存） -->
              <div class="form-row">
                <div class="form-group flex-1">
                  <label>计划完成时间</label>
                  <div class="date-input-wrapper">
                    <input
                      :value="form.due_date"
                      type="text"
                      class="form-ctrl date-field"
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
                <div class="form-group flex-1">
                  <label>优先级</label>
                  <select v-model="form.priority" class="form-ctrl" @change="saveField('priority')">
                    <option value="high">🔴 高</option>
                    <option value="medium">🟡 中</option>
                    <option value="low">⚪ 低</option>
                  </select>
                </div>
              </div>

              <!-- 进度条（拖拽结束保存） -->
              <div class="form-group">
                <label>
                  进度
                  <span class="progress-value" :class="{ 'progress-done': form.progress >= 100 }">{{ form.progress }}%</span>
                  <span v-if="form.progress >= 100" class="progress-done-hint">✅ 已完成</span>
                </label>
                <div
                  ref="progressBarRef"
                  class="progress-slider"
                  @mousedown="startProgressDrag"
                  @touchstart.prevent="startProgressDrag"
                >
                  <div class="progress-track">
                    <div
                      class="progress-fill"
                      :class="{ 'progress-fill-done': form.progress >= 100 }"
                      :style="{ width: `${form.progress}%` }"
                    ></div>
                  </div>
                  <div
                    class="progress-thumb"
                    :class="{ 'progress-thumb-done': form.progress >= 100 }"
                    :style="{ left: `${form.progress}%` }"
                  ></div>
                </div>
              </div>

              <!-- 评论区 -->
              <div class="comments-section">
                <label class="comments-label">
                  <i class="bi bi-chat-dots"></i>
                  评论 ({{ comments.length }})
                </label>

                <!-- 评论列表 -->
                <div v-if="comments.length" class="comments-list">
                  <div v-for="c in comments" :key="c.id" class="comment-item" @mouseenter="hoveredCommentId = c.id" @mouseleave="hoveredCommentId = null">
                    <!-- 左侧头像 -->
                    <div class="comment-avatar">
                      <img v-if="c.avatar_url" :src="c.avatar_url" class="comment-avatar-img" />
                      <span v-else class="comment-avatar-fallback">{{ (c.display_name || '?')[0] }}</span>
                    </div>
                    <!-- 右侧：内容区 + 操作区 -->
                    <div class="comment-right">
                      <!-- 编辑模式 -->
                      <div v-if="editingCommentId === c.id" class="comment-edit-area">
                        <textarea
                          ref="editCommentInput"
                          v-model="editingCommentText"
                          class="comment-input"
                          rows="2"
                          @keydown="handleEditKeydown(c.id, $event)"
                          @blur="autoSaveEdit(c.id)"
                        ></textarea>
                      </div>
                      <!-- 显示模式 -->
                      <template v-else>
                        <div class="comment-main">
                          <div class="comment-header">
                            <span class="comment-author">{{ c.display_name || '未知用户' }}</span>
                            <span class="comment-time">{{ formatTime(c.created_at) }}<template v-if="c.updated_at">（已编辑）</template></span>
                          </div>
                          <div class="comment-body-row">
                            <div class="comment-body">
                              <span class="comment-text" v-html="formatComment(c.content)"></span>
                            </div>
                            <div v-if="hoveredCommentId === c.id" class="comment-actions-hover">
                              <button class="comment-action-btn" @click="startEditComment(c)" title="编辑">
                                <i class="bi bi-pencil"></i>
                              </button>
                              <button class="comment-action-btn" @click="requestDeleteComment(c.id)" title="删除">
                                <i class="bi bi-trash3"></i>
                              </button>
                            </div>
                          </div>
                        </div>
                      </template>
                    </div>

                    <!-- 删除确认弹窗 -->
                    <Teleport to="body">
                      <Transition name="modal-fade">
                        <div v-if="deletingCommentId === c.id" class="confirm-overlay" @click.self="cancelDeleteComment">
                          <div class="confirm-popup">
                            <p class="confirm-text">确认删除评论吗？删除后不可恢复。</p>
                            <div class="confirm-actions">
                              <button class="confirm-btn ok" @click="confirmDeleteComment(c.id)">确认删除</button>
                              <button class="confirm-btn cancel" @click="cancelDeleteComment">取消</button>
                            </div>
                          </div>
                        </div>
                      </Transition>
                    </Teleport>
                  </div>
                </div>

                <!-- 评论输入 -->
                <div class="comment-input-wrap">
                  <textarea
                    ref="commentInput"
                    v-model="commentText"
                    class="comment-input"
                    placeholder="输入评论... (Enter 发布，Shift+Enter 换行)"
                    rows="2"
                    @keydown="handleCommentKeydown"
                  ></textarea>
                  <button class="comment-send" :disabled="!commentText.trim() || commentLoading" @click="submitComment">
                    <i class="bi bi-send"></i>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, reactive, watch, nextTick, onBeforeUnmount } from 'vue'
import { Calendar } from 'vanilla-calendar-pro'
import 'vanilla-calendar-pro/styles/index.css'
import 'vanilla-calendar-pro/styles/layout.css'
import { taskApi, commentApi } from '../api'

const props = defineProps({
  visible: { type: Boolean, default: false },
  task: { type: Object, default: null },
  defaultStatus: { type: String, default: 'todo' },
  projectId: { type: String, default: null },
  sprintId: { type: String, default: null },
  columns: { type: Array, default: () => [] }
})

const emit = defineEmits(['close', 'task-created', 'task-updated', 'comment-changed'])

const isEdit = ref(false)
const titleInput = ref(null)
const progressBarRef = ref(null)
const commentInput = ref(null)
const editCommentInput = ref(null)
const calendarEl = ref(null)
const commentText = ref('')
const commentLoading = ref(false)
const comments = ref([])
const editingCommentId = ref(null)
const editingCommentText = ref('')
const editLoading = ref(false)
const deletingCommentId = ref(null)
const hoveredCommentId = ref(null)
const savingField = ref(null) // 当前正在保存的字段名

// 日期选择器
const datePickerVisible = ref(false)
let calendarInstance = null

// 格式化日期为 YYYY-MM-DD
const formatDate = (date) => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const initCalendar = () => {
  destroyCalendar()
  if (!calendarEl.value) return
  calendarInstance = new Calendar(calendarEl.value, {
    locale: 'zh',
    type: 'default',
    disableDatesPast: true,
    selectedTheme: 'light',
    selectedDates: form.due_date ? [form.due_date] : [],
    onClickDate(self) {
      const date = self.context.selectedDates[0]
      if (!date) return
      form.due_date = formatDate(new Date(date))
      datePickerVisible.value = false
      destroyCalendar()
      // 编辑模式下选择后自动保存
      if (isEdit.value && props.task) {
        saveField('due_date')
      }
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

const toggleDatePicker = async () => {
  datePickerVisible.value = !datePickerVisible.value
  if (datePickerVisible.value) {
    await nextTick()
    initCalendar()
    // 智能定位：检查下方空间是否足够，不够则向上弹出
    await nextTick()
    const dropdown = document.querySelector('.task-modal .calendar-dropdown')
    const wrapper = document.querySelector('.task-modal .date-input-wrapper')
    if (dropdown && wrapper) {
      const wrapperRect = wrapper.getBoundingClientRect()
      const spaceBelow = window.innerHeight - wrapperRect.bottom - 20 // 留 20px 边距
      const calendarHeight = 320 // 日历大约高度
      if (spaceBelow < calendarHeight) {
        dropdown.classList.add('calendar-up')
      } else {
        dropdown.classList.remove('calendar-up')
      }
    }
  } else {
    destroyCalendar()
  }
}

const closeDatePickerOutside = (e) => {
  const wrapper = e.target.closest('.date-input-wrapper')
  if (!wrapper) {
    datePickerVisible.value = false
    destroyCalendar()
  }
}

const form = reactive({
  title: '',
  desc: '',
  status: 'todo',
  priority: 'medium',
  progress: 0,
  due_date: ''
})

const errors = reactive({ title: '' })

watch(() => props.visible, async (val) => {
  if (val) {
    isEdit.value = !!props.task
    if (props.task) {
      form.title = props.task.title
      form.desc = props.task.desc || ''
      form.status = props.task.status
      form.priority = props.task.priority
      form.progress = props.task.progress ?? 0
      form.due_date = props.task.due_date || ''
    } else {
      form.title = ''
      form.desc = ''
      form.status = props.defaultStatus || 'todo'
      form.priority = 'medium'
      form.progress = 0
      form.due_date = ''
    }
    errors.title = ''
    savingField.value = null
    datePickerVisible.value = false
    destroyCalendar()
    commentText.value = ''
    comments.value = []
    editingCommentId.value = null
    editingCommentText.value = ''
    deletingCommentId.value = null
    if (props.task) {
      loadComments(props.task.id)
    }
    await nextTick()
    titleInput.value?.focus()
    document.addEventListener('click', closeDatePickerOutside)
  } else {
    destroyCalendar()
    document.removeEventListener('click', closeDatePickerOutside)
  }
})

onBeforeUnmount(() => {
  destroyCalendar()
  document.removeEventListener('click', closeDatePickerOutside)
})

const handleClose = () => {
  emit('close')
}

// ==================== 新建任务（回车创建） ====================
const createTask = async () => {
  errors.title = ''
  if (!form.title.trim()) {
    errors.title = '请输入任务标题'
    return
  }
  try {
    const payload = {
      title: form.title.trim(),
      desc: '',
      status: form.status,
      priority: form.priority,
      progress: 0,
      due_date: form.due_date || '',
      project_id: props.projectId,
      sprint_id: props.sprintId
    }
    const { data } = await taskApi.create(payload)
    emit('task-created', data.data)
    emit('close')
  } catch {
    errors.title = '创建失败'
  }
}

// ==================== 编辑模式：即时保存字段 ====================
let saveTimer = null

const saveProgress = async () => {
  if (!props.task) return
  savingField.value = 'progress'
  try {
    const { data } = await taskApi.updateProgress(props.task.id, form.progress)
    emit('task-updated', data.data)
  } catch (err) {
    console.error('进度保存失败:', err)
  } finally {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => { savingField.value = null }, 600)
  }
}

const saveField = async (field) => {
  if (!props.task) return
  savingField.value = field
  try {
    const payload = {
      title: form.title.trim(),
      desc: form.desc.trim(),
      status: form.status,
      priority: form.priority,
      progress: form.progress,
      due_date: form.due_date || ''
    }
    const { data } = await taskApi.update(props.task.id, payload)
    emit('task-updated', data.data)
  } catch { /* 静默失败 */ } finally {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => { savingField.value = null }, 600)
  }
}

// ==================== 进度条拖拽（实时保存） ====================
let isDraggingProgress = false
let progressSaveTimer = null

const debounceSaveProgress = () => {
  clearTimeout(progressSaveTimer)
  progressSaveTimer = setTimeout(() => {
    saveProgress()
  }, 150)
}

const startProgressDrag = (e) => {
  if (!props.task) return
  isDraggingProgress = true
  updateProgressFromEvent(e)
  debounceSaveProgress() // 起始位置也立即保存
  const moveHandler = (ev) => {
    if (isDraggingProgress) {
      updateProgressFromEvent(ev)
      debounceSaveProgress() // 拖动中实时保存
    }
  }
  const upHandler = () => {
    isDraggingProgress = false
    clearTimeout(progressSaveTimer)
    document.removeEventListener('mousemove', moveHandler)
    document.removeEventListener('mouseup', upHandler)
    document.removeEventListener('touchmove', moveHandler)
    document.removeEventListener('touchend', upHandler)
    // 松手时确保最终值保存
    saveProgress()
  }
  document.addEventListener('mousemove', moveHandler)
  document.addEventListener('mouseup', upHandler)
  document.addEventListener('touchmove', moveHandler, { passive: false })
  document.addEventListener('touchend', upHandler)
}

const updateProgressFromEvent = (e) => {
  const bar = progressBarRef.value
  if (!bar) return
  const rect = bar.getBoundingClientRect()
  const clientX = e.touches ? e.touches[0].clientX : e.clientX
  let ratio = (clientX - rect.left) / rect.width
  ratio = Math.max(0, Math.min(1, ratio))
  form.progress = Math.round(ratio * 100)
}

// ==================== 评论功能 ====================
const loadComments = async (taskId) => {
  try {
    const { data } = await commentApi.getByTask(taskId)
    comments.value = data.data
  } catch { /* 静默失败 */ }
}

const handleCommentKeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    submitComment()
  }
}

const submitComment = async () => {
  const text = commentText.value.trim()
  if (!text || !props.task) return
  commentLoading.value = true
  try {
    const { data } = await commentApi.create(props.task.id, text)
    comments.value.push(data.data)
    commentText.value = ''
    emit('comment-changed', props.task.id)
  } catch { /* 静默失败 */ } finally {
    commentLoading.value = false
  }
}

// ==================== 编辑评论 ====================
const startEditComment = async (comment) => {
  editingCommentId.value = comment.id
  editingCommentText.value = comment.content
  deletingCommentId.value = null
  await nextTick()
  const inputs = editCommentInput.value
  if (inputs) {
    const target = Array.isArray(inputs) ? inputs[0] : inputs
    target?.focus()
    target?.setSelectionRange(target.value.length, target.value.length)
  }
}

const cancelEditComment = () => {
  editingCommentId.value = null
  editingCommentText.value = ''
}

const handleEditKeydown = (commentId, e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    autoSaveEdit(commentId)
  }
  if (e.key === 'Escape') {
    cancelEditComment()
  }
}

const autoSaveEdit = async (commentId) => {
  if (editingCommentId.value !== commentId) return
  const text = editingCommentText.value.trim()
  if (!text) return
  const original = comments.value.find(c => c.id === commentId)?.content
  if (text === original) {
    editingCommentId.value = null
    editingCommentText.value = ''
    return
  }
  editLoading.value = true
  try {
    const { data } = await commentApi.update(commentId, text)
    const idx = comments.value.findIndex(c => c.id === commentId)
    if (idx !== -1) comments.value[idx] = data.data
    editingCommentId.value = null
    editingCommentText.value = ''
    emit('comment-changed', props.task.id)
  } catch { /* 静默失败 */ } finally {
    editLoading.value = false
  }
}

// ==================== 删除评论（两步确认） ====================
const requestDeleteComment = (commentId) => {
  deletingCommentId.value = commentId
}

const cancelDeleteComment = () => {
  deletingCommentId.value = null
}

const confirmDeleteComment = async (commentId) => {
  try {
    await commentApi.delete(commentId)
    comments.value = comments.value.filter(c => c.id !== commentId)
  } catch { /* 静默失败 */ } finally {
    deletingCommentId.value = null
    emit('comment-changed', props.task.id)
  }
}

const formatTime = (iso) => {
  const d = new Date(iso)
  const pad = n => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const formatComment = (text) => {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br>')
}
</script>

<style scoped>
.task-modal {
  background: var(--bg-card);
  border-radius: var(--radius-xl);
  width: 576px;
  max-width: 95vw;
  box-shadow: var(--shadow-lg);
  overflow: visible;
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
  overflow: visible;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* 标题组：无 label，通栏 */
.title-group {
  margin-top: 0;
}

.title-input {
  width: 100%;
  font-size: 17px;
  font-weight: 700;
  padding: 12px 14px;
  border: none;
  border-bottom: 1.5px solid var(--border-color);
  border-radius: 0;
  background: transparent;
  outline: none;
}

.title-input:focus {
  border-color: var(--accent);
  box-shadow: none;
  background: transparent;
}

.title-input::placeholder {
  font-weight: 400;
  color: var(--text-muted);
}

.field-saving-title {
  right: 8px;
  top: calc(50% + 6px);
}

/* 描述通栏 */
.desc-input {
  width: 100%;
}

.form-group label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-secondary);
}

.required {
  color: var(--priority-high);
}

.inline-edit-wrap {
  position: relative;
}

.field-saving {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 12px;
  color: var(--accent);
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
  resize: vertical;
}

.form-ctrl:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
  background: #fff;
}

.form-ctrl::placeholder {
  color: var(--text-muted);
}

/* ---- 优先级下拉框美化 ---- */
select.form-ctrl {
  appearance: none;
  -webkit-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%239D9EA9' d='M2.5 4.5L6 8l3.5-3.5'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;
  padding-right: 32px;
  cursor: pointer;
  border-radius: 8px;
  transition: border-color 0.2s, box-shadow 0.2s, background-color 0.2s;
}

select.form-ctrl:hover {
  border-color: var(--accent);
  background-color: #fff;
}

select.form-ctrl:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
  background-color: #fff;
}

select.form-ctrl option {
  padding: 8px 12px;
  font-size: 13.5px;
}

/* ---- 日期选择器 ---- */
.date-input-wrapper {
  position: relative;
}

.date-input-wrapper .form-ctrl,
.date-field {
  width: 100%;
  padding-right: 36px;
  cursor: pointer;
  background: var(--bg-input);
  box-sizing: border-box;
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
  z-index: 1000;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.08);
  padding: 8px;
  animation: calendarFadeIn 0.2s ease;
}

/* 日历空间不够时向上弹出 */
.calendar-dropdown.calendar-up {
  top: auto;
  bottom: calc(100% + 6px);
  animation-name: calendarFadeInUp;
}

@keyframes calendarFadeIn {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes calendarFadeInUp {
  from { opacity: 0; transform: translateY(6px); }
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

.form-row {
  display: flex;
  gap: 12px;
}

.flex-1 {
  flex: 1;
}

.err-msg {
  font-size: 11.5px;
  color: var(--priority-high);
}

.spin {
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* ==================== 评论区 ==================== */
.comments-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.comments-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  gap: 6px;
}

.comments-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 200px;
  overflow-y: auto;
  padding-right: 4px;
}

.comments-list::-webkit-scrollbar {
  width: 3px;
}

.comments-list::-webkit-scrollbar-thumb {
  background: var(--border-color);
  border-radius: 3px;
}

.comment-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  background: var(--bg-main);
  border-radius: var(--radius-sm);
  font-size: 13px;
  position: relative;
}

.comment-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  overflow: hidden;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--accent-gradient);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
}

.comment-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.comment-avatar-fallback {
  line-height: 1;
}

.comment-right {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.comment-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.comment-header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.comment-author {
  font-size: 13px;
  color: var(--text-primary);
}

.comment-edit-area {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.comment-edit-actions {
  display: flex;
  gap: 6px;
  justify-content: flex-end;
}

.comment-edit-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 12px;
  border: none;
  border-radius: var(--radius-pill);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: var(--transition);
  font-family: inherit;
}

.comment-edit-btn.save {
  background: var(--accent-gradient);
  color: #fff;
}

.comment-edit-btn.save:hover:not(:disabled) {
  background: var(--accent-gradient-hover);
}

.comment-edit-btn.save:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.comment-edit-btn.cancel {
  background: var(--bg-hover);
  color: var(--text-secondary);
}

.comment-edit-btn.cancel:hover {
  background: var(--border-color);
}

.comment-body {
  flex:1;
  min-width:0;
}

.comment-body-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.comment-text {
  color: var(--text-primary);
  word-break: break-word;
  line-height: 1.5;
  font-weight: 600;
}

.comment-time {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
}

.comment-actions-hover {
  display: flex;
  gap: 2px;
  flex-shrink: 0;
}

.comment-action-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 2px 5px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 1;
  transition: var(--transition);
}

.comment-action-btn:hover {
  background: var(--bg-hover);
  color: var(--text-secondary);
}

/* 删除确认弹窗 */
.confirm-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10000;
}

.confirm-popup {
  background: var(--bg-card);
  border-radius: var(--radius-lg);
  padding: 20px 24px 16px;
  box-shadow: var(--shadow-lg);
  max-width: 320px;
  width: 90vw;
  text-align: center;
}

.confirm-text {
  font-size: 14px;
  color: var(--text-primary);
  margin-bottom: 16px;
  line-height: 1.5;
}

.confirm-actions {
  display: flex;
  gap: 8px;
  justify-content: center;
}

.confirm-btn {
  padding: 6px 18px;
  border: none;
  border-radius: var(--radius-pill);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: var(--transition);
  font-family: inherit;
}

.confirm-btn.ok {
  background: var(--priority-high);
  color: #fff;
}

.confirm-btn.ok:hover {
  opacity: 0.85;
}

.confirm-btn.cancel {
  background: var(--bg-hover);
  color: var(--text-secondary);
}

.confirm-btn.cancel:hover {
  background: var(--border-color);
}

.modal-fade-enter-active, .modal-fade-leave-active {
  transition: opacity 0.2s;
}
.modal-fade-enter-from, .modal-fade-leave-to {
  opacity: 0;
}

.comment-input-wrap {
  display: flex;
  gap: 6px;
  align-items: flex-end;
}

.comment-input {
  flex: 1;
  padding: 9px 12px;
  border: 1.5px solid var(--border-color);
  border-radius: var(--radius-sm);
  font-size: 13px;
  color: var(--text-primary);
  background: var(--bg-input);
  outline: none;
  resize: none;
  font-family: inherit;
  line-height: 1.5;
  transition: border-color 0.2s, box-shadow 0.2s;
}

.comment-input:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
  background: #fff;
}

.comment-input::placeholder {
  color: var(--text-muted);
  font-size: 12px;
}

.comment-send {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  border: none;
  background: var(--accent-gradient);
  color: #fff;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  flex-shrink: 0;
  transition: var(--transition);
}

.comment-send:hover:not(:disabled) {
  background: var(--accent-gradient-hover);
  transform: translateY(-1px);
}

.comment-send:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* ==================== 进度条 ==================== */
.progress-value {
  font-size: 13px;
  font-weight: 700;
  color: var(--accent);
  margin-left: 6px;
}

.progress-value.progress-done {
  color: #10B981;
}

.progress-done-hint {
  font-size: 11px;
  font-weight: 500;
  color: #10B981;
  margin-left: 4px;
}

.progress-slider {
  position: relative;
  height: 28px;
  display: flex;
  align-items: center;
  cursor: pointer;
  touch-action: none;
  user-select: none;
}

.progress-track {
  width: 100%;
  height: 8px;
  background: var(--bg-hover);
  border-radius: 8px;
  overflow: hidden;
  position: relative;
}

.progress-fill {
  height: 100%;
  border-radius: 8px;
  background: var(--accent-gradient);
  transition: width 0.1s ease;
  min-width: 0;
}

.progress-fill-done {
  background: linear-gradient(90deg, #10B981, #34D399);
}

.progress-thumb {
  position: absolute;
  top: 50%;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  border: 2.5px solid var(--accent);
  box-shadow: 0 1px 6px rgba(0, 0, 0, 0.15);
  transform: translate(-50%, -50%);
  transition: left 0.1s ease, box-shadow 0.15s ease;
  pointer-events: none;
}

.progress-thumb-done {
  border-color: #10B981;
  background: #ecfdf5;
}

.progress-slider:hover .progress-thumb,
.progress-slider:active .progress-thumb {
  box-shadow: 0 1px 10px rgba(98, 57, 246, 0.3);
  width: 20px;
  height: 20px;
}

.progress-slider:active .progress-thumb-done {
  box-shadow: 0 1px 10px rgba(16, 185, 129, 0.3);
}
</style>
