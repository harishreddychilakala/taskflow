const express = require('express');
const taskController = require('../controllers/task.controller');
const authenticate = require('../middlewares/authenticate');
const authorizeProject = require('../middlewares/authorizeProject');
const validate = require('../middlewares/validate');
const {
  listProjectTasksSchema,
  listAllTasksSchema,
  createTaskSchema,
  taskParamsSchema,
  updateTaskSchema,
  moveTaskSchema,
} = require('../validators/task.validator');
const { taskCommentRouter } = require('./comment.routes');

const projectTaskRouter = express.Router({ mergeParams: true });

projectTaskRouter.use(authenticate);

projectTaskRouter.get(
  '/',
  authorizeProject(['owner', 'maintainer', 'member', 'viewer']),
  validate(listProjectTasksSchema),
  taskController.listTasks
);

projectTaskRouter.post(
  '/',
  authorizeProject(['owner', 'maintainer', 'member']),
  validate(createTaskSchema),
  taskController.createTask
);

projectTaskRouter.get(
  '/:taskId',
  authorizeProject(['owner', 'maintainer', 'member', 'viewer']),
  validate(taskParamsSchema),
  taskController.getTask
);

projectTaskRouter.patch(
  '/:taskId',
  authorizeProject(['owner', 'maintainer', 'member']),
  validate(updateTaskSchema),
  taskController.updateTask
);

projectTaskRouter.patch(
  '/:taskId/move',
  authorizeProject(['owner', 'maintainer', 'member']),
  validate(moveTaskSchema),
  taskController.moveTask
);

projectTaskRouter.delete(
  '/:taskId',
  authorizeProject(['owner', 'maintainer']),
  validate(taskParamsSchema),
  taskController.deleteTask
);

const globalTaskRouter = express.Router();
globalTaskRouter.get('/', authenticate, validate(listAllTasksSchema), taskController.listTasks);
globalTaskRouter.use('/:taskId/comments', taskCommentRouter);

module.exports = { projectTaskRouter, globalTaskRouter };
