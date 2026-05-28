<template>
  <div
    class="contact-float"
    @mouseenter="showCard = true"
    @mouseleave="showCard = false"
  >
    <button class="contact-btn" aria-label="联系客服">
      <i class="bi bi-wechat"></i>
    </button>
    <transition name="contact-card">
      <div v-if="showCard" class="contact-card">
        <div class="contact-card-title">KanLite 客户交流群</div>
        <div class="contact-card-qr">
          <img src="/kanlite-group-qr.jpg" alt="KanLite 客户交流群二维码" />
        </div>
        <div class="contact-card-hint">请使用微信扫码进群</div>
      </div>
    </transition>
  </div>
</template>

<script setup>
import { ref } from 'vue'

const showCard = ref(false)
</script>

<style scoped>
.contact-float {
  position: fixed;
  bottom: 32px;
  right: 32px;
  z-index: 200;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.contact-btn {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: var(--accent-gradient);
  color: #fff;
  border: none;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  box-shadow: 0 4px 16px rgba(98, 57, 246, 0.35);
  transition: transform 0.25s ease, box-shadow 0.25s ease;
}

.contact-btn:hover {
  transform: scale(1.08);
  box-shadow: 0 6px 24px rgba(98, 57, 246, 0.45);
}

.contact-card {
  position: absolute;
  bottom: 64px;
  right: 0;
  width: 220px;
  background: #fff;
  border-radius: 14px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.06);
  padding: 20px 18px 16px;
  text-align: center;
  cursor: default;
}

.contact-card::after {
  content: "";
  position: absolute;
  bottom: -8px;
  right: 18px;
  width: 16px;
  height: 16px;
  background: #fff;
  transform: rotate(45deg);
  box-shadow: 2px 2px 4px rgba(0, 0, 0, 0.06);
}

.contact-card-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 14px;
}

.contact-card-qr {
  width: 160px;
  height: 160px;
  margin: 0 auto 12px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--border-color);
}

.contact-card-qr img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.contact-card-hint {
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.5;
}

.contact-card-enter-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}
.contact-card-leave-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
}
.contact-card-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.95);
}
.contact-card-leave-to {
  opacity: 0;
  transform: translateY(4px) scale(0.97);
}

@media (max-width: 768px) {
  .contact-float {
    bottom: 20px;
    right: 16px;
  }

  .contact-btn {
    width: 44px;
    height: 44px;
    font-size: 20px;
  }

  .contact-card {
    width: 200px;
    bottom: 54px;
    right: 0;
  }
}
</style>
