const express = require('express');
const db = require('../db');
const { AppError } = require('../errors');
const { requireAuth, requireAdmin, validateId, validateMovie } = require('../middleware');
const router = express.Router();

router.get('/', (req, res, next) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 10);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new AppError(400, 'page must be positive and limit must be between 1 and 50');
    }
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 150) : '';
    const pattern = `%${search}%`;
    const total = db.prepare('SELECT COUNT(*) AS count FROM movies WHERE title LIKE ? OR genre LIKE ?').get(pattern, pattern).count;
    const data = db.prepare(`SELECT movie_id, title, description, genre, director, release_year, poster_url
      FROM movies WHERE title LIKE ? OR genre LIKE ? ORDER BY title LIMIT ? OFFSET ?`)
      .all(pattern, pattern, limit, (page - 1) * limit);
    return res.json({ data, page, limit, total });
  } catch (error) { return next(error); }
});

router.get('/:id', (req, res, next) => {
  try {
    const id = validateId(req.params.id);
    const movie = db.prepare('SELECT * FROM movies WHERE movie_id = ?').get(id);
    if (!movie) throw new AppError(404, 'Movie not found');
    return res.json(movie);
  } catch (error) { return next(error); }
});

router.post('/', requireAuth, requireAdmin, (req, res, next) => {
  try {
    const movie = validateMovie(req.body || {});
    const result = db.prepare(`INSERT INTO movies (title, description, genre, director, release_year, poster_url)
      VALUES (@title, @description, @genre, @director, @release_year, @poster_url)`).run(movie);
    const created = db.prepare('SELECT * FROM movies WHERE movie_id = ?').get(Number(result.lastInsertRowid));
    return res.status(201).json(created);
  } catch (error) { return next(error); }
});

router.put('/:id', requireAuth, requireAdmin, (req, res, next) => {
  try {
    const id = validateId(req.params.id);
    const movie = validateMovie(req.body || {});
    const result = db.prepare(`UPDATE movies SET title=@title, description=@description, genre=@genre,
      director=@director, release_year=@release_year, poster_url=@poster_url WHERE movie_id=@id`)
      .run({ ...movie, id });
    if (!result.changes) throw new AppError(404, 'Movie not found');
    return res.json(db.prepare('SELECT * FROM movies WHERE movie_id = ?').get(id));
  } catch (error) { return next(error); }
});

router.delete('/:id', requireAuth, requireAdmin, (req, res, next) => {
  try {
    const id = validateId(req.params.id);
    const result = db.prepare('DELETE FROM movies WHERE movie_id = ?').run(id);
    if (!result.changes) throw new AppError(404, 'Movie not found');
    return res.status(204).end();
  } catch (error) { return next(error); }
});

module.exports = router;
