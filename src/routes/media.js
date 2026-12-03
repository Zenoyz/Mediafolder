const express = require('express');
const db = require('../db');
const { AppError } = require('../errors');
const { requireAuth, validateId, cleanText } = require('../middleware');

const router = express.Router();
router.use(requireAuth);

const MEDIA_TYPES = new Set(['game', 'music', 'tv', 'anime', 'animated']);
const STATUSES = new Set(['planned', 'in_progress', 'completed']);
const SELECT_MEDIA = `SELECT media_id, user_id, media_type, title, creator, description, genre,
  release_year, cover_url, status, rating, is_favorite, created_at, updated_at
  FROM media_items`;

function validateMedia(body = {}) {
  const mediaType = cleanText(body.media_type, 'media_type', 10).toLowerCase();
  if (!MEDIA_TYPES.has(mediaType)) {
    throw new AppError(400, 'media_type must be game, music, tv, anime, or animated');
  }

  const title = cleanText(body.title, 'title', 150);
  const creator = cleanText(body.creator, 'creator', 120);
  const description = cleanText(body.description ?? '', 'description', 2000, false);
  const genre = cleanText(body.genre ?? '', 'genre', 100, false);
  const coverUrl = cleanText(body.cover_url ?? '', 'cover_url', 500, false);

  if (coverUrl && !/^https:\/\//i.test(coverUrl)) {
    throw new AppError(400, 'cover_url must start with https://');
  }

  let releaseYear = null;
  if (body.release_year !== undefined && body.release_year !== null && body.release_year !== '') {
    releaseYear = Number(body.release_year);
    if (!Number.isInteger(releaseYear) || releaseYear < 1888 || releaseYear > 2100) {
      throw new AppError(400, 'release_year must be an integer between 1888 and 2100');
    }
  }

  const status = body.status === undefined
    ? 'planned'
    : cleanText(body.status, 'status', 20).toLowerCase();
  if (!STATUSES.has(status)) {
    throw new AppError(400, 'status must be planned, in_progress, or completed');
  }

  let rating = null;
  if (body.rating !== undefined && body.rating !== null && body.rating !== '') {
    rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new AppError(400, 'rating must be an integer between 1 and 5');
    }
  }

  const isFavorite = body.is_favorite === true || body.is_favorite === 1 || body.is_favorite === '1' ? 1 : 0;

  return {
    media_type: mediaType,
    title,
    creator,
    description,
    genre,
    release_year: releaseYear,
    cover_url: coverUrl,
    status,
    rating,
    is_favorite: isFavorite
  };
}

// List only the signed-in user's games and music.
router.get('/', (req, res, next) => {
  try {
    const type = typeof req.query.type === 'string' ? req.query.type.toLowerCase() : 'all';
    if (type !== 'all' && !MEDIA_TYPES.has(type)) {
      throw new AppError(400, 'type must be game, music, tv, anime, animated, or all');
    }

    let rows;
    if (type === 'all') {
      rows = db.prepare(`${SELECT_MEDIA} WHERE user_id = ? ORDER BY updated_at DESC, media_id DESC`)
        .all(req.user.user_id);
    } else {
      rows = db.prepare(`${SELECT_MEDIA} WHERE user_id = ? AND media_type = ? ORDER BY updated_at DESC, media_id DESC`)
        .all(req.user.user_id, type);
    }
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
});

// Get one personal collection item.
router.get('/:id', (req, res, next) => {
  try {
    const id = validateId(req.params.id);
    const item = db.prepare(`${SELECT_MEDIA} WHERE media_id = ? AND user_id = ?`)
      .get(id, req.user.user_id);
    if (!item) throw new AppError(404, 'Media item not found');
    return res.json(item);
  } catch (error) {
    return next(error);
  }
});

// Add a game or music release to the signed-in user's collection.
router.post('/', (req, res, next) => {
  try {
    const item = validateMedia(req.body || {});
    const result = db.prepare(`INSERT INTO media_items
      (user_id, media_type, title, creator, description, genre, release_year, cover_url, status, rating, is_favorite)
      VALUES (@user_id, @media_type, @title, @creator, @description, @genre, @release_year, @cover_url, @status, @rating, @is_favorite)`)
      .run({ ...item, user_id: req.user.user_id });

    const created = db.prepare(`${SELECT_MEDIA} WHERE media_id = ? AND user_id = ?`)
      .get(Number(result.lastInsertRowid), req.user.user_id);
    return res.status(201).json(created);
  } catch (error) {
    return next(error);
  }
});

// Update a personal item. A user cannot update another user's collection.
router.put('/:id', (req, res, next) => {
  try {
    const id = validateId(req.params.id);
    const item = validateMedia(req.body || {});
    const result = db.prepare(`UPDATE media_items SET
      media_type = @media_type,
      title = @title,
      creator = @creator,
      description = @description,
      genre = @genre,
      release_year = @release_year,
      cover_url = @cover_url,
      status = @status,
      rating = @rating,
      is_favorite = @is_favorite,
      updated_at = datetime('now')
      WHERE media_id = @id AND user_id = @user_id`)
      .run({ ...item, id, user_id: req.user.user_id });

    if (!result.changes) throw new AppError(404, 'Media item not found');
    const updated = db.prepare(`${SELECT_MEDIA} WHERE media_id = ? AND user_id = ?`)
      .get(id, req.user.user_id);
    return res.json(updated);
  } catch (error) {
    return next(error);
  }
});

// Delete a personal item.
router.delete('/:id', (req, res, next) => {
  try {
    const id = validateId(req.params.id);
    const result = db.prepare('DELETE FROM media_items WHERE media_id = ? AND user_id = ?')
      .run(id, req.user.user_id);
    if (!result.changes) throw new AppError(404, 'Media item not found');
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
