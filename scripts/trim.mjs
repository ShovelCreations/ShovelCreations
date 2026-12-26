// Daily clean-up (trim.yml): gets fresh play counts from Audius and YouTube, then drops songs that had their chance and did not catch on (rule in trim.js).
// Env: GEMS_KEY, YOUTUBE_API_KEY; DRY=1 only counts; MAX = most songs cut per run (the database allows 100k row writes a day, one cut is ~8); BIG=1 lifts the "too many" stop for a planned big cut.
import { writeFileSync } from 'node:fs';
import { judge, unsafe, fold, RULE } from '../trim.js';
import { meta, blend } from '../sticky.js';
import { nameKey } from '../app/core.js';
import { songKey } from '../app/moves.js';
const { YOUTUBE_API_KEY: KEY, GEMS_KEY: GEMS, BASE_URL: BASE = 'https://niche-app.zingerergie.workers.dev' } = process.env, DRY = process.env.DRY === '1', BIG = process.env.BIG === '1', MAX = +process.env.MAX || 3000;
if (!KEY || !GEMS) { console.error('need YOUTUBE_API_KEY and GEMS_KEY'); process.exit(1); }
const DAY = 864e5, now = Date.now(), chunk = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
async function ask(url, opt) { // three tries, then give up: never judge on half an answer
  for (let k = 1; ; k++) {
    try { const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(60000) }); if (r.ok) return await r.json(); throw new Error(r.status + ' ' + (await r.text()).slice(0, 200).replaceAll(KEY, '***')); }
    catch (e) { if (k === 3) throw new Error(url.split('?')[0] + ' ' + e.message, { cause: e }); await new Promise(r => setTimeout(r, 4000 * k)); }
  }
}
const own = (path, body) => ask(BASE + '/api/gems/trim' + path, { headers: { 'x-gems-key': GEMS, 'x-niche': '1', 'content-type': 'application/json' }, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) });
const pages = async kind => { const l = []; for (let a = ''; a !== null;) { const r = await own(`?kind=${kind}&after=${encodeURIComponent(a)}`); l.push(...r.rows.map(x => ({ ...x, kind }))); a = r.next; } return l; };

const { ev, likes } = await own('?kind=ev'), evOf = new Map(ev.map(e => [e.id, e])), loved = new Set(likes), names = new Set(likes.filter(x => !x.startsWith('au:') && x.includes('|')).map(x => { const [a, ...t] = x.split('|'); return nameKey(a) + '|' + songKey(t.join('|')); }));
const gems = await pages('gem'), yts = await pages('yt'), songs = await pages('song'), was = new Map([...gems, ...yts].map(r => [r.kind + r.id, r.plays]));
// Audius: plays, date and artist of every song
for (const part of chunk(gems, 50)) {
  const got = new Map(((await ask('https://api.audius.co/v1/tracks?app_name=niche&' + part.map(r => 'id=' + r.id).join('&'))).data || []).map(t => [t.id, t]));
  for (const r of part) { const t = got.get(r.id), u = (t && t.user) || {}; Object.assign(r, t ? { t: t.title, a: u.name, by: u.id, plays: t.play_count || 0, f: u.follower_count || 0, pub: Date.parse(t.release_date || t.created_at) } : {}, { g0: r.g, g: fold(r.g), gone: !t || t.is_delete || t.is_unlisted || t.is_streamable === false }); }
}
// YouTube: 1 unit per 50 videos. Song book: only the ones under the bar need a second look
const low = songs.filter(r => r.plays < RULE.plays.song && r.tag !== 'indie');
for (const r of songs) Object.assign(r, { score: 0, pub: 0, at: 0, plays: low.includes(r) ? r.plays : Math.max(r.plays || 0, RULE.plays.song) }); // indie songs are finds: small is fine
for (const part of chunk([...yts, ...low], 50)) {
  const got = new Map(((await ask('https://www.googleapis.com/youtube/v3/videos?' + new URLSearchParams({ part: 'status,statistics,snippet', id: part.map(r => r.id).join(','), maxResults: '50', key: KEY }))).items || []).map(v => [v.id, v]));
  for (const r of part) {
    const v = got.get(r.id), s = (v && v.statistics) || {}, pub = v ? Date.parse(v.snippet.publishedAt) : r.pub;
    Object.assign(r, { pub, plays: v ? +s.viewCount || 0 : r.plays, gone: !v || !v.status.embeddable || v.status.privacyStatus === 'private' });
    if (r.kind === 'yt' && v) { r.old = r.score; r.score = meta({ views: r.plays, likes: +s.likeCount || 0, comments: +s.commentCount || 0, subs: r.subs, days: Math.max(1, (now - pub) / DAY) }); }
  }
}
const all = [...gems, ...yts, ...songs];
for (const r of all) { const id = (r.kind === 'gem' ? '' : 'yt') + r.id; r.ev = evOf.get(id); r.liked = !!(r.ev && (r.ev.saves > 0 || r.ev.reps > 0)) || loved.has('au:' + id) || names.has(nameKey(r.a) + '|' + songKey(r.t)); }
const { cut, keep } = judge(all, now), count = (l, f) => l.reduce((o, x) => { const k = f(x); o[k] = (o[k] || 0) + 1; return o; }, {}), stop = unsafe(all, cut, BIG), row = new Map(all.map(r => [r.kind + r.id, r]));
console.log('had', count(all, r => r.kind), 'cut', count(cut, c => c.kind + ' ' + c.why), 'keep', count(keep, r => r.kind), 'liked', all.filter(r => r.liked).length);
console.log('left per genre', count(keep, r => r.kind + ' ' + (r.g || '(none)')));
writeFileSync('trim.json', JSON.stringify({ cut: cut.map(c => { const r = row.get(c.kind + c.id); return { ...c, t: r.t, a: r.a, g: r.g, plays: r.plays, score: r.score, days: Math.round((now - r.pub) / DAY) }; }), keep: keep.map(r => ({ id: r.id, kind: r.kind, t: r.t, a: r.a, g: r.g, plays: r.plays, score: r.score, days: Math.round((now - r.pub) / DAY), liked: r.liked })) }));
if (stop) { console.error('stopped:', stop); if (!DRY) process.exit(1); }
if (DRY) process.exit(0);
const first = [...cut].sort((a, b) => (b.why === 'gone') - (a.why === 'gone')).slice(0, MAX), slim = ({ id, kind }) => ({ id, kind });
const fresh = keep.filter(r => r.kind !== 'song' && (Math.abs(r.plays - was.get(r.kind + r.id)) > Math.max(5, was.get(r.kind + r.id) / 10) || (r.kind === 'yt' && Math.abs(r.score - r.old) >= 2))).map(r => ({ ...slim(r), plays: r.plays, f: r.f, score: r.score, ...(r.kind === 'yt' ? { sticky: blend(r.score, r.ev) } : {}) }));
const folds = keep.filter(r => r.kind === 'gem' && r.g !== r.g0).map(r => ({ ...slim(r), g: r.g0 }));
for (const l of chunk(first.filter(c => c.why === 'gone').map(slim), 500)) await own('', { dead: l });
for (const l of chunk(first.filter(c => c.why !== 'gone').map(slim), 500)) await own('', { cut: l });
for (const l of chunk(fresh, 300)) await own('', { fresh: l });
for (const l of chunk(folds, 300)) await own('', { folds: l });
console.log('cut now', first.length, 'of', cut.length, 'new numbers', fresh.length, 'genres fixed', folds.length, 'left', JSON.stringify(await own('', { last: true })));
