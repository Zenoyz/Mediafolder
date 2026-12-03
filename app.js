require('dotenv').config();
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET is required and must contain at least 32 characters. Copy .env.example to .env and set it.');
  process.exit(1);
}

const express = require('express');
const helmet = require('helmet');
const path = require('path');
const { AppError, notFound, errorHandler } = require('./src/errors');
const db = require('./src/db');
const app = express();
const authAttempts = new Map();
let nextAuthCleanup = 0;

function limitAuthAttempts(req, res, next) {
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;

  // Remove inactive addresses periodically and keep the map bounded.
  if (now >= nextAuthCleanup) {
    for (const [ip, entry] of authAttempts) {
      if (now - entry.lastSeen >= windowMs) authAttempts.delete(ip);
    }
    nextAuthCleanup = now + 60 * 1000;
  }

  let record = authAttempts.get(key);
  if (!record || now - record.startedAt >= windowMs) {
    record = { count: 0, startedAt: now, lastSeen: now };
  }
  record.count += 1;
  record.lastSeen = now;

  if (!authAttempts.has(key) && authAttempts.size >= 10000) {
    const oldestKey = authAttempts.keys().next().value;
    if (oldestKey !== undefined) authAttempts.delete(oldestKey);
  }
  authAttempts.set(key, record);

  if (record.count > 12) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
  return next();
}

// Render and other PaaS providers terminate TLS before forwarding to Express.
// Trust only the first proxy so req.secure reflects that original HTTPS request.
app.set('trust proxy', process.env.NODE_ENV === 'production' ? 1 : false);
if (process.env.NODE_ENV === 'production') {
  app.use((req, res, next) => {
    if (req.secure) return next();
    return res.redirect(308, `https://${req.get('host')}${req.originalUrl}`);
  });
}

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      // User-supplied cover art is limited to HTTP/HTTPS URLs in the API.
      'img-src': ["'self'", 'data:', 'https:']
    }
  }
}));
app.use(express.json({ limit: '100kb' }));
app.use((req, res, next) => {
  if (req.body === undefined) req.body = {};
  next();
});
app.use((req, res, next) => {
  if (!req.is('application/json') && ['POST', 'PUT', 'PATCH'].includes(req.method) && req.headers['content-length'] !== '0') {
    // Routes without a body may still be used; JSON parsing is only required when a body is sent.
    if (req.headers['content-length'] && Number(req.headers['content-length']) > 0) return next(new AppError(400, 'Content-Type must be application/json'));
  }
  next();
});

app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'Mediafolder API' }));
app.use('/api/auth', limitAuthAttempts, require('./src/routes/auth'));
app.use('/api/movies', require('./src/routes/movies'));
app.use('/api/reviews', require('./src/routes/reviews'));
app.use('/api/watched', require('./src/routes/watched'));
app.use('/api/lists', require('./src/routes/lists'));
app.use('/api/catalog', require('./src/routes/catalog'));
app.use('/api/media', require('./src/routes/media'));
app.use('/api/activity', require('./src/routes/activity'));

// The front-end is served by the same Express app, so it can call /api without CORS.
app.use(express.static(path.join(__dirname, 'public')));
app.use(notFound);
app.use(errorHandler);

const port = Number(process.env.PORT || 3000);
if (require.main === module) {
  app.listen(port, () => console.log(`Mediafolder is running at http://localhost:${port}`));
}
module.exports = { app, db };
