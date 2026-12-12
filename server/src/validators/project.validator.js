const { z } = require('zod');
const { PROJECT_ROLES, PROJECT_STATUSES } = require('../constants/enums');
const { objectIdSchema, paginationQuerySchema } = require('./common.validator');

const projectIdParams = z.object({
  projectId: objectIdSchema,
});

const listProjectsSchema = {
  query: z.object({
    status: z.enum(['active', 'archived', 'all']).default('active'),
    search: z.string().trim().max(100).optional(),
    ...paginationQuerySchema,
  }),
};

const createProjectSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Project name must be 2–100 characters').max(100),
    key: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{2,8}$/, 'Project key must be 2–8 alphanumeric characters'),
    description: z.string().trim().max(1000).optional().default(''),
  }),
};

const getProjectSchema = {
  params: projectIdParams,
};

const updateProjectSchema = {
  params: projectIdParams,
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      description: z.string().trim().max(1000).optional(),
      status: z.enum(PROJECT_STATUSES).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

const addMemberSchema = {
  params: projectIdParams,
  body: z.object({
    email: z.string().trim().email('Valid email required').toLowerCase(),
    role: z.enum(['maintainer', 'member', 'viewer']).default('member'),
  }),
};

const updateMemberRoleSchema = {
  params: z.object({
    projectId: objectIdSchema,
    userId: objectIdSchema,
  }),
  body: z.object({
    role: z.enum(PROJECT_ROLES),
  }),
};

const removeMemberSchema = {
  params: z.object({
    projectId: objectIdSchema,
    userId: objectIdSchema,
  }),
};

module.exports = {
  listProjectsSchema,
  createProjectSchema,
  getProjectSchema,
  updateProjectSchema,
  addMemberSchema,
  updateMemberRoleSchema,
  removeMemberSchema,
};
