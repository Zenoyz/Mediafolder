'use strict';

const API_BASE = '/api';
const state = {
  token: sessionStorage.getItem('mediafolder_token') || '',
  user: readSessionUser(),
  movies: [],
  media: [],
  catalog: [],
  watched: [],
  reviews: [],
  activity: [],
  sharedMediaIds: [],
  typeFilter: 'all',
  statusFilter: 'all',
  search: '',
  editingId: null,
  currentView: 'home',
  selectedItem: null,
  authMode: 'login',
  toastTimer: null,
  wheelRotation: 0,
  wheelItems: [],
  isSpinning: false
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function readSessionUser() {
  try {
    const raw = sessionStorage.getItem('mediafolder_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(token, user) {
  state.token = token;
  state.user = user;
  sessionStorage.setItem('mediafolder_token', token);
  sessionStorage.setItem('mediafolder_user', JSON.stringify(user));
  updateAccountUI();
}

function clearSession() {
  state.token = '';
  state.user = null;
  state.media = [];
  state.watched = [];
  state.reviews = [];
  state.sharedMediaIds = [];
  sessionStorage.removeItem('mediafolder_token');
  sessionStorage.removeItem('mediafolder_user');
  updateAccountUI();
}

function updateAccountUI() {
  const user = state.user;
  const name = user?.display_name || user?.username || 'Guest';
  const initial = name.trim()?.charAt(0)?.toUpperCase() || '?';
  $('#sidebar-username').textContent = name;
  // Account roles are enforced by the API; they do not need to be displayed in the UI.
  $('#sidebar-account-state').textContent = user ? 'Signed in' : 'Not signed in';
  [$('#sidebar-avatar'), $('#passport-avatar')].forEach((container) => {
    container.replaceChildren();
    const avatarUrl = safeImageUrl(user?.avatar_url || '');
    if (avatarUrl) {
      const image = document.createElement('img');
      image.src = avatarUrl;
      image.alt = `${name} profile picture`;
      container.append(image);
    } else {
      container.textContent = initial;
    }
  });
  $('#passport-name').textContent = user?.username || 'Guest explorer';
  $('#passport-subtitle').textContent = user ? 'Your personal media passport.' : 'Sign in to build your personal passport.';
  $('#collection-description').textContent = user
    ? 'Browse public picks and add titles to your list.'
    : 'Browse public picks, then sign in to save titles to your list.';
  $('#top-account-button').textContent = user ? 'Sign out' : 'Sign in';
  $('#mobile-account-button').textContent = user ? 'Sign out' : 'Account';
  $('#movie-type-option').hidden = !user || user.role !== 'admin';
}

function showToast(message, isError = false) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.toggle('is-error', isError);
  toast.classList.add('is-visible');
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2800);
}

function showFormMessage(element, message, success = false) {
  element.textContent = message;
  element.hidden = !message;
  element.classList.toggle('success', success);
}

function setAccentHeading(selector, text) {
  const heading = $(selector);
  heading.replaceChildren(document.createTextNode(text));
  const period = document.createElement('span');
  period.className = 'title-period';
  period.textContent = '.';
  heading.append(period);
}

async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const method = (options.method || 'GET').toUpperCase();
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers.set('X-Mediafolder-Request', '1');
  if (state.token && options.auth !== false) headers.set('Authorization', `Bearer ${state.token}`);

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    });
  } catch {
    throw new Error('Could not reach the API. Check that the Mediafolder server is running.');
  }

  if (response.status === 401 && options.auth !== false && state.token) {
    clearSession();
  }
  if (response.status === 204) return null;

  let data = null;
  try { data = await response.json(); } catch { data = null; }
  if (!response.ok) {
    throw new Error(data?.error || `Request failed (${response.status})`);
  }
  return data;
}

async function loadAllMovies() {
  const all = [];
  let page = 1;
  let total = Infinity;
  while (all.length < total && page <= 20) {
    const result = await api(`/movies?page=${page}&limit=50`, { auth: false });
    const rows = Array.isArray(result?.data) ? result.data : [];
    all.push(...rows);
    total = Number(result?.total ?? rows.length);
    if (!rows.length) break;
    page += 1;
  }
  return all;
}

async function refreshData({ quiet = false } = {}) {
  if (!quiet) {
    $('#recent-grid').replaceChildren(makeLoadingCard('Loading your collection…'));
    $('#collection-grid').replaceChildren(makeLoadingCard('Loading items…'));
  }

  try {
    const [movies, catalog, reviews, activity] = await Promise.all([
      loadAllMovies(),
      api('/catalog', { auth: false }),
      api('/reviews', { auth: false }),
      api('/activity', { auth: false })
    ]);
    state.movies = movies;
    state.catalog = Array.isArray(catalog) ? catalog : [];
    // Reviews are already a public part of the MovieTracker API and power the Home activity panel.
    state.reviews = Array.isArray(reviews) ? reviews : [];
    state.activity = Array.isArray(activity) ? activity : [];
    if (state.token && state.user) {
      const results = await Promise.allSettled([
        api('/media'),
        api('/watched'),
        api('/activity/mine')
      ]);
      state.media = results[0].status === 'fulfilled' && Array.isArray(results[0].value) ? results[0].value : [];
      state.watched = results[1].status === 'fulfilled' && Array.isArray(results[1].value) ? results[1].value : [];
      state.sharedMediaIds = results[2].status === 'fulfilled' && Array.isArray(results[2].value) ? results[2].value.map(Number) : [];

      const failed = results.find((result) => result.status === 'rejected');
      if (failed && !quiet) showToast(failed.reason.message, true);
    } else {
      state.media = [];
      state.watched = [];
      state.sharedMediaIds = [];
    }
    renderAll();
  } catch (error) {
    renderAll();
    if (!quiet) showToast(error.message, true);
  }
}

function makeLoadingCard(text) {
  const item = document.createElement('div');
  item.className = 'loading-card';
  item.textContent = text;
  return item;
}

function getMovieReview(movieId) {
  if (!state.user) return null;
  return state.reviews.find((review) => Number(review.movie_id) === Number(movieId) && Number(review.user_id) === Number(state.user.user_id)) || null;
}

function getWatchedRow(movieId) {
  return state.watched.find((row) => Number(row.movie_id) === Number(movieId)) || null;
}

function getAllItems({ includeCatalog = true } = {}) {
  const movies = state.movies.map((movie) => {
    const watched = getWatchedRow(movie.movie_id);
    const review = getMovieReview(movie.movie_id);
    return {
      id: `movie-${movie.movie_id}`,
      type: 'movie',
      sourceId: Number(movie.movie_id),
      title: movie.title,
      creator: movie.director,
      description: movie.description || '',
      genre: movie.genre || '',
      year: movie.release_year,
      coverUrl: movie.poster_url || '',
      status: watched ? 'completed' : 'planned',
      rating: review ? Number(review.rating) : null,
      ratingId: review?.review_id || null,
      watchedId: watched?.watched_id || null,
      comment: review?.comment || '',
      favorite: Boolean(review && Number(review.rating) === 5),
      date: watched?.watched_date || ''
    };
  });

  const personalMedia = state.media.map((item) => ({
    id: `${item.media_type}-${item.media_id}`,
    type: item.media_type,
    sourceId: Number(item.media_id),
    title: item.title,
    creator: item.creator,
    description: item.description || '',
    genre: item.genre || '',
    year: item.release_year,
    coverUrl: item.cover_url || '',
    status: item.status || 'planned',
    rating: item.rating === null ? null : Number(item.rating),
    ratingId: null,
    comment: '',
    favorite: Boolean(item.is_favorite),
    date: item.created_at || ''
  }));
  if (!includeCatalog) return [...movies, ...personalMedia];
  const ownedTitles = new Set(personalMedia.map((item) => `${item.type}:${item.title.trim().toLocaleLowerCase()}`));
  const catalogue = state.catalog
    .filter((item) => !ownedTitles.has(`${item.media_type}:${item.title.trim().toLocaleLowerCase()}`))
    .map((item) => ({
      id: `catalog-${item.catalog_id}`,
      type: item.media_type,
      sourceId: null,
      catalogId: item.catalog_id,
      isCatalog: true,
      title: item.title,
      creator: item.creator,
      description: item.description || '',
      genre: item.genre || '',
      year: item.release_year,
      coverUrl: item.cover_url || '',
      status: item.status || 'planned',
      rating: null,
      ratingId: null,
      comment: '',
      favorite: false,
      date: ''
    }));
  return [...movies, ...personalMedia, ...catalogue];
}

function renderAll() {
  updateAccountUI();
  renderDashboard();
  renderCollection();
  renderPassport();
  updateAddFormAccess();
}

function renderDashboard() {
  const items = getAllItems();
  const movieCount = items.filter((item) => item.type === 'movie').length;
  const showCount = items.filter((item) => ['tv', 'anime', 'animated'].includes(item.type)).length;
  const gameCount = items.filter((item) => item.type === 'game').length;
  const musicCount = items.filter((item) => item.type === 'music').length;
  const completed = items.filter((item) => item.status === 'completed').length;
  $('#count-movies').textContent = String(movieCount);
  $('#count-shows').textContent = String(showCount);
  $('#count-games').textContent = String(gameCount);
  $('#count-music').textContent = String(musicCount);
  $('#count-completed').textContent = String(completed);

  const picks = ['Clayface', 'Attack on Titan', 'Daredevil', 'Cyberpunk 2077', 'Family Guy', 'Blonde'];
  const recent = [...items].sort((a, b) => {
    const pickOrder = picks.indexOf(a.title) - picks.indexOf(b.title);
    if (pickOrder !== 0 && (picks.includes(a.title) || picks.includes(b.title))) {
      if (!picks.includes(a.title)) return 1;
      if (!picks.includes(b.title)) return -1;
      return pickOrder;
    }
    const dateA = Date.parse(a.date || '') || Number(a.year || 0);
    const dateB = Date.parse(b.date || '') || Number(b.year || 0);
    return dateB - dateA;
  }).slice(0, 6);
  const grid = $('#recent-grid');
  grid.replaceChildren();
  if (!recent.length) {
    $('#home-empty').hidden = false;
    grid.hidden = true;
  } else {
    $('#home-empty').hidden = true;
    grid.hidden = false;
    recent.forEach((item) => grid.append(createMediaCard(item)));
  }
  renderActivity();
}

function renderActivity() {
  const list = $('#activity-list');
  const recentReviews = [...state.activity]
    .filter((review) => review && review.username && review.title && Number(review.rating) >= 1 && Number(review.rating) <= 5)
    .sort((a, b) => String(b.review_date).localeCompare(String(a.review_date)))
    .slice(0, 3);
  list.replaceChildren();
  if (!recentReviews.length) {
    const empty = document.createElement('div');
    empty.className = 'activity-empty';
    empty.textContent = 'No reviews yet.';
    list.append(empty);
    return;
  }

  recentReviews.forEach((review) => {
    const card = document.createElement('article');
    card.className = 'activity-card';
    const top = document.createElement('div');
    top.className = 'activity-card-top';
    const avatar = document.createElement('span');
    avatar.className = 'activity-avatar';
    const initial = String(review.username).trim().charAt(0).toUpperCase() || '?';
    const avatarUrl = safeImageUrl(review.avatar_url || '');
    if (avatarUrl) {
      const image = document.createElement('img');
      image.src = avatarUrl;
      image.alt = `${review.username} profile picture`;
      image.addEventListener('error', () => { avatar.textContent = initial; });
      avatar.append(image);
    } else {
      avatar.textContent = initial;
    }
    const name = document.createElement('strong');
    name.className = 'activity-name';
    name.textContent = review.username;
    const score = document.createElement('span');
    score.className = 'activity-score';
    score.setAttribute('aria-label', `${review.rating} out of 5 stars`);
    score.textContent = `${review.rating}/5`;
    top.append(avatar, name, score);

    const title = document.createElement('button');
    title.className = 'activity-title';
    title.type = 'button';
    title.dataset.activityType = review.media_type;
    title.dataset.activityMovieId = review.movie_id ? String(review.movie_id) : '';
    title.dataset.activityTitle = review.title;
    title.textContent = review.title;
    const comment = document.createElement('p');
    comment.className = 'activity-comment';
    const reviewText = String(review.comment || '').trim();
    const hasReviewText = reviewText.length >= 8 && reviewText !== 'Rated on Mediafolder.';
    if (hasReviewText) {
      comment.textContent = reviewText.length > 120 ? `${reviewText.slice(0, 117)}…` : reviewText;
    }
    const date = document.createElement('time');
    date.className = 'activity-date';
    if (review.review_date) {
      const parsed = new Date(`${String(review.review_date).replace(' ', 'T')}Z`);
      if (!Number.isNaN(parsed.getTime())) {
        date.dateTime = parsed.toISOString();
        date.textContent = parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      }
    }
    card.append(top, title);
    if (hasReviewText) card.append(comment);
    card.append(date);
    list.append(card);
  });
}

function renderCollection() {
  const grid = $('#collection-grid');
  const items = getAllItems().filter((item) => {
    const typeMatch = state.typeFilter === 'all' || item.type === state.typeFilter;
    const statusMatch = state.statusFilter === 'all' || item.status === state.statusFilter;
    const query = state.search.toLowerCase();
    const textMatch = !query || [item.title, item.creator, item.genre, item.type].some((value) => String(value || '').toLowerCase().includes(query));
    return typeMatch && statusMatch && textMatch;
  });
  grid.replaceChildren();
  $('#collection-result-count').textContent = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;
  $('#collection-empty').hidden = items.length > 0;
  if (!items.length) return;
  items.forEach((item) => grid.append(createMediaCard(item)));
}

function renderPassport() {
  const items = getAllItems({ includeCatalog: false });
  const completed = items.filter((item) => item.status === 'completed').length;
  const ratings = items.map((item) => item.rating).filter((rating) => Number.isFinite(rating) && rating > 0);
  const average = ratings.length ? (ratings.reduce((sum, value) => sum + value, 0) / ratings.length).toFixed(1) : '—';
  $('#passport-total').textContent = String(items.length);
  $('#passport-completed').textContent = String(completed);
  $('#passport-average').textContent = average;

  const counts = [
    { label: 'Movies', type: 'movie' },
    { label: 'TV series', type: 'tv' },
    { label: 'Anime', type: 'anime' },
    { label: 'Animated', type: 'animated' },
    { label: 'Games', type: 'game' },
    { label: 'Music', type: 'music' }
  ].map((entry) => ({ ...entry, count: items.filter((item) => item.type === entry.type).length }));
  const maxCount = Math.max(1, ...counts.map((entry) => entry.count));
  const breakdown = $('#breakdown-list');
  breakdown.replaceChildren();
  counts.forEach((entry) => {
    const row = document.createElement('div');
    row.className = 'breakdown-row';
    const label = document.createElement('span');
    label.textContent = entry.label;
    const track = document.createElement('div');
    track.className = 'breakdown-track';
    const fill = document.createElement('div');
    fill.className = 'breakdown-fill';
    fill.style.width = `${(entry.count / maxCount) * 100}%`;
    track.append(fill);
    const count = document.createElement('span');
    count.className = 'breakdown-count';
    count.textContent = String(entry.count);
    row.append(label, track, count);
    breakdown.append(row);
  });

  const favorites = items.filter((item) => item.favorite || item.rating).sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 4);
  const favoriteList = $('#favorite-list');
  favoriteList.replaceChildren();
  if (!favorites.length) {
    const empty = document.createElement('p');
    empty.className = 'muted-copy';
    empty.textContent = state.user ? 'Add a rating or favorite to see it here.' : 'Sign in to see your personal ratings.';
    favoriteList.append(empty);
  } else {
    favorites.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'favorite-row';
      row.append(createSmallCover(item));
      const copy = document.createElement('div');
      copy.className = 'favorite-copy';
      const title = document.createElement('strong');
      title.textContent = item.title;
      const subtitle = document.createElement('span');
      subtitle.textContent = `${typeLabel(item.type)}${item.favorite ? ' · Favorite' : ''}`;
      copy.append(title, subtitle);
      const score = document.createElement('span');
      score.className = 'favorite-score';
      score.textContent = item.rating ? `${item.rating}/5` : '★';
      row.append(copy, score);
      favoriteList.append(row);
    });
  }
}

function createMediaCard(item) {
  const card = document.createElement('article');
  card.className = 'media-card';
  card.dataset.mediaType = item.type;
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.setAttribute('aria-label', `View details for ${item.title}`);
  card.dataset.itemId = item.id;

  const cover = document.createElement('div');
  cover.className = 'cover-wrap';
  const placeholder = document.createElement('div');
  placeholder.className = 'cover-placeholder';
  const label = document.createElement('span');
  label.className = 'placeholder-type';
  label.textContent = typeLabel(item.type).toUpperCase();
  const title = document.createElement('strong');
  title.textContent = item.title;
  placeholder.append(label, title);
  cover.append(placeholder);

  const imageUrl = safeImageUrl(item.coverUrl);
  if (imageUrl) {
    const img = document.createElement('img');
    img.src = imageUrl;
    img.alt = imageAlt(item);
    img.loading = 'lazy';
    img.addEventListener('load', () => placeholder.remove());
    img.addEventListener('error', () => img.remove());
    cover.append(img);
  }

  const badge = document.createElement('span');
  badge.className = 'cover-badge';
  badge.textContent = statusLabel(item.status).toUpperCase();
  cover.append(badge);

  const copy = document.createElement('div');
  copy.className = 'card-copy';
  const type = document.createElement('div');
  type.className = 'card-type';
  type.textContent = typeLabel(item.type);
  const name = document.createElement('div');
  name.className = 'card-title';
  name.textContent = item.title;
  const creator = document.createElement('div');
  creator.className = 'card-subtitle';
  creator.textContent = item.creator || item.genre || '';
  const meta = document.createElement('div');
  meta.className = 'card-meta';
  const year = document.createElement('span');
  year.textContent = item.year ? String(item.year) : statusLabel(item.status);
  const rating = document.createElement('span');
  rating.className = 'card-rating';
  rating.textContent = item.rating ? `★ ${item.rating}/5` : '';
  meta.append(year, rating);
  copy.append(type, name, creator, meta);
  card.append(cover, copy);
  return card;
}

function createSmallCover(item) {
  const cover = document.createElement('div');
  cover.className = 'favorite-cover';
  cover.dataset.mediaType = item.type;
  const imageUrl = safeImageUrl(item.coverUrl);
  if (imageUrl) {
    const img = document.createElement('img');
    img.src = imageUrl;
    img.alt = '';
    img.loading = 'lazy';
    img.addEventListener('error', () => { cover.textContent = typeInitial(item.type); });
    cover.append(img);
  } else {
    cover.textContent = typeInitial(item.type);
  }
  return cover;
}

function safeImageUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value, window.location.origin);
    const isSameOrigin = url.origin === window.location.origin;
    if (url.protocol === 'https:' || (isSameOrigin && url.protocol === window.location.protocol)) return url.href;
    return '';
  } catch {
    return '';
  }
}

function imageAlt(item) {
  const kinds = {
    movie: 'Official movie poster',
    tv: 'Official TV series poster',
    anime: 'Official anime artwork',
    animated: 'Official animated series artwork',
    game: 'Official game cover',
    music: 'Official album cover'
  };
  const kind = item.type === 'anime' ? 'Official anime and manga cover art' : kinds[item.type] || 'Official artwork';
  return `${kind}: ${item.title}`;
}

function typeLabel(type) {
  return ({ movie: 'Movie', tv: 'TV Series', anime: 'Anime', animated: 'Animation', game: 'Game', music: 'Music' })[type] || 'Media';
}
function typeInitial(type) { return ({ movie: 'M', tv: 'TV', anime: 'A', animated: 'AN', game: 'G', music: '♫' })[type] || '•'; }
function statusLabel(status) {
  return ({ planned: 'Want to explore', in_progress: 'In progress', completed: 'Completed' })[status] || 'Planned';
}

function showView(name) {
  if (!['home', 'collection', 'passport', 'add'].includes(name)) return;
  state.currentView = name;
  $$('.view').forEach((view) => view.classList.toggle('is-visible', view.id === `view-${name}`));
  $$('[data-view-link]').forEach((button) => button.classList.toggle('is-active', button.dataset.viewLink === name));
  const titles = {
    home: ['YOUR PROFILE', state.user ? state.user.username : 'My media'],
    collection: ['MOVIES · STORY GAMES · MUSIC', 'Explore Library'],
    passport: ['A SNAPSHOT OF YOUR TASTE', 'My Passport'],
    add: ['GROW YOUR LIBRARY', state.editingId ? 'Edit collection item' : 'Add to Collection']
  };
  $('#page-eyebrow').textContent = titles[name][0];
  $('#page-title').textContent = titles[name][1];
  const period = document.createElement('span');
  period.className = 'title-period';
  period.textContent = '.';
  $('#page-title').append(period);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openAuthDialog(mode = 'login') {
  state.authMode = mode;
  setAccentHeading('#auth-heading', mode === 'login' ? 'Entrar' : 'Crear cuenta');
  $('#username-field').hidden = mode !== 'register';
  $('#auth-identity-label').textContent = mode === 'login' ? 'Usuario o correo' : 'Correo electrónico';
  $('#auth-email').type = mode === 'login' ? 'text' : 'email';
  $('#auth-email').autocomplete = mode === 'login' ? 'username' : 'email';
  $('#auth-email').placeholder = mode === 'login' ? 'usuario o correo' : 'tu@correo.com';
  $('#auth-password').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  $('#auth-submit').textContent = mode === 'login' ? 'Entrar' : 'Crear cuenta';
  $('#auth-switch-text').textContent = mode === 'login' ? '¿Primera vez?' : '¿Ya tienes cuenta?';
  $('#auth-mode-button').textContent = mode === 'login' ? 'Crear cuenta' : 'Entrar';
  $('#auth-form').reset();
  showFormMessage($('#auth-message'), '');
  $('#auth-dialog').showModal();
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  const message = $('#auth-message');
  showFormMessage(message, '');
  const identifier = $('#auth-email').value.trim();
  const password = $('#auth-password').value;
  const username = $('#auth-username').value.trim();
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
  if (!identifier || (state.authMode === 'register' && !validEmail)) return showFormMessage(message, 'Escribe un correo válido.');
  if (state.authMode === 'register' && password.length < 8) return showFormMessage(message, 'La contraseña debe tener al menos 8 caracteres.');
  if (state.authMode === 'register' && username.length < 3) return showFormMessage(message, 'El usuario necesita al menos 3 caracteres.');

  const submit = $('#auth-submit');
  submit.disabled = true;
  submit.textContent = 'Un momento…';
  try {
    if (state.authMode === 'register') {
      await api('/auth/register', { method: 'POST', auth: false, body: { username, email: identifier, password } });
    }
    const result = await api('/auth/login', { method: 'POST', auth: false, body: { identifier, password } });
    if (!result?.token || !result?.user) throw new Error('The API did not return a valid session.');
    saveSession(result.token, result.user);
    $('#auth-dialog').close();
    showToast(`Welcome, ${result.user.username}.`);
    await refreshData({ quiet: true });
  } catch (error) {
    showFormMessage(message, error.message, false);
  } finally {
    submit.disabled = false;
    submit.textContent = state.authMode === 'login' ? 'Entrar' : 'Crear cuenta';
  }
}

function signOut() {
  clearSession();
  renderAll();
  showToast('You have signed out.');
  showView('home');
}

function updateAddFormAccess() {
  $('#movie-type-option').hidden = !state.user || state.user.role !== 'admin';
  $('#form-footnote').textContent = state.user
    ? 'Games and music are saved to your account. Movie catalog changes require an administrator.'
    : 'Sign in to save games and music to your account.';
  $('#save-media-button').disabled = !state.user;
}

function resetMediaForm() {
  state.editingId = null;
  $('#media-form').reset();
  $('#editing-id').value = '';
  setAccentHeading('#add-heading', 'Add to Collection');
  $('#form-eyebrow').textContent = 'GROW YOUR LIBRARY';
  $('#save-media-button').textContent = 'Save to collection';
  $('#cancel-edit-button').hidden = true;
  $('#media-type').disabled = false;
  showFormMessage($('#media-form-message'), '');
  updateTypeLabels();
}

function updateTypeLabels() {
  const type = $('#media-type').value;
  const creators = { movie: 'Director', tv: 'Creator / network', anime: 'Studio / creator', animated: 'Creator / studio', music: 'Artist', game: 'Developer / studio' };
  $('#creator-label').textContent = creators[type] || 'Creator';
  $('#title-label').textContent = type === 'music' ? 'Album / release title' : 'Title';
  $('#media-title').placeholder = type === 'movie' ? 'e.g. Interstellar' : type === 'music' ? 'e.g. Blonde' : type === 'anime' ? 'e.g. Jujutsu Kaisen' : type === 'tv' ? 'e.g. Hannibal' : type === 'animated' ? 'e.g. South Park' : 'e.g. Elden Ring';
  $('#media-creator').placeholder = type === 'movie' ? 'e.g. Christopher Nolan' : type === 'music' ? 'e.g. Frank Ocean' : type === 'tv' ? 'e.g. Bryan Fuller' : type === 'anime' ? 'e.g. MAPPA' : type === 'animated' ? 'e.g. Trey Parker' : 'e.g. FromSoftware';
}

function startEdit(item) {
  if (!state.user) return openAuthDialog();
  if (item.isCatalog) return showToast('Add this title to your collection before editing it.', true);
  if (item.type === 'movie') {
    if (state.user.role !== 'admin') return showToast('Only an administrator can edit movie catalog entries.', true);
  }
  state.editingId = item.id;
  $('#editing-id').value = item.id;
  $('#media-type').value = item.type;
  $('#media-type').disabled = true;
  $('#media-title').value = item.title || '';
  $('#media-creator').value = item.creator || '';
  $('#media-genre').value = item.genre || '';
  $('#media-year').value = item.year || '';
  $('#media-description').value = item.description || '';
  $('#media-cover').value = item.coverUrl || '';
  $('#media-status').value = item.status || 'planned';
  $('#media-rating').value = item.rating || '';
  $('#media-favorite').checked = Boolean(item.favorite);
  setAccentHeading('#add-heading', 'Edit collection item');
  $('#form-eyebrow').textContent = 'UPDATE YOUR LIBRARY';
  $('#save-media-button').textContent = 'Save changes';
  $('#cancel-edit-button').hidden = false;
  showFormMessage($('#media-form-message'), '');
  updateTypeLabels();
  showView('add');
}

async function handleMediaSubmit(event) {
  event.preventDefault();
  const message = $('#media-form-message');
  showFormMessage(message, '');
  if (!state.user) return openAuthDialog();

  const type = $('#media-type').value;
  const title = $('#media-title').value.trim();
  const creator = $('#media-creator').value.trim();
  const genre = $('#media-genre').value.trim();
  const yearValue = $('#media-year').value.trim();
  const description = $('#media-description').value.trim();
  const coverUrl = $('#media-cover').value.trim();
  const ratingValue = $('#media-rating').value;
  const status = $('#media-status').value;
  const favorite = $('#media-favorite').checked;

  if (title.length < 1 || creator.length < 1) return showFormMessage(message, 'Title and creator are required.');
  if (yearValue && (!Number.isInteger(Number(yearValue)) || Number(yearValue) < 1888 || Number(yearValue) > 2100)) return showFormMessage(message, 'Enter a valid release year between 1888 and 2100.');
  if (coverUrl && !safeImageUrl(coverUrl)) return showFormMessage(message, 'Cover URL must use http:// or https://.');

  const button = $('#save-media-button');
  button.disabled = true;
  button.textContent = 'Saving…';
  try {
    let result;
    if (type === 'movie') {
      if (state.user.role !== 'admin') throw new Error('Movie catalog changes require an administrator account.');
      const body = {
        title, description, genre, director: creator,
        release_year: Number(yearValue), poster_url: coverUrl
      };
      const editingId = state.editingId?.startsWith('movie-') ? state.editingId.split('-')[1] : null;
      result = await api(editingId ? `/movies/${editingId}` : '/movies', { method: editingId ? 'PUT' : 'POST', body });
    } else {
      const body = {
        media_type: type, title, creator, description, genre,
        release_year: yearValue ? Number(yearValue) : null,
        cover_url: coverUrl, status,
        rating: ratingValue ? Number(ratingValue) : null,
        is_favorite: favorite
      };
      const editingId = state.editingId?.startsWith(`${type}-`) ? state.editingId.split('-')[1] : null;
      result = await api(editingId ? `/media/${editingId}` : '/media', { method: editingId ? 'PUT' : 'POST', body });
    }
    state.activity = state.activity || [];
    state.activity.unshift(`${typeLabel(type)} ${state.editingId ? 'updated' : 'added'}: ${title}`);
    resetMediaForm();
    await refreshData({ quiet: true });
    showView('collection');
    showToast('Saved to your collection.');
  } catch (error) {
    showFormMessage(message, error.message);
  } finally {
    button.disabled = !state.user;
    button.textContent = state.editingId ? 'Save changes' : 'Save to collection';
  }
}

function openDetailsById(itemId) {
  const item = getAllItems().find((entry) => entry.id === itemId);
  if (!item) return;
  state.selectedItem = item;
  renderDetails(item);
  $('#detail-dialog').showModal();
}

function renderDetails(item) {
  $('#detail-eyebrow').textContent = `${typeLabel(item.type).toUpperCase()} · ${statusLabel(item.status).toUpperCase()}`;
  setAccentHeading('#detail-title', item.title);
  const content = $('#detail-content');
  content.replaceChildren();

  const layout = document.createElement('div');
  layout.className = 'detail-layout';
  const cover = document.createElement('div');
  cover.className = 'detail-cover';
  cover.dataset.mediaType = item.type;
  const coverUrl = safeImageUrl(item.coverUrl);
  if (coverUrl) {
    const img = document.createElement('img');
    img.src = coverUrl;
    img.alt = imageAlt(item);
    img.addEventListener('error', () => { cover.textContent = typeInitial(item.type); });
    cover.append(img);
  } else {
    const placeholder = document.createElement('div');
    placeholder.className = 'cover-placeholder';
    const label = document.createElement('span');
    label.className = 'placeholder-type';
    label.textContent = typeLabel(item.type).toUpperCase();
    const title = document.createElement('strong');
    title.textContent = item.title;
    placeholder.append(label, title);
    cover.append(placeholder);
  }
  const text = document.createElement('div');
  const kicker = document.createElement('div');
  kicker.className = 'detail-kicker';
  kicker.textContent = `${typeLabel(item.type)}${item.year ? ` · ${item.year}` : ''}`;
  const creator = document.createElement('p');
  creator.className = 'detail-description';
  creator.textContent = item.type === 'movie' ? `Directed by ${item.creator || 'Unknown'}` : `By ${item.creator || 'Unknown'}`;
  const description = document.createElement('p');
  description.className = 'detail-description';
  description.textContent = item.description || 'No description added yet.';
  const meta = document.createElement('div');
  meta.className = 'detail-meta';
  const genre = document.createElement('div');
  genre.textContent = `Genre: ${item.genre || 'Not specified'}`;
  const rating = document.createElement('div');
  rating.textContent = `Your rating: ${item.rating ? `${item.rating} / 5` : 'Not rated yet'}`;
  meta.append(genre, rating);
  text.append(kicker, creator, description, meta);
  layout.append(cover, text);
  content.append(layout);

  const actions = document.createElement('div');
  actions.className = 'detail-actions';
  if (item.isCatalog) {
    if (state.user) actions.append(makeActionButton('Add to my collection', 'add-catalog-item', item.id, 'button-primary'));
    else actions.append(makeActionButton('Sign in to add', 'open-auth', item.id, 'button-outline'));
  } else if (item.type === 'movie') {
    if (item.status !== 'completed') actions.append(makeActionButton('Mark as watched', 'mark-movie-watched', item.id, 'button-primary'));
    else {
      const done = document.createElement('span');
      done.className = 'muted-copy';
      done.textContent = '✓ Added to your watched history';
      actions.append(done);
      if (state.user && item.watchedId) {
        actions.append(makeActionButton('Move back to planned', 'mark-movie-planned', item.id, 'button-outline'));
      }
    }
    if (state.user?.role === 'admin') actions.append(makeActionButton('Edit movie', 'edit-item', item.id, 'button-outline'));
  } else if (state.user) {
    actions.append(makeActionButton('Edit item', 'edit-item', item.id, 'button-outline'));
    actions.append(makeActionButton('Delete', 'delete-item', item.id, 'button-quiet'));
  } else {
    actions.append(makeActionButton('Sign in to manage', 'open-auth', item.id, 'button-outline'));
  }
  content.append(actions);

  if (item.type !== 'movie' && state.user && !item.isCatalog) {
    const statusForm = document.createElement('form');
    statusForm.className = 'detail-rating-form';
    statusForm.dataset.formAction = 'media-status';
    const heading = document.createElement('h3');
    heading.textContent = 'Collection status';
    const row = document.createElement('div');
    row.className = 'form-row form-row-two';
    const label = document.createElement('label');
    label.className = 'field';
    const span = document.createElement('span');
    span.textContent = 'Status';
    const select = document.createElement('select');
    select.name = 'status';
    [['planned', 'Want to explore'], ['in_progress', 'Currently enjoying'], ['completed', 'Completed']].forEach(([value, labelText]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = labelText;
      option.selected = item.status === value;
      select.append(option);
    });
    label.append(span, select);
    row.append(label);
    const save = document.createElement('button');
    save.className = 'button button-outline';
    save.type = 'submit';
    save.textContent = 'Update status';
    row.append(save);
    statusForm.append(heading, row);
    content.append(statusForm);
  }

  if (state.user && !item.isCatalog) {
    const ratingForm = document.createElement('form');
    ratingForm.className = 'detail-rating-form';
    ratingForm.dataset.formAction = 'rate-item';
    const heading = document.createElement('h3');
    heading.textContent = 'Your personal rating';
    const fields = document.createElement('div');
    fields.className = 'form-row form-row-two';
    const ratingLabel = document.createElement('div');
    ratingLabel.className = 'field';
    const ratingCaption = document.createElement('span');
    ratingCaption.textContent = 'Your score · tap a star';
    const picker = document.createElement('div');
    picker.className = 'rating-picker';
    picker.setAttribute('role', 'group');
    picker.setAttribute('aria-label', 'Choose a rating from one to five stars');
    const selectedRating = document.createElement('input');
    selectedRating.type = 'hidden';
    selectedRating.name = 'rating';
    selectedRating.value = item.rating ? String(item.rating) : '';
    picker.append(selectedRating);
    for (let number = 1; number <= 5; number += 1) {
      const star = document.createElement('button');
      star.className = `rating-star${Number(item.rating) >= number ? ' is-selected' : ''}`;
      star.type = 'button';
      star.dataset.ratingValue = String(number);
      star.setAttribute('aria-label', `${number} out of 5 stars`);
      star.setAttribute('aria-pressed', String(Number(item.rating) === number));
      star.textContent = '★';
      picker.append(star);
    }
    ratingLabel.append(ratingCaption, picker);
    const commentLabel = document.createElement('label');
    commentLabel.className = 'field';
    const commentCaption = document.createElement('span');
    commentCaption.textContent = item.type === 'movie' ? 'Short review' : 'Personal note';
    const commentInput = document.createElement('input');
    commentInput.name = 'comment';
    commentInput.type = 'text';
    commentInput.maxLength = 280;
    commentInput.placeholder = item.type === 'movie' ? 'Add a quick review (optional)' : 'Add a note (optional)';
    commentInput.value = item.comment || '';
    commentLabel.append(commentCaption, commentInput);
    fields.append(ratingLabel, commentLabel);
    const save = document.createElement('button');
    save.className = 'button button-primary';
    save.type = 'submit';
    save.textContent = item.rating ? 'Update rating' : 'Save rating';
    ratingForm.append(heading, fields);
    if (item.type === 'movie') {
      const shareNote = document.createElement('p');
      shareNote.className = 'rating-sharing-note';
      shareNote.textContent = 'Movie reviews are visible in the Activity Center.';
      ratingForm.append(shareNote);
    } else {
      const shareLabel = document.createElement('label');
      shareLabel.className = 'activity-share-toggle';
      const shareInput = document.createElement('input');
      shareInput.type = 'checkbox';
      shareInput.name = 'share_activity';
      shareInput.checked = state.sharedMediaIds.includes(Number(item.sourceId));
      const shareCopy = document.createElement('span');
      shareCopy.textContent = 'Share this score and note with friends';
      shareLabel.append(shareInput, shareCopy);
      ratingForm.append(shareLabel);
    }
    ratingForm.append(save);
    content.append(ratingForm);
  } else {
    const signIn = document.createElement('p');
    signIn.className = 'muted-copy';
    signIn.textContent = item.isCatalog
      ? 'Sign in to add this title to your collection and track it.'
      : 'Sign in to save a rating or update your collection.';
    content.append(signIn);
  }
}

function makeActionButton(label, action, itemId, className) {
  const button = document.createElement('button');
  button.className = `button ${className}`;
  button.type = 'button';
  button.dataset.action = action;
  button.dataset.itemId = itemId;
  button.textContent = label;
  return button;
}

async function markMovieWatched(item) {
  if (!state.user) return openAuthDialog();
  try {
    await api('/watched', { method: 'POST', body: { movie_id: item.sourceId } });
    await refreshData({ quiet: true });
    const updated = getAllItems().find((entry) => entry.id === `movie-${item.sourceId}`);
    if (updated) {
      state.selectedItem = updated;
      renderDetails(updated);
      if (!$('#detail-dialog').open) $('#detail-dialog').showModal();
    }
    showToast('Movie marked as watched.');
  } catch (error) { showToast(error.message, true); }
}

async function markMoviePlanned(item) {
  if (!state.user || !item.watchedId) return;
  try {
    await api(`/watched/${item.watchedId}`, { method: 'DELETE' });
    $('#detail-dialog').close();
    await refreshData({ quiet: true });
    showToast('Movie moved back to your planned list.');
  } catch (error) { showToast(error.message, true); }
}

async function saveRating(item, form) {
  const rating = Number(new FormData(form).get('rating'));
  const comment = String(new FormData(form).get('comment') || '').trim();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return showToast('Choose a rating from 1 to 5.', true);
  try {
    if (item.type === 'movie') {
      const body = { movie_id: item.sourceId, rating, comment: comment || 'Rated on Mediafolder.' };
      if (item.ratingId) {
        delete body.movie_id;
        await api(`/reviews/${item.ratingId}`, { method: 'PUT', body });
      } else {
        await api('/reviews', { method: 'POST', body });
      }
    } else {
      const source = state.media.find((entry) => Number(entry.media_id) === item.sourceId);
      if (!source) throw new Error('This collection item could not be found.');
      await api(`/media/${item.sourceId}`, {
        method: 'PUT',
        body: {
          media_type: source.media_type,
          title: source.title,
          creator: source.creator,
          description: source.description || '',
          genre: source.genre || '',
          release_year: source.release_year,
          cover_url: source.cover_url || '',
          status: source.status,
          rating,
          is_favorite: source.is_favorite
        }
      });
      if (new FormData(form).get('share_activity') === 'on') {
        await api('/activity', { method: 'POST', body: { media_id: item.sourceId, rating, comment } });
      } else if (state.sharedMediaIds.includes(Number(item.sourceId))) {
        await api(`/activity/${item.sourceId}`, { method: 'DELETE' });
      }
    }
    $('#detail-dialog').close();
    await refreshData({ quiet: true });
    showToast('Your rating has been saved.');
  } catch (error) { showToast(error.message, true); }
}

async function updateMediaStatus(item, form) {
  const status = String(new FormData(form).get('status') || 'planned');
  const source = state.media.find((entry) => Number(entry.media_id) === item.sourceId);
  if (!source) return showToast('This collection item could not be found.', true);
  try {
    await api(`/media/${item.sourceId}`, {
      method: 'PUT',
      body: {
        media_type: source.media_type,
        title: source.title,
        creator: source.creator,
        description: source.description || '',
        genre: source.genre || '',
        release_year: source.release_year,
        cover_url: source.cover_url || '',
        status,
        rating: source.rating,
        is_favorite: source.is_favorite
      }
    });
    $('#detail-dialog').close();
    await refreshData({ quiet: true });
    showToast(`Status changed to ${statusLabel(status).toLowerCase()}.`);
  } catch (error) { showToast(error.message, true); }
}

async function deleteMediaItem(item) {
  if (!state.user || item.type === 'movie') return;
  const confirmed = window.confirm(`Remove “${item.title}” from your collection?`);
  if (!confirmed) return;
  try {
    await api(`/media/${item.sourceId}`, { method: 'DELETE' });
    $('#detail-dialog').close();
    await refreshData({ quiet: true });
    showToast('Item removed from your collection.');
  } catch (error) { showToast(error.message, true); }
}

async function addCatalogItem(item) {
  if (!state.user || !item.isCatalog) return openAuthDialog();
  try {
    await api('/media', {
      method: 'POST',
      body: {
        media_type: item.type,
        title: item.title,
        creator: item.creator || '',
        description: item.description || '',
        genre: item.genre || '',
        release_year: item.year || null,
        cover_url: item.coverUrl || '',
        status: 'planned',
        rating: null,
        is_favorite: false
      }
    });
    $('#detail-dialog').close();
    await refreshData({ quiet: true });
    showToast(`${item.title} added to your collection.`);
  } catch (error) { showToast(error.message, true); }
}

function paintWheel(items) {
  const canvas = $('#spin-wheel');
  const context = canvas.getContext('2d');
  const center = canvas.width / 2;
  const radius = center - 9;
  const colors = ['#a46f3a', '#405879', '#76505c', '#51715c', '#806b3e', '#694e85'];
  context.clearRect(0, 0, canvas.width, canvas.height);
  items.forEach((item, index) => {
    const slice = (Math.PI * 2) / items.length;
    const start = -Math.PI / 2 + slice * index;
    const end = start + slice;
    context.beginPath();
    context.moveTo(center, center);
    context.arc(center, center, radius, start, end);
    context.closePath();
    context.fillStyle = colors[index % colors.length];
    context.fill();
    context.strokeStyle = 'rgba(239,245,246,.78)';
    context.lineWidth = 3;
    context.stroke();

    context.save();
    context.translate(center, center);
    context.rotate(start + slice / 2);
    context.textAlign = 'right';
    context.textBaseline = 'middle';
    context.fillStyle = '#fff';
    const label = item.title.length > 18 ? `${item.title.slice(0, 17)}…` : item.title;
    context.font = `700 ${Math.max(9, Math.min(17, 220 / items.length + 8))}px Arial, sans-serif`;
    context.fillText(label, radius * .83, 0, radius * .58);
    context.restore();
  });
  context.beginPath();
  context.arc(center, center, 48, 0, Math.PI * 2);
  context.fillStyle = '#f1f4f5';
  context.fill();
  context.fillStyle = '#102018';
  context.font = '800 27px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('GO', center, center);
  canvas.setAttribute('aria-label', `Wheel with ${items.map((item) => item.title).join(', ')}`);
}

function getWheelItems() {
  const selectedCategory = $('#wheel-category').value;
  return getAllItems().filter((item) => selectedCategory === 'all' || item.type === selectedCategory);
}

function openWheel() {
  const items = getWheelItems();
  if (!items.length) {
    showToast('No titles in that category yet.');
    return;
  }
  state.wheelItems = items;
  paintWheel(items);
  const dialog = $('#surprise-dialog');
  if (!dialog.open) dialog.showModal();
  const content = $('#surprise-content');
  content.replaceChildren();
  content.hidden = true;
  $('#wheel-prompt').classList.remove('is-result');
  $('#wheel-prompt').textContent = 'Choose a category, then spin.';
  $('#surprise-again-button').textContent = 'Spin ↻';
}


function waitForWheelSpin(wheel) {
  const styles = window.getComputedStyle(wheel);
  const toMilliseconds = (value) => {
    const amount = Number.parseFloat(value) || 0;
    return value.trim().endsWith('ms') ? amount : amount * 1000;
  };
  const durations = styles.transitionDuration.split(',').map(toMilliseconds);
  const delays = styles.transitionDelay.split(',').map(toMilliseconds);
  const totalDuration = Math.max(...durations.map((duration, index) => (
    duration + (delays[index % delays.length] || 0)
  )));

  return new Promise((resolve) => {
    let finished = false;
    let fallback;
    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(fallback);
      wheel.removeEventListener('transitionend', onTransitionEnd);
      wheel.removeEventListener('transitioncancel', finish);
      resolve();
    };
    const onTransitionEnd = (event) => {
      if (event.target === wheel && event.propertyName === 'transform') finish();
    };

    wheel.addEventListener('transitionend', onTransitionEnd);
    wheel.addEventListener('transitioncancel', finish);
    fallback = window.setTimeout(finish, totalDuration + 300);
  });
}

async function surpriseMe() {
  if (state.isSpinning) return;
  const items = getWheelItems();
  if (!items.length) return showToast('No titles in that category yet.');
  state.wheelItems = items;
  paintWheel(items);
  const dialog = $('#surprise-dialog');
  if (!dialog.open) dialog.showModal();
  const content = $('#surprise-content');
  content.replaceChildren();
  $('#wheel-prompt').classList.remove('is-result');
  $('#wheel-prompt').textContent = 'Spinning…';
  const button = $('#surprise-again-button');
  button.disabled = true;
  button.textContent = 'Spinning…';
  state.isSpinning = true;

  const winnerIndex = Math.floor(Math.random() * items.length);
  const winner = items[winnerIndex];
  const centerDegrees = (360 * (winnerIndex + .5)) / items.length - 90;
  const current = ((state.wheelRotation % 360) + 360) % 360;
  const correction = ((-90 - centerDegrees - current) % 360 + 360) % 360;
  state.wheelRotation += 6 * 360 + correction;
  const wheel = $('#spin-wheel');
  const spinFinished = waitForWheelSpin(wheel);
  wheel.style.transform = `rotate(${state.wheelRotation}deg)`;
  await spinFinished;
  state.isSpinning = false;
  button.disabled = false;
  button.textContent = 'Spin again ↻';
  showSurprisePick(winner);
  $('#wheel-prompt').classList.add('is-result');
  $('#wheel-prompt').textContent = 'You got:';
}

function showSurprisePick(item) {
  const content = $('#surprise-content');
  content.replaceChildren();
  content.hidden = false;
  const cover = document.createElement('div');
  cover.className = 'surprise-cover';
  cover.dataset.mediaType = item.type;
  const url = safeImageUrl(item.coverUrl);
  if (url) {
    const img = document.createElement('img');
    img.src = url;
    img.alt = imageAlt(item);
    cover.append(img);
  } else {
    const placeholder = document.createElement('div');
    placeholder.className = 'cover-placeholder';
    const label = document.createElement('span');
    label.className = 'placeholder-type';
    label.textContent = typeLabel(item.type).toUpperCase();
    const title = document.createElement('strong');
    title.textContent = item.title;
    placeholder.append(label, title);
    cover.append(placeholder);
  }
  const copy = document.createElement('div');
  copy.className = 'surprise-copy';
  const kicker = document.createElement('div');
  kicker.className = 'detail-kicker';
  kicker.textContent = `${typeLabel(item.type)} · ${statusLabel(item.status)}`;
  const title = document.createElement('strong');
  title.textContent = item.title;
  const creator = document.createElement('p');
  creator.textContent = item.creator || item.genre || 'A pick from your personal collection.';
  const details = document.createElement('button');
  details.className = 'text-link';
  details.type = 'button';
  details.textContent = 'Details →';
  details.addEventListener('click', () => {
    $('#surprise-dialog').close();
    openDetailsById(item.id);
  });
  copy.append(kicker, title, creator, details);
  content.append(cover, copy);
  if (!$('#surprise-dialog').open) $('#surprise-dialog').showModal();
}

function openAccountAction() {
  if (state.user) {
    const shouldSignOut = window.confirm(`Sign out of Mediafolder, ${state.user.username}?`);
    if (shouldSignOut) signOut();
  } else {
    openAuthDialog('login');
  }
}

function closeDialog(id) {
  const dialog = document.getElementById(id);
  if (dialog?.open) dialog.close();
}

function setupEvents() {
  document.addEventListener('click', (event) => {
    const viewButton = event.target.closest('[data-view-link]');
    if (viewButton) {
      const targetView = viewButton.dataset.viewLink;
      if (targetView === 'add') {
        if (!state.user) return openAuthDialog();
        resetMediaForm();
      }
      showView(targetView);
      return;
    }

    const activityTitle = event.target.closest('[data-activity-title]');
    if (activityTitle) {
      if (activityTitle.dataset.activityType === 'movie') {
        openDetailsById(`movie-${activityTitle.dataset.activityMovieId}`);
      } else {
        const item = getAllItems().find((entry) => entry.type === activityTitle.dataset.activityType
          && entry.title === activityTitle.dataset.activityTitle);
        if (item) openDetailsById(item.id);
      }
      return;
    }

    const closeButton = event.target.closest('[data-close-dialog]');
    if (closeButton) return closeDialog(closeButton.dataset.closeDialog);

    const actionButton = event.target.closest('[data-action]');
    if (actionButton) {
      const item = getAllItems().find((entry) => entry.id === actionButton.dataset.itemId);
      switch (actionButton.dataset.action) {
        case 'mark-movie-watched': if (item) markMovieWatched(item); break;
        case 'mark-movie-planned': if (item) markMoviePlanned(item); break;
        case 'edit-item': if (item) { closeDialog('detail-dialog'); startEdit(item); } break;
        case 'delete-item': if (item) deleteMediaItem(item); break;
        case 'add-catalog-item': if (item) addCatalogItem(item); break;
        case 'open-auth': openAuthDialog(); break;
      }
      return;
    }

    const card = event.target.closest('.media-card[data-item-id]');
    if (card) openDetailsById(card.dataset.itemId);
  });

  document.addEventListener('keydown', (event) => {
    const card = event.target.closest?.('.media-card[data-item-id]');
    if (card && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      openDetailsById(card.dataset.itemId);
    }
  });

  $('#top-account-button').addEventListener('click', openAccountAction);
  $('#mobile-account-button').addEventListener('click', openAccountAction);
  $('#account-button').addEventListener('click', openAccountAction);
  $('#auth-form').addEventListener('submit', handleAuthSubmit);
  $('#auth-mode-button').addEventListener('click', () => openAuthDialog(state.authMode === 'login' ? 'register' : 'login'));
  $('#media-form').addEventListener('submit', handleMediaSubmit);
  $('#media-type').addEventListener('change', updateTypeLabels);
  $('#cancel-edit-button').addEventListener('click', () => { resetMediaForm(); showView('collection'); });
  $('#collection-search').addEventListener('input', (event) => { state.search = event.target.value.trim(); renderCollection(); });
  $('#status-filter').addEventListener('change', (event) => { state.statusFilter = event.target.value; renderCollection(); });
  $$('[data-type-filter]').forEach((button) => button.addEventListener('click', () => {
    state.typeFilter = button.dataset.typeFilter;
    $$('[data-type-filter]').forEach((chip) => chip.classList.toggle('is-selected', chip === button));
    renderCollection();
  }));
  $('#surprise-button').addEventListener('click', openWheel);
  $('#hero-surprise-button').addEventListener('click', openWheel);
  $('#surprise-again-button').addEventListener('click', surpriseMe);
  $('#wheel-category').addEventListener('change', openWheel);

  $('#detail-content').addEventListener('click', (event) => {
    const star = event.target.closest('[data-rating-value]');
    if (!star) return;
    const picker = star.closest('.rating-picker');
    const value = Number(star.dataset.ratingValue);
    const input = picker?.querySelector('[name="rating"]');
    if (!input) return;
    input.value = String(value);
    picker.querySelectorAll('[data-rating-value]').forEach((option) => {
      const selected = Number(option.dataset.ratingValue);
      option.classList.toggle('is-selected', selected <= value);
      option.setAttribute('aria-pressed', String(selected === value));
    });
  });

  $('#detail-content').addEventListener('submit', (event) => {
    const action = event.target.dataset.formAction;
    if (!action || !state.selectedItem) return;
    event.preventDefault();
    if (action === 'rate-item') saveRating(state.selectedItem, event.target);
    if (action === 'media-status') updateMediaStatus(state.selectedItem, event.target);
  });

  // Close dialogs when the user clicks the backdrop area.
  ['auth-dialog', 'detail-dialog', 'surprise-dialog'].forEach((id) => {
    const dialog = document.getElementById(id);
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  });
}

async function init() {
  setupEvents();
  if (state.user?.username === 'admin') {
    state.user.username = 'Nick';
    state.user.display_name = 'Nick';
    sessionStorage.setItem('mediafolder_user', JSON.stringify(state.user));
  }
  if (state.user?.username === 'Nick' && (!state.user.avatar_url || state.user.avatar_url === '/avatars/nick.svg')) {
    state.user.avatar_url = '/avatars/nick.png';
    sessionStorage.setItem('mediafolder_user', JSON.stringify(state.user));
  }
  updateAccountUI();
  resetMediaForm();
  showView('home');
  await refreshData();
}

init();
