require('dotenv').config();
const bcrypt = require('bcryptjs');

const adminEmail = (process.env.DEMO_ADMIN_EMAIL || 'admin@mediafolder.local').trim().toLowerCase();
const adminPassword = process.env.DEMO_ADMIN_PASSWORD;
const demoMemberPassword = process.env.DEMO_MEMBER_PASSWORD;

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('Set JWT_SECRET in the local .env file before loading demo data.');
  process.exit(1);
}
if (!adminPassword || adminPassword === 'SET_A_LOCAL_ADMIN_PASSWORD') {
  console.error('Set DEMO_ADMIN_PASSWORD in the local .env file before loading demo data.');
  process.exit(1);
}
const seedDemoMembers = Boolean(demoMemberPassword && demoMemberPassword !== 'SET_A_LOCAL_MEMBER_PASSWORD');

// Load the database only after the required local secrets have been checked.
const db = require('./db');
const adminUsername = 'Nick';

const insertUser = db.prepare(`INSERT INTO users (username,display_name,email,password_hash,avatar_url,role)
  VALUES (@username,@display_name,@email,@password_hash,@avatar_url,@role)
  ON CONFLICT(email) DO UPDATE SET username=excluded.username,
    display_name=excluded.display_name,password_hash=excluded.password_hash,avatar_url=excluded.avatar_url,role=excluded.role`);
insertUser.run({ username: adminUsername, display_name: 'Nick', email: adminEmail, password_hash: bcrypt.hashSync(adminPassword, 10), avatar_url: '/avatars/nick.png', role: 'admin' });

const demoUsers = [
  { username: 'vickytowa', display_name: 'vickytowa', email: 'vickytowa@mediafolder.local', avatar_url: '/avatars/vickytowa.png' },
  { username: 'yael', display_name: 'yael', email: 'yael@mediafolder.local', avatar_url: '' },
  { username: 'cj1', display_name: 'CJ', email: 'cj@mediafolder.local', avatar_url: '/avatars/cj.png' }
];
if (seedDemoMembers) {
  for (const demoUser of demoUsers) {
    insertUser.run({ ...demoUser, password_hash: bcrypt.hashSync(demoMemberPassword, 10), role: 'user' });
  }
} else {
  console.log('Demo member accounts skipped because DEMO_MEMBER_PASSWORD is not configured.');
}

const movies = [
  { title: 'The Shawshank Redemption', description: 'Un drama sobre la esperanza y la amistad.', genre: 'Drama', director: 'Frank Darabont', release_year: 1994, poster_url: 'https://upload.wikimedia.org/wikipedia/en/8/81/ShawshankRedemptionMoviePoster.jpg' },
  { title: 'The Matrix', description: 'Un programador descubre una realidad oculta.', genre: 'Science Fiction', director: 'The Wachowskis', release_year: 1999, poster_url: 'https://upload.wikimedia.org/wikipedia/en/d/db/The_Matrix.png' },
  { title: 'Interstellar', description: 'Una misión espacial para buscar un futuro para la humanidad.', genre: 'Science Fiction', director: 'Christopher Nolan', release_year: 2014, poster_url: 'https://upload.wikimedia.org/wikipedia/en/b/bc/Interstellar_film_poster.jpg' },
  { title: 'No Country for Old Men', description: 'Un cazador encuentra dinero en el desierto y queda perseguido por un asesino implacable.', genre: 'Crime / Thriller', director: 'Joel and Ethan Coen', release_year: 2007, poster_url: 'https://upload.wikimedia.org/wikipedia/en/8/8b/No_Country_for_Old_Men_poster.jpg' },
  { title: 'Cinema Paradiso', description: 'Un niño desarrolla una conexión especial con el cine.', genre: 'Drama', director: 'Giuseppe Tornatore', release_year: 1988, poster_url: 'https://upload.wikimedia.org/wikipedia/en/8/86/CinemaParadiso.jpg' },
  { title: 'Spirited Away', description: 'Una joven descubre un mundo de espíritus.', genre: 'Animation', director: 'Hayao Miyazaki', release_year: 2001, poster_url: 'https://upload.wikimedia.org/wikipedia/en/d/db/Spirited_Away_Japanese_poster.png' },
  { title: 'Clayface', description: 'La película de terror de DC dirigida por James Watkins.', genre: 'Horror', director: 'James Watkins', release_year: 2026, poster_url: 'https://upload.wikimedia.org/wikipedia/en/4/4f/Clayface_%28film%29_poster.jpg' },
  { title: 'Primetime', description: 'Inspired by true events, this thriller follows a television host investigating predators on camera.', genre: 'Thriller', director: 'Lance Oppenheim', release_year: 2026, poster_url: 'https://upload.wikimedia.org/wikipedia/en/f/f2/Primetime_poster.jpeg' },
  { title: 'The Odyssey', description: 'Christopher Nolan’s epic adaptation of Homer’s mythic journey home and an early 2027 awards-season favorite.', genre: 'Adventure / Fantasy / Awards watch', director: 'Christopher Nolan', release_year: 2026, poster_url: 'https://upload.wikimedia.org/wikipedia/en/9/90/The_Odyssey_%282026_film%29_poster.jpg' },
  { title: 'Project Hail Mary', description: 'A science teacher wakes alone on a spacecraft with a mission to save Earth. 2027 awards-season watchlist pick.', genre: 'Science Fiction / Awards watch', director: 'Phil Lord and Christopher Miller', release_year: 2026, poster_url: 'https://upload.wikimedia.org/wikipedia/en/3/3b/Project_Hail_Mary_poster.jpg' },
  { title: 'Wild Horse Nine', description: 'Martin McDonagh’s dark comedy and 2027 awards-season contender.', genre: 'Comedy / Drama / Awards watch', director: 'Martin McDonagh', release_year: 2026, poster_url: 'https://upload.wikimedia.org/wikipedia/en/4/44/Wild_Horse_Nine_poster.jpeg' },
  { title: 'The Debut', description: 'A 2026 drama drawing early 2027 awards attention.', genre: 'Drama / Awards watch', director: 'Jesse Eisenberg', release_year: 2026, poster_url: 'https://upload.wikimedia.org/wikipedia/en/7/73/The_Debut_poster.jpeg' },
  { title: 'The Invite', description: 'Olivia Wilde’s relationship comedy-drama, on the early awards-season watchlist.', genre: 'Comedy / Drama / Awards watch', director: 'Olivia Wilde', release_year: 2026, poster_url: 'https://upload.wikimedia.org/wikipedia/en/f/f9/The_Invite_poster.jpg' },
  { title: 'La Bola Negra', description: 'A Spanish drama with early international awards-season buzz.', genre: 'Drama / Awards watch', director: 'Javier Calvo and Javier Ambrossi', release_year: 2026, poster_url: 'https://upload.wikimedia.org/wikipedia/en/1/15/La_Bola_Negra_Teaser.jpg' },
  { title: 'Dune: Part Three', description: 'The next chapter in Denis Villeneuve’s science-fiction saga; an upcoming 2026 awards-season watch.', genre: 'Science Fiction / Awards watch', director: 'Denis Villeneuve', release_year: 2026, poster_url: 'https://upload.wikimedia.org/wikipedia/en/7/7b/Dune_Part_Three_poster.jpg' },
  { title: 'Obsession', description: 'A wish for true love takes a sinister turn.', genre: 'Horror / Thriller', director: 'Curry Barker', release_year: 2026, poster_url: '/images/obsession-2026.jpg' },
  { title: 'Resident Evil', description: 'A medical courier fights to survive one terrifying night.', genre: 'Horror / Action', director: 'Zach Cregger', release_year: 2026, poster_url: '/images/resident-evil-2026.jpg' },
  { title: 'Nirvanna the Band the Show the Movie', description: 'A comedy adventure featured in Letterboxd’s November 2026 top films report.', genre: 'Comedy', director: 'Matt Johnson', release_year: 2025, poster_url: 'https://upload.wikimedia.org/wikipedia/en/7/74/Nirvanna_the_Band_the_Show_the_Movie_poster.jpg' },
  { title: 'Sinners', description: 'A supernatural period thriller about twin brothers returning to their hometown.', genre: 'Horror / Thriller', director: 'Ryan Coogler', release_year: 2025, poster_url: 'https://upload.wikimedia.org/wikipedia/en/5/5f/Sinners_%282025_film%29_poster.jpg' },
  { title: 'Dune: Part Two', description: 'Paul Atreides joins the Fremen on a path toward a destiny larger than himself.', genre: 'Science Fiction / Adventure', director: 'Denis Villeneuve', release_year: 2024, poster_url: 'https://upload.wikimedia.org/wikipedia/en/5/52/Dune_Part_Two_poster.jpeg' },
  { title: 'Spider-Man: Across the Spider-Verse', description: 'Miles Morales reunites with Gwen Stacy across a multiverse of Spider heroes.', genre: 'Animation / Action', director: 'Joaquim Dos Santos, Kemp Powers, Justin K. Thompson', release_year: 2023, poster_url: 'https://upload.wikimedia.org/wikipedia/en/b/b4/Spider-Man-_Across_the_Spider-Verse_poster.jpg' }
];
const findMovie = db.prepare('SELECT movie_id FROM movies WHERE title=? AND release_year=?');
const updateMovie = db.prepare('UPDATE movies SET poster_url=@poster_url WHERE movie_id=@movie_id');
const addMovie = db.prepare(`INSERT INTO movies (title,description,genre,director,release_year,poster_url)
  VALUES (@title,@description,@genre,@director,@release_year,@poster_url)`);
for (const movie of movies) {
  const existing = findMovie.get(movie.title, movie.release_year);
  if (existing) updateMovie.run({ poster_url: movie.poster_url, movie_id: existing.movie_id });
  else addMovie.run(movie);
}

const admin = db.prepare('SELECT user_id FROM users WHERE email=?').get(adminEmail);

// A few personal game/music examples make the demo dashboard useful on first launch.
if (admin) {
  const demoItems = [
    { media_type: 'game', title: 'Cyberpunk 2077', creator: 'CD Projekt Red', description: 'An open-world role-playing game set in Night City.', genre: 'RPG', release_year: 2020, cover_url: 'https://upload.wikimedia.org/wikipedia/en/9/9f/Cyberpunk_2077_box_art.jpg', status: 'completed', rating: 5, is_favorite: 1 },
    { media_type: 'game', title: 'Dying Light 2', creator: 'Techland', description: 'A survival action game in a city overrun by infected.', genre: 'Action / Survival', release_year: 2022, cover_url: 'https://upload.wikimedia.org/wikipedia/en/6/6d/Dying_Light_2_cover_art.jpg', status: 'in_progress', rating: 4, is_favorite: 0 },
    { media_type: 'music', title: 'Blonde', creator: 'Frank Ocean', description: 'A personal favorite album.', genre: 'Alternative R&B', release_year: 2016, cover_url: 'https://upload.wikimedia.org/wikipedia/en/a/a0/Blonde_-_Frank_Ocean.jpeg', status: 'completed', rating: 5, is_favorite: 1 },
    { media_type: 'music', title: 'LUX', creator: 'Rosalía', description: 'El álbum de 2025 de Rosalía.', genre: 'Pop / Art Pop', release_year: 2025, cover_url: 'https://upload.wikimedia.org/wikipedia/en/a/a1/Rosal%C3%ADa_%E2%80%93_Lux_%28album_cover%29.png', status: 'planned', rating: null, is_favorite: 0 },
    { media_type: 'music', title: 'Tropicoqueta', creator: 'KAROL G', description: 'El álbum de 2025 de KAROL G.', genre: 'Latin Pop', release_year: 2025, cover_url: 'https://upload.wikimedia.org/wikipedia/en/d/d1/Tropicoqueta.jpg', status: 'planned', rating: null, is_favorite: 0 },
    { media_type: 'music', title: 'Lateralus', creator: 'Tool', description: 'Progressive metal with long, layered tracks.', genre: 'Progressive metal', release_year: 2001, cover_url: 'https://upload.wikimedia.org/wikipedia/en/6/63/Tool_-_Lateralus.jpg', status: 'planned', rating: null, is_favorite: 0 },
    { media_type: 'music', title: 'Toxicity', creator: 'System of a Down', description: 'Fast, unpredictable alternative metal.', genre: 'Alternative metal', release_year: 2001, cover_url: 'https://upload.wikimedia.org/wikipedia/en/6/64/SystemofaDownToxicityalbumcover.jpg', status: 'planned', rating: null, is_favorite: 0 },
    { media_type: 'music', title: 'Hybrid Theory', creator: 'Linkin Park', description: 'The band’s debut album, blending rock and hip hop.', genre: 'Nu metal', release_year: 2000, cover_url: 'https://upload.wikimedia.org/wikipedia/en/2/2a/Linkin_Park_Hybrid_Theory_Album_Cover.jpg', status: 'planned', rating: null, is_favorite: 0 },
    { media_type: 'music', title: 'Meteora', creator: 'Linkin Park', description: 'A sharp, high-energy follow-up to Hybrid Theory.', genre: 'Nu metal', release_year: 2003, cover_url: 'https://upload.wikimedia.org/wikipedia/en/0/0c/Linkin_Park_Meteora_Album_Cover.jpg', status: 'planned', rating: null, is_favorite: 0 }
  ];
  const findMedia = db.prepare('SELECT media_id FROM media_items WHERE user_id = ? AND media_type = ? AND title = ?');
  const updateMedia = db.prepare('UPDATE media_items SET cover_url=@cover_url, description=@description WHERE media_id=@media_id');
  const addMedia = db.prepare(`INSERT INTO media_items
    (user_id, media_type, title, creator, description, genre, release_year, cover_url, status, rating, is_favorite)
    VALUES (@user_id, @media_type, @title, @creator, @description, @genre, @release_year, @cover_url, @status, @rating, @is_favorite)`);
  for (const item of demoItems) {
    const existing = findMedia.get(admin.user_id, item.media_type, item.title);
    if (existing) {
      updateMedia.run({ cover_url: item.cover_url, description: item.description, media_id: existing.media_id });
    } else {
      addMedia.run({ ...item, user_id: admin.user_id });
    }
  }
}

const memberFavorites = [
  {
    username: 'vickytowa',
    items: [{ media_type: 'anime', title: 'Tokyo Ghoul', creator: 'Studio Pierrot', description: 'A college student is caught between human life and the hidden world of ghouls.', genre: 'Dark fantasy / Horror', release_year: 2014, cover_url: 'https://upload.wikimedia.org/wikipedia/en/e/e5/Tokyo_Ghoul_volume_1_cover.jpg', comment: 'Good first season.' }]
  },
  {
    username: 'cj1',
    items: [
      { media_type: 'animated', title: 'Family Guy', creator: 'Seth MacFarlane', description: 'The Griffin family gets into irreverent suburban adventures in Quahog.', genre: 'Adult animation / Comedy', release_year: 1999, cover_url: 'https://upload.wikimedia.org/wikipedia/en/8/82/Family_Guy_Seasons_1_%26_2.png', comment: 'Still funny.' },
      { media_type: 'animated', title: 'American Dad!', creator: 'Seth MacFarlane, Mike Barker and Matt Weitzman', description: 'An eccentric CIA agent and his family share a house with an alien and a goldfish.', genre: 'Adult animation / Comedy', release_year: 2005, cover_url: 'https://upload.wikimedia.org/wikipedia/en/4/4a/American_Dad_volume_1.jpg', comment: 'Easy watch.' },
      { media_type: 'anime', title: 'JoJo’s Bizarre Adventure', creator: 'David Production', description: 'Generations of the Joestar family face supernatural rivals with style and wit.', genre: 'Adventure / Supernatural', release_year: 2012, cover_url: 'https://upload.wikimedia.org/wikipedia/en/f/f7/JoJo_no_Kimyou_na_Bouken_cover_-_vol1.jpg', comment: 'Fun fights.' }
    ]
  }
];
const findMember = db.prepare('SELECT user_id FROM users WHERE username=?');
const findMemberMedia = db.prepare('SELECT media_id FROM media_items WHERE user_id=? AND media_type=? AND title=?');
const insertMemberMedia = db.prepare(`INSERT INTO media_items
  (user_id,media_type,title,creator,description,genre,release_year,cover_url,status,rating,is_favorite)
  VALUES (@user_id,@media_type,@title,@creator,@description,@genre,@release_year,@cover_url,'completed',5,1)`);
const updateMemberMedia = db.prepare(`UPDATE media_items SET creator=@creator,description=@description,genre=@genre,
  release_year=@release_year,cover_url=@cover_url,status='completed',rating=5,is_favorite=1,updated_at=datetime('now')
  WHERE media_id=@media_id`);
const shareReview = db.prepare(`INSERT INTO shared_reviews (user_id,media_id,rating,comment)
  VALUES (@user_id,@media_id,5,@comment)
  ON CONFLICT(user_id,media_id) DO UPDATE SET rating=5,comment=excluded.comment`);
for (const member of memberFavorites) {
  const memberUser = findMember.get(member.username);
  if (!memberUser) continue;
  for (const favorite of member.items) {
    const params = { ...favorite, user_id: memberUser.user_id };
    const existing = findMemberMedia.get(memberUser.user_id, favorite.media_type, favorite.title);
    const mediaId = existing
      ? (updateMemberMedia.run({ ...params, media_id: existing.media_id }), existing.media_id)
      : Number(insertMemberMedia.run(params).lastInsertRowid);
    shareReview.run({ user_id: memberUser.user_id, media_id: mediaId, comment: favorite.comment });
  }
}

const firstMovie = db.prepare('SELECT movie_id FROM movies ORDER BY movie_id LIMIT 1').get();
const addReview = db.prepare(`INSERT INTO reviews (user_id,movie_id,rating,comment) VALUES (?,?,?,?)
  ON CONFLICT(user_id,movie_id) DO UPDATE SET rating=excluded.rating, comment=excluded.comment`);
if (firstMovie && admin) addReview.run(admin.user_id, firstMovie.movie_id, 5, 'Really good.');
db.prepare(`UPDATE reviews SET comment='Looks great.'
  WHERE user_id=(SELECT user_id FROM users WHERE username='Nick')
    AND movie_id=(SELECT movie_id FROM movies WHERE title='Spider-Man: Across the Spider-Verse')`).run();
console.log(`Seed completed. Movies: ${db.prepare('SELECT COUNT(*) AS n FROM movies').get().n}; personal game/music examples added for the demo account.`);
console.log(`Development admin email: ${adminEmail}`);
console.log('Development admin password is controlled by DEMO_ADMIN_PASSWORD in .env. Change it before sharing the project.');
db.close();
