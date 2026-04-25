<template>
  <div class="filter-select-wrap" ref="wrapRef" :class="{ open: isOpen }">
    <button
      class="filter-select-trigger"
      type="button"
      @click="toggle"
    >
      <span class="trigger-label">
        <span v-if="prefixIcon" class="trigger-prefix-icon">
          <i :class="prefixIcon"></i>
        </span>
        <span class="trigger-text">{{ selectedLabel }}</span>
      </span>
      <i class="bi bi-chevron-down trigger-arrow"></i>
    </button>

    <Transition name="dropdown">
      <div v-if="isOpen" class="filter-dropdown">
        <ul class="dropdown-list">
          <li
            v-for="opt in options"
            :key="opt.value"
            class="dropdown-item"
            :class="{ active: opt.value === modelValue }"
            @click="select(opt)"
          >
            <span class="item-dot" v-if="opt.value === modelValue"></span>
            <span class="item-text">{{ opt.label }}</span>
            <button
              v-if="deletable"
              class="item-delete-btn"
              title="删除"
              @click.stop.prevent="$emit('delete-item', opt)"
            >
              <i class="bi bi-x-lg"></i>
            </button>
          </li>
        </ul>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'

const props = defineProps({
  modelValue: { type: [String, Number], default: null },
  options: { type: Array, default: () => [] }, // [{ value, label }]
  prefixIcon: { type: String, default: '' },
  deletable: { type: Boolean, default: false } // 是否在每项右侧显示删除按钮
})

const emit = defineEmits(['update:modelValue', 'delete-item'])

const isOpen = ref(false)
const wrapRef = ref(null)

const selectedLabel = computed(() => {
  const found = props.options.find(o => o.value === props.modelValue)
  return found ? found.label : '—'
})

const toggle = () => { isOpen.value = !isOpen.value }

const select = (opt) => {
  emit('update:modelValue', opt.value)
  isOpen.value = false
}

const onClickOutside = (e) => {
  if (wrapRef.value && !wrapRef.value.contains(e.target)) {
    isOpen.value = false
  }
}

onMounted(() => document.addEventListener('mousedown', onClickOutside))
onBeforeUnmount(() => document.removeEventListener('mousedown', onClickOutside))
</script>

<style scoped>
.filter-select-wrap {
  position: relative;
  display: inline-flex;
}

/* ── 触发按钮 ── */
.filter-select-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px 5px 12px;
  border: 1.5px solid var(--border-color);
  border-radius: 20px;
  background: var(--bg-card);
  color: var(--text-primary);
  font-size: 13px;
  font-family: inherit;
  font-weight: 500;
  cursor: pointer;
  outline: none;
  transition: border-color 0.18s, background 0.18s, box-shadow 0.18s;
  white-space: nowrap;
  user-select: none;
}

.filter-select-trigger:hover {
  border-color: var(--accent);
  background: var(--accent-softer);
}

.filter-select-wrap.open .filter-select-trigger {
  border-color: var(--accent);
  background: var(--accent-softer);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.trigger-label {
  display: flex;
  align-items: center;
  gap: 5px;
}

.trigger-prefix-icon {
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1;
}

.trigger-text {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.trigger-arrow {
  font-size: 11px;
  color: var(--text-muted);
  transition: transform 0.2s;
  flex-shrink: 0;
}

.filter-select-wrap.open .trigger-arrow {
  transform: rotate(180deg);
}

/* ── 下拉列表 ── */
.filter-dropdown {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  min-width: 100%;
  background: var(--bg-card);
  border: 1.5px solid var(--border-color);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
  z-index: 200;
  overflow: hidden;
}

.dropdown-list {
  list-style: none;
  margin: 0;
  padding: 4px;
}

.dropdown-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: var(--radius-sm);
  font-size: 13px;
  color: var(--text-primary);
  cursor: pointer;
  transition: background 0.15s;
  white-space: nowrap;
}

.dropdown-item:hover {
  background: var(--bg-hover);
}

.dropdown-item.active {
  color: var(--accent);
  font-weight: 600;
  background: var(--accent-softer);
}

/* 删除按钮（每项右侧 x） */
.item-delete-btn {
  margin-left: auto;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--text-muted);
  font-size: 10px;
  cursor: pointer;
  padding: 0;
  transition: all 0.15s;
}

.item-delete-btn:hover {
  background: rgba(239, 68, 68, 0.1);
  color: var(--priority-high);
}

.item-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  flex-shrink: 0;
}

.dropdown-item:not(.active) .item-dot {
  display: none;
}

/* 没有 dot 时补偏移，让文字对齐 */
.dropdown-item:not(.active) .item-text {
  padding-left: 14px;
}

/* ── 动画 ── */
.dropdown-enter-active,
.dropdown-leave-active {
  transition: opacity 0.15s, transform 0.15s;
  transform-origin: top left;
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: scaleY(0.92) translateY(-4px);
}
</style>
