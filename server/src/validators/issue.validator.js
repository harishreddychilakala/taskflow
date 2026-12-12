const { z } = require('zod');
const { ISSUE_TYPES, ISSUE_SEVERITIES, ISSUE_STATUSES } = require('../constants/enums');
const { objectIdSchema, paginationQuerySchema } = require('./common.validator');

const listIssuesQuery = z.object({
  projectId: objectIdSchema.optional(),
  status: z.string().trim().optional(),
  severity: z.string().trim().optional(),
  type: z.string().trim().optional(),
  assignee: z.string().trim().optional(),
  linkedTask: objectIdSchema.optional(),
  search: z.string().trim().max(100).optional(),
  sortBy: z.enum(['severity', 'createdAt', 'updatedAt']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
  page: paginationQuerySchema.page,
  limit: paginationQuerySchema.limit,
});

const listProjectIssuesSchema = {
  params: z.object({ projectId: objectIdSchema }),
  query: listIssuesQuery,
};

const listAllIssuesSchema = {
  query: listIssuesQuery,
};

const createIssueSchema = {
  params: z.object({ projectId: objectIdSchema }),
  body: z.object({
    title: z.string().trim().min(2, 'Issue title must be at least 2 characters').max(160),
    description: z.string().trim().min(2, 'Issue description is required').max(5000),
    type: z.enum(ISSUE_TYPES).default('bug'),
    severity: z.enum(ISSUE_SEVERITIES).default('medium'),
    linkedTask: objectIdSchema.nullable().optional().default(null),
    assignee: objectIdSchema.nullable().optional().default(null),
  }),
};

const issueParamsSchema = {
  params: z.object({
    projectId: objectIdSchema,
    issueId: objectIdSchema,
  }),
};

const updateIssueSchema = {
  params: z.object({
    projectId: objectIdSchema,
    issueId: objectIdSchema,
  }),
  body: z
    .object({
      title: z.string().trim().min(2).max(160).optional(),
      description: z.string().trim().min(2).max(5000).optional(),
      type: z.enum(ISSUE_TYPES).optional(),
      severity: z.enum(ISSUE_SEVERITIES).optional(),
      status: z.enum(ISSUE_STATUSES).optional(),
      linkedTask: objectIdSchema.nullable().optional(),
      assignee: objectIdSchema.nullable().optional(),
      resolutionNotes: z.string().trim().max(2000).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

module.exports = {
  listProjectIssuesSchema,
  listAllIssuesSchema,
  createIssueSchema,
  issueParamsSchema,
  updateIssueSchema,
};
