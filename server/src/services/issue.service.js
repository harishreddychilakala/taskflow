const Comment = require('../models/comment.model');
const Project = require('../models/project.model');
const Task = require('../models/task.model');
const Issue = require('../models/issue.model');
const AppError = require('../utils/AppError');
const { escapeRegex } = require('../utils/sanitize');
const { assertAssigneeIsMember } = require('./project.service');

const SORT_FIELD_MAP = {
  severity: 'severity',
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

async function assertLinkedTaskInProject(projectId, linkedTaskId) {
  if (!linkedTaskId) return;
  const task = await Task.findOne({ _id: linkedTaskId, project: projectId }).select('_id');
  if (!task) {
    throw new AppError('Linked task does not belong to this project', 400, 'VALIDATION_ERROR');
  }
}

async function populateIssue(issueOrId) {
  return Issue.findById(issueOrId._id || issueOrId)
    .populate('project', 'name key')
    .populate('linkedTask', 'key title status')
    .populate('reporter', 'name email avatarColor')
    .populate('assignee', 'name email avatarColor')
    .populate('resolvedBy', 'name email avatarColor');
}

function buildIssueQueryFilter({ projectScope, query, currentUserId }) {
  const filter = {};

  if (Array.isArray(projectScope)) {
    filter.project = { $in: projectScope };
  } else if (projectScope) {
    filter.project = projectScope;
  }

  const statuses = parseCsvFilter(query.status);
  if (statuses) filter.status = { $in: statuses };

  const severities = parseCsvFilter(query.severity);
  if (severities) filter.severity = { $in: severities };

  const types = parseCsvFilter(query.type);
  if (types) filter.type = { $in: types };

  if (query.assignee === 'me') {
    filter.assignee = currentUserId;
  } else if (query.assignee === 'unassigned') {
    filter.assignee = null;
  } else if (query.assignee) {
    filter.assignee = query.assignee;
  }

  if (query.linkedTask) {
    filter.linkedTask = query.linkedTask;
  }

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ key: regex }, { title: regex }, { description: regex }];
  }

  return filter;
}

async function listIssues({ projectId, query, currentUserId }) {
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

  const filter = buildIssueQueryFilter({ projectScope, query, currentUserId });
  const sortField = SORT_FIELD_MAP[query.sortBy] || 'createdAt';
  const sortDir = query.order === 'asc' ? 1 : -1;
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const [issues, total] = await Promise.all([
    Issue.find(filter)
      .sort({ [sortField]: sortDir })
      .skip(skip)
      .limit(limit)
      .populate('project', 'name key')
      .populate('linkedTask', 'key title status')
      .populate('reporter', 'name email avatarColor')
      .populate('assignee', 'name email avatarColor')
      .populate('resolvedBy', 'name email avatarColor'),
    Issue.countDocuments(filter),
  ]);

  return {
    issues,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function createIssue(project, reporterId, payload) {
  assertAssigneeIsMember(project, payload.assignee);
  await assertLinkedTaskInProject(project._id, payload.linkedTask);

  const updatedProject = await Project.findByIdAndUpdate(
    project._id,
    { $inc: { issueCounter: 1 } },
    { new: true }
  );

  const key = `${updatedProject.key}-ISS-${updatedProject.issueCounter}`;

  const issue = await Issue.create({
    project: project._id,
    key,
    title: payload.title,
    description: payload.description,
    type: payload.type || 'bug',
    severity: payload.severity || 'medium',
    linkedTask: payload.linkedTask || null,
    reporter: reporterId,
    assignee: payload.assignee || null,
  });

  return populateIssue(issue);
}

async function getIssueById(projectId, issueId) {
  const issue = await populateIssue({ _id: issueId });
  if (!issue || issue.project._id.toString() !== projectId.toString()) {
    throw new AppError('Issue not found in this project', 404, 'NOT_FOUND');
  }
  return issue;
}

async function updateIssue(project, issueId, actorId, updates) {
  const issue = await Issue.findOne({ _id: issueId, project: project._id });
  if (!issue) {
    throw new AppError('Issue not found in this project', 404, 'NOT_FOUND');
  }

  if (updates.assignee !== undefined) {
    assertAssigneeIsMember(project, updates.assignee);
    issue.assignee = updates.assignee;
  }

  if (updates.linkedTask !== undefined) {
    await assertLinkedTaskInProject(project._id, updates.linkedTask);
    issue.linkedTask = updates.linkedTask;
  }

  if (updates.title !== undefined) issue.title = updates.title;
  if (updates.description !== undefined) issue.description = updates.description;
  if (updates.type !== undefined) issue.type = updates.type;
  if (updates.severity !== undefined) issue.severity = updates.severity;
  if (updates.resolutionNotes !== undefined) issue.resolutionNotes = updates.resolutionNotes;

  if (updates.status !== undefined) {
    const isResolving = ['resolved', 'closed'].includes(updates.status);
    if (isResolving) {
      if (!issue.resolutionNotes || !issue.resolutionNotes.trim()) {
        throw new AppError(
          'Resolution notes are required when resolving or closing an issue',
          400,
          'VALIDATION_ERROR'
        );
      }
      if (!['resolved', 'closed'].includes(issue.status)) {
        issue.resolvedBy = actorId;
        issue.resolvedAt = new Date();
      }
    } else {
      issue.resolvedBy = null;
      issue.resolvedAt = null;
    }
    issue.status = updates.status;
  }

  await issue.save();
  return populateIssue(issue);
}

async function deleteIssue(projectId, issueId) {
  const issue = await Issue.findOneAndDelete({ _id: issueId, project: projectId });
  if (!issue) {
    throw new AppError('Issue not found in this project', 404, 'NOT_FOUND');
  }

  await Comment.deleteMany({ targetType: 'issue', targetId: issueId });
}

module.exports = {
  listIssues,
  createIssue,
  getIssueById,
  updateIssue,
  deleteIssue,
};
