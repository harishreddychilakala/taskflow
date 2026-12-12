const { z } = require('zod');
const { objectIdSchema, paginationQuerySchema } = require('./common.validator');

const listUsersSchema = {
  query: z.object({
    projectId: objectIdSchema.optional(),
    search: z.string().trim().max(100).optional(),
    page: paginationQuerySchema.page,
    limit: paginationQuerySchema.limit,
  }),
};

const updateProfileSchema = {
  body: z
    .object({
      name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80).optional(),
      avatarColor: z
        .string()
        .trim()
        .regex(/^#[0-9a-fA-F]{6}$/, 'Avatar color must be a valid hex color')
        .optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one profile field must be provided',
    }),
};

module.exports = {
  listUsersSchema,
  updateProfileSchema,
};
