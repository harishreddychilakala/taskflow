const { z } = require('zod');
const { TASK_STATUSES, TASK_PRIORITIES } = require('../constants/enums');
const { objectIdSchema, paginationQuerySchema } = require('./common.validator');

const dueDateField = z
  .union([z.string().datetime({ offset: true }), z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    const parsed = new Date(val);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  });

const listTasksQuery = z.object({
  projectId: objectIdSchema.optional(),
  status: z.string().trim().optional(),
  priority: z.string().trim().optional(),
  assignee: z.string().trim().optional(),
  overdue: z.enum(['true', 'false']).optional(),
  tag: z.string().trim().max(24).optional(),
  search: z.string().trim().max(100).optional(),
  sortBy: z.enum(['position', 'dueDate', 'priority', 'createdAt', 'updatedAt']).default('position'),
  order: z.enum(['asc', 'desc']).default('asc'),
  page: paginationQuerySchema.page,
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const listProjectTasksSchema = {
  params: z.object({ projectId: objectIdSchema }),
  query: listTasksQuery,
};

const listAllTasksSchema = {
  query: listTasksQuery,
};

const createTaskSchema = {
  params: z.object({ projectId: objectIdSchema }),
  body: z.object({
    title: z.string().trim().min(2, 'Task title must be at least 2 characters').max(160),
    description: z.string().trim().max(5000).optional().default(''),
    status: z.enum(TASK_STATUSES).default('todo'),
    priority: z.enum(TASK_PRIORITIES).default('medium'),
    assignee: objectIdSchema.nullable().optional().default(null),
    dueDate: dueDateField,
    tags: z.array(z.string().trim().min(1).max(24)).max(10).optional().default([]),
  }),
};

const taskParamsSchema = {
  params: z.object({
    projectId: objectIdSchema,
    taskId: objectIdSchema,
  }),
};

const updateTaskSchema = {
  params: z.object({
    projectId: objectIdSchema,
    taskId: objectIdSchema,
  }),
  body: z
    .object({
      title: z.string().trim().min(2).max(160).optional(),
      description: z.string().trim().max(5000).optional(),
      status: z.enum(TASK_STATUSES).optional(),
      priority: z.enum(TASK_PRIORITIES).optional(),
      assignee: objectIdSchema.nullable().optional(),
      dueDate: dueDateField,
      tags: z.array(z.string().trim().min(1).max(24)).max(10).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

const moveTaskSchema = {
  params: z.object({
    projectId: objectIdSchema,
    taskId: objectIdSchema,
  }),
  body: z.object({
    status: z.enum(TASK_STATUSES),
    position: z.coerce.number().int().min(0).default(0),
  }),
};

module.exports = {
  listProjectTasksSchema,
  listAllTasksSchema,
  createTaskSchema,
  taskParamsSchema,
  updateTaskSchema,
  moveTaskSchema,
};
