/**
 * Custom application error carrying HTTP status code and optional field errors.
 */
export class AppError extends Error {
  constructor(message, statusCode = 500, errors = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

/**
 * Wrap an async Express route handler so rejected promises reach errorHandler.
 * @param {Function} fn
 */
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Handle unmatched routes with a consistent 404 JSON response.
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Centralized Express error handling middleware.
 */
export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
    });
  }

  if (err?.name === 'ValidationError') {
    const errors = {};
    for (const [field, detail] of Object.entries(err.errors || {})) {
      errors[field] = detail.message;
    }
    return res.status(400).json({
      message: 'Validation failed',
      errors,
    });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      message: 'Invalid resource identifier',
    });
  }

  if (err?.code === 11000) {
    const duplicateField = Object.keys(err.keyPattern || {})[0] || 'field';
    return res.status(409).json({
      message: `An account with this ${duplicateField} already exists`,
      errors: { [duplicateField]: `This ${duplicateField} is already registered` },
    });
  }

  if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
    return res.status(401).json({
      message: 'Invalid or expired authentication token',
    });
  }

  if (err?.name === 'MulterError') {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the 5 MB size limit'
        : err.message || 'File upload failed';
    return res.status(400).json({ message });
  }

  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      message: 'Malformed JSON request body',
    });
  }

  const statusCode = err?.statusCode || 500;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd && process.env.NODE_ENV !== 'test') {
    console.error('[Server Error]', err);
  }

  return res.status(statusCode).json({
    message: statusCode === 500 && isProd ? 'Internal server error' : err?.message || 'Internal server error',
  });
}
