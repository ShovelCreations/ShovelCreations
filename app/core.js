// Pure app logic (no DOM): user data, merging, play queue. Unit-tested in tests/app.test.js.
export const LIMITS = { likes: 1000, recent: 50, playlists: 200, perList: 500 };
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
export function noteSkip(d, track, frac) {
  if (!track || !(frac < 0.3)) return false;
  const s = d.skips || {}, o = s[track.id] || { n: 0 };
  s[track.id] = { n: o.n + 1, g: track.g || '', aid: track.aid || '', tags: (track.tags || []).slice(0, 6), at: Date.now() };
  const keys = Object.keys(s); if (keys.length > 300) keys.sort((x, y) => s[x].at - s[y].at).slice(0, keys.length - 300).forEach(k => delete s[k]);
  d.skips = s; return true;
}
// taste weights from real history: like +3, play +1 (newer counts more), skip -2 per skip
export function taste(d) {
  const w = { g: {}, a: {}, tag: {} }, add = (t, x) => {
    if (t.g) w.g[t.g] = (w.g[t.g] || 0) + x;
    if (t.aid) w.a[t.aid] = (w.a[t.aid] || 0) + x;
    for (const k of t.tags || []) w.tag[k] = (w.tag[k] || 0) + x / 2;
  };
  for (const t of d.likes || []) add(t, 3);
  (d.recent || []).forEach((t, i) => add(t, 1 - i / 100));
  for (const s of Object.values(d.skips || {})) add(s, -2 * s.n);
  for (const g of d.genres || []) w.g[g] = (w.g[g] || 0) + 1;
  return w;
}
export const scoreTrack = (w, t) => (w.g[t.g] || 0) + (w.a[t.aid] || 0) + (t.tags || []).reduce((s, k) => s + (w.tag[k] || 0), 0);
// rank candidates for "Made for you": drop liked + twice-skipped, best score first, max 3 per artist
// opts.fresh: push down songs played lately; opts.jitter + opts.rnd: random nudge so rows change each visit
export function rankRecs(tracks, d, max = 40, opts = {}) {
  const w = taste(d), liked = new Set((d.likes || []).map(t => t.id)), sk = d.skips || {}, per = {}, out = [];
  const heard = new Set(opts.fresh ? (d.recent || []).slice(0, 50).map(t => t.id) : []), rnd = opts.rnd || Math.random, j = opts.jitter || 0;
  const list = tracks.filter(t => !liked.has(t.id) && !((sk[t.id] || {}).n >= 2)).map((t, i) => ({ t, s: scoreTrack(w, t) - i / 1000 - (heard.has(t.id) ? 3 : 0) + (j ? rnd() * j : 0) }));
  list.sort((x, y) => y.s - x.s);
  for (const { t } of list) { if (out.length >= max) break; per[t.aid] = (per[t.aid] || 0) + 1; if (per[t.aid] <= 3) out.push(t); }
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
