<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="visible" class="modal-backdrop-custom" @click.self="handleClose">
        <Transition name="slide-up">
          <div v-if="visible" class="task-modal">
            <!-- 弹窗头 -->
            <div class="modal-head">
              <h3>{{ isEdit ? '任务详情' : '新建任务' }}</h3>
              <div class="modal-head-actions">
                <div v-if="isEdit" class="more-menu-wrap">
                  <button class="modal-more-btn" @click.stop="moreMenuOpen = !moreMenuOpen">
                    <i class="bi bi-three-dots-vertical"></i>
                  </button>
                  <div v-if="moreMenuOpen" class="more-dropdown">
                    <button class="more-dropdown-item danger" @click="handleDelete">
                      <i class="bi bi-trash"></i> 删除
                    </button>
                  </div>
                </div>
                <button class="modal-close" @click="handleClose">
                  <i class="bi bi-x-lg"></i>
                </button>
              </div>
            </div>

            <!-- 新建模式：标题 + 计划完成时间 + 回车创建 -->
            <div v-if="!isEdit" class="modal-body">
              <div class="form-group title-group">
                <textarea
                  ref="titleInput"
                  v-model="form.title"
                  class="form-ctrl title-input"
                  placeholder="输入任务标题..."
                  maxlength="200"
                  rows="1"
                  @keydown.enter.ctrl.prevent="createTask"
                ></textarea>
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
                  <textarea
                    ref="titleInput"
                    v-model="form.title"
                    class="form-ctrl title-input"
                    placeholder="输入任务标题..."
                    maxlength="200"
                    rows="1"
                    @blur="saveField('title')"
                    @keydown.enter="$event.target.blur()"
                  ></textarea>
                  <span v-if="savingField === 'title'" class="field-saving field-saving-title"><i class="bi bi-arrow-clockwise spin"></i></span>
                </div>
              </div>

              <!-- 功能图标行 -->
              <div class="task-action-icons">
                <button ref="dateIconAnchor" class="action-icon-btn" title="添加计划完成时间" @click="toggleDatePickerFromIcon">
                  <i class="bi bi-calendar-event"></i>
                </button>
                <button class="action-icon-btn" title="添加优先级" @click="priorityDropdownFrom='icon'; priorityDropdownVisible = !priorityDropdownVisible">
                  <i class="bi bi-flag"></i>
                </button>
                <!-- 添加标签按钮 -->
                <div ref="tagIconAnchor" class="tag-popup-wrap">
                  <button class="action-icon-btn" :class="{ 'action-icon-active': showTagPopup }" title="添加标签" @click="openTagPopup">
                    <i class="bi bi-tags"></i>
                  </button>
                </div>
                <button class="action-icon-btn" title="添加子卡片" @click="addSubcardDraft">
                  <i class="bi bi-list-check"></i>
                </button>
                <!-- 优先级下拉菜单（从图标弹出） -->
                <div v-if="priorityDropdownVisible && priorityDropdownFrom === 'icon'" class="priority-dropdown-from-icon">
                  <button v-for="p in ['P0','P1','P2','P3']" :key="p" class="priority-option" :class="'p'+p[1]" @click="selectPriority(p)">{{ p }}</button>
                </div>
              </div>

              <!-- 描述（blur 保存） -->
              <div class="form-group">
                <label><i class="bi bi-text-left"></i>描述</label>
                <div class="inline-edit-wrap">
                  <textarea
                    ref="descInput"
                    v-model="form.desc"
                    class="form-ctrl desc-input"
                    placeholder="任务描述、备注..."
                    rows="3"
                    maxlength="500"
                    @blur="saveField('desc')"
                  ></textarea>
                </div>
              </div>

              <!-- 子卡片展示区（描述之后） -->
              <div v-if="hasSubcardArea" class="form-group">
                <div class="subcard-section-head">
                  <label><i class="bi bi-list-check"></i>子卡片</label>
                  <button class="subcard-add-btn" title="添加子卡片" @click="addSubcardDraft">
                    <i class="bi bi-plus"></i>
                  </button>
                </div>
                <div ref="subcardListRef" class="subcard-list">
                  <div
                    v-for="sub in subcards"
                    :key="sub.id"
                    class="subcard-item"
                    :class="{ 'is-draft': sub.isDraft }"
                  >
                    <button
                      class="subcard-check"
                      :class="{ checked: !!sub.is_subcard_done }"
                      @click="toggleSubcardDone(sub)"
                      title="切换完成状态"
                    >
                      <i class="bi bi-check"></i>
                    </button>
                    <div class="subcard-main">
                      <input
                        v-if="sub.isDraft || editingSubcardId === sub.id"
                        v-model="sub.title"
                        class="subcard-title-input"
                        placeholder="输入子卡片标题..."
                        maxlength="200"
                        :data-subcard-id="sub.id"
                        @blur="onSubcardInputBlur(sub)"
                        @keydown.enter.prevent="handleSubcardEnter(sub, $event)"
                      />
                      <div
                        v-else
                        class="subcard-title-view"
                        @click.stop="startEditSubcard(sub)"
                      >{{ sub.title }}</div>
                    </div>
                    <div class="subcard-actions">
                      <button class="subcard-drag" title="拖动排序">
                        <i class="bi bi-grip-vertical"></i>
                      </button>
                      <button class="subcard-delete" title="删除子卡片" @click="deleteSubcard(sub)">
                        <i class="bi bi-trash3"></i>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 计划完成时间 + 优先级（有值时同行展示） -->
              <div class="form-row" v-if="form.due_date || form.priority || datePickerVisible">
                <div class="form-group flex-1" v-if="form.due_date || datePickerVisible">
                  <label><i class="bi bi-calendar-event"></i>计划完成时间</label>
                  <div ref="datePopupAnchor" class="date-input-wrapper field-row-hover" @mouseenter="hoveredField='due'" @mouseleave="hoveredField=null">
                    <input
                      :value="form.due_date"
                      type="text"
                      class="form-ctrl date-field"
                      readonly
                      placeholder="请选择日期"
                      @click="toggleDatePickerFromDisplay"
                    />
                    <button v-show="hoveredField==='due'" class="field-clear-btn" @click="clearDueDate" title="清除"><i class="bi bi-x"></i></button>
                    <Teleport to="body">
                      <div v-if="datePickerVisible" class="calendar-dropdown floating-detail-popover" :style="calendarPopoverStyle">
                        <div ref="calendarEl" class="vcal-container"></div>
                      </div>
                    </Teleport>
                  </div>
                </div>
                <div class="form-group flex-1" v-if="form.priority">
                  <label><i class="bi bi-flag"></i>优先级</label>
                  <div class="priority-tag-wrapper field-row-hover" @mouseenter="hoveredField='priority'" @mouseleave="hoveredField=null">
                    <div class="priority-tag" :class="'priority-' + form.priority.toLowerCase()" @click="priorityDropdownFrom='tag'; priorityDropdownVisible = !priorityDropdownVisible">{{ form.priority }}</div>
                    <button v-show="hoveredField==='priority'" class="field-clear-btn" @click="clearPriority" title="清除"><i class="bi bi-x"></i></button>
                    <!-- 优先级切换下拉（从标签弹出） -->
                    <div v-if="priorityDropdownVisible && priorityDropdownFrom === 'tag'" class="priority-dropdown-inline">
                      <button v-for="p in ['P0','P1','P2','P3']" :key="p" class="priority-option" :class="'p'+p[1]" @click="selectPriority(p)">{{ p }}</button>
                    </div>
                  </div>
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

              <!-- 标签展示区（有标签时显示） -->
              <div v-if="validTags.length || showTagPopup" class="form-group">
                <label><i class="bi bi-tags"></i>标签</label>
                <div class="tags-display-row">
                  <div
                    v-for="tag in validTags"
                    :key="tag.color"
                    class="tag-display-chip"
                    :style="{ background: tag.color }"
                  >
                    <span v-if="tag.label" class="tag-chip-label">{{ tag.label }}</span>
                    <button class="tag-chip-remove" @click="removeTag(tag.color)" title="移除标签">
                      <i class="bi bi-x"></i>
                    </button>
                  </div>
                  <div ref="tagPopupAnchor" class="tag-display-popup-wrap">
                    <button class="tag-add-btn" title="添加标签" @click="openTagPopupFromTags">
                      <i class="bi bi-plus"></i>
                    </button>
                    <Teleport to="body">
                      <div v-if="showTagPopup" ref="tagPopupRef" class="tag-popup tag-popup-from-display floating-detail-popover" :style="tagPopoverStyle">
                        <div class="tag-color-grid">
                          <div
                            v-for="tc in TAG_COLORS"
                            :key="tc.color"
                            class="tag-color-card"
                            :class="{
                              'tag-card-selected': Array.isArray(form.tags) && form.tags.includes(tc.color),
                              'tag-card-editing': editingTagColor === tc.color
                            }"
                            :style="{ background: tc.color }"
                            @click="handleTagColorClick(tc.color)"
                          >
                            <input
                              v-if="editingTagColor === tc.color"
                              class="tag-card-inline-input"
                              :value="projectTagLabels[tc.color] || ''"
                              maxlength="16"
                              placeholder="标签文字"
                              :data-tag-color="tc.color"
                              @click.stop
                              @input="e => onTagLabelInput(tc.color, e.target.value)"
                              @keydown="e => onTagCardInputKeydown(e)"
                            />
                            <span v-else class="tag-card-label">{{ projectTagLabels[tc.color] || '' }}</span>
                            <div v-if="Array.isArray(form.tags) && form.tags.includes(tc.color)" class="tag-card-check"><i class="bi bi-check"></i></div>
                          </div>
                        </div>
                      </div>
                    </Teleport>
                  </div>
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
import { ref, reactive, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import Sortable from 'sortablejs'
import { Calendar } from 'vanilla-calendar-pro'
import 'vanilla-calendar-pro/styles/index.css'
import 'vanilla-calendar-pro/styles/layout.css'
import { taskApi, commentApi, projectApi, subcardApi } from '../api'

const props = defineProps({
  visible: { type: Boolean, default: false },
  task: { type: Object, default: null },
  defaultStatus: { type: String, default: 'todo' },
  projectId: { type: String, default: null },
  sprintId: { type: String, default: null },
  columns: { type: Array, default: () => [] }
})

const emit = defineEmits(['close', 'task-created', 'task-updated', 'comment-changed', 'delete', 'tag-labels-updated'])

const isEdit = ref(false)
const titleInput = ref(null)
const descInput = ref(null)
const progressBarRef = ref(null)
const commentInput = ref(null)
const editCommentInput = ref(null)
const calendarEl = ref(null)
const dateIconAnchor = ref(null)
const datePopupAnchor = ref(null)
const tagIconAnchor = ref(null)
const tagPopupAnchor = ref(null)
const commentText = ref('')
const commentLoading = ref(false)
const comments = ref([])
const editingCommentId = ref(null)
const editingCommentText = ref('')
const editLoading = ref(false)
const deletingCommentId = ref(null)
const hoveredCommentId = ref(null)
const savingField = ref(null) // 当前正在保存的字段名
const hoveredField = ref(null) // 当前悬浮的字段行
const subcards = ref([])
const subcardListRef = ref(null)
const editingSubcardId = ref('')
let subcardSortable = null

// 标题 textarea 自适应高度
const autoResizeTitle = () => {
  const el = titleInput.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = el.scrollHeight + 'px'
}

const autoResizeDesc = () => {
  const el = descInput.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = el.scrollHeight + 'px'
}

// 日期选择器
const datePickerVisible = ref(false)
let calendarInstance = null
const calendarPopoverStyle = ref({})
const tagPopoverStyle = ref({})
let activeDatePopoverAnchor = null
let activeTagPopoverAnchor = null

// 优先级下拉
const priorityDropdownVisible = ref(false)
const priorityDropdownFrom = ref('icon') // 'icon' 或 'tag'
const moreMenuOpen = ref(false)
const priorityOptions = ['P0', 'P1', 'P2', 'P3']

// ==================== 标签功能 ====================
const TAG_COLORS = [
  { color: '#FFCC22', name: '黄色' },
  { color: '#FF8811', name: '橙色' },
  { color: '#FFA0A0', name: '浅粉色' },
  { color: '#FF4444', name: '红色' },
  { color: '#9944DD', name: '紫色' },
  { color: '#88CC66', name: '绿色' },
  { color: '#11AAAA', name: '青绿色' },
  { color: '#77C8F0', name: '浅蓝色' },
  { color: '#1A85ED', name: '深蓝色' },
  { color: '#1A3388', name: '藏蓝色' }
]

const showTagPopup = ref(false)
// 项目级标签文字映射 { '#FFCC22': '紧急', ... }
const projectTagLabels = reactive({})
// 弹窗中当前编辑的颜色（点击某颜色卡激活文字编辑）
const editingTagColor = ref('')

const tagPopupRef = ref(null)

const detailPopoverStyleFor = (anchorEl, width = 320, height = 320) => {
  if (!anchorEl) return {}
  const rect = anchorEl.getBoundingClientRect()
  const margin = 12
  const gap = 6
  const left = Math.min(Math.max(rect.left, margin), window.innerWidth - width - margin)
  const spaceBelow = window.innerHeight - rect.bottom - margin
  const spaceAbove = rect.top - margin
  const opensUp = spaceBelow < height && spaceAbove > spaceBelow
  const top = opensUp
    ? Math.max(margin, rect.top - height - gap)
    : Math.min(rect.bottom + gap, window.innerHeight - height - margin)
  return {
    position: 'fixed',
    top: `${top}px`,
    left: `${left}px`,
    zIndex: 10000,
    maxHeight: `${Math.max(160, window.innerHeight - (margin * 2))}px`
  }
}

const updateCalendarPopoverPosition = () => {
  calendarPopoverStyle.value = detailPopoverStyleFor(activeDatePopoverAnchor || datePopupAnchor.value, 320, 350)
}

const updateTagPopoverPosition = () => {
  tagPopoverStyle.value = detailPopoverStyleFor(activeTagPopoverAnchor || tagPopupAnchor.value, 320, 230)
}

const updateCalendarPopoverPositionByActualSize = () => {
  const height = calendarEl.value?.closest('.calendar-dropdown')?.getBoundingClientRect().height || 350
  calendarPopoverStyle.value = detailPopoverStyleFor(activeDatePopoverAnchor || datePopupAnchor.value, 320, height)
}

const updateTagPopoverPositionByActualSize = () => {
  const height = tagPopupRef.value?.getBoundingClientRect().height || 230
  tagPopoverStyle.value = detailPopoverStyleFor(activeTagPopoverAnchor || tagPopupAnchor.value, 320, height)
}

// 加载项目级标签文字
const loadTagLabels = async () => {
  if (!props.projectId) return
  try {
    const { data } = await projectApi.getTagLabels(props.projectId)
    Object.keys(projectTagLabels).forEach(k => delete projectTagLabels[k])
    Object.assign(projectTagLabels, data.data || {})
  } catch { /* 静默失败 */ }
}

// 保存项目级标签文字（防抖）
let tagLabelSaveTimer = null
const saveTagLabels = () => {
  clearTimeout(tagLabelSaveTimer)
  tagLabelSaveTimer = setTimeout(async () => {
    if (!props.projectId) return
    try {
      await projectApi.updateTagLabels(props.projectId, { ...projectTagLabels })
      // 通知父组件刷新项目数据（标签文字是项目级数据）
      emit('tag-labels-updated')
    } catch { /* 静默失败 */ }
  }, 400)
}

const focusTagCardInput = (color) => {
  nextTick(() => {
    const input = tagPopupRef.value?.querySelector(`.tag-card-inline-input[data-tag-color="${color}"]`)
    input?.focus()
    const len = input?.value?.length ?? 0
    input?.setSelectionRange?.(len, len)
  })
}

// 点击颜色卡：切换选中状态 + 在卡片内直接编辑标签文字
const handleTagColorClick = (color) => {
  if (!Array.isArray(form.tags)) form.tags = []
  const idx = form.tags.indexOf(color)
  if (idx !== -1) {
    form.tags.splice(idx, 1)
    if (editingTagColor.value === color) editingTagColor.value = ''
  } else {
    form.tags.push(color)
    editingTagColor.value = color
    focusTagCardInput(color)
  }
  if (isEdit.value && props.task) {
    saveField('tags')
  }
}

// 文本框 input 事件：同步到 projectTagLabels 并更新颜色卡显示
const onTagLabelInput = (color, val) => {
  projectTagLabels[color] = val
  saveTagLabels()
}

const onTagCardInputKeydown = (e) => {
  if (e.key === 'Escape' || e.key === 'Enter') {
    e.preventDefault()
    editingTagColor.value = ''
  }
}

// 从已选列表中移除标签
const removeTag = (color) => {
  if (!Array.isArray(form.tags)) form.tags = []
  const idx = form.tags.indexOf(color)
  if (idx !== -1) form.tags.splice(idx, 1)
  if (isEdit.value && props.task) {
    saveField('tags')
  }
}

// 打开/关闭标签弹窗
const openTagPopup = (e) => {
  e.stopPropagation()
  activeTagPopoverAnchor = tagIconAnchor.value
  showTagPopup.value = !showTagPopup.value
  if (showTagPopup.value) {
    editingTagColor.value = ''
    nextTick(async () => {
      updateTagPopoverPosition()
      await nextTick()
      updateTagPopoverPositionByActualSize()
    })
  }
}

const openTagPopupFromTags = async () => {
  activeTagPopoverAnchor = tagPopupAnchor.value
  showTagPopup.value = !showTagPopup.value
  editingTagColor.value = ''
  if (showTagPopup.value) {
    await nextTick()
    updateTagPopoverPosition()
    await nextTick()
    updateTagPopoverPositionByActualSize()
  }
}

// 有效标签（过滤无效颜色值）
const validTags = computed(() => {
  const validColors = new Set(TAG_COLORS.map(c => c.color))
  const tags = Array.isArray(form.tags) ? form.tags : []
  return tags
    .filter(t => t && typeof t === 'string' && validColors.has(t))
    .map(color => ({
      color,
      label: projectTagLabels[color] || ''
    }))
})

const closeTagPopup = () => {
  showTagPopup.value = false
  editingTagColor.value = ''
}

const hasSubcardArea = computed(() => subcards.value.length > 0)

const loadSubcards = async (taskId) => {
  try {
    const { data } = await subcardApi.getByTask(taskId)
    subcards.value = data.data || []
    await nextTick()
    initSubcardSortable()
  } catch { /* 静默失败 */ }
}

const destroySubcardSortable = () => {
  if (subcardSortable) {
    subcardSortable.destroy()
    subcardSortable = null
  }
}

const initSubcardSortable = () => {
  destroySubcardSortable()
  if (!subcardListRef.value || !isEdit.value) return
  subcardSortable = new Sortable(subcardListRef.value, {
    animation: 140,
    handle: '.subcard-item',
    filter: '.subcard-title-input, .subcard-check, .subcard-delete, .subcard-add-btn',
    preventOnFilter: false,
    ghostClass: 'subcard-sort-ghost',
    chosenClass: 'subcard-sort-chosen',
    dragClass: 'subcard-sort-drag',
    draggable: '.subcard-item:not(.is-draft)',
    onStart: () => {
      subcardListRef.value?.classList.add('is-sorting')
    },
    onEnd: async ({ oldIndex, newIndex }) => {
      subcardListRef.value?.classList.remove('is-sorting')
      if (oldIndex == null || newIndex == null || oldIndex === newIndex) return
      const items = [...subcards.value]
      const [moved] = items.splice(oldIndex, 1)
      items.splice(newIndex, 0, moved)
      subcards.value = items
      try {
        await subcardApi.reorder(items
          .filter(s => !s.isDraft)
          .map((s, idx) => ({ id: s.id, subcard_sort_order: idx })))
      } catch {
        if (props.task?.id) loadSubcards(props.task.id)
      }
    }
  })
}

const addSubcardDraft = async () => {
  if (!isEdit.value || !props.task) return
  if (subcards.value.some(s => s.isDraft)) return
  const draft = {
    id: `draft_${Date.now()}`,
    title: '',
    is_subcard_done: 0,
    isDraft: true
  }
  subcards.value.push(draft)
  await nextTick()
  const input = subcardListRef.value?.querySelector('.subcard-item.is-draft .subcard-title-input')
  input?.focus()
}

const focusSubcardInput = (id) => {
  nextTick(() => {
    const input = subcardListRef.value?.querySelector(`.subcard-title-input[data-subcard-id="${id}"]`)
    input?.focus()
    const len = input?.value?.length ?? 0
    input?.setSelectionRange?.(len, len)
  })
}

const startEditSubcard = (sub) => {
  if (sub.isDraft) return
  editingSubcardId.value = sub.id
  focusSubcardInput(sub.id)
}

const saveSubcardTitle = async (sub) => {
  if (sub._saving) return
  const title = (sub.title || '').trim()
  if (!sub.isDraft) {
    if (!title) {
      if (props.task?.id) loadSubcards(props.task.id)
      return
    }
    try {
      await subcardApi.update(sub.id, title)
    } catch { /* 静默失败 */ }
    if (editingSubcardId.value === sub.id) editingSubcardId.value = ''
    return true
  }

  if (!title) {
    if (editingSubcardId.value === sub.id) editingSubcardId.value = ''
    subcards.value = subcards.value.filter(s => s.id !== sub.id)
    return false
  }

  try {
    sub._saving = true
    const { data } = await subcardApi.create(props.task.id, title)
    const idx = subcards.value.findIndex(s => s.id === sub.id)
    if (idx !== -1) subcards.value[idx] = data.data
    await nextTick()
    initSubcardSortable()
    return true
  } catch (err) {
    console.error('创建子卡片失败:', err)
    // 创建失败时保留草稿，避免输入内容丢失
    return false
  } finally {
    sub._saving = false
  }
}

const handleSubcardEnter = async (sub, e) => {
  if (e.isComposing) return
  e.preventDefault()
  e.stopPropagation()
  sub._skipNextBlur = true
  const saved = await saveSubcardTitle(sub)
  if (saved) {
    await addSubcardDraft()
  }
}

const onSubcardInputBlur = async (sub) => {
  if (sub._skipNextBlur) {
    sub._skipNextBlur = false
    return
  }
  await saveSubcardTitle(sub)
}

const toggleSubcardDone = async (sub) => {
  if (sub.isDraft) return
  const prev = sub.is_subcard_done ? 1 : 0
  sub.is_subcard_done = prev ? 0 : 1
  try {
    const { data } = await subcardApi.toggle(sub.id)
    sub.is_subcard_done = data.data?.is_subcard_done ? 1 : 0
  } catch {
    sub.is_subcard_done = prev
  }
}

const deleteSubcard = async (sub) => {
  if (sub.isDraft) {
    subcards.value = subcards.value.filter(s => s.id !== sub.id)
    return
  }
  try {
    await subcardApi.delete(sub.id)
    subcards.value = subcards.value.filter(s => s.id !== sub.id)
  } catch { /* 静默失败 */ }
}

const selectPriority = (level) => {
  form.priority = level
  priorityDropdownVisible.value = false
  if (isEdit.value && props.task) {
    saveField('priority')
  }
}

const clearPriority = () => {
  form.priority = ''
  priorityDropdownVisible.value = false
  if (isEdit.value && props.task) {
    saveField('priority')
  }
}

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

const clearDueDate = () => {
  form.due_date = ''
  destroyCalendar()
  datePickerVisible.value = false
  if (isEdit.value && props.task) {
    saveField('due_date')
  }
}

const toggleDatePickerWithAnchor = async (anchorEl) => {
  activeDatePopoverAnchor = anchorEl
  datePickerVisible.value = !datePickerVisible.value
  if (datePickerVisible.value) {
    await nextTick()
    updateCalendarPopoverPosition()
    initCalendar()
    await nextTick()
    updateCalendarPopoverPositionByActualSize()
  } else {
    destroyCalendar()
  }
}

const toggleDatePicker = async () => {
  await toggleDatePickerWithAnchor(datePopupAnchor.value)
}

const toggleDatePickerFromIcon = async () => {
  await toggleDatePickerWithAnchor(dateIconAnchor.value)
}

const toggleDatePickerFromDisplay = async () => {
  await toggleDatePickerWithAnchor(datePopupAnchor.value)
}

const closeDropdownsOutside = (e) => {
  const inDateInput = e.target.closest('.date-input-wrapper')
  const inPriorityWrapper = e.target.closest('.priority-tag-wrapper')
  const inCalendar = e.target.closest('.calendar-dropdown')
  const inPriorityDropdown = e.target.closest('.priority-dropdown-from-icon, .priority-dropdown-inline')
  const inMoreMenu = e.target.closest('.more-menu-wrap')
  const inTagPopup = e.target.closest('.tag-popup-wrap, .tag-display-popup-wrap, .tag-popup')
  if (!inDateInput && !inPriorityWrapper && !inCalendar && !inPriorityDropdown && !inMoreMenu) {
    datePickerVisible.value = false
    destroyCalendar()
    priorityDropdownVisible.value = false
    moreMenuOpen.value = false
  }
  if (!inTagPopup) {
    showTagPopup.value = false
    editingTagColor.value = ''
  }
}

const form = reactive({
  title: '',
  desc: '',
  status: 'todo',
  priority: '',
  progress: 0,
  due_date: '',
  tags: []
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
      // 解析标签（后端存 JSON 字符串或数组）
      try {
        const raw = props.task.tags
        if (Array.isArray(raw)) {
          form.tags = [...raw]
        } else if (typeof raw === 'string' && raw) {
          const parsed = JSON.parse(raw)
          form.tags = Array.isArray(parsed) ? [...parsed] : []
        } else {
          form.tags = []
        }
      } catch { form.tags = [] }
    } else {
      form.title = ''
      form.desc = ''
      form.status = props.defaultStatus || 'todo'
      form.priority = ''
      form.progress = 0
      form.due_date = ''
      form.tags = []
    }
    errors.title = ''
    savingField.value = null
    datePickerVisible.value = false
    destroyCalendar()
    commentText.value = ''
    subcards.value = []
    editingSubcardId.value = ''
    comments.value = []
    editingCommentId.value = null
    editingCommentText.value = ''
    deletingCommentId.value = null
    moreMenuOpen.value = false
    showTagPopup.value = false
    editingTagColor.value = ''
    // 加载项目标签文字
    loadTagLabels()
    if (props.task) {
      loadSubcards(props.task.id)
      loadComments(props.task.id)
    }
    await nextTick()
    autoResizeTitle()
    autoResizeDesc()
    if (!isEdit.value) titleInput.value?.focus()
    document.addEventListener('mousedown', closeDropdownsOutside, true)
  } else {
    destroyCalendar()
    destroySubcardSortable()
    document.removeEventListener('mousedown', closeDropdownsOutside, true)
  }
})

watch(() => form.title, () => {
  nextTick(autoResizeTitle)
})

watch(() => form.desc, () => {
  nextTick(autoResizeDesc)
})

onBeforeUnmount(() => {
  destroyCalendar()
  destroySubcardSortable()
  document.removeEventListener('mousedown', closeDropdownsOutside, true)
})

const handleClose = () => {
  emit('close')
}

const handleDelete = () => {
  moreMenuOpen.value = false
  emit('delete', props.task)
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
      due_date: form.due_date || '',
      tags: JSON.stringify(form.tags || [])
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
  width: 680px;
  max-width: 95vw;
  max-height: calc(100vh - 48px);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
  border: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
}

.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px 16px;
  border-bottom: 1px solid var(--border-color);
  flex-shrink: 0;
  background: var(--bg-card);
  z-index: 2;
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

.modal-head-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.more-menu-wrap {
  position: relative;
}

.modal-more-btn {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 5px 7px;
  border-radius: 8px;
  font-size: 14px;
  transition: var(--transition);
}

.modal-more-btn:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.more-dropdown {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 1100;
  background: #fff;
  border-radius: 10px;
  box-shadow: 0 8px 30px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.08);
  padding: 6px;
  min-width: 120px;
  animation: calendarFadeIn 0.15s ease;
}

.more-dropdown-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 12px;
  border: none;
  border-radius: 7px;
  background: none;
  color: var(--text-primary);
  font-size: 13px;
  cursor: pointer;
  transition: background 0.12s;
  text-align: left;
}

.more-dropdown-item:hover {
  background: var(--bg-hover);
}

.more-dropdown-item.danger {
  color: #e74c3c;
}

.more-dropdown-item.danger:hover {
  background: rgba(231, 76, 60, 0.08);
}

.modal-body {
  padding: 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-y: auto;
  overflow-x: visible;
  flex: 1;
  min-height: 0;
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

/* 标题下方功能图标行 */
.task-action-icons {
  display: flex;
  gap: 4px;
  margin-top: -8px;
  position: relative;
}

.action-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary, #8892a4);
  font-size: 15px;
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
  position: relative;
}

.action-icon-btn::after {
  content: attr(title);
  position: absolute;
  left: 50%;
  top: calc(100% + 6px);
  transform: translateX(-50%);
  padding: 4px 8px;
  background: #1a1d23;
  color: #fff;
  font-size: 12px;
  font-weight: 400;
  white-space: nowrap;
  border-radius: 4px;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.15s;
  z-index: 10;
}

.action-icon-btn:hover {
  background: var(--bg-hover, #eef0f5);
  color: var(--primary, #6239F6);
}

.action-icon-btn:hover::after {
  opacity: 1;
}

.task-action-icons > .action-icon-btn:first-child::after {
  left: 0;
  transform: none;
}

/* 优先级下拉菜单（从图标弹出） */
.priority-dropdown-from-icon {
  position: absolute;
  top: calc(100% + 4px);
  left: 32px;
  z-index: 1000;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1), 0 1px 4px rgba(0, 0, 0, 0.06);
  padding: 4px;
  animation: calendarFadeIn 0.15s ease;
  min-width: 100px;
}

/* 优先级下拉菜单（从标签弹出） */
.priority-dropdown-inline {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  z-index: 1000;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1), 0 1px 4px rgba(0, 0, 0, 0.06);
  padding: 4px;
  animation: calendarFadeIn 0.15s ease;
  min-width: 100px;
}

.priority-option {
  display: block;
  width: 100%;
  padding: 7px 14px;
  border: none;
  border-radius: 6px;
  background: transparent;
  font-size: 13px;
  cursor: pointer;
  text-align: left;
  white-space: nowrap;
  transition: background-color 0.1s;
}

.priority-option:hover {
  background: #f5f6f8;
}

.priority-option.p0 { color: #e74c3c; }
.priority-option.p1 { color: #f39c12; }
.priority-option.p2 { color: #f1c40f; }
.priority-option.p3 { color: #27ae60; }

/* 优先级标签 */
.priority-tag-wrapper {
  position: relative;
}

.priority-tag {
  display: block;
  padding: 10px 36px 10px 13px;
  border-radius: var(--radius-sm);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.15s;
}

.priority-tag.priority-p0 { background: #fde8e8; color: #e74c3c; }
.priority-tag.priority-p1 { background: #fef3e2; color: #f39c12; }
.priority-tag.priority-p2 { background: #fef9e7; color: #d4a800; }
.priority-tag.priority-p3 { background: #e8f8f0; color: #27ae60; }

.title-input {
  width: 100%;
  font-size: 23px !important;
  font-weight: 700;
  padding: 12px 14px;
  border: none;
  border-bottom: 1.5px solid var(--border-color);
  border-radius: 0;
  background: transparent;
  outline: none;
  resize: none;
  overflow: hidden;
  line-height: 1.35;
  min-height: 42px;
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
  overflow: hidden;
  resize: none;
}

.form-group label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-secondary);
}

.form-group label i {
  font-size: 13px;
  line-height: 1;
  color: var(--text-tertiary);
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

.field-clear-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--text-secondary, #8892a4);
  font-size: 13px;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 0.15s, color 0.15s;
}

.date-input-wrapper .field-clear-btn,
.priority-tag-wrapper .field-clear-btn {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
}

.field-clear-btn:hover {
  background: #f0f1f3;
  color: #e74c3c;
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
  overflow: auto;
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
/* ==================== 标签功能 ==================== */

/* 标签弹窗包装器（定位基准） */
.tag-popup-wrap {
  position: relative;
}

.tag-display-popup-wrap {
  position: relative;
  display: inline-flex;
}

/* 图标激活态 */
.action-icon-active {
  background: var(--bg-hover, #eef0f5) !important;
  color: var(--primary, #6239F6) !important;
}

/* 标签弹窗浮层 */
.tag-popup {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 1100;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0,0,0,0.13), 0 2px 8px rgba(0,0,0,0.07);
  padding: 12px;
  width: 320px;
  animation: calendarFadeIn 0.15s ease;
  overflow: auto;
}

.tag-popup-from-display {
  top: calc(100% + 8px);
  left: 0;
}

/* 2×5 颜色卡网格 */
.tag-color-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
}

/* 颜色卡 */
.tag-color-card {
  position: relative;
  height: 36px;
  border-radius: 8px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  transition: transform 0.12s, box-shadow 0.12s;
  border: 2px solid transparent;
  user-select: none;
}

.tag-color-card:hover {
  transform: translateY(-1px);
  box-shadow: 0 3px 10px rgba(0,0,0,0.15);
}

/* 选中状态 */
.tag-card-selected {
  border-color: transparent !important;
  box-shadow: none;
}

/* 编辑中状态（下方有文字输入框） */
.tag-card-editing {
  border-color: transparent !important;
  box-shadow: none;
}

.tag-card-label {
  font-size: 10px;
  font-weight: 600;
  color: rgba(255,255,255,0.92);
  text-shadow: 0 1px 2px rgba(0,0,0,0.3);
  letter-spacing: 0.3px;
  pointer-events: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: calc(100% - 32px);
  text-align: center;
}

.tag-card-inline-input {
  width: calc(100% - 34px);
  height: 20px;
  padding: 0 4px;
  border: 0;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 600;
  color: rgba(255,255,255,0.95);
  background: transparent;
  outline: none;
  text-align: center;
  text-shadow: 0 1px 2px rgba(0,0,0,0.25);
  font-family: inherit;
  box-sizing: border-box;
  transition: border-color 0.15s, background-color 0.15s;
}

.tag-card-inline-input:focus {
  background: transparent;
}

.tag-card-inline-input::placeholder {
  color: rgba(255,255,255,0.8);
  font-size: 10px;
}

/* 选中时右下角的勾 */
.tag-card-check {
  position: absolute;
  bottom: 5px;
  right: 5px;
  font-size: 16px;
  color: rgba(255,255,255,0.95);
  text-shadow: 0 1px 3px rgba(0,0,0,0.4);
  line-height: 1;
}

.tag-card-check::before {
  content: '';
  position: absolute;
  inset: -3px;
}

/* ===== 已选标签展示（卡片详情中） ===== */
.tags-display-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.tag-display-chip {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 8px;
  border-radius: 6px;
  min-width: 28px;
  position: relative;
  transition: padding-right 0.12s ease;
}

.tag-display-chip:hover {
  padding-right: 24px;
}

.tag-chip-label {
  font-size: 11px;
  font-weight: 600;
  color: rgba(255,255,255,0.95);
  text-shadow: 0 1px 2px rgba(0,0,0,0.25);
  line-height: 1;
  white-space: nowrap;
}

.tag-chip-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: absolute;
  right: 5px;
  top: 50%;
  transform: translateY(-50%);
  width: 14px;
  height: 14px;
  border: none;
  border-radius: 50%;
  background: rgba(0,0,0,0.2);
  color: rgba(255,255,255,0.9);
  font-size: 9px;
  cursor: pointer;
  padding: 0;
  line-height: 1;
  transition: background 0.12s, opacity 0.12s;
  opacity: 0;
  pointer-events: none;
}

.tag-display-chip:hover .tag-chip-remove {
  opacity: 1;
  pointer-events: auto;
}

.tag-chip-remove:hover {
  background: rgba(0,0,0,0.35);
}

.tag-add-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 1px dashed var(--border-color);
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  transition: border-color 0.12s, color 0.12s, background 0.12s;
  padding: 0;
  line-height: 1;
}

.tag-add-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--accent-soft);
}

/* ===== 子卡片 ===== */
.subcard-section-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.subcard-add-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
  padding: 0;
  line-height: 1;
  transition: background-color 0.12s, color 0.12s;
}

.subcard-add-btn:hover {
  background: var(--bg-hover);
  color: var(--accent);
}

.subcard-list {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.subcard-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
  padding: 6px 10px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  cursor: grab;
  transition: transform 0.14s ease, box-shadow 0.14s ease, border-color 0.14s ease;
}

.subcard-item:hover {
  transform: translateY(-1px);
  box-shadow: 0 10px 20px rgba(17, 24, 39, 0.16);
  border-color: rgba(98, 57, 246, 0.28);
}

.subcard-list.is-sorting .subcard-item:hover {
  transform: none;
  box-shadow: none;
  border-color: transparent;
}

.subcard-item:active {
  cursor: grabbing;
}

.subcard-sort-ghost {
  opacity: 0 !important;
  box-shadow: none !important;
  border-color: transparent !important;
}

.subcard-sort-chosen,
.subcard-sort-drag {
  box-shadow: 0 12px 24px rgba(17, 24, 39, 0.18) !important;
  border-color: rgba(98, 57, 246, 0.28) !important;
  transform: translateY(-1px) !important;
}

.subcard-check {
  align-self: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1.5px solid var(--text-muted);
  background: transparent;
  color: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  cursor: pointer;
  flex-shrink: 0;
}

.subcard-check.checked {
  border-color: #10B981;
  color: #10B981;
}

.subcard-check i {
  font-size: 11px;
  line-height: 1;
}

.subcard-title-input {
  width: 100%;
  height: 24px;
  padding: 0;
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--text-primary);
  font-size: 13px;
  outline: none;
  font-family: inherit;
  cursor: text;
}

.subcard-title-input::placeholder {
  color: var(--text-muted);
}

.subcard-title-view {
  display: block;
  width: 100%;
  min-height: 24px;
  border: none;
  background: transparent;
  color: var(--text-primary);
  font-size: 13px;
  line-height: 24px;
  text-align: left;
  padding: 0;
  cursor: inherit;
  font-family: inherit;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.subcard-main {
  flex: 1;
  min-width: 0;
  align-self: center;
  display: flex;
  align-items: center;
  background: transparent;
  border-radius: 0;
  padding: 0;
}

.subcard-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  align-self: center;
  background: transparent;
  border-radius: 0;
  padding: 0;
}

.subcard-drag,
.subcard-delete {
  border: none;
  background: transparent;
  color: var(--text-muted);
  width: 20px;
  height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-radius: 4px;
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.12s, background-color 0.12s, color 0.12s;
  flex-shrink: 0;
}

.subcard-item:hover .subcard-drag,
.subcard-item:hover .subcard-delete {
  opacity: 1;
  pointer-events: auto;
}

.subcard-drag:hover,
.subcard-delete:hover {
  background: var(--bg-hover);
  color: var(--text-secondary);
}

.subcard-drag {
  cursor: inherit;
}

.subcard-drag:active {
  cursor: inherit;
}

</style>
