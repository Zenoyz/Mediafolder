const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { AppError } = require('../errors');
const { cleanText } = require('../middleware');
const router = express.Router();

router.post('/register', async (req, res, next) => {
  try {
    const username = cleanText(req.body.username, 'username', 40);
    if (username.length < 3) throw new AppError(400, 'username must contain at least 3 characters');
    const email = cleanText(req.body.email, 'email', 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError(400, 'email format is invalid');
    const password = req.body.password;
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      throw new AppError(400, 'password must contain at least 8 characters and no more than 72 bytes');
    }
    const duplicate = db.prepare('SELECT user_id FROM users WHERE username = ? OR email = ?').get(username, email);
    if (duplicate) throw new AppError(409, 'username or email is already registered');

    const passwordHash = await bcrypt.hash(password, 12);
    const result = db.prepare('INSERT INTO users (username, display_name, email, password_hash) VALUES (?, ?, ?, ?)')
      .run(username, username, email, passwordHash);
    return res.status(201).json({ user_id: Number(result.lastInsertRowid), username, display_name: username, email, role: 'user', avatar_url: '' });
  } catch (error) { return next(error); }
});

router.post('/login', async (req, res, next) => {
  try {
    const identifier = typeof req.body.identifier === 'string'
      ? req.body.identifier.trim()
      : typeof req.body.email === 'string' ? req.body.email.trim() : '';
    const password = req.body.password;
    if (!identifier || typeof password !== 'string') throw new AppError(400, 'Email/username and password are required');
    if (Buffer.byteLength(password, 'utf8') > 72) throw new AppError(400, 'Password is too long');
    const user = db.prepare(`SELECT user_id, username, display_name, email, password_hash, avatar_url, role FROM users
      WHERE email = ? COLLATE NOCASE OR username = ? COLLATE NOCASE`)
      .get(identifier, identifier);
    const passwordMatches = user ? await bcrypt.compare(password, user.password_hash) : false;
    if (!user || !passwordMatches) throw new AppError(401, 'Username, email or password is incorrect');
    const token = jwt.sign(
      { user_id: user.user_id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      {
        algorithm: 'HS256',
        issuer: 'mediafolder',
        audience: 'mediafolder-users',
        expiresIn: process.env.JWT_EXPIRES_IN || '2h'
      }
    );
    return res.json({ token, user: { user_id: user.user_id, username: user.username, display_name: user.display_name || user.username, email: user.email, role: user.role, avatar_url: user.avatar_url || '' } });
  } catch (error) { return next(error); }
});

module.exports = router;
