const { z } = require('zod');
const { objectIdSchema, paginationQuerySchema } = require('./common.validator');

const listTaskCommentsSchema = {
  params: z.object({
    projectId: objectIdSchema.optional(),
    taskId: objectIdSchema,
  }),
  query: z.object({
    page: paginationQuerySchema.page,
    limit: z.coerce.number().int().min(1).max(100).default(30),
  }),
};

const createTaskCommentSchema = {
  params: z.object({
    projectId: objectIdSchema.optional(),
    taskId: objectIdSchema,
  }),
  body: z.object({
    body: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
  }),
};

const listIssueCommentsSchema = {
  params: z.object({
    projectId: objectIdSchema,
    issueId: objectIdSchema,
  }),
  query: z.object({
    page: paginationQuerySchema.page,
    limit: z.coerce.number().int().min(1).max(100).default(30),
  }),
};

const createIssueCommentSchema = {
  params: z.object({
    projectId: objectIdSchema,
    issueId: objectIdSchema,
  }),
  body: z.object({
    body: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
  }),
};

const updateCommentSchema = {
  params: z.object({
    projectId: objectIdSchema,
    commentId: objectIdSchema,
  }),
  body: z.object({
    body: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
  }),
};

const deleteCommentSchema = {
  params: z.object({
    projectId: objectIdSchema,
    commentId: objectIdSchema,
  }),
};

module.exports = {
  listTaskCommentsSchema,
  createTaskCommentSchema,
  listIssueCommentsSchema,
  createIssueCommentSchema,
  updateCommentSchema,
  deleteCommentSchema,
};
