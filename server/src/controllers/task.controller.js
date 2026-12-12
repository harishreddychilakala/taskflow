const taskService = require('../services/task.service');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const listTasks = asyncHandler(async (req, res) => {
  const { tasks, meta } = await taskService.listTasks({
    projectId: req.params.projectId,
    query: req.query,
    currentUserId: req.user._id,
  });
  return sendSuccess(res, { data: { tasks }, meta });
});

const createTask = asyncHandler(async (req, res) => {
  const task = await taskService.createTask(req.project, req.user._id, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Task created successfully',
    data: { task },
  });
});

const getTask = asyncHandler(async (req, res) => {
  const result = await taskService.getTaskById(req.project._id, req.params.taskId);
  return sendSuccess(res, { data: result });
});

const updateTask = asyncHandler(async (req, res) => {
  const task = await taskService.updateTask(req.project, req.params.taskId, req.body);
  return sendSuccess(res, {
    message: 'Task updated successfully',
    data: { task },
  });
});

const moveTask = asyncHandler(async (req, res) => {
  const task = await taskService.moveTask(req.project._id, req.params.taskId, req.body);
  return sendSuccess(res, {
    message: 'Task moved successfully',
    data: { task },
  });
});

const deleteTask = asyncHandler(async (req, res) => {
  await taskService.deleteTask(req.project._id, req.params.taskId);
  return sendSuccess(res, { message: 'Task deleted successfully' });
});

module.exports = {
  listTasks,
  createTask,
  getTask,
  updateTask,
  moveTask,
  deleteTask,
};
