const express = require('express');
const projectController = require('../controllers/project.controller');
const authenticate = require('../middlewares/authenticate');
const authorizeProject = require('../middlewares/authorizeProject');
const validate = require('../middlewares/validate');
const {
  listProjectsSchema,
  createProjectSchema,
  getProjectSchema,
  updateProjectSchema,
  addMemberSchema,
  updateMemberRoleSchema,
  removeMemberSchema,
} = require('../validators/project.validator');
const { projectTaskRouter } = require('./task.routes');
const { projectIssueRouter } = require('./issue.routes');
const { projectAnalyticsRouter } = require('./analytics.routes');
const { projectCommentRouter } = require('./comment.routes');

const router = express.Router();

router.use(authenticate);

router.get('/', validate(listProjectsSchema), projectController.listProjects);
router.post('/', validate(createProjectSchema), projectController.createProject);

router.get(
  '/:projectId',
  validate(getProjectSchema),
  authorizeProject(['owner', 'maintainer', 'member', 'viewer']),
  projectController.getProject
);

router.patch(
  '/:projectId',
  validate(updateProjectSchema),
  authorizeProject(['owner', 'maintainer']),
  projectController.updateProject
);

router.delete(
  '/:projectId',
  validate(getProjectSchema),
  authorizeProject(['owner']),
  projectController.deleteProject
);

router.get(
  '/:projectId/members',
  validate(getProjectSchema),
  authorizeProject(['owner', 'maintainer', 'member', 'viewer']),
  projectController.listMembers
);

router.post(
  '/:projectId/members',
  validate(addMemberSchema),
  authorizeProject(['owner', 'maintainer']),
  projectController.addMember
);

router.patch(
  '/:projectId/members/:userId',
  validate(updateMemberRoleSchema),
  authorizeProject(['owner']),
  projectController.updateMemberRole
);

router.delete(
  '/:projectId/members/:userId',
  validate(removeMemberSchema),
  authorizeProject(['owner', 'maintainer', 'member', 'viewer']),
  projectController.removeMember
);

router.use('/:projectId/tasks', projectTaskRouter);
router.use('/:projectId/issues', projectIssueRouter);
router.use('/:projectId/analytics', projectAnalyticsRouter);
router.use('/:projectId', projectCommentRouter);

module.exports = router;
