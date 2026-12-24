// Song names from many public playlists (Deezer's open API). A song that sits in many people's lists is one people really love.
// No key. Only names are read; the songs themselves are then looked up on YouTube by songs.mjs.
import { nameKey } from '../../app/core.js';
import { songKey } from '../../app/moves.js';
const wait = ms => new Promise(r => setTimeout(r, ms));
let slot = 0; const turn = () => { slot = Math.max(slot + 115, Date.now()); return wait(slot - Date.now()); };
async function dz(path) { // 50 calls per 5 seconds
  for (let i = 0; i < 4; i++) { await turn(); try { const j = await fetch('https://api.deezer.com/' + path).then(r => r.json()); if (!j.error) return j; if (j.error.code !== 4) return null; } catch { /* try again */ } await wait(1500); }
  return null;
}
export const TIKTOK = ['tiktok hits', 'tiktok viral', 'tiktok songs', 'tiktok songs 2026', 'tiktok songs 2025', 'tiktok songs 2024', 'tiktok songs 2023', 'tiktok 2022', 'tiktok 2021', 'tiktok 2020', 'tiktok throwback', 'tiktok sounds', 'tiktok famous songs', 'viral tiktok songs', 'tiktok edit songs', 'tiktok sad songs', 'tiktok indie', 'tiktok rap', 'tiktok rnb', 'old tiktok songs'];
TIKTOK.push('tiktok phonk', 'tiktok audios', 'edit audios', 'tiktok country', 'tiktok dance', 'tiktok brasil', 'tiktok latino', 'tiktok francais', 'tiktok rock', 'tiktok love songs', 'tiktok kpop', 'tiktok afrobeats', 'viral indie', 'viral phonk', 'youtube shorts', 'shorts songs', 'viral shorts', 'instagram reels songs');
// lists people fill right now: this year (and last month's), Shorts and Reels
export const NOW = (d => { const o = new Date(d - 45 * 864e5), y = [...new Set([o.getUTCFullYear(), new Date(d).getUTCFullYear()])], m = x => new Date(x).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).toLowerCase(); return [...y.flatMap(n => ['tiktok viral ', 'tiktok hits ', 'tiktok songs ', 'viral ', 'viral songs ', 'reels ', 'youtube shorts ', 'tiktok trends ', 'phonk ', 'indie viral '].map(q => q + n)), 'tiktok ' + m(d), 'tiktok ' + m(o), 'trending tiktok', 'tiktok trends', 'viral 50', 'reels viral', 'youtube shorts viral songs']; })(Date.now());
// in YouTube's own "Top songs on Shorts" list of 2026, but in few playlists
export const PICKS = [['Yoga', 'Jidenna'], ['Bang Bang Bang', 'Lil Yappa'], ['You Spin Me Round (Like A Record)', 'Alvin & The Chipmunks'], ['FDO', 'Pooh Shiesty'], ['What You Need', 'Tems'], ["LET 'EM KNOW", 'T.I.']].map(([t, a]) => ({ t, a, d: 0, ai: 0, n: 8, r: 0 }));
export const INDIE = ['underrated indie', 'indie hidden gems', 'bedroom pop', 'indie pop', 'indie rock', 'underrated rap', 'underground rap', 'underrated r&b', 'alt r&b', 'indie folk', 'underrated songs', 'dream pop', 'midwest emo', 'indie sleaze', 'underrated artists', 'chill indie', 'indie country', 'hyperpop', 'neo soul', 'surf rock indie'];
export const HITS = ['top hits 2026', 'today top hits', 'viral hits', 'hits 2025', 'hits 2024', '2000s hits', '2010s hits', '90s hits', '80s hits', 'pop hits', 'rap hits', 'rnb hits', 'country hits', 'rock classics', 'latin hits', 'party songs', 'road trip songs', 'sad songs', 'love songs', 'workout hits'];
const FANS = new Map();
export async function fans(ai) { if (!FANS.has(ai)) FANS.set(ai, ((await dz('artist/' + ai)) || {}).nb_fan || 0); return FANS.get(ai); }
// r = lists that got the song in the last 120 days; y = year in its ISRC code (old songs read as the future); small = how many almost-there songs to check for a small artist
// a song is "right now" when it is new (this year or last), or far more lists of today hold it than all-time TikTok lists
export const isNow = (now, all, y, year = new Date().getUTCFullYear()) => now >= 3 && ((y >= year - 1 && y <= year) || (now >= 6 && now >= all * 1.8));
// -> [{ t, a, ai (Deezer artist id), d, n (how many lists), rank, link }], most-loved first
export async function gather(queries, { per = 12, min = 3, small = 0, log = console.log } = {}) {
  const seen = new Set(), songs = new Map(), fresh = Date.now() / 1e3 - 120 * 86400; let lists = 0;
  for (const q of queries) {
    const pick = [], l = ((await dz('search/playlist?limit=60&q=' + encodeURIComponent(q))) || {}).data || [], people = new Set(); let got = 0;
    for (const p of l) {
      const name = nameKey(p.title), k = name.length > 24 ? name : name + p.nb_tracks, who = (p.user || {}).id; if (got >= per) break; if (p.nb_tracks < 20 || p.nb_tracks > 400 || seen.has(k) || people.has(who)) continue; // same name and size = a copy; one list per person
      seen.add(k); people.add(who); got++; pick.push(p.id);
    }
    for (const r of await Promise.all(pick.map(id => dz('playlist/' + id + '/tracks?limit=400')))) {
      if (!r) continue; lists++;
      const mine = new Set();
      for (const x of r.data || []) { const a = (x.artist || {}).name || '', key = nameKey(a) + '|' + songKey(x.title); if (!a || mine.has(key)) continue; mine.add(key); const o = songs.get(key) || { t: x.title_short || x.title, a, d: x.duration, ai: (x.artist || {}).id || 0, n: 0, r: 0, y: 2000 + (+(x.isrc || '').slice(5, 7) || 0), rank: 0 }; o.n++; if (x.time_add > fresh) o.r++; o.rank = Math.max(o.rank, x.rank || 0); songs.set(key, o); }
    }
  }
  if (small) for (const [x, f] of await Promise.all([...songs.values()].filter(x => x.n === min - 1 && x.ai).sort((x, y) => y.rank - x.rank).slice(0, small).map(x => fans(x.ai).then(f => [x, f])))) if (f && f <= 3e5) x.n = min; // a small artist needs one list less
  const out = [...songs.values()].filter(x => x.n >= min).sort((x, y) => y.n - x.n || y.rank - x.rank);
  log(`lists ${lists}, songs ${songs.size}, in ${min}+ lists ${out.length}`); return out;
}
