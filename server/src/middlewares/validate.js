const AppError = require('../utils/AppError');

function validate(schemas = {}) {
  return async (req, _res, next) => {
    try {
      const details = [];

      for (const target of ['params', 'query', 'body']) {
        if (!schemas[target]) continue;
        const result = await schemas[target].safeParseAsync(req[target]);
        if (!result.success) {
          for (const issue of result.error.issues) {
            const path = [target, ...issue.path].join('.');
            details.push({ field: path, message: issue.message });
          }
        } else {
          req[target] = result.data;
        }
      }

      if (details.length > 0) {
        return next(new AppError('Request validation failed', 400, 'VALIDATION_ERROR', details));
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = validate;
