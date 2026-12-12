/**
 * Application error with explicit HTTP status code and machine-readable error code.
 */
export class AppError extends Error {
  constructor(
    statusCode,
    code,
    message,
    details = undefined,
    { exposeDetails = false } = {}
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.exposeDetails = exposeDetails;
  }
}

export function notFoundHandler(_req, res) {
  return res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Route not found',
    },
  });
}

/**
 * Global error handler enforcing consistent error JSON and hiding internal stack traces.
 */
export function createErrorHandler(logger, { isProd = false } = {}) {
  return function errorHandler(err, _req, res, _next) {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'Malformed JSON request body',
        },
      });
    }

    if (err?.code === 'CORS_FORBIDDEN' || err instanceof AppError) {
      const status = err.statusCode || 403;
      const body = {
        error: {
          code: err.code || 'APP_ERROR',
          message: err.message,
        },
      };
      if (err.details !== undefined && (!isProd || err.exposeDetails)) {
        body.error.details = err.details;
      }
      return res.status(status).json(body);
    }

    logger.error(
      { errName: err?.name, errMessage: err?.message },
      'Unhandled server error'
    );

    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  };
}
