<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="visible" class="modal-backdrop-custom" @click.self="$emit('close')">
        <Transition name="slide-up">
          <div v-if="visible" class="proj-modal">
            <div class="modal-head">
              <h3>{{ isEdit ? '重命名项目' : '新建项目' }}</h3>
              <button class="modal-close" @click="$emit('close')">
                <i class="bi bi-x-lg"></i>
              </button>
            </div>
            <div class="modal-body">
              <div class="form-group">
                <label>项目名称 <span class="required">*</span></label>
                <input
                  ref="nameInput"
                  v-model="localName"
                  class="form-ctrl"
                  placeholder="输入项目名称..."
                  maxlength="50"
                  @keydown.enter.prevent="handleSubmit"
                />
                <span v-if="error" class="err-msg">{{ error }}</span>
              </div>
              <!-- 仅新建时显示首个 Sprint 结束日期 -->
              <div v-if="!isEdit" class="form-group" style="margin-top: 14px;">
                <label>首个 Sprint 结束日期 <span class="required">*</span></label>
                <div class="date-input-wrapper">
                  <input
                    ref="dateInput"
                    :value="localEndDate"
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
                <span v-if="dateError" class="err-msg">{{ dateError }}</span>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn-cancel" @click="$emit('close')">取消</button>
              <button class="btn-submit" @click="handleSubmit">
                {{ isEdit ? '保存' : '创建' }}
              </button>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, watch, nextTick, onBeforeUnmount } from 'vue'
import { Calendar } from 'vanilla-calendar-pro'
import 'vanilla-calendar-pro/styles/index.css'
import 'vanilla-calendar-pro/styles/layout.css'

const props = defineProps({
  visible: { type: Boolean, default: false },
  project: { type: Object, default: null }
})

const emit = defineEmits(['close', 'submit'])

const nameInput = ref(null)
const dateInput = ref(null)
const calendarEl = ref(null)
const localName = ref('')
const localEndDate = ref('')
const error = ref('')
const dateError = ref('')
const isEdit = ref(false)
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
    selectedDates: localEndDate.value ? [localEndDate.value] : [],
    onClickDate(self) {
      const date = self.context.selectedDates[0]
      if (!date) return
      localEndDate.value = formatDate(new Date(date))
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

const toggleDatePicker = async () => {
  datePickerVisible.value = !datePickerVisible.value
  if (datePickerVisible.value) {
    await nextTick()
    initCalendar()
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

watch(() => props.visible, async (val) => {
  if (val) {
    isEdit.value = !!props.project
    localName.value = props.project?.name || ''
    localEndDate.value = ''
    error.value = ''
    dateError.value = ''
    datePickerVisible.value = false
    destroyCalendar()
    await nextTick()
    nameInput.value?.focus()
    nameInput.value?.select()
    document.addEventListener('click', closeDatePickerOutside)
  } else {
    datePickerVisible.value = false
    destroyCalendar()
    document.removeEventListener('click', closeDatePickerOutside)
  }
})

onBeforeUnmount(() => {
  destroyCalendar()
  document.removeEventListener('click', closeDatePickerOutside)
})

const handleSubmit = () => {
  let valid = true
  if (!localName.value.trim()) {
    error.value = '请输入项目名称'
    valid = false
  } else {
    error.value = ''
  }
  if (!isEdit.value && !localEndDate.value) {
    dateError.value = '请选择首个 Sprint 结束日期'
    valid = false
  } else {
    dateError.value = ''
  }
  if (!valid) return
  emit('submit', {
    name: localName.value.trim(),
    firstSprintEndDate: isEdit.value ? null : localEndDate.value
  })
}
</script>

<style scoped>
.proj-modal {
  background: var(--bg-card);
  border-radius: var(--radius-xl);
  width: 380px;
  max-width: 95vw;
  box-shadow: var(--shadow-lg);
  overflow: visible;
  border: 1px solid var(--border-color);
}

.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 22px 14px;
  border-bottom: 1px solid var(--border-color);
}

.modal-head h3 {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
}

.modal-close {
  background: none;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 4px 6px;
  border-radius: 8px;
  font-size: 13px;
  transition: var(--transition);
}

.modal-close:hover {
  background: var(--bg-hover);
}

.modal-body {
  padding: 18px 22px;
  overflow: visible;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-group label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.required { color: var(--priority-high); }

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

.err-msg {
  font-size: 11.5px;
  color: var(--priority-high);
}

/* ---- 日期选择器 ---- */
.date-input-wrapper {
  position: relative;
}

.date-input-wrapper .form-ctrl {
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

/* ---- 底部按钮 ---- */
.modal-footer {
  padding: 12px 22px 18px;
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
  padding: 8px 16px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: var(--transition);
}

.btn-cancel:hover { background: var(--border-color); }

.btn-submit {
  background: var(--accent-gradient);
  color: #fff;
  border: none;
  border-radius: var(--radius-pill);
  padding: 8px 18px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: var(--transition);
  box-shadow: var(--shadow-accent);
}

.btn-submit:hover {
  background: var(--accent-gradient-hover);
  transform: translateY(-1px);
}
</style>
