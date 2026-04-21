<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="visible" class="modal-backdrop-custom" @click.self="$emit('cancel')">
        <Transition name="slide-up">
          <div v-if="visible" class="confirm-modal">
            <div class="confirm-icon" :class="type">
              <i :class="iconClass"></i>
            </div>
            <h4>{{ title }}</h4>
            <p>{{ message }}</p>
            <div class="confirm-btns">
              <button class="btn-cancel" @click="$emit('cancel')">取消</button>
              <button class="btn-confirm" :class="type" @click="$emit('confirm')">
                {{ confirmText || '确定' }}
              </button>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  visible: Boolean,
  title: { type: String, default: '确认操作' },
  message: { type: String, default: '此操作不可撤销，确定继续吗？' },
  confirmText: { type: String, default: '确定' },
  type: { type: String, default: 'danger' } // danger | warning
})

defineEmits(['confirm', 'cancel'])

const iconClass = computed(() =>
  props.type === 'danger' ? 'bi bi-exclamation-triangle-fill' : 'bi bi-question-circle-fill'
)
</script>

<style scoped>
.confirm-modal {
  background: var(--bg-card);
  border-radius: var(--radius-xl);
  width: 360px;
  max-width: 92vw;
  padding: 32px 28px 24px;
  box-shadow: var(--shadow-lg);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  border: 1px solid var(--border-color);
}

.confirm-icon {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
  margin-bottom: 2px;
}

.confirm-icon.danger {
  background: rgba(239, 68, 68, 0.1);
  color: var(--priority-high);
}

.confirm-icon.warning {
  background: rgba(245, 158, 11, 0.1);
  color: var(--priority-medium);
}

.confirm-modal h4 {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
}

.confirm-modal p {
  font-size: 13px;
  color: var(--text-secondary);
  margin: 0;
  line-height: 1.55;
}

.confirm-btns {
  display: flex;
  gap: 10px;
  margin-top: 8px;
  width: 100%;
}

.btn-cancel {
  flex: 1;
  background: var(--bg-hover);
  color: var(--text-secondary);
  border: none;
  border-radius: var(--radius-pill);
  padding: 9px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: var(--transition);
}

.btn-cancel:hover { background: var(--border-color); }

.btn-confirm {
  flex: 1;
  border: none;
  border-radius: var(--radius-pill);
  padding: 9px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  color: #fff;
  transition: var(--transition);
}

.btn-confirm.danger {
  background: var(--priority-high);
  box-shadow: 0 3px 12px rgba(239, 68, 68, 0.25);
}

.btn-confirm.danger:hover {
  background: #DC2626;
  transform: translateY(-1px);
}
</style>
