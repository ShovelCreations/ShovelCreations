// Known hits for new listeners: famous songs (metadata from scripts/yt/hits.mjs), played only through the official YouTube embed.
import { mixRadio } from './music.js';
import { shuffled } from './app/core.js';
export const HIT_CH = /^UC[A-Za-z0-9_-]{22}$/;
const VID = /^[A-Za-z0-9_-]{11}$/, KEY = /^[\p{L}\p{N}]{1,60}$/u;
export const plain = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const parse = rs => rs.results.map(r => { try { return JSON.parse(r.j); } catch { return null; } }).filter(Boolean);
const marks = l => l.map(() => '?').join(',');
const list = (url, k, ok, n) => (url.searchParams.get(k) || '').split(',').map(x => x.trim()).filter(x => ok(x)).slice(0, n);

// Shared answers for queries that scan a whole table: made once per `ttl`, then one row read each time (D1 free plan: 5M row reads a day).
export async function kept(env, k, ttl, fn) {
  const now = Date.now(), row = await env.DB.prepare('SELECT j, t FROM imp WHERE k=?').bind('pool|' + k).first().catch(() => null);
  if (row && row.j && now - row.t < ttl) return JSON.parse(row.j);
  let v; try { v = await fn(); } catch (e) { if (row && row.j) return JSON.parse(row.j); throw e; } // old answer beats no answer
  if (Object.keys(v).length) await env.DB.prepare('INSERT OR REPLACE INTO imp(k, j, t) VALUES(?,?,?)').bind('pool|' + k, JSON.stringify(v), now).run().catch(() => {});
  return v;
}
const HOUR = 36e5;

// best songs where `w` holds: up to `per` per artist, shuffled a little so each visit differs
// rows without "hit" are mid-size artists (under 1M followers); big = 25 keeps them behind the famous ones
const MID = "json_extract(j, '$.hit') IS NULL";
async function pull(env, w, args, limit, per = 3, big = 0) {
  const sql = `SELECT j FROM (SELECT j, s, ROW_NUMBER() OVER (PARTITION BY an ORDER BY s DESC) k FROM (SELECT j, an, score + abs(random() % 14)${big ? ` - (${MID}) * ${big}` : ''} s FROM hits WHERE ${w})) WHERE k <= ${per} ORDER BY s DESC LIMIT ${limit}`;
  return parse(await env.DB.prepare(sql).bind(...args).all());
}
const byArtist = (env, n, c, limit = 40) => n.length || c.length ? pull(env, [n.length && `an IN (${marks(n)})`, c.length && `ch IN (${marks(c)})`].filter(Boolean).join(' OR '), [...n, ...c], limit) : [];
const byScene = (env, sc, limit = 30, big = 25) => sc.length ? pull(env, `sc IN (${marks(sc)})`, sc, limit, 2, big) : [];
const byGenre = (env, g, limit = 40) => g.length ? pull(env, `genre IN (${marks(g)})`, g, limit, 2, 25) : [];
// songs by mid-size artists in the listener's genres, a new mix each time
export async function midList(env, url, limit = 40) {
  const g = list(url, 'g', x => x.length <= 30 && /^[\w &/-]+$/.test(x), 4);
  if (!g.length) return shuffled(await kept(env, 'mid', HOUR, () => pull(env, MID, [], limit * 3, 1))).slice(0, limit);
  return pull(env, `${MID} AND genre IN (${marks(g)})`, g, limit, 1);
}
// take turns: a favourite artist, then someone from the same scene, then the genre
function weave(lists, max) {
  const out = [], seen = new Set();
  for (let i = 0; out.length < max && lists.some(l => l.length > i); i++) for (const l of lists) if (l[i] && !seen.has(l[i].id)) { seen.add(l[i].id); out.push(l[i]); }
  return out.slice(0, max);
}
export async function hitList(env, url) {
  const n = list(url, 'n', x => KEY.test(x), 12), c = list(url, 'c', x => HIT_CH.test(x), 6), text = x => x.length <= 30 && /^[\w &/-]+$/.test(x);
  const l = await Promise.all([byArtist(env, n, c), byScene(env, list(url, 'sc', text, 5)), byGenre(env, list(url, 'g', text, 4))]);
  const out = weave(l, 80);
  return out.length >= 12 ? out : weave([out, shuffled(await kept(env, 'hits', HOUR, () => pull(env, '1=1', [], 120, 1))).slice(0, 60)], 80); // nothing known yet: the biggest songs of all
}
export async function hitArtists(env, fresh = false) {
  if (!fresh) return kept(env, 'hit-artists', 6 * HOUR, () => hitArtists(env, true));
  return (await env.DB.prepare('SELECT an, name, genre g, sc, ch, img, subs FROM hitch ORDER BY subs DESC LIMIT 800').all()).results;
}
// every search used to scan all hits (3k+ rows); now a small "id, words" list stays in memory and only the matches are read
let INDEX = { t: 0, l: [] };
export async function hitSearch(env, q, limit = 12) {
  const w = plain(q).split(' ').filter(Boolean).slice(0, 6); if (!w.length || w.join('').length < 2) return [];
  if (Date.now() - INDEX.t > HOUR || !INDEX.l.length) INDEX = { t: Date.now(), l: await kept(env, 'hit-index', 6 * HOUR, async () => (await env.DB.prepare('SELECT id, q FROM hits ORDER BY score DESC').all()).results.map(r => [r.id, r.q])) };
  const ids = []; for (const [id, text] of INDEX.l) if (w.every(x => text.includes(x)) && ids.push(id) >= limit) break;
  if (!ids.length) return [];
  const got = new Map(parse(await env.DB.prepare(`SELECT j FROM hits WHERE id IN (${marks(ids)})`).bind(...ids).all()).map(t => [t.yt, t]));
  return ids.map(id => got.get(id)).filter(Boolean);
}
export const hitTrack = async (env, vid) => parse(await env.DB.prepare('SELECT j FROM hits WHERE id=?').bind(vid).all())[0] || null;
export const hitsOf = async (env, ch) => parse(await env.DB.prepare('SELECT j FROM hits WHERE ch=? ORDER BY score DESC LIMIT 50').bind(ch).all());
// "more like this" for a famous song: same artist, same scene, same genre, plus a few small-artist songs
export async function hitRadio(env, seed, small = []) {
  const [a, s, g] = await Promise.all([seed.aid ? byArtist(env, [], [seed.aid.slice(2)], 8) : [], byScene(env, seed.tags.slice(0, 1), 30, seed.hit ? 8 : 0), byGenre(env, seed.g ? [seed.g] : [], 20)]);
  const mix = mixRadio(seed, [a, s, g], 32), rest = mix.slice(1);
  small.slice(0, 8).forEach((t, i) => rest.splice(4 + i * 4, 0, t)); // one find after every few known songs
  return { tracks: [seed, ...rest] };
}
// daily job -> D1
export async function loadHits(env, body, DAY) {
  const now = Date.now(), s = (x, n) => String(x || '').slice(0, n), num = x => Math.max(0, Math.floor(Number(x) || 0)), arr = x => (Array.isArray(x) ? x : []).slice(0, 50);
  const rows = arr(body.rows).filter(r => r && VID.test(r.vid) && HIT_CH.test(r.ch) && r.t && KEY.test(r.an)), arts = arr(body.artists).filter(a => a && KEY.test(a.an) && HIT_CH.test(a.ch) && a.name);
  const st = env.DB.prepare('INSERT OR REPLACE INTO hits(id, ch, an, sc, genre, j, score, q, t) VALUES(?,?,?,?,?,?,?,?,?)'), sa = env.DB.prepare('INSERT OR REPLACE INTO hitch(an, name, genre, sc, ch, img, subs, t) VALUES(?,?,?,?,?,?,?,?)');
  const ops = rows.map(r => {
    const j = { id: 'yt' + r.vid, yt: r.vid, t: s(r.t, 200), a: s(r.a, 120) || 'Unknown', aid: 'yc' + r.ch, art: `https://i.ytimg.com/vi/${r.vid}/hqdefault.jpg`, d: num(r.d), g: s(r.g, 40), m: '', tags: r.sc ? [s(r.sc, 30)] : [], p: num(r.views), f: num(r.f), ...(num(r.f) > 0 && num(r.f) <= 1e6 ? {} : { hit: 1 }) };
    return st.bind(r.vid, r.ch, r.an, s(r.sc, 30), j.g, JSON.stringify(j), Number(r.score) || 0, plain(`${j.a} ${j.t}`).slice(0, 300), now);
  }).concat(arts.map(a => sa.bind(a.an, s(a.name, 80), s(a.g, 40), s(a.sc, 30), a.ch, /^https:\/\//.test(a.img) ? s(a.img, 300) : '', num(a.subs), now)));
  if (ops.length) await env.DB.batch(ops);
  if (rows.length >= 50) return { loaded: rows.length, artists: arts.length }; // more batches follow: clean up and count once, on the last one
  await env.DB.batch(['hits', 'hitch'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE t < ?`).bind(now - 30 * DAY))); // YouTube data must be refreshed or dropped within 30 days
  return { loaded: rows.length, artists: arts.length, total: (await env.DB.prepare('SELECT COUNT(*) n FROM hits').first()).n };
}
