const express = require('express');
const mongoose = require('mongoose');
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const projectRoutes = require('./project.routes');
const { globalTaskRouter } = require('./task.routes');
const { globalIssueRouter } = require('./issue.routes');
const { globalAnalyticsRouter } = require('./analytics.routes');
const { sendSuccess } = require('../utils/apiResponse');

const router = express.Router();

const DB_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

router.get('/health', (_req, res) => {
  return sendSuccess(res, {
    data: {
      status: 'ok',
      database: DB_STATES[mongoose.connection.readyState] || 'unknown',
      uptimeSeconds: Number(process.uptime().toFixed(2)),
    },
  });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/projects', projectRoutes);
router.use('/tasks', globalTaskRouter);
router.use('/issues', globalIssueRouter);
router.use('/analytics', globalAnalyticsRouter);

module.exports = router;
