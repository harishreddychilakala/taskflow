const Comment = require('../models/comment.model');
const Project = require('../models/project.model');
const Task = require('../models/task.model');
const Issue = require('../models/issue.model');
const AppError = require('../utils/AppError');
const { escapeRegex } = require('../utils/sanitize');
const { assertAssigneeIsMember } = require('./project.service');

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

  const updatedProject = await Project.findByIdAndUpdate(
    project._id,
    { $inc: { taskCounter: 1 } },
    { new: true }
  );

  const key = `${updatedProject.key}-${updatedProject.taskCounter}`;
  const position = await Task.countDocuments({
    project: project._id,
    status: payload.status || 'todo',
  });

  const task = await Task.create({
    project: project._id,
    key,
    title: payload.title,
    description: payload.description,
    status: payload.status || 'todo',
    priority: payload.priority || 'medium',
    position,
    assignee: payload.assignee || null,
    reporter: reporterId,
    dueDate: payload.dueDate || null,
    tags: payload.tags || [],
    completedAt: payload.status === 'completed' ? new Date() : null,
  });

  return populateTask(task);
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
  const task = await Task.findOne({ _id: taskId, project: project._id });
  if (!task) {
    throw new AppError('Task not found in this project', 404, 'NOT_FOUND');
  }

  if (updates.assignee !== undefined) {
    assertAssigneeIsMember(project, updates.assignee);
    task.assignee = updates.assignee;
  }

  if (updates.title !== undefined) task.title = updates.title;
  if (updates.description !== undefined) task.description = updates.description;
  if (updates.priority !== undefined) task.priority = updates.priority;
  if (updates.dueDate !== undefined) task.dueDate = updates.dueDate;
  if (updates.tags !== undefined) task.tags = updates.tags;

  if (updates.status !== undefined && updates.status !== task.status) {
    task.status = updates.status;
    task.completedAt = updates.status === 'completed' ? new Date() : null;
  }

  await task.save();
  return populateTask(task);
}

async function moveTask(projectId, taskId, { status, position }) {
  const task = await Task.findOne({ _id: taskId, project: projectId });
  if (!task) {
    throw new AppError('Task not found in this project', 404, 'NOT_FOUND');
  }

  const previousStatus = task.status;

  if (previousStatus === status) {
    const columnTasks = await Task.find({ project: projectId, status }).sort({
      position: 1,
      createdAt: 1,
    });
    const reordered = columnTasks.filter((t) => t._id.toString() !== taskId.toString());
    const clampedIndex = Math.max(0, Math.min(position, reordered.length));
    reordered.splice(clampedIndex, 0, task);

    await Promise.all(
      reordered.map((item, idx) =>
        Task.updateOne({ _id: item._id }, { $set: { position: idx } })
      )
    );
  } else {
    const [sourceTasks, targetTasks] = await Promise.all([
      Task.find({ project: projectId, status: previousStatus, _id: { $ne: taskId } }).sort({
        position: 1,
        createdAt: 1,
      }),
      Task.find({ project: projectId, status }).sort({ position: 1, createdAt: 1 }),
    ]);

    const clampedIndex = Math.max(0, Math.min(position, targetTasks.length));
    task.status = status;
    task.completedAt = status === 'completed' ? new Date() : null;
    targetTasks.splice(clampedIndex, 0, task);

    const ops = [
      ...sourceTasks.map((item, idx) =>
        Task.updateOne({ _id: item._id }, { $set: { position: idx } })
      ),
      ...targetTasks.map((item, idx) =>
        Task.updateOne(
          { _id: item._id },
          {
            $set: {
              position: idx,
              ...(item._id.toString() === taskId.toString()
                ? { status, completedAt: task.completedAt }
                : {}),
            },
          }
        )
      ),
    ];

    await Promise.all(ops);
  }

  return populateTask(taskId);
}

async function deleteTask(projectId, taskId) {
  const task = await Task.findOneAndDelete({ _id: taskId, project: projectId });
  if (!task) {
    throw new AppError('Task not found in this project', 404, 'NOT_FOUND');
  }

  await Promise.all([
    Comment.deleteMany({ targetType: 'task', targetId: taskId }),
    Issue.updateMany(
      { project: projectId, linkedTask: taskId },
      { $set: { linkedTask: null } }
    ),
  ]);
}

module.exports = {
  listTasks,
  createTask,
  getTaskById,
  updateTask,
  moveTask,
  deleteTask,
};
