/* Niche core: previews, sign-ins, recommender and rows. Pure logic, shared by the app and node tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NicheCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const CAP = 1000, DAY = 864e5;

  /* ---------- free previews: Apple's iTunes Search API (no key) ---------- */
  function itunesSearchUrl(term, limit = 25, callback) {
    const p = new URLSearchParams({ term: String(term || ''), entity: 'song', limit: String(limit), country: 'US' });
    if (callback) p.set('callback', callback);
    return 'https://itunes.apple.com/search?' + p.toString();
  }
  function pickPreview(results, title, by) {
    const norm = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const a = norm(by).slice(0, 6), t = norm(title).slice(0, 6);
    const ok = (results || []).filter(r => r && r.previewUrl);
    return ok.find(r => norm(r.artistName).includes(a) && norm(r.trackName).includes(t)) ||
      ok.find(r => norm(r.artistName).includes(a)) || null;
  }

  // Best match for a song even without a preview (used for cover art): artist must match.
  function pickTrack(results, title, by) {
    const norm = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const a = norm(by).slice(0, 6), t = norm(title).slice(0, 6);
    const ok = (results || []).filter(r => r && norm(r.artistName).includes(a));
    return ok.find(r => norm(r.trackName).includes(t)) || ok[0] || null;
  }
  // iTunes artwork comes as 100x100; the same URL serves any size.
  function coverUrl(r, size = 300) {
    const u = (r && (r.artworkUrl100 || r.artworkUrl60)) || '';
    return u ? u.replace(/\d+x\d+(bb)?\./, size + 'x' + size + 'bb.').replace(/['"()\\]/g, '') : '';
  }

  /* ---------- sign-ins: 7 music services, YouTube as the free fallback ---------- */
  // flow: pkce = auth code + PKCE in the browser; token = implicit token; musickit = Apple's JS SDK.
  const PROVIDERS = {
    spotify: { name: 'Spotify', flow: 'pkce', auth: 'https://accounts.spotify.com/authorize', token: 'https://accounts.spotify.com/api/token', scope: 'user-read-email user-top-read user-library-read' },
    apple: { name: 'Apple Music', flow: 'musickit', sdk: 'https://js-cdn.music.apple.com/musickit/v3/musickit.js', idKey: 'appleDeveloperToken' },
    ytmusic: { name: 'YouTube Music', flow: 'token', auth: 'https://accounts.google.com/o/oauth2/v2/auth', scope: 'https://www.googleapis.com/auth/youtube.readonly', idKey: 'google' },
    soundcloud: { name: 'SoundCloud', flow: 'pkce', auth: 'https://secure.soundcloud.com/authorize', token: 'https://secure.soundcloud.com/oauth/token', scope: '' },
    amazon: { name: 'Amazon Music', flow: 'token', auth: 'https://www.amazon.com/ap/oa', scope: 'profile' },
    deezer: { name: 'Deezer', flow: 'token', auth: 'https://connect.deezer.com/oauth/auth.php', scope: 'basic_access,email,listening_history', idParam: 'app_id', scopeParam: 'perms' },
    tidal: { name: 'Tidal', flow: 'pkce', auth: 'https://login.tidal.com/authorize', token: 'https://auth.tidal.com/v1/oauth2/token', scope: 'user.read collection.read' }
  };
  // Niche account login: name, email and photo only (no Google review needed). Music access stays separate above.
  const LOGIN = { google: { name: 'Google', flow: 'id', auth: 'https://accounts.google.com/o/oauth2/v2/auth', scope: 'openid email profile', idKey: 'google' } };
  const FALLBACK = { key: 'youtube', name: 'YouTube', flow: 'none', search: q => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q) };

  const clientIdFor = (key, config) => {
    const p = PROVIDERS[key] || LOGIN[key]; if (!p || !config) return '';
    if (p.idKey === 'appleDeveloperToken') return config.appleDeveloperToken || '';
    return ((config.clientIds || {})[p.idKey || key] || '').trim();
  };
  const isConfigured = (key, config) => !!clientIdFor(key, config);
  // The service to sign in with, or the YouTube fallback when its OAuth ID isn't set yet.
  function resolveProvider(key, config) {
    const p = PROVIDERS[key] || LOGIN[key];
    if (p && isConfigured(key, config)) return Object.assign({ key }, p);
    return Object.assign({ wanted: key || null }, FALLBACK);
  }
  function buildAuthUrl(key, config, opts = {}) {
    const p = PROVIDERS[key] || LOGIN[key], id = clientIdFor(key, config);
    if (!p || !id || p.flow === 'musickit') return null;
    const q = new URLSearchParams();
    q.set(p.idParam || 'client_id', id);
    q.set('redirect_uri', opts.redirectUri || config.redirectUri || '');
    if (p.scope) q.set(p.scopeParam || 'scope', p.scope);
    q.set('state', opts.state || '');
    if (p.flow === 'pkce') {
      q.set('response_type', 'code'); q.set('code_challenge_method', 'S256'); q.set('code_challenge', opts.codeChallenge || '');
    } else if (p.flow === 'id') { q.set('response_type', 'id_token'); q.set('nonce', opts.nonce || ''); q.set('prompt', 'select_account'); }
    else q.set('response_type', 'token');
    return p.auth + '?' + q.toString();
  }
  // Read ?code=… or #access_token=… after the service sends the user back.
  function parseCallback(href) {
    const u = new URL(href), h = new URLSearchParams(u.hash.replace(/^#/, ''));
    const get = k => u.searchParams.get(k) || h.get(k);
    if (get('error')) return { error: get('error'), state: get('state') };
    if (get('access_token')) return { token: get('access_token'), idToken: get('id_token') || null, state: get('state'), expiresIn: +(get('expires_in') || 3600) };
    if (get('id_token')) return { idToken: get('id_token'), state: get('state') };
    if (get('code')) return { code: get('code'), state: get('state') };
    return null;
  }
  const b64url = buf => {
    let s = ''; new Uint8Array(buf).forEach(b => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  function randomVerifier(len = 64) {
    const a = new Uint8Array(len); crypto.getRandomValues(a);
    const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
    return Array.from(a, x => c[x % c.length]).join('');
  }
  async function pkceChallenge(verifier) {
    return b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  }

  /* ---------- recommender: genre affinity, listen time, skips, explore mix ---------- */
  const HALF_LIFE = 14 * DAY; // old taste fades
  function newProfile() { return { genres: {}, artists: {}, heard: {}, skips: {}, updated: 0 }; }
  function decayAll(prof, now) {
    if (!prof.updated) { prof.updated = now; return; }
    const f = Math.pow(0.5, Math.max(0, now - prof.updated) / HALF_LIFE);
    for (const m of [prof.genres, prof.artists]) for (const k in m) m[k] *= f;
    prof.updated = now;
  }
  // Signal from one event. Listen share counts most, like watch time on YouTube.
  function eventWeight(ev) {
    const dur = ev.duration > 0 ? ev.duration : 30, secs = Math.max(0, ev.seconds || 0);
    const share = Math.min(1, secs / dur);
    switch (ev.type) {
      case 'listen': return 0.2 + 1.8 * share;            // 0.2 … 2.0
      case 'skip': return secs < 5 ? -1.5 : secs < 15 ? -0.8 : -0.2; // early skips hurt most
      case 'save': return 2.5;
      case 'repost': return 3.5;
      default: return 0;
    }
  }
  function recordEvent(prof, item, ev, now = Date.now()) {
    decayAll(prof, now);
    const w = eventWeight(ev);
    prof.genres[item.sub] = (prof.genres[item.sub] || 0) + w;
    prof.artists[item.by] = (prof.artists[item.by] || 0) + w * 0.6;
    prof.heard[item.id] = (prof.heard[item.id] || 0) + (ev.seconds || 0);
    if (ev.type === 'skip') prof.skips[item.id] = (prof.skips[item.id] || 0) + 1;
    return w;
  }
  const squash = x => Math.tanh(x / 4); // keep affinity in -1…1
  function score(prof, item, now = Date.now()) {
    const g = squash(prof.genres[item.sub] || 0), a = squash(prof.artists[item.by] || 0);
    const fresh = Math.exp(-Math.max(0, now - (item.postedAt || now)) / (3 * DAY)); // newer first
    const rare = 1 - Math.min(1, (item.reposts || 0) / CAP);                        // least-heard first
    const heat = Math.min(1, (item.velocity || 0) / 3);
    const seen = prof.heard[item.id] ? 0.6 : 0, skipped = (prof.skips[item.id] || 0) * 0.8;
    return 1.6 * g + 0.8 * a + 0.4 * fresh + 0.5 * rare + 0.3 * heat - seen - skipped;
  }
  function mulberry(seed) { let t = seed >>> 0; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ t >>> 15, 1 | t); r ^= r + Math.imul(r ^ r >>> 7, 61 | r); return ((r ^ r >>> 14) >>> 0) / 4294967296; }; }
  // Mostly best matches, plus an explore share from genres you rarely hear (keeps the bubble open).
  function recommend(prof, items, opts = {}) {
    const n = opts.n || 10, explore = opts.explore == null ? 0.2 : opts.explore, now = opts.now || Date.now();
    const rnd = opts.rng || mulberry(opts.seed || 1);
    const co = opts.co || {}, coOf = it => (co[it.id] || {}).score || 0;
    const pool = items.filter(it => (it.reposts || 0) < CAP && !blocked(prof, it));
    const ranked = pool.map(it => ({ it, s: score(prof, it, now) + 2.2 * coOf(it) })).sort((x, y) => y.s - x.s);
    const nExplore = Math.min(Math.round(n * explore), ranked.length);
    const known = new Set(Object.keys(prof.genres).filter(g => prof.genres[g] > 0.5));
    const exploit = ranked.slice(0, n - nExplore).map(r => coOf(r.it) >= 0.25 ? { item: r.it, score: r.s, why: 'co', from: co[r.it.id].from } : { item: r.it, score: r.s, why: 'match' });
    const taken = new Set(exploit.map(r => r.item.id));
    let cand = ranked.filter(r => !taken.has(r.it.id) && !known.has(r.it.sub) && !(prof.skips[r.it.id]));
    if (cand.length < nExplore) cand = ranked.filter(r => !taken.has(r.it.id));
    const out = exploit.slice();
    for (let i = 0; i < nExplore && cand.length; i++) {
      const r = cand.splice(Math.floor(rnd() * cand.length), 1)[0];
      out.splice(Math.min(out.length, 2 + i * 4), 0, { item: r.it, score: r.s, why: 'explore' }); // spread through the row
    }
    return out.slice(0, n);
  }

  /* ---------- rows ---------- */
  // Rising: songs gaining reposts fastest that haven't maxed out.
  function rising(items, n = 8) {
    return items.filter(i => (i.reposts || 0) < CAP && (i.velocity || 0) > 0)
      .sort((a, b) => b.velocity * (0.5 + b.reposts / CAP) - a.velocity * (0.5 + a.reposts / CAP)).slice(0, n);
  }
  // New Artists: artists whose first post is under 14 days old and who have few total reposts.
  function newArtists(items, now = Date.now(), n = 8) {
    const a = {};
    items.forEach(i => {
      const x = a[i.by] || (a[i.by] = { name: i.by, first: Infinity, reposts: 0, songs: 0, top: i });
      x.first = Math.min(x.first, i.postedAt || now); x.reposts += i.reposts || 0; x.songs++;
      if ((i.velocity || 0) > (x.top.velocity || 0)) x.top = i;
    });
    return Object.values(a).filter(x => now - x.first < 14 * DAY && x.reposts < 300)
      .sort((x, y) => (x.reposts - y.reposts) || (y.first - x.first)).slice(0, n);
  }
  // Gold Nuggets: songs that hit the 1,000 cap, newest first.
  function goldNuggets(items, n = 8) {
    return items.filter(i => (i.reposts || 0) >= CAP).sort((a, b) => (b.maxedAt || 0) - (a.maxedAt || 0)).slice(0, n);
  }
  // Song radio: more like this one. Same genre first, then taste; never maxed songs.
  function radio(prof, items, seed, n = 10, now = Date.now(), co = {}) {
    return items.filter(i => i.id !== seed.id && (i.reposts || 0) < CAP && !blocked(prof, i))
      .map(i => ({ i, s: (i.sub === seed.sub ? 3 : 0) + (i.by === seed.by ? 1.5 : 0) + 3 * ((co[i.id] || {}).score || 0) + score(prof, i, now) }))
      .sort((a, b) => b.s - a.s).slice(0, n).map(x => x.i);
  }
  function byArtist(items, name) { return items.filter(i => i.by === name).sort((a, b) => (b.postedAt || 0) - (a.postedAt || 0)); }
  // Share links: https://site/#song=ID opens that song's page.
  function shareUrl(base, id) { return base.replace(/#.*$/, '') + '#song=' + encodeURIComponent(id); }
  function parseShare(hash) { const m = /^#song=([^&]+)/.exec(hash || ''); return m ? decodeURIComponent(m[1]) : null; }

  /* ---------- co-listen: "people who like what you like also like" (item-item collaborative filtering) ---------- */
  const songKey = it => ((it.by || '') + '|' + (it.title || '')).toLowerCase().slice(0, 200);
  // Songs you clearly like, strongest first: saves, reposts and songs played most of the way.
  function likedKeys(prof, items, n = 15) {
    const w = prof.likes || {};
    return items.filter(it => (w[songKey(it)] || 0) > 0).sort((a, b) => w[songKey(b)] - w[songKey(a)]).slice(0, n).map(songKey);
  }
  function noteLike(prof, item, weight) {
    prof.likes = prof.likes || {}; const k = songKey(item);
    prof.likes[k] = (prof.likes[k] || 0) + weight;
    if (prof.likes[k] <= 0) delete prof.likes[k];
    return prof.likes[k] || 0;
  }
  // pairs: [[seedKey, otherKey, sharedListeners]]; totals: {key: listeners}. Cosine similarity, summed over your seeds.
  function coScores(pairs, totals, seeds) {
    const want = new Set(seeds), out = {};
    for (const [a, b, n] of pairs || []) {
      if (!want.has(a) || want.has(b)) continue;
      const s = n / Math.sqrt((totals[a] || n) * (totals[b] || n));
      const o = out[b] || (out[b] = { score: 0, from: a, best: 0 });
      o.score += s; if (s > o.best) { o.best = s; o.from = a; }
    }
    const max = Math.max(0, ...Object.values(out).map(o => o.score));
    for (const k in out) out[k].score = max ? out[k].score / max : 0;
    return out;
  }
  // Not for me: hide a song or a whole artist from every row.
  const blocked = (prof, it) => !!((prof.block || {}).songs || {})[it.id] || !!((prof.block || {}).artists || {})[it.by];
  function block(prof, kind, val) { prof.block = prof.block || { songs: {}, artists: {} }; prof.block[kind][val] = 1; }
  // Your sound: top genres and artists, how niche your ear is.
  function insights(prof, items) {
    const pos = m => Object.entries(m || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const g = pos(prof.genres), tot = g.reduce((a, [, v]) => a + v, 0) || 1;
    const heard = items.filter(it => prof.heard && prof.heard[it.id]);
    const niche = heard.length ? Math.round(100 * heard.reduce((a, it) => a + (1 - Math.min(1, (it.reposts || 0) / CAP)), 0) / heard.length) : 0;
    return { genres: g.slice(0, 5).map(([name, v]) => ({ name, pct: Math.round(100 * v / tot) })), artists: pos(prof.artists).slice(0, 5).map(([name]) => name),
      songs: heard.length, minutes: Math.round(Object.values(prof.heard || {}).reduce((a, s) => a + s, 0) / 60), niche };
  }

  return { CAP, songKey, likedKeys, noteLike, coScores, blocked, block, insights, radio, byArtist, shareUrl, parseShare, itunesSearchUrl, pickPreview, pickTrack, coverUrl, PROVIDERS, LOGIN, FALLBACK, isConfigured, resolveProvider, buildAuthUrl, parseCallback, randomVerifier, pkceChallenge,
    newProfile, eventWeight, recordEvent, score, recommend, rising, newArtists, goldNuggets };
});
