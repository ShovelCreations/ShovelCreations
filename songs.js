// The song book: official YouTube videos of songs people really put in playlists (scripts/yt/songs.mjs, daily). Used by imports, search, the "Big on TikTok" row and Rising artists.
import { nameKey } from './app/core.js';
import { songKey } from './app/moves.js';
import { HIT_CH, kept } from './hits.js';
import { without } from './trim.js';
const VID = /^[A-Za-z0-9_-]{11}$/, KEY = /^[\p{L}\p{N}]{1,80}$/u, SMALL = 1e6;
const parse = rs => rs.results.map(r => { try { return JSON.parse(r.j); } catch { return null; } }).filter(Boolean);
const marks = l => l.map(() => '?').join(',');
export const missKey = (an, k) => 'm|' + an + '|' + k;

// job -> D1. rows: songs; chans: an artist's channels, Topic channel (tp) and all their video titles (l, already JSON), so imports need no lookups
export async function loadSongs(env, body, DAY) {
  const now = Date.now(), s = (x, n) => String(x || '').slice(0, n), num = x => Math.max(0, Math.floor(Number(x) || 0)), arr = x => (Array.isArray(x) ? x : []).slice(0, 50);
  const rows = await without(env, arr(body.rows).filter(r => r && VID.test(r.vid) && HIT_CH.test(r.ch) && r.t && r.a && KEY.test(r.an) && KEY.test(r.k)), r => r.vid), chans = arr(body.chans).filter(c => c && KEY.test(c.an) && Array.isArray(c.ch) && c.ch.every(x => HIT_CH.test(x)) && typeof c.l === 'string' && c.l.length < 9e4);
  const st = env.DB.prepare('INSERT OR REPLACE INTO songs(an, k, id, ch, tag, n, f, j, t) VALUES(?,?,?,?,?,?,?,?,?)'), sc = env.DB.prepare('INSERT OR REPLACE INTO imp(k, j, t) VALUES(?,?,?)');
  const ops = rows.map(r => { const f = num(r.f), j = { id: 'yt' + r.vid, yt: r.vid, t: s(r.t, 200), a: s(r.a, 120), aid: 'yc' + r.ch, art: 'https://i.ytimg.com/vi/' + r.vid + '/hqdefault.jpg', d: num(r.d), g: s(r.g, 40), m: '', tags: [], p: num(r.views), f, ...(f > 0 && f <= SMALL ? {} : { hit: 1 }) };
    return st.bind(r.an, r.k, r.vid, r.ch, s(r.tag, 12), num(r.n), f, JSON.stringify(j), now); }).concat(chans.map(c => sc.bind((c.ch.length ? 'av|' : 'nc|') + c.an, '{"ch":' + JSON.stringify(c.ch.slice(0, 4)) + ',"tp":"' + (HIT_CH.test(c.tp) ? c.tp : '') + '","l":' + (c.l[0] === '[' ? c.l : '[]') + '}', now)));
  if (rows.length) ops.push(env.DB.prepare('DELETE FROM imp WHERE k IN (' + marks(rows) + ')').bind(...rows.map(r => missKey(r.an, r.k))));
  for (const x of arr(body.looked)) if (x && KEY.test(x.an) && KEY.test(x.k)) ops.push(env.DB.prepare("UPDATE imp SET j = json_set(j, '$.s', ?) WHERE k = ?").bind(now, missKey(x.an, x.k)));
  if (body.last) ops.push(env.DB.prepare('DELETE FROM songs WHERE t < ?').bind(now - 30 * DAY)); // YouTube data must be refreshed or dropped within 30 days
  if (ops.length) await env.DB.batch(ops);
  return { loaded: rows.length };
}
// what the job already has: 1000 a page, so it looks only for new songs; tried = artists already searched
export async function heldList(env, an = '', k = '') {
  const rows = (await env.DB.prepare("SELECT an, k, id vid, ch, tag, n, f, t at, json_extract(j, '$.t') t, json_extract(j, '$.a') a, json_extract(j, '$.d') d FROM songs WHERE (an, k) > (?, ?) ORDER BY an, k LIMIT 1000").bind(an, k).all()).results;
  return { rows, next: rows.length === 1000 ? [rows[999].an, rows[999].k] : null };
}
export const triedList = async env => (await env.DB.prepare("SELECT substr(k, 4) an, t FROM imp WHERE (k >= 'av|' AND k < 'av}') OR (k >= 'nc|' AND k < 'nc}') LIMIT 9000").all()).results.map(r => [r.an, r.t]);
// songs an import could not find (names only, never who asked)
export const missList = async env => parse(await env.DB.prepare("SELECT j FROM imp WHERE k >= 'm|' AND k < 'm}' AND COALESCE(json_extract(j, '$.s'), 0) < ? ORDER BY t DESC LIMIT 300").bind(Date.now() - 7 * 864e5).all()); // not the ones a search failed on this week
export const bookOf = (env, ans) => env.DB.prepare('SELECT j FROM songs WHERE an IN (' + marks(ans) + ') LIMIT 300').bind(...ans);

// most-saved songs first, but a new mix each time: at most `per` per artist
export function mixBook(l, limit, per = 1, rnd = Math.random) {
  const n = {}; return l.map((t, i) => [i + rnd() * 90, t]).sort((x, y) => x[0] - y[0]).map(x => x[1]).filter(t => (n[t.aid] = (n[t.aid] || 0) + 1) <= per).slice(0, limit);
}
const pool = async (env, k, w) => { const v = await kept(env, k, 6 * 36e5, async () => { const l = parse(await env.DB.prepare('SELECT j FROM songs WHERE ' + w + ' ORDER BY n DESC LIMIT 250').all()).filter(t => t.d >= 45 && t.d <= 420); return l.length ? { l } : {}; }); return v.l || []; };
export const tiktokList = async (env, limit = 40) => mixBook(await pool(env, 'tiktok', "tag IN ('tiktok', 'now')"), limit);
export const viralList = async (env, small, limit = 40) => mixBook(await (small ? pool(env, 'viral-small', `tag IN ('tiktok', 'now') AND f > 0 AND f <= ${SMALL}`) : pool(env, 'viral-now', "tag = 'now'")), limit); // small: artists under 1M followers
export async function risingList(env, genres, limit = 20) { // artists under 1M followers that people keep putting in playlists
  const l = await pool(env, 'rising', `f > 0 AND f <= ${SMALL} AND tag != ''`), g = genres.length ? l.filter(t => genres.includes(t.g)) : l;
  return mixBook(g, limit);
}
export const weave2 = (a, b) => { const seen = new Set(); return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]]).flat().filter(t => t && !seen.has(t.id) && seen.add(t.id)); };
// "misery pupsies" -> every way to cut it into an artist and a song, both ways round
export function cuts(q) {
  const w = String(q).trim().split(/\s+/).slice(0, 10), out = new Map();
  for (let i = 1; i < w.length; i++) { const x = w.slice(0, i).join(' '), y = w.slice(i).join(' '); for (const [a, k] of [[nameKey(x), songKey(y)], [nameKey(y), songKey(x)]]) if (a && k) out.set(a + '|' + k, [a, k]); }
  return [...out.values()];
}
export async function bookSearch(env, q) { // exact song, artist, or both: index lookups, no scan
  const k = songKey(q), an = nameKey(q), l = cuts(q); if (!k) return [];
  const [a, b, c] = await env.DB.batch([env.DB.prepare('SELECT j FROM songs WHERE k = ? ORDER BY n DESC LIMIT 5').bind(k), env.DB.prepare('SELECT j FROM songs WHERE an = ? ORDER BY n DESC LIMIT 12').bind(an), ...(l.length ? [env.DB.prepare('SELECT j FROM songs WHERE (an, k) IN (VALUES ' + l.map(() => '(?,?)').join(',') + ') LIMIT 5').bind(...l.flat())] : [])]);
  return [...(c ? parse(c) : []), ...parse(a), ...parse(b)];
}
export const bookTrack = async (env, vid) => parse(await env.DB.prepare('SELECT j FROM songs WHERE id = ? LIMIT 1').bind(vid).all())[0] || null;
export const bookCh = async (env, ch) => parse(await env.DB.prepare('SELECT j FROM songs WHERE ch = ? ORDER BY n DESC LIMIT 50').bind(ch).all());
