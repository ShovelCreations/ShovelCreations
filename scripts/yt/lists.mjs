// Song names from many public playlists (Deezer's open API). A song that sits in many people's lists is one people really love.
// No key. Only names are read; the songs themselves are then looked up on YouTube by songs.mjs.
import { nameKey } from '../../app/core.js';
import { songKey } from '../../app/moves.js';
const wait = ms => new Promise(r => setTimeout(r, ms));
async function dz(path) { // 50 calls per 5 seconds
  for (let i = 0; i < 4; i++) { await wait(120); try { const j = await fetch('https://api.deezer.com/' + path).then(r => r.json()); if (!j.error) return j; if (j.error.code !== 4) return null; } catch { /* try again */ } await wait(1500); }
  return null;
}
export const TIKTOK = ['tiktok hits', 'tiktok viral', 'tiktok songs', 'tiktok songs 2026', 'tiktok songs 2025', 'tiktok songs 2024', 'tiktok songs 2023', 'tiktok 2022', 'tiktok 2021', 'tiktok 2020', 'tiktok throwback', 'tiktok sounds', 'tiktok famous songs', 'viral tiktok songs', 'tiktok edit songs', 'tiktok sad songs', 'tiktok indie', 'tiktok rap', 'tiktok rnb', 'old tiktok songs'];
export const INDIE = ['underrated indie', 'indie hidden gems', 'bedroom pop', 'indie pop', 'indie rock', 'underrated rap', 'underground rap', 'underrated r&b', 'alt r&b', 'indie folk', 'underrated songs', 'dream pop', 'midwest emo', 'indie sleaze', 'underrated artists', 'chill indie', 'indie country', 'hyperpop', 'neo soul', 'surf rock indie'];
export const HITS = ['top hits 2026', 'today top hits', 'viral hits', 'hits 2025', 'hits 2024', '2000s hits', '2010s hits', '90s hits', '80s hits', 'pop hits', 'rap hits', 'rnb hits', 'country hits', 'rock classics', 'latin hits', 'party songs', 'road trip songs', 'sad songs', 'love songs', 'workout hits'];
// -> [{ t, a, ai (Deezer artist id), d, n (how many lists), rank, link }], most-loved first
export async function gather(queries, { per = 12, min = 3, log = console.log } = {}) {
  const seen = new Set(), songs = new Map(); let lists = 0;
  for (const q of queries) {
    const l = ((await dz('search/playlist?limit=60&q=' + encodeURIComponent(q))) || {}).data || []; let got = 0;
    for (const p of l) {
      const k = nameKey(p.title) + p.nb_tracks; if (got >= per) break; if (p.nb_tracks < 20 || p.nb_tracks > 400 || seen.has(k)) continue; // same name and size = a copy
      seen.add(k); got++; const r = await dz('playlist/' + p.id + '/tracks?limit=400'); if (!r) continue; lists++;
      const mine = new Set();
      for (const x of r.data || []) { const a = (x.artist || {}).name || '', key = nameKey(a) + '|' + songKey(x.title); if (!a || mine.has(key)) continue; mine.add(key); const o = songs.get(key) || { t: x.title_short || x.title, a, d: x.duration, ai: (x.artist || {}).id || 0, n: 0, rank: 0 }; o.n++; o.rank = Math.max(o.rank, x.rank || 0); songs.set(key, o); }
    }
  }
  const out = [...songs.values()].filter(x => x.n >= min).sort((x, y) => y.n - x.n || y.rank - x.rank);
  log(`lists ${lists}, songs ${songs.size}, in ${min}+ lists ${out.length}`); return out;
}
