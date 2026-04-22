import { createRouter, createWebHistory } from 'vue-router'
import LandingPage from '../views/LandingPage.vue'
import KanbanView from '../views/KanbanView.vue'

const routes = [
  {
    path: '/',
    name: 'Landing',
    component: LandingPage
  },
  {
    path: '/kanban/:projectId?',
    name: 'Kanban',
    component: KanbanView
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

export default router
