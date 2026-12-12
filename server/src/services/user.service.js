const User = require('../models/user.model');
const Project = require('../models/project.model');
const AppError = require('../utils/AppError');
const { escapeRegex } = require('../utils/sanitize');

async function getProfile(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }
  return user.toJSON();
}

async function updateProfile(userId, updates) {
  const allowedUpdates = {};
  if (updates.name !== undefined) allowedUpdates.name = updates.name;
  if (updates.avatarColor !== undefined) allowedUpdates.avatarColor = updates.avatarColor;

  const user = await User.findByIdAndUpdate(
    userId,
    { $set: allowedUpdates },
    { new: true, runValidators: true }
  );

  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  return user.toJSON();
}

async function listAuthorizedUsers(actor, { projectId, search, page = 1, limit = 20 }) {
  const skip = (page - 1) * limit;

  if (projectId) {
    const project = await Project.findById(projectId).populate(
      'members.user',
      'name email avatarColor globalRole createdAt'
    );
    if (!project) {
      throw new AppError('Project not found', 404, 'NOT_FOUND');
    }

    const isMember = project.members.some(
      (m) => (m.user?._id || m.user).toString() === actor._id.toString()
    );
    if (!isMember) {
      throw new AppError('You do not have access to this project', 403, 'FORBIDDEN');
    }

    let members = project.members
      .filter((m) => m.user)
      .map((m) => ({
        _id: m.user._id,
        name: m.user.name,
        email: m.user.email,
        avatarColor: m.user.avatarColor,
        projectRole: m.role,
        joinedAt: m.joinedAt,
      }));

    if (search) {
      const q = search.toLowerCase();
      members = members.filter(
        (u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
      );
    }

    const total = members.length;
    const paginated = members.slice(skip, skip + limit);

    return {
      users: paginated,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  const filter = {};

  if (actor.globalRole !== 'admin') {
    const accessibleProjects = await Project.find({ 'members.user': actor._id })
      .select('members.user')
      .lean();

    const teammateIds = new Set([actor._id.toString()]);
    for (const proj of accessibleProjects) {
      for (const member of proj.members || []) {
        teammateIds.add(member.user.toString());
      }
    }

    filter._id = { $in: Array.from(teammateIds) };
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .select('name email avatarColor globalRole createdAt')
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    users,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

module.exports = {
  getProfile,
  updateProfile,
  listAuthorizedUsers,
};
