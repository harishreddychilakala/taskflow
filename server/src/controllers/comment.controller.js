const commentService = require('../services/comment.service');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const listTaskComments = asyncHandler(async (req, res) => {
  const { comments, meta } = await commentService.listComments({
    projectId: req.params.projectId,
    targetType: 'task',
    targetId: req.params.taskId,
    userId: req.user._id,
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendSuccess(res, { data: { comments }, meta });
});

const createTaskComment = asyncHandler(async (req, res) => {
  const comment = await commentService.createComment({
    projectId: req.params.projectId,
    targetType: 'task',
    targetId: req.params.taskId,
    userId: req.user._id,
    body: req.body.body,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Comment added successfully',
    data: { comment },
  });
});

const listIssueComments = asyncHandler(async (req, res) => {
  const { comments, meta } = await commentService.listComments({
    projectId: req.params.projectId,
    targetType: 'issue',
    targetId: req.params.issueId,
    userId: req.user._id,
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendSuccess(res, { data: { comments }, meta });
});

const createIssueComment = asyncHandler(async (req, res) => {
  const comment = await commentService.createComment({
    projectId: req.params.projectId,
    targetType: 'issue',
    targetId: req.params.issueId,
    userId: req.user._id,
    body: req.body.body,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Comment added successfully',
    data: { comment },
  });
});

const updateComment = asyncHandler(async (req, res) => {
  const comment = await commentService.updateComment({
    projectId: req.params.projectId,
    commentId: req.params.commentId,
    userId: req.user._id,
    body: req.body.body,
  });
  return sendSuccess(res, {
    message: 'Comment updated successfully',
    data: { comment },
  });
});

const deleteComment = asyncHandler(async (req, res) => {
  await commentService.deleteComment({
    projectId: req.params.projectId,
    commentId: req.params.commentId,
    userId: req.user._id,
    memberRole: req.memberRole,
  });
  return sendSuccess(res, { message: 'Comment deleted successfully' });
});

module.exports = {
  listTaskComments,
  createTaskComment,
  listIssueComments,
  createIssueComment,
  updateComment,
  deleteComment,
};
