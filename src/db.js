const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const configuredPath = process.env.DB_PATH || './data/movietracker.sqlite';
const dbPath = path.resolve(configuredPath);
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');
db.exec(fs.readFileSync(schemaPath, 'utf8'));

const userColumns = db.pragma('table_info(users)');
if (!userColumns.some((column) => column.name === 'avatar_url')) {
  db.exec('ALTER TABLE users ADD COLUMN avatar_url TEXT');
}
if (!userColumns.some((column) => column.name === 'display_name')) {
  db.exec("ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT ''");
}
db.exec("UPDATE users SET display_name=username WHERE display_name=''");


// Expand older class-project databases so shows and animation can be tracked
// with the same private status/rating controls as games and music.
const mediaTableSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='media_items'").get()?.sql || '';
if (!mediaTableSql.includes("'anime'") || !mediaTableSql.includes("'animated'")) {
  db.transaction(() => {
    db.exec(`
      CREATE TABLE media_items_migrated (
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
      INSERT INTO media_items_migrated
        (media_id,user_id,media_type,title,creator,description,genre,release_year,cover_url,status,rating,is_favorite,created_at,updated_at)
      SELECT media_id,user_id,media_type,title,creator,description,genre,release_year,cover_url,status,rating,is_favorite,created_at,updated_at
      FROM media_items;
      DROP TABLE media_items;
      ALTER TABLE media_items_migrated RENAME TO media_items;
      CREATE INDEX IF NOT EXISTS idx_media_items_user_id ON media_items(user_id);
      CREATE INDEX IF NOT EXISTS idx_media_items_user_type ON media_items(user_id, media_type);
    `);
  })();
}

module.exports = db;
