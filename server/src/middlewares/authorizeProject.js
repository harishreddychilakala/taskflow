const Project = require('../models/project.model');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

function authorizeProject(allowedRoles = ['owner', 'maintainer', 'member', 'viewer']) {
  return asyncHandler(async (req, _res, next) => {
    const { projectId } = req.params;
    const project = await Project.findById(projectId);

    if (!project) {
      throw new AppError('Project not found', 404, 'NOT_FOUND');
    }

    const membership = project.members.find(
      (member) => member.user.toString() === req.user._id.toString()
    );

    if (!membership) {
      throw new AppError('You do not have access to this project', 403, 'FORBIDDEN');
    }

    if (!allowedRoles.includes(membership.role)) {
      throw new AppError(
        `Insufficient project permissions. Required role: ${allowedRoles.join(' or ')}`,
        403,
        'FORBIDDEN'
      );
    }

    req.project = project;
    req.memberRole = membership.role;
    next();
  });
}

module.exports = authorizeProject;
