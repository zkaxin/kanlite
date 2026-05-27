import { createRouter, createWebHistory } from 'vue-router'
import LandingPage from '../views/LandingPage.vue'
import KanbanView from '../views/KanbanView.vue'
import LoginView from '../views/LoginView.vue'
import RegisterView from '../views/RegisterView.vue'
import OAuthCallback from '../views/OAuthCallback.vue'
import SettingsView from '../views/SettingsView.vue'
import BlogView from '../views/BlogView.vue'
import KnowledgeView from '../views/KnowledgeView.vue'
import ChangelogView from '../views/ChangelogView.vue'
import AdminDashboardView from '../views/AdminDashboardView.vue'
import AboutView from '../views/AboutView.vue'
import { getLastKanbanProjectId } from '../utils/lastKanbanProject.js'
import { trackPageView } from '../utils/analytics.js'

const routes = [
  {
    path: '/',
    name: 'Landing',
    component: LandingPage
  },
  {
    path: '/blog/:slug?',
    name: 'Blog',
    component: BlogView
  },
  {
    path: '/knowledge/:slug?',
    name: 'Knowledge',
    component: KnowledgeView
  },
  {
    path: '/changelog',
    name: 'Changelog',
    component: ChangelogView
  },
  {
    path: '/about',
    name: 'About',
    component: AboutView
  },
  {
    path: '/admin/dashboard',
    name: 'AdminDashboard',
    component: AdminDashboardView,
    meta: { requiresAuth: true }
  },
  {
    path: '/login',
    name: 'Login',
    component: LoginView,
    meta: { guest: true }
  },
  {
    path: '/register',
    name: 'Register',
    component: RegisterView,
    meta: { guest: true }
  },
  {
    path: '/kanban/:projectId?',
    name: 'Kanban',
    component: KanbanView,
    meta: { requiresAuth: true }
  },
  {
    path: '/settings',
    name: 'Settings',
    component: SettingsView,
    meta: { requiresAuth: true }
  },
  {
    path: '/oauth/callback',
    name: 'OAuthCallback',
    component: OAuthCallback,
    meta: { guest: true }
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

// 路由守卫
router.beforeEach(async (to, from, next) => {
  // 动态导入避免循环依赖
  const { useAuthStore } = await import('../stores/auth.js')
  const auth = useAuthStore()

  // 只在首次加载（页面刷新）时恢复会话，导航期间不重复恢复
  if (!auth.initialized) {
    await auth.restoreSession()
  }

  if (auth.upgradeLoginRequired) {
    // 允许保留当前页面，由顶层升级确认弹窗阻止继续操作。
    return next()
  }

  // 需要鉴权的页面
  if (to.meta.requiresAuth && !auth.isLoggedIn) {
    return next({ path: '/login', query: { redirect: to.fullPath } })
  }

  // 已登录用户访问登录/注册页，跳转到看板
  if (to.meta.guest && auth.isLoggedIn) {
    return next('/kanban')
  }

  // 进入看板但未指定项目时，恢复用户离开看板前所在项目
  if (to.name === 'Kanban' && !to.params.projectId && auth.isLoggedIn) {
    const lastProjectId = getLastKanbanProjectId()
    if (lastProjectId) {
      return next({ name: 'Kanban', params: { projectId: lastProjectId }, replace: true })
    }
  }

  next()
})

router.afterEach((to, from) => {
  trackPageView(to.fullPath)
  if (from.name && to.fullPath !== from.fullPath) {
    window._hmt = window._hmt || []
    window._hmt.push(['_trackPageview', to.fullPath])
  }
})

export default router
