<template>
  <router-view />
  <ConfirmModal
    :visible="auth.upgradeLoginRequired"
    title="版本升级提示"
    message="新版本发布，请退出后重新登录，以完成升级。"
    confirm-text="确定"
    type="info"
    :cancellable="false"
    @confirm="confirmUpgradeLogout"
  />
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import ConfirmModal from './components/ConfirmModal.vue'
import { useAuthStore } from './stores/auth.js'

const auth = useAuthStore()
const router = useRouter()
const confirmingLogout = ref(false)

const confirmUpgradeLogout = async () => {
  if (confirmingLogout.value) return
  confirmingLogout.value = true
  try {
    await auth.logout()
  } finally {
    auth.upgradeLoginRequired = false
    confirmingLogout.value = false
    await router.replace({ name: 'Login' })
  }
}
</script>
