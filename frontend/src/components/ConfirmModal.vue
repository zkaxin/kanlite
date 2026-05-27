<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="visible" class="modal-backdrop-custom" @click.self="requestCancel">
        <Transition name="scale-in">
          <div v-if="visible" class="confirm-modal" :class="type">
            <!-- 顶部装饰条 -->
            <div class="confirm-top-bar" :class="type"></div>

            <!-- 图标区 -->
            <div class="confirm-icon-wrap" :class="type">
              <div class="confirm-icon" :class="type">
                <i :class="iconClass"></i>
              </div>
            </div>

            <!-- 文案区 -->
            <h4>{{ title }}</h4>
            <p>{{ message }}</p>

            <!-- 按钮区 -->
            <div class="confirm-btns">
              <button v-if="cancellable" class="btn-cancel" @click="$emit('cancel')">
                <i class="bi bi-x-lg" style="font-size:11px;margin-right:4px;opacity:.6;"></i>取消
              </button>
              <button class="btn-confirm" :class="type" @click="$emit('confirm')">
                <i v-if="type === 'danger'" class="bi bi-trash3" style="margin-right:4px;font-size:12px;"></i>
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
  type: { type: String, default: 'danger' }, // danger | warning | info
  cancellable: { type: Boolean, default: true }
})

const emit = defineEmits(['confirm', 'cancel'])

const requestCancel = () => {
  if (props.cancellable) emit('cancel')
}

const iconClass = computed(() => {
  switch (props.type) {
    case 'danger': return 'bi bi-exclamation-triangle-fill'
    case 'warning': return 'bi bi-exclamation-circle-fill'
    case 'info': return 'bi bi-info-circle-fill'
    default: return 'bi bi-exclamation-triangle-fill'
  }
})
</script>

<style scoped>
.confirm-modal {
  background: var(--bg-card);
  border-radius: 16px;
  width: 380px;
  max-width: 92vw;
  padding-top: 0;
  box-shadow:
    0 20px 60px rgba(0, 0, 0, 0.15),
    0 8px 24px rgba(0, 0, 0, 0.08);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  overflow: hidden;
  position: relative;
}

/* ── 顶部彩色条 ── */
.confirm-top-bar {
  height: 3px;
  width: 100%;
  flex-shrink: 0;
}

.confirm-top-bar.danger {
  background: linear-gradient(90deg, #EF4444, #F87171);
}

.confirm-top-bar.warning {
  background: linear-gradient(90deg, #F59E0B, #FBBF24);
}

.confirm-top-bar.info {
  background: linear-gradient(90deg, var(--accent), #60A5FA);
}

/* ── 图标区域 ── */
.confirm-icon-wrap {
  margin-top: 28px;
  margin-bottom: 6px;
}

.confirm-icon {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  transition: transform 0.2s ease;
}

.confirm-modal:hover .confirm-icon {
  transform: scale(1.05);
}

.confirm-icon.danger {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.12), rgba(239, 68, 68, 0.06));
  color: var(--priority-high);
}

.confirm-icon.warning {
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.12), rgba(245, 158, 11, 0.06));
  color: var(--priority-medium);
}

.confirm-icon.info {
  background: linear-gradient(135deg, rgba(99, 102, 241, 0.12), rgba(59, 130, 246, 0.08));
  color: var(--accent);
}

/* ── 文案 ── */
.confirm-modal h4 {
  font-size: 17px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
  letter-spacing: -0.01em;
}

.confirm-modal p {
  font-size: 13.5px;
  color: var(--text-secondary);
  margin: 0;
  line-height: 1.6;
  padding: 0 20px;
}

/* ── 按钮 ── */
.confirm-btns {
  display: flex;
  gap: 10px;
  margin-top: 20px;
  padding: 0 24px 28px;
  width: 100%;
  box-sizing: border-box;
}

.btn-cancel {
  flex: 1;
  background: var(--bg-hover);
  color: var(--text-secondary);
  border: 1px solid transparent;
  border-radius: 10px;
  padding: 10px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.18s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-cancel:hover {
  background: var(--border-color);
  color: var(--text-primary);
  border-color: var(--border-color);
}

.btn-confirm {
  flex: 1;
  border: none;
  border-radius: 10px;
  padding: 10px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  color: #fff;
  transition: all 0.18s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  letter-spacing: 0.01em;
}

/* danger 样式 — 红色主操作 */
.btn-confirm.danger {
  background: linear-gradient(135deg, #EF4444, #DC2626);
  box-shadow: 0 4px 16px rgba(239, 68, 68, 0.3);
}

.btn-confirm.danger:hover {
  background: linear-gradient(135deg, #DC2626, #B91C1C);
  transform: translateY(-1px);
  box-shadow: 0 6px 22px rgba(239, 68, 68, 0.38);
}

.btn-confirm.danger:active {
  transform: translateY(0);
  box-shadow: 0 2px 8px rgba(239, 68, 68, 0.25);
}

/* warning 样式 */
.btn-confirm.warning {
  background: linear-gradient(135deg, #F59E0B, #D97706);
  box-shadow: 0 4px 16px rgba(245, 158, 11, 0.25);
}

.btn-confirm.warning:hover {
  background: linear-gradient(135deg, #D97706, #B45309);
  transform: translateY(-1px);
}

/* info 样式 */
.btn-confirm.info {
  background: linear-gradient(135deg, var(--accent), #2563EB);
  box-shadow: 0 4px 16px rgba(99, 102, 241, 0.25);
}

.btn-confirm.info:hover {
  transform: translateY(-1px);
}

/* ── 动画 ── */

/* 背景淡入 */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* 弹窗缩放 */
.scale-in-enter-active {
  transition: opacity 0.2s ease, transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.scale-in-leave-active {
  transition: opacity 0.15s ease, transform 0.18s ease-in;
}
.scale-in-enter-from {
  opacity: 0;
  transform: scale(0.92) translateY(12px);
}
.scale-in-leave-to {
  opacity: 0;
  transform: scale(0.96) translateY(6px);
}
</style>
