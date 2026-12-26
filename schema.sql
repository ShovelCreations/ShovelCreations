CREATE TABLE IF NOT EXISTS likes(uid TEXT NOT NULL, song TEXT NOT NULL, w REAL, t INTEGER, PRIMARY KEY(uid, song));
CREATE INDEX IF NOT EXISTS likes_song ON likes(song);
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, sub_hash TEXT NOT NULL UNIQUE, profile BLOB, created INTEGER, last INTEGER);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created INTEGER, expires INTEGER);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS userdata(user_id TEXT PRIMARY KEY, blob BLOB, v INTEGER, t INTEGER);
CREATE TABLE IF NOT EXISTS accounts(user_id TEXT PRIMARY KEY, email_hash TEXT NOT NULL UNIQUE, pass TEXT, verified INTEGER DEFAULT 0, fails INTEGER DEFAULT 0, lock_until INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS tokens(hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, created INTEGER, expires INTEGER);
CREATE INDEX IF NOT EXISTS tokens_user ON tokens(user_id, kind);
CREATE TABLE IF NOT EXISTS shared(id TEXT PRIMARY KEY, user_id TEXT NOT NULL, blob TEXT, t INTEGER);
CREATE INDEX IF NOT EXISTS shared_user ON shared(user_id);
CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, to_addr TEXT, subject TEXT, body TEXT, t INTEGER);
CREATE TABLE IF NOT EXISTS donations(id TEXT PRIMARY KEY, user_id TEXT, amount INTEGER, currency TEXT, live INTEGER, t INTEGER);
CREATE TABLE IF NOT EXISTS gems(id TEXT PRIMARY KEY, raw TEXT NOT NULL, genre TEXT, catchy REAL, party REAL, chill REAL, plays INTEGER, t INTEGER, j TEXT, f INTEGER, sticky REAL);
-- older DBs (2026-12-09): ALTER TABLE gems ADD COLUMN j TEXT; ALTER TABLE gems ADD COLUMN f INTEGER;
DROP INDEX IF EXISTS gems_catchy;
CREATE INDEX IF NOT EXISTS gems_rank ON gems(genre, COALESCE(sticky, catchy)); -- one genre, best first
CREATE INDEX IF NOT EXISTS gems_top ON gems(COALESCE(sticky, catchy)); -- all genres, best first: reads only the rows shown
CREATE INDEX IF NOT EXISTS gems_top_party ON gems(party);
CREATE INDEX IF NOT EXISTS gems_top_chill ON gems(chill);
CREATE INDEX IF NOT EXISTS gems_party ON gems(genre, party);
CREATE INDEX IF NOT EXISTS gems_chill ON gems(genre, chill);
-- owner-only OrbBeat row: YouTube videos seen in the channel's RSS feed
CREATE TABLE IF NOT EXISTS orb(vid TEXT PRIMARY KEY, t TEXT, pub INTEGER, ok INTEGER, chk INTEGER); -- ok = embedding allowed (oEmbed), chk = last check
-- YouTube finds (scripts/yt/pull.mjs every 6h): small channels' songs, played only through the YouTube embed
CREATE TABLE IF NOT EXISTS yt(id TEXT PRIMARY KEY, ch TEXT, genre TEXT, j TEXT, meta REAL, sticky REAL, views INTEGER, subs INTEGER, t INTEGER);
CREATE INDEX IF NOT EXISTS yt_genre ON yt(genre, sticky);
CREATE INDEX IF NOT EXISTS yt_ch ON yt(ch);
CREATE INDEX IF NOT EXISTS yt_top ON yt(sticky);
-- songs the daily clean-up dropped (trim.js): the jobs leave them out until t is 180 days old
CREATE TABLE IF NOT EXISTS gone(id TEXT PRIMARY KEY, t INTEGER) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS ytch(id TEXT PRIMARY KEY, genre TEXT, subs INTEGER, seen INTEGER); -- channels to keep pulling new uploads from
-- what Niche listeners do with each song (feeds the stickiness score in sticky.js)
CREATE TABLE IF NOT EXISTS ev(id TEXT PRIMARY KEY, starts INTEGER DEFAULT 0, full INTEGER DEFAULT 0, skips INTEGER DEFAULT 0, reps INTEGER DEFAULT 0, saves INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS evu(uid TEXT, id TEXT, k TEXT, PRIMARY KEY(uid, id, k)) WITHOUT ROWID;
-- older DBs (2026-12-10): ALTER TABLE gems ADD COLUMN sticky REAL;
-- known hits for new listeners (scripts/yt/hits.mjs, daily): an = artist name key, sc = scene, q = lowercase "artist title" for search
CREATE TABLE IF NOT EXISTS hits(id TEXT PRIMARY KEY, ch TEXT, an TEXT, sc TEXT, genre TEXT, j TEXT, score REAL, q TEXT, t INTEGER);
-- song book (songs.js, scripts/yt/songs.mjs daily): an = artist key, k = title key, tag = tiktok | indie | '', n = how many playlists hold it, f = followers
CREATE TABLE IF NOT EXISTS songs(an TEXT, k TEXT, id TEXT, ch TEXT, tag TEXT, n INTEGER, f INTEGER, j TEXT, t INTEGER, PRIMARY KEY(an, k)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS songs_k ON songs(k);
CREATE INDEX IF NOT EXISTS songs_id ON songs(id);
CREATE INDEX IF NOT EXISTS songs_ch ON songs(ch);
CREATE INDEX IF NOT EXISTS songs_tag ON songs(tag, n);
-- imp also holds 'av|artist' = channels + video titles, 'm|artist|song' = not found yet
-- playlist import (moves.js): 'ch|artist' = channel + its top videos, 'units|day' = YouTube quota used that day
CREATE TABLE IF NOT EXISTS imp(k TEXT PRIMARY KEY, j TEXT, t INTEGER) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS hits_genre ON hits(genre, score);
CREATE INDEX IF NOT EXISTS hits_sc ON hits(sc, score);
CREATE INDEX IF NOT EXISTS hits_an ON hits(an, score);
CREATE INDEX IF NOT EXISTS hits_ch ON hits(ch, score);
CREATE TABLE IF NOT EXISTS hitch(an TEXT PRIMARY KEY, name TEXT, genre TEXT, sc TEXT, ch TEXT, img TEXT, subs INTEGER, t INTEGER); -- artists in the "pick artists" screen
