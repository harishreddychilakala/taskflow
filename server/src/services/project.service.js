const Comment = require('../models/comment.model');
const Project = require('../models/project.model');
const Task = require('../models/task.model');
const Issue = require('../models/issue.model');
const User = require('../models/user.model');
const AppError = require('../utils/AppError');
const { escapeRegex } = require('../utils/sanitize');

function isMemberOfProject(project, userId) {
  if (!userId) return false;
  return project.members.some((m) => m.user.toString() === userId.toString());
}

function assertAssigneeIsMember(project, assigneeId) {
  if (assigneeId && !isMemberOfProject(project, assigneeId)) {
    throw new AppError(
      'Assignee must be an active member of this project',
      400,
      'VALIDATION_ERROR'
    );
  }
}

async function populateProject(projectOrId) {
  return Project.findById(projectOrId._id || projectOrId)
    .populate('owner', 'name email avatarColor')
    .populate('members.user', 'name email avatarColor');
}

async function listProjects(userId, { status = 'active', search, page = 1, limit = 20 }) {
  const filter = { 'members.user': userId };
  if (status !== 'all') {
    filter.status = status;
  }
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: regex }, { key: regex }];
  }

  const skip = (page - 1) * limit;
  const [projects, total] = await Promise.all([
    Project.find(filter)
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('owner', 'name email avatarColor')
      .populate('members.user', 'name email avatarColor')
      .lean(),
    Project.countDocuments(filter),
  ]);

  const enriched = projects.map((project) => {
    const myMembership = project.members.find(
      (m) => (m.user?._id || m.user).toString() === userId.toString()
    );
    return {
      ...project,
      myRole: myMembership ? myMembership.role : 'viewer',
      memberCount: project.members.length,
    };
  });

  return {
    projects: enriched,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function createProject(userId, { name, key, description }) {
  const existing = await Project.findOne({ key: key.toUpperCase() });
  if (existing) {
    throw new AppError(`Project key "${key.toUpperCase()}" is already in use`, 409, 'CONFLICT');
  }

  const project = await Project.create({
    name,
    key: key.toUpperCase(),
    description,
    owner: userId,
    members: [{ user: userId, role: 'owner' }],
  });

  return populateProject(project);
}

async function getProjectDetails(projectId) {
  return populateProject(projectId);
}

async function updateProject(project, updates) {
  if (updates.name !== undefined) project.name = updates.name;
  if (updates.description !== undefined) project.description = updates.description;
  if (updates.status !== undefined) project.status = updates.status;

  await project.save();
  return populateProject(project);
}

async function deleteProject(projectId) {
  await Promise.all([
    Comment.deleteMany({ project: projectId }),
    Task.deleteMany({ project: projectId }),
    Issue.deleteMany({ project: projectId }),
    Project.findByIdAndDelete(projectId),
  ]);
}

async function addMember(project, actorRole, { email, role }) {
  if (actorRole !== 'owner' && !['member', 'viewer'].includes(role)) {
    throw new AppError('Only project owners can assign maintainer or owner roles', 403, 'FORBIDDEN');
  }

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    throw new AppError(`No registered user found with email ${email}`, 404, 'NOT_FOUND');
  }

  if (isMemberOfProject(project, user._id)) {
    throw new AppError('User is already a member of this project', 409, 'CONFLICT');
  }

  project.members.push({ user: user._id, role });
  await project.save();
  return populateProject(project);
}

async function updateMemberRole(project, targetUserId, role) {
  const member = project.members.find((m) => m.user.toString() === targetUserId.toString());
  if (!member) {
    throw new AppError('Member not found in this project', 404, 'NOT_FOUND');
  }

  if (member.role === 'owner' && role !== 'owner') {
    const ownerCount = project.members.filter((m) => m.role === 'owner').length;
    if (ownerCount <= 1) {
      throw new AppError('Project must have at least one owner', 400, 'VALIDATION_ERROR');
    }
  }

  member.role = role;
  await project.save();
  return populateProject(project);
}

async function removeMember(project, actorId, actorRole, targetUserId) {
  const isSelf = actorId.toString() === targetUserId.toString();
  if (!isSelf && actorRole !== 'owner') {
    throw new AppError('Only project owners can remove other members', 403, 'FORBIDDEN');
  }

  const memberIndex = project.members.findIndex(
    (m) => m.user.toString() === targetUserId.toString()
  );
  if (memberIndex === -1) {
    throw new AppError('Member not found in this project', 404, 'NOT_FOUND');
  }

  const targetMember = project.members[memberIndex];
  if (targetMember.role === 'owner') {
    const ownerCount = project.members.filter((m) => m.role === 'owner').length;
    if (ownerCount <= 1) {
      throw new AppError('Cannot remove the sole owner of the project', 400, 'VALIDATION_ERROR');
    }
  }

  project.members.splice(memberIndex, 1);
  await Promise.all([
    project.save(),
    Task.updateMany(
      { project: project._id, assignee: targetUserId, status: { $ne: 'completed' } },
      { $set: { assignee: null } }
    ),
    Issue.updateMany(
      { project: project._id, assignee: targetUserId, status: { $in: ['open', 'investigating'] } },
      { $set: { assignee: null } }
    ),
  ]);

  return populateProject(project);
}

module.exports = {
  isMemberOfProject,
  assertAssigneeIsMember,
  listProjects,
  createProject,
  getProjectDetails,
  updateProject,
  deleteProject,
  addMember,
  updateMemberRole,
  removeMember,
};
