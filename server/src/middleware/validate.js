import { AppError } from './errorHandler.js';

function createValidator(target, schema) {
  return function validateMiddleware(req, _res, next) {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(
        new AppError(422, 'VALIDATION_ERROR', 'Validation failed', details, {
          exposeDetails: true,
        })
      );
    }
    if (target === 'body') {
      req.body = result.data;
    } else {
      req.validated = req.validated || {};
      req.validated[target] = result.data;
    }
    return next();
  };
}

export const validateBody = (schema) => createValidator('body', schema);
export const validateQuery = (schema) => createValidator('query', schema);
export const validateParams = (schema) => createValidator('params', schema);
