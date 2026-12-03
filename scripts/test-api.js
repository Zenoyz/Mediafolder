// Ejecuta pruebas HTTP reales contra una base de datos temporal.
// No necesita que npm start esté ejecutándose por separado.
require('dotenv').config();
const fs = require('fs');
const os = require('os');
const path = require('path');
const bcrypt = require('bcryptjs');

process.env.JWT_SECRET = 'Mediafolder-local-api-test-secret-2026';
process.env.DB_PATH = path.join(os.tmpdir(), `mediafolder-test-${process.pid}.sqlite`);
process.env.PORT = '0';

const tempDbPath = process.env.DB_PATH;
const outputPath = path.join(__dirname, '..', 'evidence', 'api-test.log');
const lines = [];
let checks = 0;
let failed = 0;

function log(message) {
  lines.push(message);
  console.log(message);
}

function check(condition, message) {
  checks += 1;
  if (condition) {
    log(`PASS CHECK | ${message}`);
  } else {
    failed += 1;
    log(`FAIL CHECK | ${message}`);
  }
}

async function main() {
  let server;
  let db;
  try {
    const { app, db: connectedDb } = require('../app');
    db = connectedDb;

    const adminEmail = 'admin-api-test@example.test';
    const adminPassword = 'TestAdminPass123!';
    const adminHash = bcrypt.hashSync(adminPassword, 10);
    db.prepare(`INSERT INTO users (username, email, password_hash, role)
      VALUES (?, ?, ?, 'admin')`).run('testadmin', adminEmail, adminHash);

    const initialMovies = [
      ['Test Movie One', 'Movie used for API tests.', 'Drama', 'Test Director', 2020, ''],
      ['Test Movie Two', 'Second movie used for API tests.', 'Comedy', 'Another Director', 2021, '']
    ];
    const insertMovie = db.prepare(`INSERT INTO movies
      (title, description, genre, director, release_year, poster_url)
      VALUES (?, ?, ?, ?, ?, ?)`);
    for (const movie of initialMovies) insertMovie.run(...movie);

    server = app.listen(0);
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    log(`Mediafolder API test server started at ${baseUrl}`);
    log(`Temporary test database: ${tempDbPath}`);

    async function request(method, route, options = {}) {
      const { token, body, expected, label } = options;
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (!['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) headers['X-Mediafolder-Request'] = '1';
      let response;
      let text = '';
      let data = null;
      try {
        response = await fetch(`${baseUrl}${route}`, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body)
        });
        text = await response.text();
        try { data = text ? JSON.parse(text) : null; } catch {}
        check(response.status === expected,
          `${method} ${route} -> HTTP ${response.status}, expected ${expected}${label ? ` (${label})` : ''}`);
        if (response.status !== expected) log(`  Response: ${text.slice(0, 300)}`);
        return { status: response.status, data, text };
      } catch (error) {
        check(false, `${method} ${route} request failed: ${error.message}${label ? ` (${label})` : ''}`);
        return { status: 0, data: null, text: error.message };
      }
    }

    const homeResponse = await fetch(`${baseUrl}/`);
    const homeHtml = await homeResponse.text();
    check(homeResponse.status === 200 && homeHtml.includes('mediafolder'), 'front-end home page is served by Express');

    const health = await request('GET', '/api/health', { expected: 200, label: 'health' });
    check(health.data?.status === 'ok', 'health response contains status=ok');

    const missingRequestHeader = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@example.test', password: 'InvalidPass123!' })
    });
    check(missingRequestHeader.status === 403, 'state-changing API request without custom header is blocked');

    const foreignOrigin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Mediafolder-Request': '1',
        Origin: 'https://example-attacker.invalid'
      },
      body: JSON.stringify({ email: 'nobody@example.test', password: 'InvalidPass123!' })
    });
    check(foreignOrigin.status === 403, 'state-changing API request from a different Origin is blocked');

    const securityHeaders = await fetch(`${baseUrl}/api/health`);
    check(securityHeaders.headers.get('x-content-type-options') === 'nosniff', 'Helmet adds nosniff header');
    check((securityHeaders.headers.get('content-security-policy') || '').includes("object-src 'none'"), 'Content Security Policy blocks plugin objects');
    check(securityHeaders.headers.get('referrer-policy') === 'no-referrer', 'referrer policy is restricted');

    const movies = await request('GET', '/api/movies?page=1&limit=2', { expected: 200, label: 'movie catalogue' });
    check(Array.isArray(movies.data?.data) && movies.data.data.length === 2, 'catalogue returns two movies with pagination');
    const firstMovieId = movies.data?.data?.[0]?.movie_id || 1;
    await request('GET', `/api/movies/${firstMovieId}`, { expected: 200, label: 'movie detail' });
    await request('GET', '/api/movies/999999', { expected: 404, label: 'missing movie' });
    await request('GET', '/api/movies/not-a-number', { expected: 400, label: 'invalid movie ID' });
    await request('GET', '/api/movies?page=1&limit=1000', { expected: 400, label: 'invalid page size' });

    const username = `student${Date.now()}`;
    const email = `${username}@example.test`;
    const userRegistration = await request('POST', '/api/auth/register', {
      body: { username, email, password: 'StudentPass123!' }, expected: 201, label: 'register user'
    });
    check(Boolean(userRegistration.data?.user_id) && !('password_hash' in (userRegistration.data || {})),
      'registration returns a user ID without password hash');
    await request('POST', '/api/auth/register', {
      body: { username, email, password: 'StudentPass123!' }, expected: 409, label: 'duplicate registration'
    });
    await request('POST', '/api/auth/register', {
      body: { username: 'badmailuser', email: 'bad-email', password: 'StudentPass123!' }, expected: 400, label: 'invalid email'
    });
    const login = await request('POST', '/api/auth/login', {
      body: { email, password: 'StudentPass123!' }, expected: 200, label: 'login user'
    });
    const userToken = login.data?.token;
    check(typeof userToken === 'string' && userToken.length > 20, 'login returns a JWT');
    await request('POST', '/api/auth/login', {
      body: { email, password: 'wrong-password' }, expected: 401, label: 'wrong password'
    });
    const adminLogin = await request('POST', '/api/auth/login', {
      body: { email: 'admin-api-test@example.test', password: adminPassword }, expected: 200, label: 'login admin'
    });
    const adminToken = adminLogin.data?.token;
    check(adminLogin.data?.user?.role === 'admin', 'admin login returns admin role');

    await request('GET', '/api/media', { expected: 401, label: 'media collection requires login' });
    const createdGame = await request('POST', '/api/media', {
      token: userToken,
      body: {
        media_type: 'game', title: 'Test Game', creator: 'Test Studio',
        description: 'A game for the Mediafolder API test.', genre: 'Adventure',
        release_year: 2024, cover_url: '', status: 'planned', rating: null, is_favorite: false
      },
      expected: 201, label: 'create personal game'
    });
    const gameId = createdGame.data?.media_id;
    check(Number.isInteger(gameId) && createdGame.data?.media_type === 'game', 'created game returns its ID and type');

    const createdMusic = await request('POST', '/api/media', {
      token: userToken,
      body: {
        media_type: 'music', title: 'Test Album', creator: 'Test Artist',
        description: 'An album for the Mediafolder API test.', genre: 'Indie',
        release_year: 2023, cover_url: '', status: 'in_progress', rating: 4, is_favorite: true
      },
      expected: 201, label: 'create personal music item'
    });
    const musicId = createdMusic.data?.media_id;
    check(Number.isInteger(musicId) && createdMusic.data?.is_favorite === 1, 'created music item saves favorite state');

    const mediaList = await request('GET', '/api/media', { token: userToken, expected: 200, label: 'list personal media' });
    check(Array.isArray(mediaList.data) && mediaList.data.length === 2, 'media endpoint returns the current user collection');
    const gamesOnly = await request('GET', '/api/media?type=game', { token: userToken, expected: 200, label: 'filter games' });
    await request('GET', `/api/media/${gameId}`, { token: userToken, expected: 200, label: 'get own media item' });
    check(Array.isArray(gamesOnly.data) && gamesOnly.data.length === 1 && gamesOnly.data[0].media_id === gameId, 'media type filter returns games only');
    await request('GET', '/api/media?type=books', { token: userToken, expected: 400, label: 'reject unknown media type filter' });
    await request('POST', '/api/media', {
      token: userToken,
      body: { media_type: 'game', title: 'Bad Rating', creator: 'Studio', status: 'planned', rating: 9 },
      expected: 400, label: 'validate personal media rating'
    });
    await request('POST', '/api/media', {
      token: userToken,
      body: { media_type: 'movie', title: 'Not allowed', creator: 'Director' },
      expected: 400, label: 'media endpoint only accepts games and music'
    });
    await request('POST', '/api/media', {
      token: userToken,
      body: { media_type: 'music', title: 'Bad Cover', creator: 'Artist', cover_url: 'javascript:alert(1)' },
      expected: 400, label: 'reject unsafe media cover URL'
    });
    const updatedGame = await request('PUT', `/api/media/${gameId}`, {
      token: userToken,
      body: {
        media_type: 'game', title: 'Test Game', creator: 'Test Studio',
        description: 'Updated test description.', genre: 'Adventure',
        release_year: 2024, cover_url: '', status: 'completed', rating: 5, is_favorite: true
      },
      expected: 200, label: 'update personal game status and rating'
    });
    check(updatedGame.data?.status === 'completed' && updatedGame.data?.rating === 5, 'game status and personal rating are updated');
    await request('DELETE', `/api/media/${musicId}`, { token: userToken, expected: 204, label: 'delete personal music item' });
    await request('DELETE', `/api/media/${musicId}`, { token: userToken, expected: 404, label: 'delete missing media item' });

    await request('POST', '/api/movies', {
      body: { title: 'No token', genre: 'Drama', director: 'Test', release_year: 2020 }, expected: 401, label: 'movie creation without token'
    });
    await request('POST', '/api/movies', {
      token: userToken, body: { title: 'No admin', genre: 'Drama', director: 'Test', release_year: 2020 },
      expected: 403, label: 'non-admin movie creation'
    });
    const createdMovie = await request('POST', '/api/movies', {
      token: adminToken,
      body: { title: 'API Created Movie', description: 'Created in a test.', genre: 'Drama', director: 'Test Director', release_year: 2024, poster_url: '' },
      expected: 201, label: 'admin creates movie'
    });
    const movieId = createdMovie.data?.movie_id;
    check(Number.isInteger(movieId) && createdMovie.data?.title === 'API Created Movie', 'created movie has ID and expected title');
    await request('POST', '/api/movies', {
      token: adminToken, body: { title: '', genre: 'Drama', director: 'Test', release_year: 2020 },
      expected: 400, label: 'required movie title'
    });
    await request('POST', '/api/movies', {
      token: adminToken, body: { title: 'Bad Year Movie', genre: 'Drama', director: 'Test', release_year: 1700 },
      expected: 400, label: 'invalid release year'
    });
    await request('POST', '/api/movies', {
      token: adminToken, body: { title: 'Bad URL Movie', genre: 'Drama', director: 'Test', release_year: 2020, poster_url: 'javascript:alert(1)' },
      expected: 400, label: 'invalid poster URL'
    });
    const updatedMovie = await request('PUT', `/api/movies/${movieId}`, {
      token: adminToken,
      body: { title: 'API Updated Movie', description: 'Updated in a test.', genre: 'Drama', director: 'Test Director', release_year: 2024, poster_url: '' },
      expected: 200, label: 'update movie'
    });
    check(updatedMovie.data?.title === 'API Updated Movie', 'PUT returns updated movie title');
    const reloadedMovie = await request('GET', `/api/movies/${movieId}`, { expected: 200, label: 'read updated movie' });
    check(reloadedMovie.data?.title === 'API Updated Movie', 'updated movie persists in SQLite');
    await request('PUT', '/api/movies/999999', {
      token: adminToken,
      body: { title: 'Missing Movie', genre: 'Drama', director: 'Test', release_year: 2020 },
      expected: 404, label: 'update missing movie'
    });

    const review = await request('POST', '/api/reviews', {
      token: userToken, body: { movie_id: movieId, rating: 5, comment: 'Good test movie.' },
      expected: 201, label: 'create review'
    });
    const reviewId = review.data?.review_id;
    check(Number.isInteger(reviewId), 'review response includes review ID');
    await request('POST', '/api/reviews', {
      token: userToken, body: { movie_id: movieId, rating: 4, comment: 'Duplicate review.' },
      expected: 409, label: 'duplicate review'
    });
    await request('POST', '/api/reviews', {
      token: userToken, body: { movie_id: movieId, rating: 8, comment: 'Invalid rating.' },
      expected: 400, label: 'rating validation'
    });
    await request('POST', '/api/reviews', {
      token: userToken, body: { movie_id: 999999, rating: 5, comment: 'Missing movie.' },
      expected: 404, label: 'review for missing movie'
    });
    const reviews = await request('GET', `/api/reviews?movie_id=${movieId}`, { expected: 200, label: 'list reviews' });
    check(Array.isArray(reviews.data) && reviews.data.some(row => row.review_id === reviewId), 'created review appears in listing');
    const updatedReview = await request('PUT', `/api/reviews/${reviewId}`, {
      token: userToken, body: { rating: 4, comment: 'Updated review.' }, expected: 200, label: 'update own review'
    });
    check(updatedReview.data?.rating === 4, 'review update is reflected in response');

    const secondName = `studenttwo${Date.now()}`;
    const secondEmail = `${secondName}@example.test`;
    await request('POST', '/api/auth/register', {
      body: { username: secondName, email: secondEmail, password: 'StudentPass123!' },
      expected: 201, label: 'register second user'
    });
    const secondLogin = await request('POST', '/api/auth/login', {
      body: { email: secondEmail, password: 'StudentPass123!' }, expected: 200, label: 'login second user'
    });
    const secondToken = secondLogin.data?.token;
    await request('GET', `/api/media/${gameId}`, { token: secondToken, expected: 404, label: 'user cannot read another user media' });
    await request('PUT', `/api/media/${gameId}`, {
      token: secondToken,
      body: {
        media_type: 'game', title: 'Changed by another user', creator: 'Someone',
        status: 'planned', rating: null
      },
      expected: 404, label: 'user cannot update another user media'
    });
    await request('PUT', `/api/reviews/${reviewId}`, {
      token: secondToken, body: { rating: 3, comment: 'Trying to edit another review.' },
      expected: 403, label: 'prevent editing another user review'
    });
    await request('DELETE', `/api/reviews/${reviewId}`, {
      token: secondToken, expected: 403, label: 'prevent deleting another user review'
    });
    await request('DELETE', `/api/reviews/${reviewId}`, { token: userToken, expected: 204, label: 'delete own review' });
    await request('DELETE', `/api/reviews/${reviewId}`, { token: userToken, expected: 404, label: 'delete missing review' });

    const watched = await request('POST', '/api/watched', {
      token: userToken, body: { movie_id: movieId }, expected: 201, label: 'add watched movie'
    });
    const watchedId = watched.data?.watched_id;
    await request('POST', '/api/watched', {
      token: userToken, body: { movie_id: movieId }, expected: 409, label: 'duplicate watched movie'
    });
    const watchedList = await request('GET', '/api/watched', { token: userToken, expected: 200, label: 'list watched movies' });
    check(Array.isArray(watchedList.data) && watchedList.data.some(row => row.watched_id === watchedId), 'watched record appears in history');
    await request('GET', '/api/watched', { expected: 401, label: 'watched route requires token' });
    await request('DELETE', `/api/watched/${watchedId}`, { token: userToken, expected: 204, label: 'delete watched record' });
    await request('DELETE', `/api/watched/${watchedId}`, { token: userToken, expected: 404, label: 'delete missing watched record' });

    const createdList = await request('POST', '/api/lists', {
      token: userToken, body: { list_name: 'Test List' }, expected: 201, label: 'create list'
    });
    const listId = createdList.data?.list_id;
    const lists = await request('GET', '/api/lists', { token: userToken, expected: 200, label: 'list current user lists' });
    check(Array.isArray(lists.data) && lists.data.some(row => row.list_id === listId), 'new list appears in list collection');
    await request('POST', `/api/lists/${listId}/movies`, {
      token: userToken, body: { movie_id: movieId }, expected: 201, label: 'add movie to list'
    });
    await request('POST', `/api/lists/${listId}/movies`, {
      token: userToken, body: { movie_id: movieId }, expected: 409, label: 'duplicate movie in list'
    });
    const listDetail = await request('GET', `/api/lists/${listId}`, { token: userToken, expected: 200, label: 'get list detail' });
    check(Array.isArray(listDetail.data?.movies) && listDetail.data.movies.some(row => row.movie_id === movieId), 'list detail includes added movie');
    await request('GET', `/api/lists/${listId}`, { token: secondToken, expected: 404, label: 'user cannot view another users list' });
    await request('DELETE', `/api/lists/${listId}/movies/${movieId}`, { token: userToken, expected: 204, label: 'remove movie from list' });
    await request('DELETE', `/api/lists/${listId}/movies/${movieId}`, { token: userToken, expected: 404, label: 'remove missing list movie' });
    await request('DELETE', `/api/lists/${listId}`, { token: userToken, expected: 204, label: 'delete own list' });
    await request('DELETE', `/api/lists/${listId}`, { token: userToken, expected: 404, label: 'delete missing list' });

    await request('GET', '/api/movies?search=%27%20OR%201%3D1--', { expected: 200, label: 'parameterized search input' });
    await request('DELETE', `/api/movies/${movieId}`, { token: adminToken, expected: 204, label: 'delete movie' });
    await request('GET', `/api/movies/${movieId}`, { expected: 404, label: 'deleted movie no longer exists' });
    await request('DELETE', `/api/movies/${movieId}`, { token: adminToken, expected: 404, label: 'delete missing movie' });

  } catch (error) {
    check(false, `test suite crashed: ${error.stack || error}`);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (db && db.open) db.close();
    for (const suffix of ['', '-shm', '-wal']) {
      try { fs.unlinkSync(tempDbPath + suffix); } catch {}
    }
    log(`\nRESULT: ${checks - failed} passed, ${failed} failed (${checks} checks).`);
    log('The test database was temporary and was removed after this run.');
    log(`Evidence log saved to ${path.relative(process.cwd(), outputPath)}.`);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, lines.join('\n') + '\n', 'utf8');
  }
  process.exitCode = failed === 0 ? 0 : 1;
}

main();
