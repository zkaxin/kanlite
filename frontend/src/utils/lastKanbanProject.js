const LAST_KANBAN_PROJECT_KEY = 'kanlite_last_project_id'

export function getLastKanbanProjectId() {
  try {
    return sessionStorage.getItem(LAST_KANBAN_PROJECT_KEY)
  } catch {
    return null
  }
}

export function setLastKanbanProjectId(projectId) {
  if (!projectId) return
  try {
    sessionStorage.setItem(LAST_KANBAN_PROJECT_KEY, projectId)
  } catch {}
}

export function clearLastKanbanProjectId() {
  try {
    sessionStorage.removeItem(LAST_KANBAN_PROJECT_KEY)
  } catch {}
}
