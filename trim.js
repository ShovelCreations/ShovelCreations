// The clean-up rule: which songs stay and which go (scripts/trim.mjs runs it daily), plus the database side of it.
// Bars measured 2026-12-26 on 15,832 Audius songs: after 3 weeks half have under 10 plays and 3 in 4 under 50; waiting longer hardly lifts them.
// Audius likes are not used: ~20 bot likes land on songs nobody played.
import { app } from './sticky.js';
export const RULE = {
  grace: 21, push: 7, // judged only 3 weeks after release and a week after we got it
  plays: { gem: 50, yt: 1000, song: 10000 }, // the bar by then; "song" = the song book, which should be songs people know
  score: { gem: 0, yt: 30, song: 0 }, // YouTube views can be bought, so people must react too (sticky.js meta())
  fresh: { gem: 10, yt: 10, song: Infinity }, best: { gem: 25, yt: 25, song: Infinity }, // songs per artist: still new / past the bar
  min: 100, floor: 3, // a genre never drops below min: its best weak songs stay, floor per artist (then up to `fresh` when that is not enough)
  max: { gem: 400, yt: 400, song: Infinity }, // most old songs past the bar per genre
  run: 0.25, // one run cuts at most this share of a kind; the rest waits for the next day
  starts: 20, bad: 30, good: 50, // from 20 listeners on, our own app decides (sticky.js app(), 0-100)
  again: 180, // days until a cut song may try again
};
const DAY = 864e5;
export const strength = r => Math.log10(1 + (r.plays || 0)) * 25 + (r.score || 0) / 2; // plays first, then score

// r: { id, kind, g, by, pub, at, plays, score, ev, liked, gone } -> { cut: [{ id, kind, why }], keep: rows }
export function judge(rows, now = Date.now(), R = RULE) {
  const cut = [], keep = [], weak = [], n = {}, drop = (r, why) => cut.push({ id: r.id, kind: r.kind, why });
  const add = k => (n[k] = (n[k] || 0) + 1), room = (k, max) => (n[k] || 0) < max && add(k), stay = r => { keep.push(r); add('g' + r.kind + r.g); };
  for (const r of [...rows].sort((a, b) => strength(b) - strength(a) || (a.id < b.id ? -1 : 1))) {
    const who = r.kind + (r.by || r.id), a = r.ev && r.ev.starts >= R.starts ? app(r.ev) : null;
    const young = !(now - r.pub >= R.grace * DAY && now - (r.at || 0) >= R.push * DAY), past = (a != null && a >= R.good) || (r.plays >= R.plays[r.kind] && r.score >= R.score[r.kind]); // no date = still new
    if (r.gone) drop(r, 'gone');
    else if (r.liked) stay(r);
    else if (a != null && a < R.bad) drop(r, 'skipped');
    else if (past) {
      if (!room('best' + who, R.best[r.kind])) drop(r, 'artist'); else if (!young && !room('max' + r.kind + r.g, R.max[r.kind])) drop(r, 'full'); else stay(r);
    } else if (young) { if (room('new' + who, R.fresh[r.kind])) stay(r); else drop(r, 'artist'); }
    else weak.push(r);
  }
  const fill = (l, floor) => l.filter(r => !((n['g' + r.kind + r.g] || 0) < R.min && room('floor' + r.kind + (r.by || r.id), floor(r)) && (stay(r), true)));
  for (const r of fill(fill(weak, () => R.floor), r => R.fresh[r.kind])) drop(r, 'weak');
  return { cut, keep };
}
// why this run must not cut (a source that answers badly would look like a dead catalog), or '' when it may
export function unsafe(rows, cut) {
  for (const kind of ['gem', 'yt', 'song']) {
    const all = rows.filter(r => r.kind === kind).length, c = cut.filter(x => x.kind === kind), gone = c.filter(x => x.why === 'gone').length;
    if (gone > 50 && gone > all / 10) return `${gone} of ${all} ${kind} songs look gone: too many to be true`;
    if (c.length > 200 && c.length > all * 0.65) return `${c.length} of ${all} ${kind} songs would go: too many to be true`;
    const had = rows.filter(r => r.kind === kind && r.was >= 50 && !r.gone), fell = had.filter(r => r.plays < r.was / 2).length;
    if (fell > 20 && fell > had.length / 20) return `${fell} of ${had.length} ${kind} songs lost over half their plays: the source answers badly`;
  }
  return '';
}
// today's part of the cut: dead songs first, at most `max`, and at most R.run of each kind (never fewer than 200)
export function today(rows, cut, max, R = RULE) {
  const n = {}, cap = k => Math.max(200, rows.filter(r => r.kind === k).length * R.run), caps = { gem: cap('gem'), yt: cap('yt'), song: cap('song') };
  return [...cut].sort((a, b) => (b.why === 'gone') - (a.why === 'gone')).filter(c => (n[c.kind] = (n[c.kind] || 0) + 1) <= caps[c.kind]).slice(0, max);
}

// artists on Audius type any text as a genre: fold it into the ones the app shows
const MAIN = ['Electronic', 'Hip-Hop/Rap', 'Lo-Fi', 'House', 'Pop', 'R&B/Soul', 'Rock', 'Alternative', 'Ambient', 'Techno', 'Trap', 'Jazz', 'Folk', 'Acoustic', 'Experimental', 'Dubstep', 'Drum & Bass', 'Funk', 'Soundtrack', 'Latin', 'Deep House', 'Tech House', 'Trance', 'Hyperpop', 'Soul', 'Reggae', 'Metal', 'Punk', 'Country'];
const FOLD = [[/country|honky|gr+a+s+/, 'Country'], [/dubstep|riddim|wook/, 'Dubstep'], [/drum (?:&|and|n) bass|jungle|breakbeat/, 'Drum & Bass'], [/bra[sz]il|latin|corrido|norte|spanish|baile|moombahton|piseiro|tejano/, 'Latin'], [/reg+a+e|raggae|dancehall|\bdub\b(?! techno)/, 'Reggae'], [/hip.?hop|\brap\b|grime|drill|boom bap/, 'Hip-Hop/Rap'], [/punk|hardcore/, 'Punk'], [/trance/, 'Trance'], [/techno|hardstyle/, 'Techno'], [/house/, 'House'], [/funk|disco/, 'Funk'], [/soul|r&b|gospel/, 'R&B/Soul'], [/rock|blues/, 'Rock'], [/ambient|\bchill|downtempo/, 'Ambient'], [/classic|orchestr|cinematic|anisong/, 'Soundtrack'], [/swing|big band/, 'Jazz'], [/folk|appalachian/, 'Folk'], [/electro|dance|bass|synth|vapor|trip|footwork|jersey/, 'Electronic'], [/\bindie\b/, 'Alternative'], [/pop/, 'Pop']];
export const fold = g => { const s = String(g || ''), x = s.toLowerCase(), m = MAIN.find(y => y.toLowerCase() === x); return m || (FOLD.find(([re]) => re.test(x)) || [0, ''])[1]; };

// ---- database ----
const PAGE = {
  gem: 'SELECT id, genre g, t at, plays, catchy score FROM gems WHERE id > ? ORDER BY id LIMIT 2000',
  yt: "SELECT id, ch by, genre g, t pub, views plays, subs, meta score, sticky, json_extract(j, '$.t') t, json_extract(j, '$.a') a FROM yt WHERE id > ? ORDER BY id LIMIT 2000",
  song: "SELECT id, ch by, tag, t at, json_extract(j, '$.g') g, json_extract(j, '$.p') plays, json_extract(j, '$.t') t, json_extract(j, '$.a') a FROM songs WHERE id > ? ORDER BY id LIMIT 2000",
};
export async function trimRows(env, kind, after) {
  if (kind === 'ev') return { ev: (await env.DB.prepare('SELECT id, starts, full, skips, reps, saves FROM ev').all()).results, likes: (await env.DB.prepare('SELECT DISTINCT song FROM likes').all()).results.map(r => r.song) };
  if (!PAGE[kind]) return { rows: [], next: null };
  const rows = (await env.DB.prepare(PAGE[kind]).bind(after).all()).results;
  return { rows, next: rows.length === 2000 ? rows[1999].id : null };
}
const TABLE = { gem: 'gems', yt: 'yt', song: 'songs' }, ID = /^[A-Za-z0-9_-]{1,20}$/;
// cut = drop and remember (so the daily jobs do not bring it back); dead = its owner took it down; fresh = new numbers; folds = genre names
export async function trimSave(env, body) {
  const now = Date.now(), ops = [], out = {}, arr = x => (Array.isArray(x) ? x : []).filter(r => r && TABLE[r.kind] && ID.test(r.id)).slice(0, 500), num = x => Math.max(0, Math.floor(Number(x) || 0));
  const cut = arr(body.cut), dead = arr(body.dead), fresh = arr(body.fresh), folds = arr(body.folds).filter(r => r.kind === 'gem');
  for (const kind of Object.keys(TABLE)) {
    const pick = l => JSON.stringify(l.filter(r => r.kind === kind).map(r => r.id)), a = pick(cut), b = pick(dead), pre = kind === 'gem' ? "''" : "'yt'";
    if (b !== '[]') ops.push(env.DB.prepare(`DELETE FROM ${TABLE[kind]} WHERE id IN (SELECT value FROM json_each(?))`).bind(b));
    if (a === '[]') continue;
    const free = `value FROM json_each(?) WHERE ${pre} || value NOT IN (SELECT id FROM ev WHERE saves > 0 OR reps > 0) AND 'au:' || ${pre} || value NOT IN (SELECT song FROM likes)`; // saved a second ago? it stays
    ops.push(env.DB.prepare(`INSERT OR REPLACE INTO gone(id, t) SELECT value, ${now} FROM (SELECT ${free})`).bind(a), env.DB.prepare(`DELETE FROM ${TABLE[kind]} WHERE id IN (SELECT ${free})`).bind(a));
  }
  for (const r of fresh) if (r.kind === 'gem') ops.push(env.DB.prepare("UPDATE gems SET plays = ?1, f = ?2, j = json_set(j, '$.play_count', ?1, '$.user.follower_count', ?2) WHERE id = ?3").bind(num(r.plays), num(r.f), r.id));
    else if (r.kind === 'yt') ops.push(env.DB.prepare("UPDATE yt SET views = ?1, meta = ?2, sticky = ?3, j = json_set(j, '$.p', ?1) WHERE id = ?4").bind(num(r.plays), Number(r.score) || 0, Number(r.sticky) || 0, r.id));
  for (const r of folds) ops.push(env.DB.prepare("UPDATE gems SET genre = ?1, j = json_set(j, '$.genre', ?1) WHERE id = ?2").bind(fold(r.g), r.id));
  if (body.last) ops.push(env.DB.prepare('DELETE FROM gone WHERE t < ?').bind(now - RULE.again * DAY), env.DB.prepare("DELETE FROM imp WHERE k IN ('pool|gem-genres', 'pool|tiktok', 'pool|viral-small', 'pool|viral-now', 'pool|rising')"));
  for (let i = 0; i < ops.length; i += 100) await env.DB.batch(ops.slice(i, i + 100));
  if (body.last) for (const t of Object.values(TABLE)) out[t] = (await env.DB.prepare('SELECT COUNT(*) n FROM ' + t).first()).n;
  return { cut: cut.length, dead: dead.length, fresh: fresh.length, folds: folds.length, ...out };
}
// songs we cut before: the loaders leave them out
export const without = async (env, rows, id) => { if (!rows.length) return rows; const no = new Set((await env.DB.prepare('SELECT id FROM gone WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(rows.map(id))).all()).results.map(r => r.id)); return no.size ? rows.filter(r => !no.has(id(r))) : rows; };
// a shared link to a YouTube song we cut still opens it: title and channel come from YouTube's public oEmbed
export async function goneTrack(env, vid, g = '') {
  if (!await env.DB.prepare('SELECT 1 x FROM gone WHERE id = ?').bind(vid).first()) return null;
  const o = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${vid}`).then(r => (r.ok ? r.json() : null)).catch(() => null);
  return o && o.title ? { id: 'yt' + vid, yt: vid, t: String(o.title).slice(0, 200), a: String(o.author_name || 'Unknown').slice(0, 120), aid: '', art: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`, d: 0, g, m: '', tags: [], p: 0, f: 0 } : null;
}
// for the scoring job: ids it must not score again, and artists who already have their share of new songs
export async function gemSkip(env) {
  const [a, b, c] = await env.DB.batch([env.DB.prepare('SELECT id FROM gems'), env.DB.prepare('SELECT id FROM gone'), env.DB.prepare("SELECT json_extract(j, '$.user.id') u FROM gems WHERE t > ? GROUP BY u HAVING COUNT(*) >= ?").bind(Date.now() - RULE.grace * DAY, RULE.fresh.gem)]);
  return { ids: [...a.results, ...b.results].map(r => r.id), full: c.results.map(r => r.u).filter(Boolean) };
}
