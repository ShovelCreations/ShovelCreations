// Pure app logic (no DOM): user data, merging, play queue. Unit-tested in tests/app.test.js.
export const LIMITS = { likes: 1000, recent: 50, playlists: 200, perList: 500, follows: 500 };
export const fmt = s => { s = Math.max(0, Math.floor(Number(s) || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
export const emptyData = () => ({ v: 1, onboarded: false, genres: [], likes: [], playlists: [], recent: [], t: 0 });
export const slim = t => ({ id: String(t.id), t: t.t, a: t.a, aid: t.aid || '', art: t.art || '', d: t.d || 0, g: t.g || '', m: t.m || '', tags: (t.tags || []).slice(0, 6), ...(t.yt ? { yt: String(t.yt) } : {}) });
export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function fixData(d) {
  const e = emptyData(); if (!d || typeof d !== 'object') return e;
  return { ...e, ...d, genres: Array.isArray(d.genres) ? d.genres : [], likes: Array.isArray(d.likes) ? d.likes : [], playlists: Array.isArray(d.playlists) ? d.playlists : [], recent: Array.isArray(d.recent) ? d.recent : [] };
}
export const isLiked = (d, id) => d.likes.some(t => t.id === String(id));
export function toggleLike(d, track) {
  const i = d.likes.findIndex(t => t.id === String(track.id));
  if (i >= 0) { d.likes.splice(i, 1); d.unliked = { ...(d.unliked || {}), [track.id]: Date.now() }; return false; }
  d.likes.unshift({ ...slim(track), at: Date.now() }); d.likes.length = Math.min(d.likes.length, LIMITS.likes);
  if (d.unliked) delete d.unliked[track.id];
  return true;
}
// followed artists: { id, a (name), art, at }; unfollowed keeps a time so a merge can't bring one back
export const isFollowing = (d, aid) => (d.follows || []).some(x => x.id === String(aid));
export function toggleFollow(d, ar) {
  const id = String(ar.id), fs = d.follows || [], i = fs.findIndex(x => x.id === id);
  if (i >= 0) { const at = fs.splice(i, 1)[0].at || 0; d.follows = fs; d.unfollowed = { ...(d.unfollowed || {}), [id]: Math.max(Date.now(), at + 1) }; return false; } // always later than the follow
  d.follows = [{ id, a: String(ar.a || '').slice(0, 120), art: ar.art || '', at: Date.now() }, ...fs].slice(0, LIMITS.follows);
  if (d.unfollowed) delete d.unfollowed[id];
  return true;
}
// recent searches: newest first, no repeats, max 8
export const pushSearch = (d, q) => { q = String(q || '').trim().slice(0, 80); if (q.length < 2) return; d.searches = [q, ...(d.searches || []).filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, 8); };
export function pushRecent(d, track) {
  d.recent = [{ ...slim(track), at: Date.now() }, ...d.recent.filter(t => t.id !== String(track.id))].slice(0, LIMITS.recent);
}
export function addToPlaylist(pl, track) {
  if (pl.tracks.some(t => t.id === String(track.id))) return false;
  if (pl.tracks.length >= LIMITS.perList) return false;
  pl.tracks.push(slim(track)); pl.t = Date.now(); return true;
}
export function moveItem(arr, from, to) { if (to < 0 || to >= arr.length) return arr; const [x] = arr.splice(from, 1); arr.splice(to, 0, x); return arr; }
// skip = user hit next before 30% of the song; remembered per track (newest 300)
const memo = (d, key, track, extra) => {
  const s = d[key] || {}, o = s[track.id] || { n: 0 };
  s[track.id] = { n: o.n + 1, g: track.g || '', m: track.m || '', aid: track.aid || '', tags: (track.tags || []).slice(0, 6), at: Date.now(), ...extra };
  const keys = Object.keys(s); if (keys.length > 300) keys.sort((x, y) => s[x].at - s[y].at).slice(0, keys.length - 300).forEach(k => delete s[k]);
  d[key] = s; return true;
};
export function noteSkip(d, track, frac) { return !!track && frac < 0.3 && memo(d, 'skips', track); }
// full play = listened to 80%+ of the song (or it ended); remembered per track (newest 300)
export function notePlay(d, track, frac) { return !!track && frac >= 0.8 && memo(d, 'plays', track); }
// taste weights from real history: like +3, full play +1.5 each (max 3), started play +0.5 (newer counts more), skip -2 each, onboarding genre +1
export function taste(d) {
  const w = { g: {}, a: {}, m: {}, tag: {} }, add = (t, x) => {
    if (t.g) w.g[t.g] = (w.g[t.g] || 0) + x;
    if (t.aid) w.a[t.aid] = (w.a[t.aid] || 0) + x;
    if (t.m) w.m[t.m] = (w.m[t.m] || 0) + x;
    for (const k of t.tags || []) w.tag[k] = (w.tag[k] || 0) + x / 2;
  };
  const sk = d.skips || {};
  for (const t of d.likes || []) add(t, 3);
  for (const p of Object.values(d.plays || {})) add(p, 1.5 * Math.min(3, p.n));
  (d.recent || []).forEach((t, i) => { if (!sk[t.id]) add(t, 0.5 * (1 - i / 100)); }); // a skipped song is not a play
  for (const s of Object.values(sk)) add(s, -2 * s.n);
  for (const s of d.seeds || []) add(s, s.x || 2); // artists they picked at sign up, or that their YouTube showed
  for (const g of d.genres || []) w.g[g] = (w.g[g] || 0) + 1;
  for (const x of d.follows || []) w.a[x.id] = (w.a[x.id] || 0) + 4; // following = a strong "more of this artist"
  return w;
}
// genre picks the shelf; artist, mood and tags pick the song (each damped so one huge weight can't drown the rest)
const damp = x => Math.sign(x) * Math.log1p(Math.abs(x));
export const scoreTrack = (w, t) => damp(w.g[t.g] || 0) + 1.5 * damp(w.a[t.aid] || 0) + 1.5 * damp(w.m[t.m] || 0) + damp((t.tags || []).reduce((s, k) => s + (w.tag[k] || 0), 0));
const topKeys = (o, n) => Object.entries(o).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]).slice(0, n).map(x => x[0]);
// what to ask the server for: genres within reach of the best one (falls back to onboarding picks), top moods, favourite artists
export function recsQuery(d) {
  const w = taste(d), g = topKeys(w.g, 4), best = w.g[g[0]] || 0;
  return { g: g.length ? g.filter(x => w.g[x] >= best * 0.3) : (d.genres || []).slice(0, 4), m: topKeys(w.m, 2), a: topKeys(w.a, 12).filter(x => !/^yc/.test(x)).slice(0, 3) };
}
export const recsUrl = (q, r) => `/api/m/recs?g=${encodeURIComponent(q.g.join(','))}&m=${(q.m || []).join(',')}&a=${q.a.join(',')}&r=${r}`;
// artists the listener has met in any way
export const knownArtists = d => new Set([...(d.likes || []), ...(d.recent || []), ...Object.values(d.plays || {}), ...Object.values(d.skips || {})].map(t => t.aid).filter(Boolean));
// rank candidates for "Made for you": drop liked + twice-skipped, best score first, max 3 per artist
// opts.fresh: push down songs heard lately; opts.explore: share of slots for artists never heard; opts.jitter + opts.rnd: random nudge so rows change each visit
export function rankRecs(tracks, d, max = 40, opts = {}) {
  const w = taste(d), liked = new Set((d.likes || []).map(t => t.id)), sk = d.skips || {}, per = {}, out = [];
  const heard = new Set(opts.fresh ? [...(d.recent || []).map(t => t.id), ...Object.keys(d.plays || {}), ...Object.keys(sk)] : []), rnd = opts.rnd || Math.random, j = opts.jitter || 0;
  const known = knownArtists(d), ex = opts.explore || 0, drop = opts.drop || 0.001; // drop = how much the server's own order counts
  const list = tracks.filter(t => !liked.has(t.id) && !((sk[t.id] || {}).n >= 2)).map((t, i) => ({ t, s: scoreTrack(w, t) - i * drop - (heard.has(t.id) ? 3 : 0) + (j ? rnd() * j : 0) }));
  list.sort((x, y) => y.s - x.s);
  // discovery slots: a share `ex` of the list goes to the best songs by artists the listener never met (when there are any)
  const fresh = list.filter(x => !known.has(x.t.aid)), old = list.filter(x => known.has(x.t.aid));
  let nf = 0;
  while (out.length < max && (fresh.length || old.length)) {
    const due = Math.floor((out.length + 1) * ex) > nf, src = fresh.length && (due || !old.length || fresh[0].s > old[0].s) ? fresh : old, { t } = src.shift();
    per[t.aid] = (per[t.aid] || 0) + 1; if (per[t.aid] > 3) continue;
    out.push(t); if (src === fresh) nf++;
  }
  return spread(out);
}
// keep order, but never the same artist twice in a row when another choice exists
export function spread(ts) {
  const rest = ts.slice(), out = [];
  while (rest.length) { const last = out.length ? out[out.length - 1].aid : null, i = rest.findIndex(t => t.aid !== last); out.push(rest.splice(i < 0 ? 0 : i, 1)[0]); }
  return out;
}
export const topGenres =(tracks, n = 3) => Object.entries(tracks.reduce((m, t) => (t.g && (m[t.g] = (m[t.g] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);

// merge two copies of user data (other device wrote first): newest wins per item, nothing silently lost
export function mergeData(local, remote) {
  const a = fixData(local), b = fixData(remote), out = { ...b, ...a };
  const unliked = { ...(b.unliked || {}), ...(a.unliked || {}) };
  const likes = new Map();
  for (const t of [...a.likes, ...b.likes]) if (!likes.has(t.id)) likes.set(t.id, t);
  out.likes = [...likes.values()].filter(t => !(unliked[t.id] > (t.at || 0))).sort((x, y) => (y.at || 0) - (x.at || 0)).slice(0, LIMITS.likes);
  out.unliked = unliked;
  const gone = { ...(b.deleted || {}), ...(a.deleted || {}) }, pls = new Map();
  for (const p of [...a.playlists, ...b.playlists]) { const o = pls.get(p.id); if (!o || (p.t || 0) > (o.t || 0)) pls.set(p.id, p); }
  out.playlists = [...pls.values()].filter(p => !gone[p.id]).sort((x, y) => (x.created || 0) - (y.created || 0));
  out.deleted = gone;
  const rec = new Map();
  for (const t of [...a.recent, ...b.recent].sort((x, y) => (y.at || 0) - (x.at || 0))) if (!rec.has(t.id)) rec.set(t.id, t);
  out.recent = [...rec.values()].slice(0, LIMITS.recent);
  out.skips = { ...(b.skips || {}), ...(a.skips || {}) };
  out.plays = { ...(b.plays || {}), ...(a.plays || {}) };
  const unf = { ...(b.unfollowed || {}), ...(a.unfollowed || {}) }, fol = new Map();
  for (const x of [...(a.follows || []), ...(b.follows || [])]) if (!fol.has(x.id)) fol.set(x.id, x);
  out.follows = [...fol.values()].filter(x => !(unf[x.id] > (x.at || 0))).sort((x, y) => (y.at || 0) - (x.at || 0)).slice(0, LIMITS.follows);
  out.unfollowed = unf;
  out.onboarded = a.onboarded || b.onboarded;
  out.genres = a.genres.length ? a.genres : b.genres;
  return out;
}

export function shuffled(arr, rnd = Math.random) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// play queue: items = play order, orig = list order (for un-shuffle)
export class Queue {
  constructor() { this.items = []; this.orig = []; this.pos = -1; this.shuffle = false; this.repeat = 'off'; this.ctx = ''; }
  set(tracks, start = 0, ctx = '') {
    this.orig = tracks.slice(); this.ctx = ctx;
    const cur = this.orig[start];
    if (this.shuffle && cur) { this.items = [cur, ...shuffled(this.orig.filter((_, i) => i !== start))]; this.pos = 0; }
    else { this.items = this.orig.slice(); this.pos = cur ? start : -1; }
    return this.cur();
  }
  cur() { return this.items[this.pos] || null; }
  next(auto = false) {
    if (!this.items.length) return null;
    if (auto && this.repeat === 'one') return this.cur();
    if (this.pos + 1 < this.items.length) { this.pos++; return this.cur(); }
    if (this.repeat === 'off') return null;
    if (this.shuffle) { const c = this.cur(); this.items = [...shuffled(this.items.filter(x => x !== c)), c]; }
    this.pos = 0; return this.cur();
  }
  prev() {
    if (!this.items.length) return null;
    if (this.pos > 0) this.pos--; else if (this.repeat === 'all') this.pos = this.items.length - 1;
    return this.cur();
  }
  setShuffle(on) {
    const c = this.cur(); this.shuffle = !!on;
    if (!c) return;
    if (on) { this.items = [c, ...shuffled(this.items.filter(x => x !== c))]; this.pos = 0; }
    else { this.items = this.orig.slice(); this.pos = Math.max(0, this.items.indexOf(c)); }
  }
  cycleRepeat() { this.repeat = { off: 'all', all: 'one', one: 'off' }[this.repeat]; return this.repeat; }
  playNext(t) {
    const c = this.cur(); this.items.splice(this.pos + 1, 0, t);
    const oi = c ? this.orig.indexOf(c) : -1; this.orig.splice(oi + 1, 0, t);
    if (this.pos < 0) this.pos = 0;
  }
  enqueue(t) { this.items.push(t); this.orig.push(t); if (this.pos < 0) this.pos = 0; }
  upcoming() { return this.items.slice(this.pos + 1); }
  removeUpcoming(k) { const t = this.items[this.pos + 1 + k]; if (!t) return; this.items.splice(this.pos + 1 + k, 1); const oi = this.orig.indexOf(t); if (oi >= 0) this.orig.splice(oi, 1); }
  jump(k) { if (this.pos + 1 + k < this.items.length) this.pos += 1 + k; return this.cur(); }
}
// "Made for you" settings shared by the app and scripts/evalrecs.mjs
export const MIX = { fresh: true, explore: 0.6, jitter: 1 };
// "New artists for you": best taste match per artist the listener never met, one song each
export function newArtists(tracks, d, n = 12, skip = new Set()) {
  const w = taste(d), known = knownArtists(d), liked = new Set((d.likes || []).map(t => t.id)), seen = new Set();
  return tracks.filter(t => t.aid && !known.has(t.aid) && !liked.has(t.id) && !skip.has(t.id)).map((t, i) => ({ t, s: scoreTrack(w, t) - i / 1000 }))
    .sort((x, y) => y.s - x.s).filter(({ t }) => { const k = nameKey(t.a) || t.aid; return !seen.has(t.aid) && !seen.has(k) && seen.add(t.aid).add(k); }).slice(0, n).map(x => x.t);
}
// mood chips for search: the listener's own top moods first, then the rest (Audius mood names)
export const MOODS = ['Peaceful', 'Upbeat', 'Energizing', 'Romantic', 'Melancholy', 'Easygoing', 'Fiery', 'Cool', 'Sentimental', 'Empowering', 'Aggressive', 'Brooding', 'Sensual', 'Yearning', 'Tender', 'Excited', 'Gritty', 'Defiant', 'Sophisticated', 'Stirring', 'Rowdy', 'Serious'];
export const moodChips = (d, n = 12) => [...new Set([...topKeys(taste(d).m, 3).filter(m => MOODS.includes(m)), ...MOODS])].slice(0, n);
// onboarding taste test, one clip at a time. answers = [{ t, love }]. Never one artist twice.
// After a love: another song of that mood + genre (max 3 per mood). Otherwise: a mood not tried yet, taking turns between genres.
export function nextTaste(tracks, genres = [], answers = []) {
  const shown = new Set(answers.map(a => a.t.id)), artists = new Set(answers.map(a => a.t.aid)), tried = new Set(answers.map(a => a.t.m));
  const per = m => answers.filter(a => a.t.m === m).length, free = tracks.filter(t => t.aid && !shown.has(t.id) && !artists.has(t.aid));
  const last = answers[answers.length - 1];
  if (last && last.love && last.t.m && per(last.t.m) < 3) { const t = free.find(x => x.m === last.t.m && x.g === last.t.g) || free.find(x => x.m === last.t.m); if (t) return t; }
  const gs = genres.length ? genres : [null], g = gs[answers.length % gs.length], fresh = x => x.m && !tried.has(x.m);
  // most common untried mood in this genre first: few clips, so ask about the likely moods
  const n = {}, na = {}; for (const x of tracks) if (!g || x.g === g) { if (x.m) n[x.m] = (n[x.m] || 0) + 1; na[x.aid] = (na[x.aid] || 0) + 1; }
  const sc = x => n[x.m] + 2 * na[x.aid], best = free.filter(x => fresh(x) && (!g || x.g === g)).sort((x, y) => sc(y) - sc(x))[0];
  return best || free.find(fresh) || free.find(x => answers.some(a => a.love && a.t.m === x.m) && per(x.m) < 3) || free[0] || null;
}
// run the whole test with a judge (tests + eval): returns the answers in order
export function tasteTest(tracks, genres, n = 10, love = () => false) {
  const answers = [];
  for (let t; answers.length < n && (t = nextTaste(tracks, genres, answers));) answers.push({ t, love: !!love(t) });
  return answers;
}
// Digger Toss: endless swipe deck. Leans toward moods/genres swiped right and away from left;
// every 4th card explores a mood not tried yet. No repeats, no liked songs, no YouTube (embed-only), no artist twice in 6 cards.
// old = ids already swiped in past sessions (never shown again); rnd breaks ties so the deck differs each time
export function nextToss(pool, d, answers = [], old = new Set(), rnd = Math.random) {
  const seen = new Set(answers.map(a => a.t.id)), near = new Set(answers.slice(-6).map(a => a.t.aid)), w = {};
  for (const a of answers.slice(-20)) for (const k of ['m:' + a.t.m, 'g:' + a.t.g]) w[k] = (w[k] || 0) + (a.love ? 1 : -0.7);
  const explore = answers.length % 4 === 3;
  let best = null, bs = -Infinity;
  for (const t of pool) {
    if (!t || t.yt || seen.has(t.id) || old.has(t.id) || isLiked(d, t.id) || (t.aid && near.has(t.aid))) continue;
    const s = (explore ? -Math.abs(w['m:' + t.m] || 0) : (w['m:' + t.m] || 0) + 0.5 * (w['g:' + t.g] || 0)) + rnd() * 0.4;
    if (s > bs) { best = t; bs = s; }
  }
  return best;
}
// top moods the listener swiped right on (for the "your taste" line)
export function tossTaste(answers, n = 3) {
  const c = {}; for (const a of answers) if (a.love && a.t.m) c[a.t.m] = (c[a.t.m] || 0) + 1;
  return Object.entries(c).sort((x, y) => y[1] - x[1]).slice(0, n).map(e => e[0]);
}
// apply the answers: love = like, pass = a skip (teaches what to avoid)
export function applyTaste(d, answers) { for (const a of answers.slice().reverse()) a.love ? isLiked(d, a.t.id) || toggleLike(d, a.t) : noteSkip(d, a.t, 0); return d; }

// ---------- known hits + YouTube taste ----------
// one key per artist, whatever the channel is called: "Drake - Topic", "DrakeVEVO" and "Drake" all give "drake"
export const nameKey = s => String(s || '').replace(/\s+-\s+Topic$/i, '').replace(/VEVO$/i, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\$/g, 's').toLowerCase().replace(/\s+official(\s+(channel|artist channel))?$/, '').replace(/[^\p{L}\p{N}]+/gu, '');
const NOISE = /\s*[([][^)\]]*\b(official|video|audio|lyrics?|visuali[sz]er|hd|hq|4k|remaster(ed)?|explicit|clip|mv|m\/v)\b[^)\]]*[)\]]/gi;
// "Drake - God's Plan (Official Music Video)" from channel "DrakeVEVO" -> { t: "God's Plan", a: 'Drake' }
export function cleanSong(title, channel) {
  const ch = String(channel || '').replace(/\s+-\s+Topic$/i, '').replace(/VEVO$/i, '').trim();
  const s = String(title || '').replace(NOISE, '').replace(/\s*[|]\s*official.*$/i, '').replace(/\s+(official\s+)?(music\s+|lyrics?\s+)?(video|audio|visuali[sz]er)\s*$/i, '').replace(/\s+/g, ' ').trim();
  const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(s), strip = x => x.replace(/^["“'‘]+(.*?)["”'’]+$/, '$1').trim();
  if (m && !/ - Topic$/i.test(channel || '')) {
    const me = nameKey(ch), back = m[2].replace(/\s*[([].*$/, '').trim(); // "Numb – Linkin Park": the artist comes last
    if (me && nameKey(back) === me && nameKey(m[1]) !== me) return { t: strip(m[1]), a: back };
    return { t: strip(m[2]), a: m[1].trim() };
  }
  const mine = ch && s.toLowerCase().startsWith(ch.toLowerCase()) && /^(?:\s*[-–—:|]\s*|\s+(?=["“'‘]))(.+)$/.exec(s.slice(ch.length)); // "pupsies- misery.", "pupsies 'misery.'"
  if (mine) return { t: strip(mine[1]), a: ch };
  const own = /^(.+?):\s+(.+)$/.exec(s); // "Metallica: One"
  return { t: strip(own && nameKey(own[1]) === nameKey(ch) ? own[2] : s), a: ch };
}
// YouTube's topic links (".../wiki/Hip_hop_music") -> our genre names
const TOPICS = [[/hip_hop/i, 'Hip-Hop/Rap'], [/rhythm_and_blues|soul_music/i, 'R&B/Soul'], [/electronic/i, 'Electronic'], [/independent|alternative/i, 'Alternative'], [/rock|metal/i, 'Rock'], [/latin|reggaeton/i, 'Latin'], [/country|folk/i, 'Folk'], [/jazz/i, 'Jazz'], [/pop_music/i, 'Pop']];
export const topicGenre = urls => { const l = (urls || []).join(' '), x = TOPICS.find(p => p[0].test(l)); return x ? x[1] : ''; };
// taste read from a Google account: likes = videos.list items, songs = playlist items on artist channels, subs = channel names, artists = /api/m/hit-artists
export function ytTaste({ likes = [], songs = [], subs = [] }, artists = []) {
  const known = new Map(artists.map(a => [a.an, a])), n = new Map(), tracks = [], ids = new Set();
  const hit = (an, a, g, x) => { if (!an) return; const o = n.get(an) || { an, a, g, x: 0 }; o.x += x; if (!o.g) o.g = g; n.set(an, o); };
  const song = (vid, title, ch, g, d) => {
    if (!vid || ids.has(vid)) return; const c = cleanSong(title, ch); let k = known.get(nameKey(c.a)) || known.get(nameKey(ch));
    const an = k ? k.an : nameKey(c.a) || nameKey(ch); ids.add(vid); hit(an, k ? k.name : c.a, k ? k.g : g, 1);
    tracks.push({ id: 'yt' + vid, yt: vid, t: c.t, a: k ? k.name : c.a, aid: k ? 'yc' + k.ch : '', art: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`, d: d || 0, g: k ? k.g : g, m: '', tags: k && k.sc ? [k.sc] : [] });
  };
  for (const v of likes) { const s = v.snippet || {}; if (s.categoryId !== '10' || (v.status && v.status.embeddable === false)) continue; song(v.id, s.title, s.channelTitle, topicGenre((v.topicDetails || {}).topicCategories)); }
  for (const s of songs) if (known.has(nameKey(s.ch)) || / - Topic$|VEVO$/.test(s.ch || '')) song(s.vid, s.title, s.ch, '');
  for (const s of subs) { const k = known.get(nameKey(s)); if (k) hit(k.an, k.name, k.g, 1.5); }
  const seeds = [...n.values()].sort((x, y) => y.x - x.x).slice(0, 40).map(o => seedOf(known.get(o.an) || { an: o.an, name: o.a, g: o.g }, Math.min(3, o.x)));
  return { seeds, tracks: tracks.slice(0, LIMITS.perList), genres: Object.entries(seeds.reduce((m, s) => (s.g && (m[s.g] = (m[s.g] || 0) + s.x), m), {})).sort((x, y) => y[1] - x[1]).slice(0, 4).map(x => x[0]) };
}
// an artist the listener told us about (picked at sign up, or found in their YouTube); x = how sure we are
export const seedOf = (a, x = 2) => ({ an: a.an, a: a.name, aid: a.ch ? 'yc' + a.ch : '', g: a.g || '', tags: a.sc ? [a.sc] : [], x });
export const addSeeds = (d, seeds) => { const m = new Map([...(d.seeds || []), ...seeds].map(s => [s.an, s])); d.seeds = [...m.values()].slice(-60); };
// ask the server for hits by: favourite artists (names + channels), scenes and genres
export function hitsUrl(d, r) {
  const w = taste(d), enc = l => l.filter(x => !x.includes(',')).map(encodeURIComponent).join(',');
  const n = (d.seeds || []).slice().sort((x, y) => y.x - x.x).slice(0, 12).map(s => s.an), c = topKeys(w.a, 12).filter(x => /^yc/.test(x)).slice(0, 6).map(x => x.slice(2));
  const sc = {}, yt = t => t.yt && (t.tags || []).slice(0, 1).forEach(k => { sc[k] = (sc[k] || 0) + 1; }); // styles come from known artists and songs only
  for (const s of d.seeds || []) for (const k of s.tags || []) sc[k] = (sc[k] || 0) + (s.x || 2);
  (d.likes || []).forEach(yt); (d.recent || []).slice(0, 30).forEach(yt);
  return `/api/m/hits?g=${enc(recsQuery(d).g)}&n=${enc(n)}&c=${c.join(',')}&sc=${enc(topKeys(sc, 5))}&r=${r}`;
}
// how much of the mix is known songs: starts at 3 in 4, then follows what this listener plays, likes and skips
export function hitShare(d) {
  let y = 6, n = 8; const add = (t, x) => { n += x; if ((t.yt || /^yt/.test(t.id || '')) && !(t.f > 0 && t.f <= 1e6)) y += x; }; // small and mid-size YouTube channels are finds, not hits
  for (const t of d.likes || []) add(t, 1);
  for (const [id, p] of Object.entries(d.plays || {})) add({ id }, Math.min(3, p.n) / 2);
  for (const [id, s] of Object.entries(d.skips || {})) { n += s.n / 2; if (!/^yt/.test(id)) y += s.n / 2; }
  return Math.max(0.2, Math.min(0.85, y / n));
}
// "Made for you": known songs and small-artist finds woven together; a hit opens the mix while hits are the bigger half
// open = songs at the top that are hits only (newcomers decide in the first few)
export const hitsFirst = d => hitShare(d) < 0.5 ? 0 : Math.max(0, 8 - Object.keys(d.plays || {}).length);
const OTHER = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;
const SPAM = /trending|haryanvi|bhojpuri|folk song|\bnew\b.*\bsongs?\b|\bsongs? 20\d\d|\|.*\||#\w+.*#\w+/i;
// finds that read as spam, or are in an alphabet this listener never played, stay out of the mix
export function cleanFinds(finds, d) {
  const other = [...(d.likes || []), ...(d.recent || [])].some(t => OTHER.test(`${t.t} ${t.a}`)) || (d.seeds || []).some(s => OTHER.test(s.a || ''));
  return finds.filter(t => !SPAM.test(t.t) && (other || !OTHER.test(`${t.t} ${t.a}`)));
}
export function blendMix(hits, finds, share, max = 40, open = 0) {
  // every favourite artist shows up early: each repeat of an artist waits 5 places
  const n = {}, turn = l => l.map((t, i) => [t, i + 5 * ((n[t.aid] = (n[t.aid] || 0) + 1) - 1)]).sort((x, y) => x[1] - y[1]).map(x => x[0]);
  const h = turn(hits), f = finds.slice(), out = [], seen = new Set(); let nh = 0;
  while (out.length < max && (h.length || f.length)) {
    const k = out.length - open + 1, want = k < 1 ? Infinity : share >= 0.5 ? Math.ceil(k * share) : Math.floor(k * share);
    const src = h.length && (nh < want || !f.length) ? h : f.length ? f : h, t = src.shift();
    if (seen.has(t.id)) continue; seen.add(t.id); out.push(t); if (src === h && k > 0) nh++;
  }
  return spread(out);
}
