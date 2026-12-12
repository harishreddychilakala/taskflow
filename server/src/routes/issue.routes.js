const express = require('express');
const issueController = require('../controllers/issue.controller');
const authenticate = require('../middlewares/authenticate');
const authorizeProject = require('../middlewares/authorizeProject');
const validate = require('../middlewares/validate');
const {
  listProjectIssuesSchema,
  listAllIssuesSchema,
  createIssueSchema,
  issueParamsSchema,
  updateIssueSchema,
} = require('../validators/issue.validator');

const projectIssueRouter = express.Router({ mergeParams: true });

projectIssueRouter.use(authenticate);

projectIssueRouter.get(
  '/',
  authorizeProject(['owner', 'maintainer', 'member', 'viewer']),
  validate(listProjectIssuesSchema),
  issueController.listIssues
);

projectIssueRouter.post(
  '/',
  authorizeProject(['owner', 'maintainer', 'member']),
  validate(createIssueSchema),
  issueController.createIssue
);

projectIssueRouter.get(
  '/:issueId',
  authorizeProject(['owner', 'maintainer', 'member', 'viewer']),
  validate(issueParamsSchema),
  issueController.getIssue
);

projectIssueRouter.patch(
  '/:issueId',
  authorizeProject(['owner', 'maintainer', 'member']),
  validate(updateIssueSchema),
  issueController.updateIssue
);

projectIssueRouter.delete(
  '/:issueId',
  authorizeProject(['owner', 'maintainer']),
  validate(issueParamsSchema),
  issueController.deleteIssue
);

const globalIssueRouter = express.Router();
globalIssueRouter.get('/', authenticate, validate(listAllIssuesSchema), issueController.listIssues);

module.exports = { projectIssueRouter, globalIssueRouter };
