const express = require('express');
const db = require('../db');
const { AppError } = require('../errors');
const { requireAuth, validateId, cleanText } = require('../middleware');

const router = express.Router();

const selectActivity = db.prepare(`SELECT activity_id,media_type,movie_id,media_id,title,rating,comment,review_date,username,avatar_url
  FROM (
    SELECT 'movie-' || r.review_id AS activity_id,'movie' AS media_type,r.movie_id AS movie_id,
      NULL AS media_id,m.title,r.rating,r.comment,r.review_date,COALESCE(NULLIF(u.display_name,''),u.username) AS username,u.avatar_url
    FROM reviews r JOIN users u ON u.user_id=r.user_id JOIN movies m ON m.movie_id=r.movie_id
    UNION ALL
    SELECT 'media-' || sr.shared_review_id AS activity_id,mi.media_type,NULL AS movie_id,
      mi.media_id,mi.title,sr.rating,sr.comment,sr.review_date,COALESCE(NULLIF(u.display_name,''),u.username) AS username,u.avatar_url
    FROM shared_reviews sr JOIN users u ON u.user_id=sr.user_id JOIN media_items mi ON mi.media_id=sr.media_id
  )
  ORDER BY review_date DESC LIMIT 30`);

router.get('/mine', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT media_id FROM shared_reviews WHERE user_id=?').all(req.user.user_id);
  return res.json(rows.map((row) => row.media_id));
});

router.get('/', (req, res) => res.json(selectActivity.all()));

router.post('/', requireAuth, (req, res, next) => {
  try {
    const mediaId = validateId(req.body.media_id);
    const rating = Number(req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new AppError(400, 'rating must be an integer between 1 and 5');
    }
    const comment = cleanText(req.body.comment ?? '', 'comment', 280, false) || 'Shared a rating.';
    const item = db.prepare('SELECT media_id FROM media_items WHERE media_id=? AND user_id=?')
      .get(mediaId, req.user.user_id);
    if (!item) throw new AppError(404, 'Collection item not found');

    db.prepare(`INSERT INTO shared_reviews (user_id,media_id,rating,comment) VALUES (?,?,?,?)
      ON CONFLICT(user_id,media_id) DO UPDATE SET rating=excluded.rating,comment=excluded.comment,review_date=datetime('now')`)
      .run(req.user.user_id, mediaId, rating, comment);
    return res.status(201).json({ media_id: mediaId, rating, comment });
  } catch (error) { return next(error); }
});

router.delete('/:mediaId', requireAuth, (req, res, next) => {
  try {
    const mediaId = validateId(req.params.mediaId);
    db.prepare('DELETE FROM shared_reviews WHERE user_id=? AND media_id=?').run(req.user.user_id, mediaId);
    return res.status(204).end();
  } catch (error) { return next(error); }
});

module.exports = router;
