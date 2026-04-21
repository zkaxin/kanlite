<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="visible" class="modal-backdrop-custom" @click.self="handleClose">
        <Transition name="slide-up">
          <div v-if="visible" class="task-modal">
            <!-- 弹窗头 -->
            <div class="modal-head">
              <h3>{{ isEdit ? '编辑任务' : '新建任务' }}</h3>
              <button class="modal-close" @click="handleClose">
                <i class="bi bi-x-lg"></i>
              </button>
            </div>

            <!-- 表单 -->
            <div class="modal-body">
              <!-- 标题 -->
              <div class="form-group">
                <label>任务标题 <span class="required">*</span></label>
                <input
                  ref="titleInput"
                  v-model="form.title"
                  class="form-ctrl"
                  placeholder="输入任务标题..."
                  maxlength="100"
                  @keydown.enter.prevent="handleSubmit"
                />
                <span v-if="errors.title" class="err-msg">{{ errors.title }}</span>
              </div>

              <!-- 描述 -->
              <div class="form-group">
                <label>描述（可选）</label>
                <textarea
                  v-model="form.desc"
                  class="form-ctrl"
                  placeholder="任务描述、备注..."
                  rows="3"
                  maxlength="500"
                ></textarea>
              </div>

              <!-- 状态 + 优先级 -->
              <div class="form-row">
                <div class="form-group flex-1">
                  <label>状态</label>
                  <select v-model="form.status" class="form-ctrl">
                    <option v-for="col in (columns.length ? columns : fallbackColumns)" :key="col.id" :value="col.id">{{ col.label }}</option>
                  </select>
                </div>
                <div class="form-group flex-1">
                  <label>优先级</label>
                  <select v-model="form.priority" class="form-ctrl">
                    <option value="high">🔴 高</option>
                    <option value="medium">🟡 中</option>
                    <option value="low">⚪ 低</option>
                  </select>
                </div>
              </div>
            </div>

            <!-- 底部按钮 -->
            <div class="modal-footer">
              <button class="btn-cancel" @click="handleClose">取消</button>
              <button class="btn-submit" :disabled="loading" @click="handleSubmit">
                <i v-if="loading" class="bi bi-arrow-clockwise spin"></i>
                <span>{{ isEdit ? '保存修改' : '创建任务' }}</span>
              </button>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, reactive, watch, nextTick } from 'vue'

const props = defineProps({
  visible: { type: Boolean, default: false },
  task: { type: Object, default: null },
  defaultStatus: { type: String, default: 'todo' },
  projectId: { type: Number, default: null },
  columns: { type: Array, default: () => [] }
})

const emit = defineEmits(['close', 'submit'])

const fallbackColumns = [
  { id: 'todo', label: '待办' },
  { id: 'doing', label: '进行中' },
  { id: 'review', label: '待审核' },
  { id: 'done', label: '已完成' }
]

const isEdit = ref(false)
const loading = ref(false)
const titleInput = ref(null)

const form = reactive({
  title: '',
  desc: '',
  status: 'todo',
  priority: 'medium'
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
    } else {
      form.title = ''
      form.desc = ''
      form.status = props.defaultStatus || 'todo'
      form.priority = 'medium'
    }
    errors.title = ''
    await nextTick()
    titleInput.value?.focus()
  }
})

const handleClose = () => {
  if (loading.value) return
  emit('close')
}

const handleSubmit = async () => {
  errors.title = ''
  if (!form.title.trim()) {
    errors.title = '请输入任务标题'
    return
  }
  loading.value = true
  try {
    const payload = {
      title: form.title.trim(),
      desc: form.desc.trim(),
      status: form.status,
      priority: form.priority,
      project_id: props.projectId
    }
    if (isEdit.value) {
      payload.id = props.task.id
    }
    emit('submit', payload)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.task-modal {
  background: var(--bg-card);
  border-radius: var(--radius-xl);
  width: 480px;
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
  display: flex;
  align-items: center;
  gap: 6px;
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

.spin {
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
