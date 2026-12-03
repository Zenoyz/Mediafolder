class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function notFound(req, res, next) {
  next(new AppError(404, 'Route not found'));
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err && ['SQLITE_CONSTRAINT_UNIQUE', 'SQLITE_CONSTRAINT_PRIMARYKEY'].includes(err.code)) {
    return res.status(409).json({ error: 'A record with those details already exists.' });
  }
  if (err && err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    return res.status(400).json({ error: 'One of the related records does not exist.' });
  }
  if (err && err.code === 'SQLITE_CONSTRAINT_CHECK') {
    return res.status(400).json({ error: 'One or more values are outside the allowed range.' });
  }

  const status = Number.isInteger(err.status) ? err.status : 500;
  if (status >= 500) console.error(err.stack || err);
  return res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
}

module.exports = { AppError, notFound, errorHandler };
