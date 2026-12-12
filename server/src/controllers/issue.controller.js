const issueService = require('../services/issue.service');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const listIssues = asyncHandler(async (req, res) => {
  const { issues, meta } = await issueService.listIssues({
    projectId: req.params.projectId,
    query: req.query,
    currentUserId: req.user._id,
  });
  return sendSuccess(res, { data: { issues }, meta });
});

const createIssue = asyncHandler(async (req, res) => {
  const issue = await issueService.createIssue(req.project, req.user._id, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Issue reported successfully',
    data: { issue },
  });
});

const getIssue = asyncHandler(async (req, res) => {
  const issue = await issueService.getIssueById(req.project._id, req.params.issueId);
  return sendSuccess(res, { data: { issue } });
});

const updateIssue = asyncHandler(async (req, res) => {
  const issue = await issueService.updateIssue(
    req.project,
    req.params.issueId,
    req.user._id,
    req.body
  );
  return sendSuccess(res, {
    message: 'Issue updated successfully',
    data: { issue },
  });
});

const deleteIssue = asyncHandler(async (req, res) => {
  await issueService.deleteIssue(req.project._id, req.params.issueId);
  return sendSuccess(res, { message: 'Issue deleted successfully' });
});

module.exports = {
  listIssues,
  createIssue,
  getIssue,
  updateIssue,
  deleteIssue,
};
