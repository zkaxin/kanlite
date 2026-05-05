<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    :class="className"
  >
    <!-- 背景渐变 -->
    <defs>
      <linearGradient id="logo-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#6239F6" />
        <stop offset="100%" stop-color="#297AF2" />
      </linearGradient>
    </defs>

    <!-- 圆角矩形背景 -->
    <rect width="40" height="40" rx="10" fill="url(#logo-gradient)" />

    <!-- K 字母（白色）-->
    <path
      d="M12 10 L12 30 M12 20 L22 10 M12 20 L22 30"
      stroke="white"
      stroke-width="3.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      fill="none"
    />

    <!-- 装饰圆点 -->
    <circle cx="28" cy="28" r="3" fill="rgba(255,255,255,0.6)" />
  </svg>
</template>

<script setup>
defineProps({
  size: {
    type: [Number, String],
    default: 40
  },
  className: {
    type: String,
    default: ''
  }
})
</script>
