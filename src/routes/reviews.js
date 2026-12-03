const express = require('express');
const db = require('../db');
const { AppError } = require('../errors');
const { requireAuth, validateId, cleanText } = require('../middleware');
const router = express.Router();

router.get('/', (req, res, next) => {
  try {
    if (req.query.movie_id !== undefined) validateId(req.query.movie_id);
    const movieId = req.query.movie_id === undefined ? null : Number(req.query.movie_id);
    const rows = movieId === null
      ? db.prepare(`SELECT r.review_id,r.user_id,r.movie_id,r.rating,r.comment,r.review_date,u.username,m.title
        FROM reviews r JOIN users u ON u.user_id=r.user_id JOIN movies m ON m.movie_id=r.movie_id ORDER BY r.review_date DESC`).all()
      : db.prepare(`SELECT r.review_id,r.user_id,r.movie_id,r.rating,r.comment,r.review_date,u.username,m.title
        FROM reviews r JOIN users u ON u.user_id=r.user_id JOIN movies m ON m.movie_id=r.movie_id WHERE r.movie_id=? ORDER BY r.review_date DESC`).all(movieId);
    return res.json(rows);
  } catch (error) { return next(error); }
});

router.post('/', requireAuth, (req, res, next) => {
  try {
    const movieId = validateId(req.body.movie_id);
    const rating = Number(req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new AppError(400, 'rating must be an integer between 1 and 5');
    const comment = cleanText(req.body.comment, 'comment', 280);
    if (!db.prepare('SELECT movie_id FROM movies WHERE movie_id=?').get(movieId)) throw new AppError(404, 'Movie not found');
    const result = db.prepare('INSERT INTO reviews (user_id,movie_id,rating,comment) VALUES (?,?,?,?)')
      .run(req.user.user_id, movieId, rating, comment);
    return res.status(201).json(db.prepare('SELECT * FROM reviews WHERE review_id=?').get(Number(result.lastInsertRowid)));
  } catch (error) { return next(error); }
});

router.put('/:id', requireAuth, (req, res, next) => {
  try {
    const id = validateId(req.params.id);
    const rating = Number(req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new AppError(400, 'rating must be an integer between 1 and 5');
    const comment = cleanText(req.body.comment, 'comment', 280);
    const review = db.prepare('SELECT * FROM reviews WHERE review_id=?').get(id);
    if (!review) throw new AppError(404, 'Review not found');
    if (review.user_id !== req.user.user_id && req.user.role !== 'admin') throw new AppError(403, 'You may only edit your own review');
    db.prepare('UPDATE reviews SET rating=?,comment=? WHERE review_id=?').run(rating, comment, id);
    return res.json(db.prepare('SELECT * FROM reviews WHERE review_id=?').get(id));
  } catch (error) { return next(error); }
});

router.delete('/:id', requireAuth, (req, res, next) => {
  try {
    const id = validateId(req.params.id);
    const review = db.prepare('SELECT * FROM reviews WHERE review_id=?').get(id);
    if (!review) throw new AppError(404, 'Review not found');
    if (review.user_id !== req.user.user_id && req.user.role !== 'admin') throw new AppError(403, 'You may only delete your own review');
    db.prepare('DELETE FROM reviews WHERE review_id=?').run(id);
    return res.status(204).end();
  } catch (error) { return next(error); }
});

module.exports = router;
