const jwt = require('jsonwebtoken');
const { AppError } = require('./errors');

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return next(new AppError(401, 'Bearer token required'));

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'mediafolder',
      audience: 'mediafolder-users'
    });
    return next();
  } catch (error) {
    return next(new AppError(401, 'Invalid or expired token'));
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') return next(new AppError(403, 'Administrator permission required'));
  return next();
}

function validateId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw new AppError(400, 'ID must be a positive integer');
  return id;
}

function cleanText(value, field, maxLength, required = true) {
  if (typeof value !== 'string') {
    if (!required && (value === undefined || value === null || value === '')) return null;
    throw new AppError(400, `${field} must be text`);
  }
  const trimmed = value.replace(/<[^>]*>/g, '').replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '').trim();
  if (required && !trimmed) throw new AppError(400, `${field} is required`);
  if (trimmed.length > maxLength) throw new AppError(400, `${field} must be ${maxLength} characters or fewer`);
  return trimmed || null;
}

function validateMovie(body) {
  const title = cleanText(body.title, 'title', 150);
  const genre = cleanText(body.genre, 'genre', 100);
  const director = cleanText(body.director, 'director', 120);
  const description = cleanText(body.description ?? '', 'description', 3000, false);
  const posterUrl = cleanText(body.poster_url ?? '', 'poster_url', 500, false);
  const releaseYear = Number(body.release_year);
  if (!Number.isInteger(releaseYear) || releaseYear < 1888 || releaseYear > 2100) {
    throw new AppError(400, 'release_year must be an integer between 1888 and 2100');
  }
  if (posterUrl && !/^https:\/\//i.test(posterUrl)) throw new AppError(400, 'poster_url must start with https://');
  return { title, description, genre, director, release_year: releaseYear, poster_url: posterUrl };
}

module.exports = { requireAuth, requireAdmin, validateId, cleanText, validateMovie };
