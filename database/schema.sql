PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    user_id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE CHECK(length(trim(username)) BETWEEN 3 AND 40),
    display_name TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    avatar_url TEXT,
    role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user', 'admin')),
    registration_date TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS movies (
    movie_id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
    description TEXT,
    genre TEXT NOT NULL CHECK(length(trim(genre)) BETWEEN 1 AND 100),
    director TEXT NOT NULL CHECK(length(trim(director)) BETWEEN 1 AND 120),
    release_year INTEGER NOT NULL CHECK(release_year BETWEEN 1888 AND 2100),
    poster_url TEXT
);

CREATE TABLE IF NOT EXISTS reviews (
    review_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    movie_id INTEGER NOT NULL REFERENCES movies(movie_id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL CHECK(length(trim(comment)) BETWEEN 1 AND 2000),
    review_date TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, movie_id)
);

CREATE TABLE IF NOT EXISTS watched_movies (
    watched_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    movie_id INTEGER NOT NULL REFERENCES movies(movie_id) ON DELETE CASCADE,
    watched_date TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, movie_id)
);

CREATE TABLE IF NOT EXISTS lists (
    list_id INTEGER PRIMARY KEY AUTOINCREMENT,
    list_name TEXT NOT NULL CHECK(length(trim(list_name)) BETWEEN 1 AND 100),
    creation_date TEXT NOT NULL DEFAULT (datetime('now')),
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS list_movies (
    list_id INTEGER NOT NULL REFERENCES lists(list_id) ON DELETE CASCADE,
    movie_id INTEGER NOT NULL REFERENCES movies(movie_id) ON DELETE CASCADE,
    PRIMARY KEY (list_id, movie_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_movie_id ON reviews(movie_id);
CREATE INDEX IF NOT EXISTS idx_watched_user_id ON watched_movies(user_id);
CREATE INDEX IF NOT EXISTS idx_lists_user_id ON lists(user_id);


-- Personal collection items for games, music, and rated show/animation titles.
-- Movies continue using the original movies/reviews/watched_movies tables.
CREATE TABLE IF NOT EXISTS media_items (
    media_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    media_type TEXT NOT NULL CHECK(media_type IN ('game', 'music', 'tv', 'anime', 'animated')),
    title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
    creator TEXT NOT NULL CHECK(length(trim(creator)) BETWEEN 1 AND 120),
    description TEXT,
    genre TEXT,
    release_year INTEGER CHECK(release_year IS NULL OR release_year BETWEEN 1888 AND 2100),
    cover_url TEXT,
    status TEXT NOT NULL DEFAULT 'planned' CHECK(status IN ('planned', 'in_progress', 'completed')),
    rating INTEGER CHECK(rating IS NULL OR rating BETWEEN 1 AND 5),
    is_favorite INTEGER NOT NULL DEFAULT 0 CHECK(is_favorite IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_media_items_user_id ON media_items(user_id);
CREATE INDEX IF NOT EXISTS idx_media_items_user_type ON media_items(user_id, media_type);

CREATE TABLE IF NOT EXISTS shared_reviews (
    shared_review_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    media_id INTEGER NOT NULL REFERENCES media_items(media_id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL CHECK(length(trim(comment)) BETWEEN 1 AND 2000),
    review_date TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, media_id)
);
CREATE INDEX IF NOT EXISTS idx_shared_reviews_date ON shared_reviews(review_date);
