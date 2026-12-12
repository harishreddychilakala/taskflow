const Comment = require('../models/comment.model');
const Project = require('../models/project.model');
const Task = require('../models/task.model');
const Issue = require('../models/issue.model');
const AppError = require('../utils/AppError');
const { escapeRegex } = require('../utils/sanitize');
const { assertAssigneeIsMember } = require('./project.service');
const { runWithKanbanLock } = require('./kanbanLock.service');

const SORT_FIELD_MAP = {
  position: 'position',
  dueDate: 'dueDate',
  priority: 'priority',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
};

function parseCsvFilter(value) {
  if (!value) return null;
  const parts = value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : null;
}

function buildTaskQueryFilter({ projectScope, query, currentUserId }) {
  const filter = {};

  if (Array.isArray(projectScope)) {
    filter.project = { $in: projectScope };
  } else if (projectScope) {
    filter.project = projectScope;
  }

  const statuses = parseCsvFilter(query.status);
  if (statuses) filter.status = { $in: statuses };

  const priorities = parseCsvFilter(query.priority);
  if (priorities) filter.priority = { $in: priorities };

  if (query.assignee === 'me') {
    filter.assignee = currentUserId;
  } else if (query.assignee === 'unassigned') {
    filter.assignee = null;
  } else if (query.assignee) {
    filter.assignee = query.assignee;
  }

  if (query.overdue === 'true') {
    filter.status = filter.status || { $ne: 'completed' };
    filter.dueDate = { $ne: null, $lt: new Date() };
  }

  if (query.tag) {
    filter.tags = query.tag;
  }

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ key: regex }, { title: regex }, { description: regex }];
  }

  return filter;
}

async function populateTask(taskOrId) {
  return Task.findById(taskOrId._id || taskOrId)
    .populate('project', 'name key')
    .populate('assignee', 'name email avatarColor')
    .populate('reporter', 'name email avatarColor');
}

async function withKanbanMutation(projectId, operation) {
  return runWithKanbanLock(projectId, operation);
}

function sessionOptions(session) {
  return session ? { session } : {};
}

function withSession(query, session) {
  return session ? query.session(session) : query;
}

async function loadColumn(projectId, status, session, excludedTaskId = null) {
  const filter = { project: projectId, status };
  if (excludedTaskId) filter._id = { $ne: excludedTaskId };
  return withSession(Task.find(filter), session).sort({ position: 1, createdAt: 1, _id: 1 });
}

async function writeContiguousPositions(tasks, projectId, session, verifyLock) {
  if (tasks.length === 0) return;

  const maxPosition = Math.max(-1, ...tasks.map((task) => task.position ?? -1));
  for (let index = 0; index < tasks.length; index += 1) {
    await verifyLock();
    await Task.updateOne(
      { _id: tasks[index]._id, project: projectId },
      { $set: { position: maxPosition + index + 1 } },
      sessionOptions(session)
    );
  }

  for (let index = 0; index < tasks.length; index += 1) {
    await verifyLock();
    await Task.updateOne(
      { _id: tasks[index]._id, project: projectId },
      { $set: { position: index } },
      sessionOptions(session)
    );
  }
}

async function moveTaskWhileLocked(projectId, task, status, position, context) {
  const { session, verifyLock } = context;
  const previousStatus = task.status;

  if (previousStatus === status) {
    const column = await loadColumn(projectId, status, session);
    const reordered = column.filter((item) => item._id.toString() !== task._id.toString());
    const targetPosition = Math.max(0, Math.min(position, reordered.length));
    reordered.splice(targetPosition, 0, task);
    await writeContiguousPositions(reordered, projectId, session, verifyLock);
    return;
  }

  const sourceTasks = await loadColumn(projectId, previousStatus, session, task._id);
  const destinationTasks = await loadColumn(projectId, status, session);
  const targetPosition = Math.max(0, Math.min(position, destinationTasks.length));
  const reorderedDestination = [...destinationTasks];
  reorderedDestination.splice(targetPosition, 0, task);

  const destinationMax = Math.max(-1, ...destinationTasks.map((item) => item.position ?? -1));
  const completedAt = status === 'completed' ? new Date() : null;
  await verifyLock();
  await Task.updateOne(
    { _id: task._id, project: projectId, status: previousStatus },
    {
      $set: {
        status,
        position: destinationMax + 1,
        completedAt,
      },
    },
    sessionOptions(session)
  );

  await writeContiguousPositions(sourceTasks, projectId, session, verifyLock);
  await writeContiguousPositions(reorderedDestination, projectId, session, verifyLock);
}

async function listTasks({ projectId, query, currentUserId }) {
  let projectScope = projectId;

  if (!projectScope) {
    const userProjects = await Project.find({ 'members.user': currentUserId })
      .select('_id')
      .lean();
    const accessibleIds = userProjects.map((p) => p._id);

    if (query.projectId) {
      const hasAccess = accessibleIds.some((id) => id.toString() === query.projectId);
      if (!hasAccess) {
        throw new AppError('You do not have access to this project', 403, 'FORBIDDEN');
      }
      projectScope = query.projectId;
    } else {
      projectScope = accessibleIds;
    }
  }

  const filter = buildTaskQueryFilter({ projectScope, query, currentUserId });
  const sortField = SORT_FIELD_MAP[query.sortBy] || 'position';
  const sortDir = query.order === 'desc' ? -1 : 1;
  const page = query.page || 1;
  const limit = query.limit || 50;
  const skip = (page - 1) * limit;

  const [tasks, total] = await Promise.all([
    Task.find(filter)
      .sort({ [sortField]: sortDir, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('project', 'name key')
      .populate('assignee', 'name email avatarColor')
      .populate('reporter', 'name email avatarColor'),
    Task.countDocuments(filter),
  ]);

  return {
    tasks,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function createTask(project, reporterId, payload) {
  assertAssigneeIsMember(project, payload.assignee);

  const taskId = await withKanbanMutation(project._id, async ({ session, verifyLock }) => {
    await verifyLock();
    const updatedProject = await Project.findByIdAndUpdate(
      project._id,
      { $inc: { taskCounter: 1 } },
      { new: true, ...sessionOptions(session) }
    );
    if (!updatedProject) {
      throw new AppError('Project not found', 404, 'NOT_FOUND');
    }
    const status = payload.status || 'todo';
    const column = await loadColumn(project._id, status, session);
    await writeContiguousPositions(
      column,
      project._id,
      session,
      verifyLock
    );
    const position = column.length;

    await verifyLock();
    const [task] = await Task.create(
      [
        {
          project: project._id,
          key: `${updatedProject.key}-${updatedProject.taskCounter}`,
          title: payload.title,
          description: payload.description,
          status,
          priority: payload.priority || 'medium',
          position,
          assignee: payload.assignee || null,
          reporter: reporterId,
          dueDate: payload.dueDate || null,
          tags: payload.tags || [],
          completedAt: status === 'completed' ? new Date() : null,
        },
      ],
      sessionOptions(session)
    );
    return task._id;
  });

  return populateTask(taskId);
}

async function getTaskById(projectId, taskId) {
  const task = await Task.findOne({ _id: taskId, project: projectId })
    .populate('project', 'name key')
    .populate('assignee', 'name email avatarColor')
    .populate('reporter', 'name email avatarColor');

  if (!task) {
    throw new AppError('Task not found in this project', 404, 'NOT_FOUND');
  }

  const linkedIssues = await Issue.find({ project: projectId, linkedTask: taskId })
    .select('key title status severity type')
    .lean();

  return { task, linkedIssues };
}

async function updateTask(project, taskId, updates) {
  await withKanbanMutation(project._id, async (context) => {
    const currentTask = await withSession(
      Task.findOne({ _id: taskId, project: project._id }),
      context.session
    );
    if (!currentTask) {
      throw new AppError('Task not found in this project', 404, 'NOT_FOUND');
    }

    const metadata = { ...updates };
    delete metadata.status;
    await applyTaskUpdates(project, currentTask, metadata, context.session, context.verifyLock);

    if (updates.status !== undefined && updates.status !== currentTask.status) {
      await moveTaskWhileLocked(
        project._id,
        currentTask,
        updates.status,
        Number.MAX_SAFE_INTEGER,
        context
      );
    }
  });
  return populateTask(taskId);
}

async function applyTaskUpdates(project, task, updates, session = null, verifyLock = async () => {}) {
  if (updates.assignee !== undefined) {
    assertAssigneeIsMember(project, updates.assignee);
    task.assignee = updates.assignee;
  }

  if (updates.title !== undefined) task.title = updates.title;
  if (updates.description !== undefined) task.description = updates.description;
  if (updates.priority !== undefined) task.priority = updates.priority;
  if (updates.dueDate !== undefined) task.dueDate = updates.dueDate;
  if (updates.tags !== undefined) task.tags = updates.tags;

  await verifyLock();
  if (session) await task.save({ session });
  else await task.save();
}

async function moveTask(projectId, taskId, { status, position }) {
  await withKanbanMutation(projectId, async (context) => {
    const task = await withSession(
      Task.findOne({ _id: taskId, project: projectId }),
      context.session
    );
    if (!task) {
      throw new AppError('Task not found in this project', 404, 'NOT_FOUND');
    }

    await moveTaskWhileLocked(projectId, task, status, position, context);
  });
  return populateTask(taskId);
}

async function deleteTask(projectId, taskId) {
  await withKanbanMutation(projectId, async (context) => {
    const task = await withSession(Task.findOne({ _id: taskId, project: projectId }), context.session);
    if (!task) {
      throw new AppError('Task not found in this project', 404, 'NOT_FOUND');
    }

    const sourceTasks = await loadColumn(projectId, task.status, context.session, taskId);
    await context.verifyLock();
    await withSession(
      Task.findOneAndDelete({ _id: taskId, project: projectId }),
      context.session
    );
    await writeContiguousPositions(
      sourceTasks,
      projectId,
      context.session,
      context.verifyLock
    );

    await Comment.deleteMany(
      { targetType: 'task', targetId: taskId },
      sessionOptions(context.session)
    );
    await Issue.updateMany(
      { project: projectId, linkedTask: taskId },
      { $set: { linkedTask: null } },
      sessionOptions(context.session)
    );
  });
}

module.exports = {
  listTasks,
  createTask,
  getTaskById,
  updateTask,
  moveTask,
  deleteTask,
};
