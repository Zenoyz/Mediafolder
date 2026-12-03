const express = require('express');
const db = require('../db');
const { AppError } = require('../errors');
const { requireAuth, validateId, cleanText } = require('../middleware');
const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res, next) => {
  try {
    const rows = db.prepare(`SELECT l.list_id,l.list_name,l.creation_date,l.user_id,COUNT(lm.movie_id) AS movie_count
      FROM lists l LEFT JOIN list_movies lm ON lm.list_id=l.list_id WHERE l.user_id=? GROUP BY l.list_id ORDER BY l.creation_date DESC`).all(req.user.user_id);
    return res.json(rows);
  } catch (error) { return next(error); }
});

router.post('/', (req, res, next) => {
  try {
    const listName = cleanText(req.body.list_name, 'list_name', 100);
    const result = db.prepare('INSERT INTO lists (list_name,user_id) VALUES (?,?)').run(listName, req.user.user_id);
    return res.status(201).json(db.prepare('SELECT * FROM lists WHERE list_id=?').get(Number(result.lastInsertRowid)));
  } catch (error) { return next(error); }
});

router.get('/:id', (req, res, next) => {
  try {
    const id = validateId(req.params.id);
    const list = db.prepare('SELECT * FROM lists WHERE list_id=? AND user_id=?').get(id, req.user.user_id);
    if (!list) throw new AppError(404, 'List not found');
    const movies = db.prepare(`SELECT m.* FROM list_movies lm JOIN movies m ON m.movie_id=lm.movie_id WHERE lm.list_id=? ORDER BY m.title`).all(id);
    return res.json({ ...list, movies });
  } catch (error) { return next(error); }
});

router.delete('/:id', (req, res, next) => {
  try {
    const id = validateId(req.params.id);
    const result = db.prepare('DELETE FROM lists WHERE list_id=? AND user_id=?').run(id, req.user.user_id);
    if (!result.changes) throw new AppError(404, 'List not found');
    return res.status(204).end();
  } catch (error) { return next(error); }
});

router.post('/:id/movies', (req, res, next) => {
  try {
    const listId = validateId(req.params.id);
    const movieId = validateId(req.body.movie_id);
    const list = db.prepare('SELECT list_id FROM lists WHERE list_id=? AND user_id=?').get(listId, req.user.user_id);
    if (!list) throw new AppError(404, 'List not found');
    if (!db.prepare('SELECT movie_id FROM movies WHERE movie_id=?').get(movieId)) throw new AppError(404, 'Movie not found');
    db.prepare('INSERT INTO list_movies (list_id,movie_id) VALUES (?,?)').run(listId, movieId);
    return res.status(201).json({ message: 'Movie added to list', list_id: listId, movie_id: movieId });
  } catch (error) { return next(error); }
});

router.delete('/:id/movies/:movieId', (req, res, next) => {
  try {
    const listId = validateId(req.params.id);
    const movieId = validateId(req.params.movieId);
    const list = db.prepare('SELECT list_id FROM lists WHERE list_id=? AND user_id=?').get(listId, req.user.user_id);
    if (!list) throw new AppError(404, 'List not found');
    const result = db.prepare('DELETE FROM list_movies WHERE list_id=? AND movie_id=?').run(listId, movieId);
    if (!result.changes) throw new AppError(404, 'Movie is not in this list');
    return res.status(204).end();
  } catch (error) { return next(error); }
});
module.exports = router;
