const express = require('express');
const db = require('../db');
const { AppError } = require('../errors');
const { requireAuth, validateId } = require('../middleware');
const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res, next) => {
  try {
    const rows = db.prepare(`SELECT w.watched_id,w.movie_id,w.watched_date,m.title,m.genre,m.release_year
      FROM watched_movies w JOIN movies m ON m.movie_id=w.movie_id WHERE w.user_id=? ORDER BY w.watched_date DESC`).all(req.user.user_id);
    return res.json(rows);
  } catch (error) { return next(error); }
});

router.post('/', (req, res, next) => {
  try {
    const movieId = validateId(req.body.movie_id);
    if (!db.prepare('SELECT movie_id FROM movies WHERE movie_id=?').get(movieId)) throw new AppError(404, 'Movie not found');
    const result = db.prepare('INSERT INTO watched_movies (user_id,movie_id) VALUES (?,?)').run(req.user.user_id, movieId);
    return res.status(201).json(db.prepare('SELECT * FROM watched_movies WHERE watched_id=?').get(Number(result.lastInsertRowid)));
  } catch (error) { return next(error); }
});

router.delete('/:id', (req, res, next) => {
  try {
    const id = validateId(req.params.id);
    const result = db.prepare('DELETE FROM watched_movies WHERE watched_id=? AND user_id=?').run(id, req.user.user_id);
    if (!result.changes) throw new AppError(404, 'Watched movie record not found');
    return res.status(204).end();
  } catch (error) { return next(error); }
});
module.exports = router;
