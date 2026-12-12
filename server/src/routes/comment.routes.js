const express = require('express');
const commentController = require('../controllers/comment.controller');
const authenticate = require('../middlewares/authenticate');
const authorizeProject = require('../middlewares/authorizeProject');
const validate = require('../middlewares/validate');
const {
  listTaskCommentsSchema,
  createTaskCommentSchema,
  listIssueCommentsSchema,
  createIssueCommentSchema,
  updateCommentSchema,
  deleteCommentSchema,
} = require('../validators/comment.validator');

// Project-scoped comment routes mounted at /api/v1/projects/:projectId
const projectCommentRouter = express.Router({ mergeParams: true });
projectCommentRouter.use(authenticate);

projectCommentRouter.get(
  '/tasks/:taskId/comments',
  authorizeProject(['owner', 'maintainer', 'member', 'viewer']),
  validate(listTaskCommentsSchema),
  commentController.listTaskComments
);

projectCommentRouter.post(
  '/tasks/:taskId/comments',
  authorizeProject(['owner', 'maintainer', 'member']),
  validate(createTaskCommentSchema),
  commentController.createTaskComment
);

projectCommentRouter.get(
  '/issues/:issueId/comments',
  authorizeProject(['owner', 'maintainer', 'member', 'viewer']),
  validate(listIssueCommentsSchema),
  commentController.listIssueComments
);

projectCommentRouter.post(
  '/issues/:issueId/comments',
  authorizeProject(['owner', 'maintainer', 'member']),
  validate(createIssueCommentSchema),
  commentController.createIssueComment
);

projectCommentRouter.patch(
  '/comments/:commentId',
  authorizeProject(['owner', 'maintainer', 'member']),
  validate(updateCommentSchema),
  commentController.updateComment
);

projectCommentRouter.delete(
  '/comments/:commentId',
  authorizeProject(['owner', 'maintainer', 'member']),
  validate(deleteCommentSchema),
  commentController.deleteComment
);

// Direct task comment routes mounted at /api/v1/tasks/:taskId/comments
const taskCommentRouter = express.Router({ mergeParams: true });
taskCommentRouter.use(authenticate);

taskCommentRouter.get('/', validate(listTaskCommentsSchema), commentController.listTaskComments);
taskCommentRouter.post('/', validate(createTaskCommentSchema), commentController.createTaskComment);

module.exports = {
  projectCommentRouter,
  taskCommentRouter,
};
