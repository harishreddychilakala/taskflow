const Project = require('../models/project.model');
const Task = require('../models/task.model');
const AppError = require('../utils/AppError');
const { TASK_STATUSES } = require('../constants/enums');
const { supportsTransactions } = require('../config/db');
const { runWithKanbanLock } = require('./kanbanLock.service');

function compareTaskOrder(left, right) {
  const leftPosition = Number.isInteger(left.position) ? left.position : Number.MAX_SAFE_INTEGER;
  const rightPosition = Number.isInteger(right.position) ? right.position : Number.MAX_SAFE_INTEGER;
  if (leftPosition !== rightPosition) return leftPosition - rightPosition;

  const leftCreated = new Date(left.createdAt || 0).getTime();
  const rightCreated = new Date(right.createdAt || 0).getTime();
  if (leftCreated !== rightCreated) return leftCreated - rightCreated;
  return left._id.toString().localeCompare(right._id.toString());
}

function inspectPositions(tasks) {
  const validStatuses = new Set(TASK_STATUSES);
  const columns = Object.fromEntries(TASK_STATUSES.map((status) => [status, []]));
  const invalidStatuses = [];

  for (const task of tasks) {
    if (!validStatuses.has(task.status)) {
      invalidStatuses.push({
        taskId: task._id.toString(),
        key: task.key,
        status: task.status,
      });
      continue;
    }
    columns[task.status].push(task);
  }

  const positionIssues = {};
  for (const [status, columnTasks] of Object.entries(columns)) {
    const positions = columnTasks.map((task) => task.position);
    const validPositions = positions.filter(Number.isInteger);
    const frequencies = new Map();
    for (const position of validPositions) {
      frequencies.set(position, (frequencies.get(position) || 0) + 1);
    }
    const duplicates = [...frequencies.entries()]
      .filter(([, count]) => count > 1)
      .map(([position]) => position)
      .sort((a, b) => a - b);
    const negativePositions = validPositions.filter((position) => position < 0);
    const missingPositions = [];
    for (let position = 0; position < columnTasks.length; position += 1) {
      if (!frequencies.has(position)) missingPositions.push(position);
    }
    const invalidPositionTaskIds = columnTasks
      .filter((task) => !Number.isInteger(task.position))
      .map((task) => task._id.toString());

    positionIssues[status] = {
      taskCount: columnTasks.length,
      duplicatePositions: duplicates,
      missingPositions,
      negativePositions,
      invalidPositionTaskIds,
    };
  }

  const needsRepair = Object.values(positionIssues).some(
    (issue) =>
      issue.duplicatePositions.length > 0 ||
      issue.missingPositions.length > 0 ||
      issue.negativePositions.length > 0 ||
      issue.invalidPositionTaskIds.length > 0
  );

  return { invalidStatuses, positionIssues, needsRepair };
}

async function loadProjectState(projectId) {
  const project = await Project.findById(projectId);
  if (!project) throw new AppError('Project not found', 404, 'NOT_FOUND');

  const tasks = await Task.find({ project: projectId }).lean();
  const lock = project.kanbanLock || {};
  const now = new Date();
  const staleLock =
    lock.owner && lock.expiresAt && new Date(lock.expiresAt).getTime() <= now.getTime()
      ? {
          owner: lock.owner,
          fence: project.kanbanFence,
          expiresAt: lock.expiresAt,
        }
      : null;

  return {
    projectId: project._id.toString(),
    ...inspectPositions(tasks),
    staleLock,
  };
}

async function clearStaleLock(projectId, staleLock, now, processesStopped) {
  if (!supportsTransactions() && !processesStopped) {
    throw new AppError(
      'Stop all application processes before clearing a stale standalone Kanban lock',
      409,
      'KANBAN_LOCK_RECOVERY_REQUIRED'
    );
  }

  const result = await Project.updateOne(
    {
      _id: projectId,
      kanbanFence: staleLock.fence,
      'kanbanLock.owner': staleLock.owner,
      'kanbanLock.expiresAt': { $lte: now },
    },
    {
      $inc: { kanbanFence: 1 },
      $set: { 'kanbanLock.owner': null, 'kanbanLock.expiresAt': null },
    }
  );
  if (!result.modifiedCount) {
    throw new AppError('Kanban lock changed during recovery; inspect and retry', 409, 'KANBAN_LOCK_BUSY');
  }
}

async function repairProjectPositions(projectId) {
  await runWithKanbanLock(projectId, async ({ session, verifyLock }) => {
    const tasks = await Task.find({ project: projectId }).session(session || null).lean();
    const groups = Object.fromEntries(TASK_STATUSES.map((status) => [status, []]));
    for (const task of tasks) {
      if (groups[task.status]) groups[task.status].push(task);
    }

    for (const [status, column] of Object.entries(groups)) {
      if (column.length === 0) continue;
      column.sort(compareTaskOrder);
      const maxPosition = Math.max(
        -1,
        ...column.map((task) => (Number.isInteger(task.position) ? task.position : -1))
      );

      for (let index = 0; index < column.length; index += 1) {
        await verifyLock();
        const result = await Task.updateOne(
          { _id: column[index]._id, project: projectId, status },
          { $set: { position: maxPosition + index + 1 } },
          session ? { session } : {}
        );
        if (result.matchedCount === 0) {
          throw new AppError('Task changed during Kanban reconciliation', 409, 'KANBAN_RECONCILIATION_CONFLICT');
        }
      }

      for (let index = 0; index < column.length; index += 1) {
        await verifyLock();
        const result = await Task.updateOne(
          { _id: column[index]._id, project: projectId, status },
          { $set: { position: index } },
          session ? { session } : {}
        );
        if (result.matchedCount === 0) {
          throw new AppError('Task changed during Kanban reconciliation', 409, 'KANBAN_RECONCILIATION_CONFLICT');
        }
      }
    }
  });
}

async function reconcileKanbanProject(
  projectId,
  { apply = false, processesStopped = false, now = new Date() } = {}
) {
  const before = await loadProjectState(projectId);
  if (!apply) return { dryRun: true, changed: false, ...before };

  if (before.staleLock) {
    await clearStaleLock(projectId, before.staleLock, now, processesStopped);
  }
  if (before.needsRepair) {
    await repairProjectPositions(projectId);
  }

  const after = await loadProjectState(projectId);
  return {
    dryRun: false,
    changed: Boolean(before.staleLock || before.needsRepair),
    before,
    ...after,
  };
}

module.exports = {
  inspectPositions,
  reconcileKanbanProject,
};
