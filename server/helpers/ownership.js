/**
 * 归属验证辅助函数
 * 验证资源是否属于当前用户（通过 project → creator_id 链路）
 *
 * v0.16.0 改造：参数名 db → userDb，逻辑不变
 * 库即用户，creator_id 验证保留（迁移兼容 + 未来协作预留，无副作用）
 */
const getProjectById = userDb => userDb.prepare('SELECT * FROM projects WHERE id = ?')

/** 验证 project 归属当前用户，返回 project 或 null */
export function verifyProjectOwner(userDb, projectId, userId) {
  const project = getProjectById(userDb).get(projectId)
  if (!project || project.creator_id !== userId) return null
  return project
}

/** 通过 task 追溯验证项目归属 */
export function verifyTaskOwner(userDb, taskId, userId) {
  const task = userDb.prepare(`
    SELECT t.*, p.creator_id FROM tasks t
    JOIN projects p ON t.project_id = p.id
    WHERE t.id = ?
  `).get(taskId)
  if (!task || task.creator_id !== userId) return null
  return task
}

/** 通过 sprint 追溯验证项目归属 */
export function verifySprintOwner(userDb, sprintId, userId) {
  const sprint = userDb.prepare(`
    SELECT s.*, p.creator_id FROM sprints s
    JOIN projects p ON s.project_id = p.id
    WHERE s.id = ?
  `).get(sprintId)
  if (!sprint || sprint.creator_id !== userId) return null
  return sprint
}

/** 通过 comment 追溯验证项目归属 */
export function verifyCommentOwner(userDb, commentId, userId) {
  const comment = userDb.prepare(`
    SELECT c.*, p.creator_id FROM comments c
    JOIN tasks t ON c.task_id = t.id
    JOIN projects p ON t.project_id = p.id
    WHERE c.id = ?
  `).get(commentId)
  if (!comment || comment.creator_id !== userId) return null
  return comment
}
