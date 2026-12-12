const Comment = require('../models/comment.model');
const Project = require('../models/project.model');
const Task = require('../models/task.model');
const Issue = require('../models/issue.model');
const AppError = require('../utils/AppError');

const TARGET_CONFIG = {
  task: { model: Task, modelName: 'Task', label: 'Task' },
  issue: { model: Issue, modelName: 'Issue', label: 'Issue' },
};

async function resolveTargetAndAuthorize({
  projectId,
  targetType,
  targetId,
  userId,
  allowedRoles,
}) {
  const cfg = TARGET_CONFIG[targetType];
  if (!cfg) {
    throw new AppError('Invalid comment target type', 400, 'VALIDATION_ERROR');
  }

  const targetQuery = projectId ? { _id: targetId, project: projectId } : { _id: targetId };
  const target = await cfg.model.findOne(targetQuery).select('_id project');
  if (!target) {
    throw new AppError(`${cfg.label} not found`, 404, 'NOT_FOUND');
  }

  const project = await Project.findById(target.project);
  if (!project) {
    throw new AppError('Parent project not found', 404, 'NOT_FOUND');
  }

  const membership = project.members.find(
    (m) => m.user.toString() === userId.toString()
  );
  if (!membership) {
    throw new AppError(`You do not have access to this ${cfg.label.toLowerCase()}`, 403, 'FORBIDDEN');
  }

  if (!allowedRoles.includes(membership.role)) {
    throw new AppError(
      `Insufficient project permissions. Required role: ${allowedRoles.join(' or ')}`,
      403,
      'FORBIDDEN'
    );
  }

  return { project, target, memberRole: membership.role, targetModel: cfg.modelName };
}

async function listComments({ projectId, targetType, targetId, userId, page = 1, limit = 30 }) {
  await resolveTargetAndAuthorize({
    projectId,
    targetType,
    targetId,
    userId,
    allowedRoles: ['owner', 'maintainer', 'member', 'viewer'],
  });

  const filter = { targetType, targetId };
  const skip = (page - 1) * limit;

  const [comments, total] = await Promise.all([
    Comment.find(filter)
      .sort({ createdAt: 1 })
      .skip(skip)
      .limit(limit)
      .populate('author', 'name email avatarColor'),
    Comment.countDocuments(filter),
  ]);

  return {
    comments,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function createComment({ projectId, targetType, targetId, userId, body }) {
  const { project, targetModel } = await resolveTargetAndAuthorize({
    projectId,
    targetType,
    targetId,
    userId,
    allowedRoles: ['owner', 'maintainer', 'member'],
  });

  const comment = await Comment.create({
    project: project._id,
    targetType,
    targetModel,
    targetId,
    author: userId,
    body,
  });

  return Comment.findById(comment._id).populate('author', 'name email avatarColor');
}

async function updateComment({ projectId, commentId, userId, body }) {
  const comment = await Comment.findOne({ _id: commentId, project: projectId });
  if (!comment) {
    throw new AppError('Comment not found in this project', 404, 'NOT_FOUND');
  }

  if (comment.author.toString() !== userId.toString()) {
    throw new AppError('Only the comment author can edit this comment', 403, 'FORBIDDEN');
  }

  comment.body = body;
  comment.isEdited = true;
  await comment.save();

  return Comment.findById(comment._id).populate('author', 'name email avatarColor');
}

async function deleteComment({ projectId, commentId, userId, memberRole }) {
  const comment = await Comment.findOne({ _id: commentId, project: projectId });
  if (!comment) {
    throw new AppError('Comment not found in this project', 404, 'NOT_FOUND');
  }

  const isAuthor = comment.author.toString() === userId.toString();
  const isLead = ['owner', 'maintainer'].includes(memberRole);

  if (!isAuthor && !isLead) {
    throw new AppError('You do not have permission to delete this comment', 403, 'FORBIDDEN');
  }

  await Comment.deleteOne({ _id: comment._id });
}

module.exports = {
  listComments,
  createComment,
  updateComment,
  deleteComment,
};
