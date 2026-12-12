const express = require('express');
const analyticsController = require('../controllers/analytics.controller');
const authenticate = require('../middlewares/authenticate');
const authorizeProject = require('../middlewares/authorizeProject');
const validate = require('../middlewares/validate');
const { getProjectSchema } = require('../validators/project.validator');

const globalAnalyticsRouter = express.Router();
globalAnalyticsRouter.get('/overview', authenticate, analyticsController.getOverview);

const projectAnalyticsRouter = express.Router({ mergeParams: true });
projectAnalyticsRouter.get(
  '/',
  authenticate,
  validate(getProjectSchema),
  authorizeProject(['owner', 'maintainer', 'member', 'viewer']),
  analyticsController.getProjectAnalytics
);

module.exports = { globalAnalyticsRouter, projectAnalyticsRouter };
