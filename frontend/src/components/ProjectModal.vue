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
import { ref, watch, nextTick } from 'vue'

const props = defineProps({
  visible: { type: Boolean, default: false },
  project: { type: Object, default: null }
})

const emit = defineEmits(['close', 'submit'])

const nameInput = ref(null)
const localName = ref('')
const error = ref('')
const isEdit = ref(false)

watch(() => props.visible, async (val) => {
  if (val) {
    isEdit.value = !!props.project
    localName.value = props.project?.name || ''
    error.value = ''
    await nextTick()
    nameInput.value?.focus()
    nameInput.value?.select()
  }
})

const handleSubmit = () => {
  if (!localName.value.trim()) {
    error.value = '请输入项目名称'
    return
  }
  error.value = ''
  emit('submit', localName.value.trim())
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
