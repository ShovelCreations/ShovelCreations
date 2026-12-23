// Fills the LOCAL test database (npm run seed:local prints SQL to .seed.sql, then loads it): gems from Audius, hits and YouTube finds copied from the local song book.
import { writeFileSync } from 'node:fs';
import { GENRES, API, APP } from '../music.js';
const q = x => "'" + String(x).replace(/'/g, "''") + "'", now = Date.now(), out = [];
for (const g of GENRES) {
  const u = new URL(API + '/tracks/trending'); u.search = new URLSearchParams({ genre: g, time: 'month', limit: '60', app_name: APP });
  const l = ((await fetch(u).then(r => r.json()).catch(() => ({}))).data || []).filter(t => t.play_count <= 1e6 && t.user.follower_count <= 1e5);
  l.forEach((t, i) => {
    const j = { id: t.id, title: t.title, duration: t.duration, genre: t.genre, mood: t.mood, tags: t.tags, play_count: t.play_count, artwork: t.artwork, user: { id: t.user.id, name: t.user.name, follower_count: t.user.follower_count } };
    out.push(`INSERT OR REPLACE INTO gems(id, raw, genre, catchy, party, chill, plays, t, j, f) VALUES(${q(t.id)}, '{}', ${q(t.genre)}, ${90 - i}, ${(i * 37) % 100}, ${(i * 53) % 100}, ${t.play_count}, ${now}, ${q(JSON.stringify(j))}, ${t.user.follower_count});`);
  });
}
const has = "json_extract(j,'$.g') != ''";
out.push(`INSERT OR REPLACE INTO hits(id, ch, an, sc, genre, j, score, q, t) SELECT id, ch, an, lower(json_extract(j,'$.g')), json_extract(j,'$.g'), j, 60 + min(n, 30), lower(json_extract(j,'$.a') || ' ' || json_extract(j,'$.t')), ${now} FROM songs WHERE ${has};`,
  `INSERT OR REPLACE INTO hitch(an, name, genre, sc, ch, img, subs, t) SELECT an, json_extract(j,'$.a'), json_extract(j,'$.g'), lower(json_extract(j,'$.g')), ch, '', max(f), ${now} FROM songs WHERE ${has} GROUP BY an;`,
  `INSERT OR REPLACE INTO yt(id, ch, genre, j, meta, sticky, views, subs, t) SELECT id, ch, json_extract(j,'$.g'), j, 50, 50 + n, json_extract(j,'$.p'), f, ${now} FROM songs WHERE ${has} AND f BETWEEN 1 AND 1000000;`,
  "DELETE FROM imp WHERE k LIKE 'pool|%';");
writeFileSync('.seed.sql', out.join('\n'));
console.log(out.length, 'statements');
