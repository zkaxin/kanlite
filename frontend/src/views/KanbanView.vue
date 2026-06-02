<template>
  <div class="app-layout">
    <!-- 左侧栏（包裹一层处理 hover） -->
    <div class="sidebar-hover-zone" @pointerenter="onSidebarHover(true)" @pointerleave="onSidebarHover(false)">
      <Sidebar
        :projects="projects"
        :currentProjectId="currentProjectId"
        :collapsed="sidebarCollapsed"
        @select="selectProject"
        @new="openProjectModal(null)"
        @edit="openProjectModal"
        @delete="confirmDeleteProject"
        @export="handleExport"
        @reorder="handleProjectReorder"
      />
    </div>

    <!-- 右侧内容区 -->
    <div class="main-area">
      <!-- 侧边栏切换按钮 -->
      <button class="sidebar-toggle" :title="sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'" @click="toggleSidebar">
        <i :class="sidebarCollapsed ? 'bi bi-chevron-right' : 'bi bi-chevron-left'"></i>
      </button>

      <!-- 项目加载中 -->
      <div v-if="projectsLoading" class="board-loading">
        <div class="board-loading-inner">
          <div class="loading-mark">K</div>
          <div class="loading-copy">
            <strong>正在加载看板</strong>
            <span>同步项目、Sprint 和任务信息...</span>
          </div>
        </div>
      </div>

      <!-- 无项目时的空状态 -->
      <div v-else-if="!currentProject" class="empty-state">
        <div class="empty-user-avatar-wrapper" ref="userMenuRef">
          <div
            class="empty-user-avatar"
            :style="userAvatarStyle"
            :title="displayName"
            @click.stop="toggleUserMenu"
          >
            <img v-if="userAvatarUrl" :src="userAvatarUrl" class="empty-user-avatar-img" @error="handleAvatarError" />
            <span v-else>{{ avatarLetter }}</span>
          </div>
          <Transition name="dropdown">
            <div v-if="showUserMenu" class="empty-user-menu">
              <div class="empty-user-menu-header">
                <div class="empty-user-menu-avatar" :style="userAvatarStyle">
                  <img v-if="userAvatarUrl" :src="userAvatarUrl" class="empty-user-avatar-img" @error="handleAvatarError" />
                  <span v-else>{{ avatarLetter }}</span>
                </div>
                <div class="empty-user-menu-info">
                  <span class="empty-user-menu-name">{{ displayName }}</span>
                  <span class="empty-user-menu-email">{{ userEmail }}</span>
                </div>
              </div>
              <div class="empty-user-menu-divider"></div>
              <button class="empty-user-menu-item" @click="goSettings">
                <i class="bi bi-gear"></i>
                个人设置
              </button>
              <button v-if="isAdminUser" class="empty-user-menu-item" @click="goAdminDashboard">
                <i class="bi bi-speedometer2"></i>
                管理员 Dashboard
              </button>
              <button class="empty-user-menu-item logout" @click="handleLogout">
                <i class="bi bi-box-arrow-right"></i>
                退出登录
              </button>
            </div>
          </Transition>
        </div>
        <div class="empty-state-inner">
          <div class="empty-logo-text">K</div>
          <h2>欢迎使用 KanLite</h2>
          <p>选择左侧项目，或创建一个新项目开始</p>
          <button class="btn-create-first" @click="openProjectModal(null)">
            <i class="bi bi-plus-circle"></i>
            创建第一个项目
          </button>
        </div>
      </div>

      <!-- 看板主区域 -->
      <KanbanBoard
        v-else
        :project="currentProject"
        :tasks="tasks"
        :sprints="currentProjectSprints"
        :selectedSprintId="selectedSprintId"
        :selectedYear="selectedYear"
        :availableYears="availableYears"
        :sprintColumns="currentColumns"
        @add-task="openTaskModal(null, $event)"
        @edit-task="openTaskModal"
        @delete-task="confirmDeleteTask"
        @reorder="handleReorder"
        @task-created="handleInlineTaskCreated"
        @change-year="handleYearChange"
        @change-sprint="handleSprintChange"
        @create-sprint="handleCreateSprint"
        @columns-changed="refreshCurrentSprintColumns"
        @delete-sprint="handleDeleteSprint"
        @update-sprint-goal="handleUpdateSprintGoal"
      />
    </div>

    <!-- 弹窗们 -->
    <TaskModal
      :visible="taskModal.visible"
      :task="taskModal.task"
      :defaultStatus="taskModal.defaultStatus"
      :projectId="currentProjectId"
      :sprintId="selectedSprintId"
      :columns="currentColumns"
      @close="taskModal.visible = false"
      @task-created="handleTaskCreated"
      @task-updated="handleTaskUpdated"
      @comment-changed="handleCommentChanged"
      @delete="confirmDeleteTask"
      @tag-labels-updated="loadProjects"
    />

    <ProjectModal
      :visible="projectModal.visible"
      :project="projectModal.project"
      @close="projectModal.visible = false"
      @submit="handleProjectSubmit"
    />

    <ConfirmModal
      :visible="confirmModal.visible"
      :title="confirmModal.title"
      :message="confirmModal.message"
      :confirmText="confirmModal.confirmText"
      @confirm="confirmModal.onConfirm && confirmModal.onConfirm()"
      @cancel="confirmModal.visible = false"
    />

    <Toast ref="toast" />
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Sidebar from '../components/Sidebar.vue'
import KanbanBoard from '../components/KanbanBoard.vue'
import TaskModal from '../components/TaskModal.vue'
import ProjectModal from '../components/ProjectModal.vue'
import ConfirmModal from '../components/ConfirmModal.vue'
import Toast from '../components/Toast.vue'
import { kanbanApi, projectApi, taskApi, exportData, sprintApi, commentApi } from '../api'
import { useAuthStore } from '../stores/auth.js'
import { isAdminEmail } from '../utils/admin.js'
import { clearLastKanbanProjectId, setLastKanbanProjectId } from '../utils/lastKanbanProject.js'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

// ==================== 状态 ====================
const projects = ref([])
const tasks = ref([])
const currentProjectId = ref(null)
const projectsLoading = ref(true)
const toast = ref(null)
const sidebarCollapsed = ref(false)
let sidebarHoverTimer = null
let justCollapsed = false
let manualExpanded = false // 手动点击展开的标志

// 无项目空状态下仍提供账户入口。
const avatarColors = computed(() => auth.avatarColors)
const avatarLetter = computed(() => auth.avatarLetter)
const displayName = computed(() => auth.displayName)
const userEmail = computed(() => auth.user?.email || '')
const userAvatarUrl = computed(() => auth.user?.avatar_url || '')
const isAdminUser = computed(() => isAdminEmail(userEmail.value))
const userAvatarStyle = computed(() => ({
  background: userAvatarUrl.value ? 'none' : `linear-gradient(135deg, ${avatarColors.value[0]}, ${avatarColors.value[1]})`
}))
const showUserMenu = ref(false)
const userMenuRef = ref(null)

const handleAvatarError = (event) => {
  event.target.style.display = 'none'
}

const toggleUserMenu = () => {
  showUserMenu.value = !showUserMenu.value
}

const handleClickOutside = (event) => {
  if (userMenuRef.value && !userMenuRef.value.contains(event.target)) {
    showUserMenu.value = false
  }
}

const goSettings = () => {
  showUserMenu.value = false
  router.push('/settings')
}

const goAdminDashboard = () => {
  showUserMenu.value = false
  router.push('/admin/dashboard')
}

const handleLogout = async () => {
  showUserMenu.value = false
  await auth.logout()
  router.push('/login')
}

// Sprint 状态
const allSprints = ref([]) // 当前项目的所有 Sprint
const selectedSprintId = ref(null)
const selectedYear = ref(new Date().getFullYear())

// 当前项目的 Sprint 列表（已过滤并排序）
const currentProjectSprints = computed(() => allSprints.value)

// 可用年份列表（从 Sprint 的 end_date 提取）
const availableYears = computed(() => {
  const years = new Set(allSprints.value.map(s => new Date(s.end_date).getFullYear()))
  // 确保当前年份也在其中
  years.add(new Date().getFullYear())
  return [...years].sort((a, b) => b - a)
})

const onSidebarHover = (entering) => {
  clearTimeout(sidebarHoverTimer)
  if (entering) {
    if (justCollapsed || manualExpanded) return // 刚手动收起 或 手动展开中，忽略 hover
    sidebarCollapsed.value = false
  } else {
    sidebarHoverTimer = setTimeout(() => {
      if (manualExpanded) return // 手动展开状态，不自动收回
      sidebarCollapsed.value = true
    }, 300)
  }
}

const collapseSidebar = () => {
  clearTimeout(sidebarHoverTimer)
  sidebarCollapsed.value = true
  manualExpanded = false
  justCollapsed = true
  setTimeout(() => { justCollapsed = false }, 500)
}

const toggleSidebar = () => {
  clearTimeout(sidebarHoverTimer)
  if (sidebarCollapsed.value) {
    // 手动展开：锁定状态，hover 离开不收回
    manualExpanded = true
    justCollapsed = false
    sidebarCollapsed.value = false
  } else {
    collapseSidebar()
  }
}

const currentProject = computed(() =>
  projects.value.find(p => p.id === currentProjectId.value) || null
)

// 弹窗状态
const taskModal = reactive({ visible: false, task: null, defaultStatus: 'todo' })
const projectModal = reactive({ visible: false, project: null })
const confirmModal = reactive({
  visible: false,
  title: '',
  message: '',
  confirmText: '确定',
  onConfirm: null
})

const currentSprint = computed(() =>
  allSprints.value.find(s => s.id === selectedSprintId.value) || null
)

// 列数据由当前 Sprint 独立持有。
const currentColumns = computed(() => {
  if (!currentSprint.value?.columns?.length) return []
  return [...currentSprint.value.columns]
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
})

const refreshCurrentSprintColumns = async () => {
  if (!currentProjectId.value) return
  await loadSprints(currentProjectId.value)
}

// 监听路由参数变化（浏览器前进/后退）
watch(() => route.params.projectId, async (newId) => {
  if (!newId || !projects.value.length) return
  if (newId !== currentProjectId.value && projects.value.find(p => p.id === newId)) {
    await selectProject(newId)
  }
})

// ==================== 初始化 ====================
onMounted(async () => {
  document.addEventListener('click', handleClickOutside)
  await loadProjects()
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleClickOutside)
})

// ==================== 项目操作 ====================
const applyBootstrapData = (payload) => {
  projects.value = payload.projects || []
  allSprints.value = payload.sprints || []
  tasks.value = payload.tasks || []
  currentProjectId.value = payload.currentProjectId || null
  selectedSprintId.value = payload.selectedSprintId || null
  selectedYear.value = payload.selectedYear || new Date().getFullYear()
  if (currentProjectId.value) {
    setLastKanbanProjectId(currentProjectId.value)
  } else {
    clearLastKanbanProjectId()
  }
}

const loadProjects = async () => {
  projectsLoading.value = true
  try {
    const routeId = route.params.projectId || null
    const { data } = await kanbanApi.bootstrap(routeId)
    applyBootstrapData(data.data)
    if (currentProjectId.value && routeId !== currentProjectId.value) {
      router.replace({ name: 'Kanban', params: { projectId: currentProjectId.value } })
    }
  } catch (e) {
    const status = e?.response?.status
    if (status === 401 || status === 403) {
      // 认证失败：给用户一秒看提示后跳转登录页
      toast.value?.show('登录已过期，请重新登录', 'error')
      setTimeout(() => {
        const authStore = useAuthStore()
        authStore.clearAuth()
        router.replace({ path: '/login', query: { redirect: route.fullPath } })
      }, 1200)
    } else if (!e?.response) {
      // 网络层完全无响应（后端未启动 / 断网）
      toast.value?.show('无法连接服务器，请确认后端服务已启动', 'error')
    } else {
      toast.value?.show(`加载项目失败（${status ?? '未知错误'}）`, 'error')
    }
  } finally {
    projectsLoading.value = false
  }
}

const selectProject = async (id, isInit = false) => {
  // 切换项目时重置 Sprint 状态，让 loadSprints 自动选最新
  selectedSprintId.value = null
  currentProjectId.value = id
  setLastKanbanProjectId(id)
  if (!isInit) {
    router.replace({ name: 'Kanban', params: { projectId: id } })
  }
  try {
    const { data } = await kanbanApi.bootstrap(id)
    applyBootstrapData(data.data)
  } catch {
    toast.value?.show('加载项目失败', 'error')
  }
}

const openProjectModal = (proj) => {
  projectModal.project = proj
  projectModal.visible = true
}

const handleProjectSubmit = async (name) => {
  try {
    if (projectModal.project) {
      // 编辑重命名
      const { data } = await projectApi.update(projectModal.project.id, name)
      const idx = projects.value.findIndex(p => p.id === projectModal.project.id)
      if (idx !== -1) projects.value[idx] = data.data
      toast.value?.show('项目已重命名', 'success')
    } else {
      // 新建项目（后端自动创建默认 Sprint）
      const { data } = await projectApi.create(name)
      projects.value.push(data.data)
      await selectProject(data.data.id)
      toast.value?.show('项目创建成功 🎉', 'success')
    }
    projectModal.visible = false
  } catch {
    toast.value?.show('操作失败', 'error')
  }
}

const confirmDeleteProject = (proj) => {
  confirmModal.title = '删除项目'
  confirmModal.message = `确定删除「${proj.name}」？该项目下所有任务也将一并删除，操作不可撤销。`
  confirmModal.confirmText = '删除'
  confirmModal.onConfirm = () => deleteProject(proj)
  confirmModal.visible = true
}

// 项目拖拽排序
const handleProjectReorder = async (orders) => {
  // 乐观更新本地顺序
  const newList = [...projects.value]
  newList.sort((a, b) => {
    const oa = orders.find(o => o.id === a.id)?.sort_order ?? 0
    const ob = orders.find(o => o.id === b.id)?.sort_order ?? 0
    return oa - ob
  })
  projects.value = newList
  try {
    await projectApi.reorder(orders)
  } catch {
    await loadProjects() // 失败时回滚
  }
}

const deleteProject = async (proj) => {
  try {
    await projectApi.delete(proj.id)
    projects.value = projects.value.filter(p => p.id !== proj.id)
    if (currentProjectId.value === proj.id) {
      currentProjectId.value = null
      tasks.value = []
      allSprints.value = []
      selectedSprintId.value = null
      if (projects.value.length > 0) {
        await selectProject(projects.value[0].id)
      } else {
        clearLastKanbanProjectId()
        router.replace({ name: 'Kanban' })
      }
    }
    confirmModal.visible = false
    toast.value?.show('项目已删除', 'info')
  } catch {
    toast.value?.show('删除失败', 'error')
  }
}

// ==================== Sprint 操作 ====================
const loadSprints = async (projectId) => {
  try {
    const { data } = await sprintApi.getByProject(projectId)
    allSprints.value = data.data
    // 如果有 Sprint 且没有选中，自动选中最新一个
    if (allSprints.value.length > 0 && !selectedSprintId.value) {
      // 找到最新年份的最新 Sprint
      const latestSprint = allSprints.value[0] // 已按 end_date 降序
      selectedSprintId.value = latestSprint.id
      selectedYear.value = new Date(latestSprint.end_date).getFullYear()
    } else if (allSprints.value.length === 0) {
      selectedSprintId.value = null
      tasks.value = []
    }
  } catch {
    allSprints.value = []
  }
}

const loadTasksBySprint = async (sprintId) => {
  try {
    const { data } = await taskApi.getBySprint(sprintId)
    tasks.value = data.data
  } catch {
    tasks.value = []
  }
}

const handleYearChange = async (year) => {
  selectedYear.value = year
  // 从该年份的 Sprint 中选最新的一个
  const yearSprints = allSprints.value.filter(s => new Date(s.end_date).getFullYear() === year)
  if (yearSprints.length > 0) {
    selectedSprintId.value = yearSprints[0].id // 已按 end_date 降序
    await loadTasksBySprint(selectedSprintId.value)
  } else {
    selectedSprintId.value = null
    tasks.value = []
  }
}

const handleSprintChange = async (sprintId) => {
  selectedSprintId.value = sprintId
  if (sprintId) {
    const sprint = allSprints.value.find(s => s.id === sprintId)
    if (sprint) {
      selectedYear.value = new Date(sprint.end_date).getFullYear()
    }
    await loadTasksBySprint(sprintId)
  } else {
    tasks.value = []
  }
}

const handleCreateSprint = async (sprintData) => {
  try {
    const { data } = await sprintApi.create({
      project_id: currentProjectId.value,
      end_date: sprintData.end_date,
      goal: sprintData.goal || '',
      name: sprintData.name || '',
      copy_incomplete: sprintData.copy_incomplete || false
    })
    // 重新加载 Sprint 列表
    await loadSprints(currentProjectId.value)
    // 选中新创建的 Sprint
    await handleSprintChange(data.data.id)
    toast.value?.show('Sprint 创建成功', 'success')
  } catch (err) {
    if (err.response?.status === 409 && err.response?.data?.duplicate) {
      // 重复创建，提示用户
      toast.value?.show('该 Sprint 已创建，请勿重复创建', 'warning')
      // 通知 KanbanBoard 重新打开弹窗
      return { duplicate: true }
    }
    toast.value?.show('Sprint 创建失败', 'error')
  }
}

// 删除 Sprint
const handleDeleteSprint = async ({ id: sprintId, name }) => {
  try {
    await sprintApi.delete(sprintId)
    toast.value?.show(`「${name}」已删除`, 'info')
    // 先清空选中状态，让 loadSprints 自动选中最新 Sprint
    selectedSprintId.value = null
    // 重新加载 Sprint 列表（会自动选中最新一个）
    await loadSprints(currentProjectId.value)
    // 加载当前选中 Sprint 的任务
    if (selectedSprintId.value) {
      await loadTasksBySprint(selectedSprintId.value)
    }
  } catch {
    toast.value?.show('删除 Sprint 失败', 'error')
  }
}

// 更新 Sprint 目标（即时保存）
const handleUpdateSprintGoal = async ({ id, goal }) => {
  try {
    await sprintApi.update(id, { goal })
    // 本地更新 allSprints 中该 Sprint 的 goal
    const idx = allSprints.value.findIndex(s => s.id === id)
    if (idx !== -1) {
      allSprints.value[idx] = { ...allSprints.value[idx], goal }
    }
  } catch {
    toast.value?.show('目标保存失败', 'error')
  }
}

const openTaskModal = (task, defaultStatus) => {
  taskModal.task = task || null
  taskModal.defaultStatus = defaultStatus || 'todo'
  taskModal.visible = true
}

const handleTaskCreated = async (task) => {
  tasks.value.push({ ...task, comment_count: 0 })
  taskModal.visible = false
  toast.value?.show('任务创建成功', 'success')
}

const handleInlineTaskCreated = async (task) => {
  tasks.value.push({ ...task, comment_count: 0 })
  toast.value?.show('任务创建成功', 'success')
}

const handleTaskUpdated = async (task) => {
  const idx = tasks.value.findIndex(t => t.id === task.id)
  if (idx !== -1) {
    // 合并更新，保留 comment_count 等列表接口才有的字段
    tasks.value[idx] = { ...tasks.value[idx], ...task }
  }
}

const handleCommentChanged = async (taskId) => {
  const idx = tasks.value.findIndex(t => t.id === taskId)
  if (idx !== -1) {
    try {
      const { data } = await commentApi.getByTask(taskId)
      tasks.value[idx] = { ...tasks.value[idx], comment_count: data.data.length }
    } catch { /* 静默 */ }
  }
}

const confirmDeleteTask = (task) => {
  confirmModal.title = '删除任务'
  confirmModal.message = `确定删除「${task.title}」？`
  confirmModal.confirmText = '删除'
  confirmModal.onConfirm = () => deleteTask(task)
  confirmModal.visible = true
}

const deleteTask = async (task) => {
  try {
    await taskApi.delete(task.id)
    tasks.value = tasks.value.filter(t => t.id !== task.id)
    confirmModal.visible = false
    if (taskModal.visible && taskModal.task?.id === task.id) {
      taskModal.visible = false
    }
    toast.value?.show('任务已删除', 'info')
  } catch {
    toast.value?.show('删除失败', 'error')
  }
}

const handleReorder = async (orders) => {
  orders.forEach(({ id, status, sort_order }) => {
    const task = tasks.value.find(t => t.id === id)
    if (task) {
      task.status = status
      task.sort_order = sort_order
    }
  })
  try {
    await taskApi.reorder(orders)
  } catch {
    if (selectedSprintId.value) {
      await loadTasksBySprint(selectedSprintId.value)
    }
  }
}

// ==================== 导出备份 ====================
const handleExport = async () => {
  try {
    const { data } = await exportData()
    const blob = new Blob([JSON.stringify(data.data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `axin-kanban-backup-${new Date().toISOString().slice(0,10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast.value?.show('数据备份已导出', 'success')
  } catch {
    toast.value?.show('导出失败', 'error')
  }
}
</script>

<style scoped>
.app-layout {
  display: flex;
  height: 100vh;
  overflow: hidden;
}

.sidebar-hover-zone {
  flex-shrink: 0;
  display: flex;
  position: relative;
}

/* 折叠时扩大 hover 热区 */
.sidebar-hover-zone::before {
  content: '';
  position: absolute;
  top: 0;
  right: -8px;
  bottom: 0;
  width: 8px;
}

.main-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--bg-main);
  position: relative;
}

.sidebar-toggle {
  position: absolute;
  top: 23px;
  left: 12px;
  z-index: 20;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid var(--border-color);
  background: var(--bg-card);
  color: var(--text-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  transition: var(--transition);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.sidebar-toggle:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
  border-color: rgba(98, 57, 246, 0.25);
}

.empty-state {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}

.empty-user-avatar-wrapper {
  position: absolute;
  top: 22px;
  right: 30px;
  z-index: 30;
}

.empty-user-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  user-select: none;
  overflow: hidden;
  transition: transform 0.15s, box-shadow 0.15s;
  box-shadow: 0 4px 12px rgba(98, 57, 246, 0.2);
}

.empty-user-avatar:hover {
  transform: scale(1.08);
  box-shadow: 0 6px 18px rgba(98, 57, 246, 0.3);
}

.empty-user-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.empty-user-menu {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 220px;
  overflow: hidden;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.06);
}

.empty-user-menu-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
}

.empty-user-menu-avatar {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  overflow: hidden;
  border-radius: 50%;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.empty-user-menu-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.empty-user-menu-name,
.empty-user-menu-email {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.empty-user-menu-name {
  color: #333;
  font-size: 14px;
  font-weight: 600;
}

.empty-user-menu-email {
  color: #999;
  font-size: 11px;
}

.empty-user-menu-divider {
  height: 1px;
  margin: 0 12px;
  background: #f0f0f0;
}

.empty-user-menu-item {
  width: 100%;
  padding: 10px 16px;
  border: none;
  background: none;
  color: #555;
  font-size: 13px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  transition: background 0.15s;
}

.empty-user-menu-item:hover {
  background: #f8f8f8;
}

.empty-user-menu-item.logout {
  color: #e74c3c;
}

.empty-user-menu-item.logout:hover {
  background: #fef2f2;
}

.dropdown-enter-active,
.dropdown-leave-active {
  transition: opacity 0.15s, transform 0.15s;
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.95);
}

.empty-state-inner {
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.empty-logo {
  width: 72px;
  height: 72px;
  object-fit: contain;
  margin-bottom: 4px;
  opacity: 0.6;
}

.empty-logo-text {
  width: 72px;
  height: 72px;
  margin: 0 auto 4px;
  border-radius: 18px;
  background: linear-gradient(135deg, #6239F6, #297AF2);
  color: white;
  font-size: 42px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0.6;
}

.empty-state-inner h2 {
  font-size: 22px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
}

.empty-state-inner p {
  font-size: 14px;
  color: var(--text-muted);
  margin: 0;
}

.btn-create-first {
  margin-top: 10px;
  background: var(--accent-gradient);
  color: #fff;
  border: none;
  border-radius: var(--radius-pill);
  padding: 11px 24px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  transition: var(--transition);
  box-shadow: var(--shadow-accent);
}

.btn-create-first:hover {
  background: var(--accent-gradient-hover);
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(98, 57, 246, 0.35);
}

.board-loading {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
}

.board-loading-inner {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px 20px;
}

.loading-mark {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: var(--accent-gradient);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  font-weight: 700;
  box-shadow: var(--shadow-accent);
}

.loading-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.loading-copy strong {
  color: var(--text-primary);
  font-size: 15px;
}

.loading-copy span {
  font-size: 13px;
}
</style>
