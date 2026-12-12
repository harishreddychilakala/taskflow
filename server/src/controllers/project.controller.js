const projectService = require('../services/project.service');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const listProjects = asyncHandler(async (req, res) => {
  const { projects, meta } = await projectService.listProjects(req.user._id, req.query);
  return sendSuccess(res, { data: { projects }, meta });
});

const createProject = asyncHandler(async (req, res) => {
  const project = await projectService.createProject(req.user._id, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Project created successfully',
    data: { project },
  });
});

const getProject = asyncHandler(async (req, res) => {
  const project = await projectService.getProjectDetails(req.project._id);
  return sendSuccess(res, {
    data: { project, myRole: req.memberRole },
  });
});

const updateProject = asyncHandler(async (req, res) => {
  const project = await projectService.updateProject(req.project, req.body);
  return sendSuccess(res, {
    message: 'Project updated successfully',
    data: { project },
  });
});

const deleteProject = asyncHandler(async (req, res) => {
  await projectService.deleteProject(req.project._id);
  return sendSuccess(res, { message: 'Project deleted successfully' });
});

const listMembers = asyncHandler(async (req, res) => {
  const project = await projectService.getProjectDetails(req.project._id);
  return sendSuccess(res, { data: { members: project.members } });
});

const addMember = asyncHandler(async (req, res) => {
  const project = await projectService.addMember(req.project, req.memberRole, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Member added to project',
    data: { project },
  });
});

const updateMemberRole = asyncHandler(async (req, res) => {
  const project = await projectService.updateMemberRole(
    req.project,
    req.params.userId,
    req.body.role
  );
  return sendSuccess(res, {
    message: 'Member role updated',
    data: { project },
  });
});

const removeMember = asyncHandler(async (req, res) => {
  const project = await projectService.removeMember(
    req.project,
    req.user._id,
    req.memberRole,
    req.params.userId
  );
  return sendSuccess(res, {
    message: 'Member removed from project',
    data: { project },
  });
});

module.exports = {
  listProjects,
  createProject,
  getProject,
  updateProject,
  deleteProject,
  listMembers,
  addMember,
  updateMemberRole,
  removeMember,
};
