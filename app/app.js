// Niche web app: auth, onboarding, feed, search, library, playlists, player. No build step.
import { fmt, emptyData, fixData, isLiked, toggleLike, pushRecent, addToPlaylist, moveItem, mergeData, topGenres, newId, slim, Queue, noteSkip, notePlay, rankRecs, hitsFirst, cleanFinds, recsQuery, recsUrl, MIX, newArtists, moodChips, MOODS, nextTaste, applyTaste, nextToss, tossTaste, isFollowing, toggleFollow, pushSearch, nameKey, ytTaste, seedOf, addSeeds, hitsUrl, hitShare, blendMix, cleanSong } from './core.js';
import { YtAudio } from './yt.js';
import { BADLINK, fits, isLink, linkKind, parseLists, fileText, toText, toCsv, ytLinks } from './moves.js';

const GENRES = ['Electronic', 'Hip-Hop/Rap', 'Lo-Fi', 'House', 'Pop', 'R&B/Soul', 'Rock', 'Alternative', 'Ambient', 'Techno', 'Trap', 'Jazz', 'Folk', 'Acoustic', 'Experimental', 'Dubstep', 'Drum & Bass', 'Funk', 'Soundtrack', 'Latin'];
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const hue = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;
const ICONS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm9 16-4.3-4.3',
  library: 'M4 4v16M9 4v16M14 5l5 15', gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm7.4 3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14.5 2h-5l-.4 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z',
  play: 'M7 4.5v15l13-7.5z', pause: 'M7 4h3.5v16H7zM13.5 4H17v16h-3.5z', prev: 'M6 5v14M19 5 9 12l10 7z', next: 'M18 5v14M5 5l10 7-10 7z',
  heart: 'M12 20s-7.5-4.6-9.2-9.4C1.6 7 4 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4 20 4 22.4 7 21.2 10.6 19.5 15.4 12 20 12 20z',
  shuffle: 'M3 6h4l10 12h4M3 18h4l3-3.6M14 9.6 17 6h4M18 3l3 3-3 3M18 15l3 3-3 3', repeat: 'M4 11V9a3 3 0 0 1 3-3h13l-3-3M20 13v2a3 3 0 0 1-3 3H4l3 3',
  plus: 'M12 5v14M5 12h14', radio: 'M4 9h16v11H4zM8 9l9-5M8 15a2 2 0 1 0 0-.01M14 13h3M14 16h3', down: 'M6 9l6 6 6-6', dots: 'M5 12h.01M12 12h.01M19 12h.01',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', share: 'M4 12v7h16v-7M12 3v12M7 8l5-5 5 5', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', check: 'M5 12l5 5 9-10', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', clock: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  up: 'M6 15l6-6 6 6', info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01', moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z', import: 'M12 3v12M7 10l5 5 5-5M4 19h16', spark: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z', x: 'M6 6l12 12M18 6 6 18', toss: 'M9 3h10v15H9zM5 6.5V21h10', get: 'M12 3v12M7 10l5 5 5-5M5 20h14', shovel: 'M15 3l6 6M18 6l-7.5 7.5M8.5 11.5l4 4-3 3.5a3 3 0 0 1-4.2.3L4.7 18.7a3 3 0 0 1 .3-4.2z',user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0'
};
const FILLED = new Set(['play', 'pause', 'heart-on']);
const icon = (n, on) => { const f = FILLED.has(n) || (n === 'heart' && on); return `<svg viewBox="0 0 24 24" fill="${f ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${f ? 0 : 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[n] || ''}"/></svg>`; };
const paint = (root = document) => $$('i[data-i]', root).forEach(el => { if (el.dataset.p !== el.dataset.i + (el.dataset.on || '')) { el.innerHTML = icon(el.dataset.i, el.dataset.on === '1'); el.dataset.p = el.dataset.i + (el.dataset.on || ''); } });
const SVG = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SUN = SVG('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
const MOON = SVG('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>');
const I = (n, on) => `<i data-i="${n}"${on ? ' data-on="1"' : ''}>${icon(n, on)}</i>`;

// ---------- API ----------
async function api(path, opts = {}) {
  const init = { method: opts.method || 'GET', headers: { accept: 'application/json' }, credentials: 'same-origin' };
  if (init.method !== 'GET') { init.headers['x-niche'] = '1'; init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(opts.body || {}); }
  let r; const pre = init.method === 'GET' && window.__pre && window.__pre[path]; // started early by index.html
  if (pre) delete window.__pre[path];
  try { r = await (pre || fetch(path, init)); } catch { throw Object.assign(new Error('You look offline. Check your connection.'), { status: 0 }); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong.'), { status: r.status, body: j });
  return j;
}
const tracksCache = new Map();
async function getTracks(path) {
  if (tracksCache.has(path)) return tracksCache.get(path);
  const p = api(path).then(j => j.tracks || []).catch(e => { tracksCache.delete(path); throw e; });
  tracksCache.set(path, p); return p;
}

// ---------- state ----------
const S = { cfg: { google: '', mail: 'off' }, user: null, data: emptyData(), ver: 0, lists: {} };
const Q = new Queue();
// one player facade over two backends: Audius <audio> and the official YouTube IFrame player
const el = $('#audio'), yt = new YtAudio($('#yt-box'));
let cur = el;
const audio = {
  get paused() { return cur.paused; }, get currentTime() { return cur.currentTime; }, set currentTime(v) { cur.currentTime = v; },
  get duration() { return cur.duration; }, get playbackRate() { return cur.playbackRate || 1; }, get src() { return cur.src || ''; },
  play: () => cur.play(), pause: () => cur.pause(), getAttribute: k => cur.getAttribute(k),
  stop() { el.pause(); el.removeAttribute('src'); yt.stop(); cur = el; },
  load(t) {
    if (t.yt) { el.pause(); el.removeAttribute('src'); cur = yt; yt.load(t.yt); return; }
    if (cur === yt) yt.stop();
    cur = el; el.src = STREAM(t.id); el.currentTime = 0; el.play().catch(() => {});
  },
  addEventListener(n, f) { el.addEventListener(n, e => cur === el && f(e)); yt.addEventListener(n, e => cur === yt && f(e)); }
};
let saveTimer = 0, saving = false;
const localKey = () => 'niche:data:' + (S.user ? S.user.id : 'x');
function save() {
  S.data.t = Date.now();
  try { localStorage.setItem(localKey(), JSON.stringify({ data: S.data, ver: S.ver })); } catch { /* full */ }
  clearTimeout(saveTimer); saveTimer = setTimeout(sync, 700);
}
// before sign out: wait for any save in flight, push the last changes, then stop all later saves
async function flushAndStop() {
  clearTimeout(saveTimer);
  while (saving) await new Promise(r => setTimeout(r, 50));
  await sync().catch(() => {});
  clearTimeout(saveTimer); S.user = null;
}
async function sync(retry = true) {
  if (!S.user || saving) { if (saving) { clearTimeout(saveTimer); saveTimer = setTimeout(sync, 500); } return; }
  saving = true;
  try { const r = await api('/api/me/data', { method: 'PUT', body: { data: S.data, base: S.ver } }); S.ver = r.v; localStorage.setItem(localKey(), JSON.stringify({ data: S.data, ver: S.ver })); }
  catch (e) {
    if (e.status === 409 && retry) { const me = await api('/api/me'); S.data = mergeData(S.data, me.data); S.ver = me.v; saving = false; return sync(false); }
    if (e.status === 401) { saving = false; return signedOut(); }
  } finally { saving = false; }
}
const songs = n => n + (n === 1 ? ' song' : ' songs');
const toast = (msg, ms = 2600) => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), ms); };

// ---------- boot ----------
async function boot() {
  paint();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    // a new version took over: reload once so the installed app shows it right away
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !sessionStorage.getItem('niche:upd')) { sessionStorage.setItem('niche:upd', '1'); location.reload(); } });
    navigator.serviceWorker.register('/app/sw.js', { scope: '/app/', updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
  }
  const cfg = api('/api/config').catch(() => null), me = /id_token=/.test(location.hash) ? null : api('/api/me').catch(e => e); // both at once
  S.cfg = (await cfg) || S.cfg;
  const ytBack = finishYt();
  const show = () => { $('#boot').hidden = true; window.addEventListener('hashchange', route); if (ytBack && S.user) onboard('yt', ytBack); else route(); setTimeout(lookBack, 12000); };
  if (me && loadLocal()) { // signed in on this device before: show the saved library now, confirm the account in the background
    show();
    const t0 = S.data.t || 0, ver = S.ver;
    me.then(async got => {
      if (got instanceof Error && got.status !== 401) return; // offline or server hiccup: keep the saved copy
      await loadMe(Promise.resolve(got));
      if (!S.user) return signedOut();
      if (((S.data.t || 0) !== t0 || S.ver !== ver) && !ytBack) route(); // changed on another device
    });
    return;
  }
  if (/id_token=/.test(location.hash)) await finishGoogle();
  try { await loadMe(me); } catch (e) { if (e.status === 0) loadOffline(); }
  show();
}
function loadLocal() {
  try {
    const u = JSON.parse(localStorage.getItem('niche:lastuser') || 'null'); if (!u || !u.id) return false;
    const l = JSON.parse(localStorage.getItem('niche:data:' + u.id) || 'null'); if (!l || !l.data) return false;
    S.user = u; S.data = fixData(l.data); S.ver = l.ver || 0; return true;
  } catch { return false; }
}
async function loadMe(early) {
  const got = early ? await early : await api('/api/me').catch(e => e);
  if (got instanceof Error && got.status !== 401) throw got;
  const me = got instanceof Error ? null : got;
  if (!me || !me.user) { S.user = null; return; }
  S.user = me.user; localStorage.setItem('niche:lastuser', JSON.stringify(me.user));
  let local = null; try { local = JSON.parse(localStorage.getItem(localKey()) || 'null'); } catch { /* bad json */ }
  S.data = fixData(me.data);
  if (local && local.data && (local.data.t || 0) > (S.data.t || 0)) { S.data = mergeData(local.data, me.data); S.ver = me.v; save(); }
  else { S.ver = me.v; try { localStorage.setItem(localKey(), JSON.stringify({ data: S.data, ver: S.ver })); } catch { /* full */ } } // keep the saved copy current for the instant start
}
function loadOffline() {
  const last = localStorage.getItem('niche:lastuser'); if (!last) return;
  try { S.user = JSON.parse(last); const l = JSON.parse(localStorage.getItem(localKey()) || 'null'); if (l) { S.data = fixData(l.data); S.ver = l.ver; } toast('Offline. Showing your saved library.'); } catch { S.user = null; }
}
function signedIn(user, fresh) {
  S.user = user; localStorage.setItem('niche:lastuser', JSON.stringify(user));
  return loadMe().then(() => { const next = sessionStorage.getItem('niche:next'); sessionStorage.removeItem('niche:next'); location.hash = next || (fresh || !S.data.onboarded ? '#/welcome' : '#/home'); route(); });
}
function signedOut() {
  audio.stop(); Q.set([]); S.user = null; S.data = emptyData(); S.ver = 0;
  for (const k of ['niche:lastuser', 'niche:pre', 'niche:next']) localStorage.removeItem(k);
  $('#mini').hidden = true; $('#shell').classList.remove('playing'); closeNp();
  location.hash = '#/signin'; route();
}

// ---------- router ----------
const show = which => { for (const id of ['auth', 'onboard', 'shell']) $('#' + id).hidden = id !== which; };
function route() {
  const h = location.hash.replace(/^#\/?/, ''), [name, arg] = [h.split('/')[0], decodeURIComponent(h.split('/').slice(1).join('/'))];
  closeSheet();
  if (name === 'verify') return doVerify(arg);
  if (name === 'reset') return authView('reset', arg);
  if (!S.user) {
    if (!['signin', 'signup', 'forgot', ''].includes(name)) sessionStorage.setItem('niche:next', location.hash);
    return authView(name === 'signup' ? 'signup' : name === 'forgot' ? 'forgot' : 'signin');
  }
  if (name === 'welcome' || (!S.data.onboarded && !['p', 'settings'].includes(name))) return onboard();
  show('shell'); closeNp(); stopToss();
  $$('.side a[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === (['liked', 'recent', 'playlist', 'import'].includes(name) ? 'library' : name || 'home')));
  const main = $('#main'); main.scrollTop = 0;
  const views = { home: viewHome, search: viewSearch, library: viewLibrary, settings: viewSettings, liked: viewLiked, recent: viewRecent, playlist: viewPlaylist, p: viewShared, genre: viewGenre, artist: viewArtist, radio: viewRadio, donate: viewDonate, gems: viewGems, mood: viewMood, dig: viewDig, import: viewImport, toss: viewToss, get: viewGet, credits: viewCredits };
  (views[name] || viewHome)(main, arg);
  renderSidePl();
  paint();
}

// ---------- auth ----------
function authView(mode, token) {
  show('auth');
  const body = $('#auth-body'), g = S.cfg.google;
  const gBtn = g ? `<div class="or">or</div><button class="btn ghost wide gbtn" id="g-btn" type="button"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.5 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.8 6C12.3 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.4 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.9-4.7l-7.8-6A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.7z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.7-4.1-13.6-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z"/></svg>Continue with Google</button>` : '';
  if (mode === 'forgot') {
    body.innerHTML = `<h1>Reset password</h1><p class="sub">We'll email you a link to set a new password.</p>
      <form id="f"><label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" required></label><div class="err" id="ferr"></div>
      <button class="btn wide">Send reset link</button></form><p class="muted" style="margin-top:16px"><a class="link" href="#/signin">Back to sign in</a></p>`;
    $('#f').onsubmit = async e => { e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true;
      try { await api('/api/auth/forgot', { method: 'POST', body: { email: e.target.email.value } }); body.innerHTML = `<h1>Check your email</h1><p class="sub">If an account uses that email, a reset link is on its way. It works for 1 hour.</p><a class="btn wide" href="#/signin">Back to sign in</a>`; }
      catch (er) { $('#ferr').textContent = er.message; b.disabled = false; } };
    return;
  }
  if (mode === 'reset') {
    body.innerHTML = `<h1>New password</h1><p class="sub">Pick a new password for your account.</p>
      <form id="f"><label class="field"><span>New password</span><input name="password" type="password" autocomplete="new-password" minlength="8" required></label><div class="err" id="ferr"></div>
      <button class="btn wide">Save and sign in</button></form>`;
    $('#f').onsubmit = async e => { e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true;
      try { const r = await api('/api/auth/reset', { method: 'POST', body: { token, password: e.target.password.value } }); toast('Password saved.'); location.hash = ''; await signedIn(r.user, false); }
      catch (er) { $('#ferr').textContent = er.message; b.disabled = false; } };
    return;
  }
  const up = mode === 'signup';
  body.innerHTML = `<div class="tabs" role="tablist"><button role="tab" aria-selected="${!up}" data-go="signin">Sign in</button><button role="tab" aria-selected="${up}" data-go="signup">Create account</button></div>
    <form id="f" novalidate>${up ? '<label class="field"><span>Your name</span><input name="name" autocomplete="name" maxlength="60"></label>' : ''}
    <label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" required></label>
    <label class="field"><span>Password</span><input name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" required minlength="8"></label>
    ${up ? '<p class="muted" style="font-size:13px;margin:-4px 0 8px">8+ characters with letters and numbers.</p>' : S.cfg.mail !== 'live' ? '' : '<p style="margin:-4px 0 8px;text-align:right"><a class="link" href="#/forgot" style="font-size:13px">Forgot password?</a></p>'}
    <div class="err" id="ferr"></div><button class="btn wide" id="auth-go">${up ? 'Create account' : 'Sign in'}</button></form>${gBtn}
    ${up ? '<p class="muted" style="font-size:12px;margin:14px 0 0">By signing up you agree to the <a class="link" href="/terms.html">Terms</a> and <a class="link" href="/privacy.html">Privacy Policy</a>.</p>' : ''}`;
  $$('[data-go]', body).forEach(b => b.onclick = () => { location.hash = '#/' + b.dataset.go; });
  $('#f').onsubmit = async e => {
    e.preventDefault(); const f = e.target, b = $('#auth-go'), err = $('#ferr'); err.textContent = '';
    if (!f.email.value.includes('@')) { err.textContent = 'Enter a real email address.'; return; }
    if (f.password.value.length < 8) { err.textContent = 'Use at least 8 characters.'; return; }
    b.disabled = true;
    try {
      const r = await api(up ? '/api/auth/signup' : '/api/auth/login', { method: 'POST', body: { email: f.email.value, password: f.password.value, name: up ? f.name.value : undefined } });
      if (up && S.cfg.mail === 'live') toast('Check your email to confirm your account.', 4000);
      await signedIn(r.user, r.fresh);
    } catch (er) { err.textContent = er.message; b.disabled = false; }
  };
  const gb = $('#g-btn'); if (gb) gb.onclick = startGoogle;
}
function startGoogle() {
  const nonce = newId() + newId(), state = newId();
  sessionStorage.setItem('niche:g', JSON.stringify({ nonce, state }));
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  Object.entries({ client_id: S.cfg.google, redirect_uri: location.origin + '/app/', response_type: 'id_token', scope: 'openid email profile', nonce, state, prompt: 'select_account' }).forEach(([k, v]) => u.searchParams.set(k, v));
  location.href = u;
}
async function finishGoogle() {
  const q = new URLSearchParams(location.hash.slice(1)), saved = JSON.parse(sessionStorage.getItem('niche:g') || '{}');
  history.replaceState(null, '', '/app/'); sessionStorage.removeItem('niche:g');
  if (!saved.state || q.get('state') !== saved.state) { toast('Google sign-in failed. Try again.'); return; }
  try { const r = await api('/api/auth/google', { method: 'POST', body: { idToken: q.get('id_token'), nonce: saved.nonce } }); S.user = r.user; localStorage.setItem('niche:lastuser', JSON.stringify(r.user)); if (r.fresh) location.hash = '#/welcome'; }
  catch (e) { toast(e.message); }
}
// YouTube taste: a second, optional Google question ("see your YouTube likes"). The browser reads it once; the pass is never saved or sent to our server.
function startYt() {
  const state = newId() + newId();
  sessionStorage.setItem('niche:yt', state);
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  Object.entries({ client_id: S.cfg.google, redirect_uri: location.origin + '/app/', response_type: 'token', scope: 'https://www.googleapis.com/auth/youtube.readonly', state, login_hint: S.user.email || '' }).forEach(([k, v]) => u.searchParams.set(k, v));
  location.href = u;
}
function finishYt() { // back from Google: { token } or { error }; null when this open has nothing to do with it
  const want = sessionStorage.getItem('niche:yt'), q = new URLSearchParams(location.hash.slice(1)); if (!want || !(q.has('access_token') || q.has('error'))) return null;
  sessionStorage.removeItem('niche:yt'); history.replaceState(null, '', '/app/');
  if (q.get('state') !== want) return { error: 'state' };
  return q.has('access_token') ? { token: q.get('access_token') } : { error: q.get('error') };
}
async function readYt(token) {
  const get = async (path, q) => { const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ maxResults: '50', ...q })}`, { headers: { authorization: 'Bearer ' + token } }); if (!r.ok) throw new Error('YouTube ' + r.status); return r.json(); };
  const all = async (path, q, pages) => { const out = []; let tok = ''; for (let i = 0; i < pages; i++) { const r = await get(path, { ...q, ...(tok ? { pageToken: tok } : {}) }); out.push(...(r.items || [])); if (!(tok = r.nextPageToken)) break; } return out; };
  let fails = 0; const soft = p => p.catch(() => { fails++; return []; });
  const items = id => all('playlistItems', { part: 'snippet', playlistId: id }, 2).then(l => l.map(x => ({ vid: ((x.snippet || {}).resourceId || {}).videoId, t: (x.snippet || {}).title, ch: (x.snippet || {}).videoOwnerChannelTitle || '' })));
  const [likes, subs, pls, music, known] = await Promise.all([
    soft(all('videos', { part: 'snippet,status,topicDetails', myRating: 'like' }, 4)), soft(all('subscriptions', { part: 'snippet', mine: 'true' }, 4)), soft(all('playlists', { part: 'snippet', mine: 'true' }, 1)),
    items('LM').catch(() => []), // "Liked music" from YouTube Music, when Google shares it
    api('/api/m/hit-artists').then(j => j.artists || []).catch(() => [])]);
  if (fails === 3) throw new Error('YouTube did not answer.');
  const lists = await Promise.all(pls.slice(0, 6).map(p => soft(items(p.id))));
  return ytTaste({ likes, songs: [...music, ...lists.flat()], subs: subs.map(s => (s.snippet || {}).title) }, known);
}
async function doVerify(tok) {
  try { await api('/api/auth/verify', { method: 'POST', body: { token: tok } }); if (S.user) S.user.verified = true; toast('Email confirmed. Thanks!'); }
  catch (e) { toast(e.message, 4000); }
  location.hash = S.user ? '#/home' : '#/signin';
}

// ---------- onboarding ----------
function onboard(step = 'start', ctx = {}) {
  show('onboard'); const el = $('#onboard');
  const name = esc((S.user.name || '').split(' ')[0]);
  const finish = async (extra = {}) => { Object.assign(S.data, extra, { onboarded: true }); save(); await sync(); el.innerHTML = ''; location.hash = '#/home'; };
  if (step === 'start') {
    el.innerHTML = `<div class="ob-wrap"><div class="brand"><span class="logo-mark"></span><span>Niche</span></div>
      <h1>Hi${name ? ' ' + name : ''}! Let's fill your Home.</h1><p class="muted">Show us what you love. Your mix starts with songs you know, then we dig up new ones.</p>
      <div class="ob-choices">${S.cfg.google ? `<button class="ob-choice" id="ob-yt">${I('play')}<b>Use my YouTube</b><span class="muted">We read your liked songs and channels once, to learn your taste.</span></button>` : ''}
      <button class="ob-choice" id="ob-artists">${I('heart')}<b>Pick artists you love</b><span class="muted">Tap a few faces. Takes 10 seconds.</span></button><button class="ob-choice" id="ob-import">${I('import')}<b>Import a playlist</b><span class="muted">From Spotify, Apple Music, YouTube Music, or a list of songs.</span></button>
      <button class="ob-choice" id="ob-genres">${I('spark')}<b>Take the taste test</b><span class="muted">Pick a few styles, then dig it or toss it on 10 short clips.</span></button></div>
      <p><button class="link" id="ob-skip">Skip for now</button></p></div>`;
    $('#ob-import').onclick = () => onboard('import'); $('#ob-genres').onclick = () => onboard('genres');
    $('#ob-skip').onclick = () => finish(); $('#ob-artists').onclick = () => onboard('artists');
    if ($('#ob-yt')) $('#ob-yt').onclick = startYt;
    api('/api/m/hit-artists').catch(() => {}); // warm the artist faces
  } else if (step === 'yt') { // back from Google with a one-time pass
    const nope = msg => { el.innerHTML = `<div class="ob-wrap"><h1>${esc(msg)}</h1><p class="muted">No problem. Pick a few artists and we'll take it from there.</p><p><button class="btn" id="yt-pick">Pick artists</button></p><p><button class="link" id="ob-skip">Skip for now</button></p></div>`; $('#yt-pick').onclick = () => onboard('artists'); $('#ob-skip').onclick = () => finish(); };
    if (!ctx.token) return nope("We couldn't open your YouTube.");
    el.innerHTML = '<div class="ob-wrap"><h1>Reading your YouTube...</h1><div class="spin"></div></div>';
    readYt(ctx.token).then(r => {
      if (!r.seeds.length) return nope("We didn't find music on your YouTube.");
      const names = r.seeds.slice(0, 6).map(s => s.a);
      el.innerHTML = `<div class="ob-wrap"><h1>Nice taste.</h1><p class="muted" id="yt-sum">We found ${r.seeds.length} artists and ${songs(r.tracks.length)} you like.</p><div class="genres">${names.map(n => `<span class="chip">${esc(n)}</span>`).join('')}</div>
        <p><button class="btn" id="yt-go">${I('play')}Start my mix</button></p></div>`; paint(el);
      $('#yt-go').onclick = () => {
        addSeeds(S.data, r.seeds); const now = Date.now(), old = S.data.playlists.find(p => p.src === 'yt');
        if (r.tracks.length) { if (old) Object.assign(old, { tracks: r.tracks.map(slim), t: now }); else S.data.playlists.push({ id: newId(), src: 'yt', name: 'From your YouTube', desc: 'Songs you liked on YouTube', tracks: r.tracks.map(slim), created: now, t: now }); }
        finish(r.genres.length ? { genres: r.genres } : {});
      };
    }).catch(() => nope("We couldn't read your YouTube."));
  } else if (step === 'artists') { // tap faces; each tap brings up similar artists right after it
    const picked = new Map((S.data.seeds || []).map(s => [s.an, s]));
    el.innerHTML = `<div class="ob-wrap"><button class="ib" id="ob-back" aria-label="Back">${I('down')}</button><h1>Who do you love?</h1><p class="muted">Pick 3 or more.</p>
      <label class="field"><input id="ar-q" type="search" placeholder="Find an artist" aria-label="Find an artist" autocomplete="off"></label><div class="pick-grid faces" id="ar-grid"><div class="spin"></div></div></div>
      <div class="ob-bar"><button class="btn" id="ar-next" disabled>Next</button></div>`;
    $('#ob-back').style.transform = 'rotate(90deg)'; $('#ob-back').onclick = () => onboard();
    const upd = () => { $('#ar-next').disabled = !picked.size; $('#ar-next').textContent = picked.size ? `Start my mix (${picked.size})` : 'Next'; };
    api('/api/m/hit-artists').then(j => {
      const by = {}, all = []; for (const a of j.artists || []) (by[a.sc] = by[a.sc] || []).push(a);
      if (!Object.keys(by).length) throw new Error('No artists yet. Try the taste test.');
      const scenes = Object.values(by); for (let i = 0; scenes.some(l => l[i]); i++) all.push(...scenes.filter(l => l[i]).map(l => l[i])); // every style shows up near the top
      let order = all.slice(), q = '';
      const draw = () => {
        const l = (q ? all.filter(a => a.an.includes(q)) : order).slice(0, 60), grid = $('#ar-grid'); if (!grid) return;
        grid.innerHTML = l.map(a => `<button class="pick" data-an="${esc(a.an)}" aria-pressed="${picked.has(a.an)}"><img src="${esc(a.img || '/app/icon-512.png')}" alt="" loading="lazy" referrerpolicy="no-referrer"><span class="tick">${I('check')}</span><b>${esc(a.name)}</b></button>`).join('') || '<p class="empty">Not in our list yet. Try another name.</p>';
        $$('.pick', grid).forEach(b => b.onclick = () => {
          const a = all.find(x => x.an === b.dataset.an), on = !picked.has(a.an); b.setAttribute('aria-pressed', on);
          if (on) picked.set(a.an, seedOf(a, 3)); else picked.delete(a.an);
          if (on) { const at = order.indexOf(a), seen = new Set(order.slice(0, Math.max(at + 1, 12)).map(x => x.an)), like = by[a.sc].filter(x => !seen.has(x.an) && !picked.has(x.an)).slice(0, 4);
            if (like.length) { order = order.filter(x => !like.includes(x)); order.splice(order.indexOf(a) + 1, 0, ...like); } if (q) { q = ''; $('#ar-q').value = ''; } if (like.length || !b.isConnected) draw(); }
          upd();
        });
        paint(grid);
      };
      draw(); upd(); $('#ar-q').oninput = e => { q = nameKey(e.target.value); draw(); };
      $('#ar-next').onclick = () => { const s = [...picked.values()]; S.data.seeds = s.slice(-60); finish({ genres: topGenres(s, 4) }); };
    }).catch(e => { const g = $('#ar-grid'); if (g) oops(g, e, () => onboard('artists')); });
  } else if (step === 'genres') {
    const sel = new Set(S.data.genres);
    el.innerHTML = `<div class="ob-wrap"><button class="ib" id="ob-back" aria-label="Back">${I('down')}</button><h1>What do you listen to?</h1><p class="muted">Pick at least one.</p>
      <div class="genres">${GENRES.map(g => `<button class="chip" aria-pressed="${sel.has(g)}" data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div></div>
      <div class="ob-bar"><button class="btn" id="ob-next" ${sel.size ? '' : 'disabled'}>Next</button></div>`;
    $('#ob-back').style.transform = 'rotate(90deg)'; $('#ob-back').onclick = () => onboard();
    $$('[data-g]', el).forEach(b => b.onclick = () => { const g = b.dataset.g; sel.has(g) ? sel.delete(g) : sel.add(g); b.setAttribute('aria-pressed', sel.has(g)); $('#ob-next').disabled = !sel.size; });
    $('#ob-next').onclick = () => onboard('songs', { genres: [...sel] });
  } else if (step === 'songs') {
    // taste test: one short clip at a time, love it or pass; the next clip adapts to the answers (core nextTaste)
    const N = 10, answers = [], clip = new Audio(); let pool = [], cur = null, stopAt = 0;
    el.innerHTML = `<div class="ob-wrap tt"><button class="ib" id="ob-back" aria-label="Back">${I('down')}</button><h1>Dig it or toss it?</h1><p class="muted" id="tt-n">Listen to a bit of each song.</p>
      <div class="tt-card" id="tt-card"><div class="spin"></div></div>
      <div class="tt-btns"><button class="tt-b" id="tt-pass" disabled>${I('toss')}Toss it</button><button class="tt-b love" id="tt-love" disabled>${I('shovel')}Dig it</button></div>
      <p class="tt-end"><button class="link" id="tt-done" hidden>Finish now</button></p></div>`;
    $('#ob-back').style.transform = 'rotate(90deg)'; $('#ob-back').onclick = () => { clip.pause(); onboard('genres'); };
    const done = () => {
      clip.pause(); clip.removeAttribute('src');
      applyTaste(S.data, answers);
      answers.filter(a => a.love).forEach(a => api('/api/listen', { method: 'POST', body: { song: 'au:' + a.t.id, w: 1 } }).catch(() => {}));
      finish({ genres: ctx.genres });
    };
    const show = () => {
      cur = answers.length < N ? nextTaste(pool, ctx.genres, answers) : null;
      if (!cur) return done();
      $('#tt-n').textContent = `${answers.length + 1} of ${N}`;
      $('#tt-card').innerHTML = `<button class="tt-art" id="tt-art" aria-label="Pause or play the clip"><img src="${esc(cur.art || '/app/icon-512.png')}" alt=""><span class="tt-pp">${I('pause')}</span></button><b>${esc(cur.t)}</b><small>${esc(cur.a)}</small><span class="tt-tags">${esc([cur.m, cur.g].filter(Boolean).join(' · '))}</span><div class="tt-bar"><i id="tt-prog"></i></div>`;
      $('#tt-done').hidden = answers.length < 3;
      clip.src = STREAM(cur.id); stopAt = 0; clip.play().catch(() => {});
      $('#tt-art').onclick = () => { clip.paused ? clip.play().catch(() => {}) : clip.pause(); };
    };
    clip.onloadedmetadata = () => { const d = clip.duration || 0; if (d > 40) clip.currentTime = Math.min(d * 0.35, d - 20); stopAt = clip.currentTime + 15; };
    clip.ontimeupdate = () => { const p = $('#tt-prog'); if (!stopAt) return; if (p) p.style.width = Math.min(100, 100 - (stopAt - clip.currentTime) / 15 * 100) + '%'; if (clip.currentTime >= stopAt) clip.pause(); };
    clip.onplay = clip.onpause = () => { const pp = $('.tt-pp', el); if (pp) pp.innerHTML = I(clip.paused ? 'play' : 'pause'); };
    const answer = love => { if (!cur) return; answers.push({ t: cur, love }); show(); };
    $('#tt-love').onclick = () => answer(true); $('#tt-pass').onclick = () => answer(false); $('#tt-done').onclick = done;
    getTracks('/api/m/recs?g=' + encodeURIComponent(ctx.genres.join(','))).then(ts => {
      pool = ts; if (!ts.length) { $('#tt-card').innerHTML = '<p class="empty">No songs found. Go back and try other genres.</p>'; return; }
      $('#tt-love').disabled = $('#tt-pass').disabled = false; show();
    }).catch(e => oops($('#tt-card'), e, () => onboard()));
  } else if (step === 'import') {
    el.innerHTML = `<div class="ob-wrap"><button class="ib" id="ob-back" aria-label="Back">${I('down')}</button><h1>Import a playlist</h1><div id="imp"></div></div>`;
    $('#ob-back').style.transform = 'rotate(90deg)'; $('#ob-back').onclick = () => onboard();
    importBox($('#imp'), 'Save playlist and continue', p => {
      api('/api/m/hit-artists').then(j => j.artists || []).catch(() => []).then(known => { // the famous artists in the list teach the mix too
        const has = new Set(p.tracks.map(t => nameKey(cleanSong(t.t, t.a).a))), s = known.filter(a => has.has(a.an)).map(a => seedOf(a, 2)); addSeeds(S.data, s);
        const gs = topGenres([...p.tracks, ...s], 4); finish(gs.length ? { genres: gs } : {});
      });
    });
  }
  paint(el);
}

// ---------- rendering helpers ----------
// YouTube covers have black bars: app.css crops them; browsers that can't crop get the small cover without bars
const crops = window.CSS && CSS.supports('object-view-box', 'inset(1px)'), cover = u => crops ? u : u.replace(/(i\.ytimg\.com\/vi\/[\w-]+\/)hqdefault/, '$1mqdefault');
const art = (t, cls = '') => t && t.art ? `<img class="${cls}" src="${esc(cover(t.art))}" alt="" loading="lazy">` : `<div class="ph ${cls}">${I('music')}</div>`;
function trRow(t, i, o = {}) {
  const cur = Q.cur() && Q.cur().id === t.id;
  return `<div class="tr${cur ? ' cur' : ''}" data-i="${i}" role="button" tabindex="0" aria-label="Play ${esc(t.t)} by ${esc(t.a)}"><span class="n">${i + 1}</span>${art(t)}<span class="tt"><b>${esc(t.t)}</b><small>${esc(t.a)}</small></span>
    <button class="ib like" data-like="${i}" aria-label="${isLiked(S.data, t.id) ? 'Unlike' : 'Like'}">${I('heart', isLiked(S.data, t.id))}</button><span class="d">${t.d ? fmt(t.d) : ''}</span>${o.noMenu ? '' : `<button class="ib" data-menu="${i}" aria-label="More options">${I('dots')}</button>`}</div>`;
}
function bindTracks(root, list, ctx, extra) {
  S.lists[ctx] = list;
  $$('.tr', root).forEach(row => {
    const i = Number(row.dataset.i); row._t = list[i];
    const go = e => { if (e.target.closest('button')) return; playList(list, i, ctx); };
    row.onclick = go; row.onkeydown = e => { if (e.key === 'Enter') go(e); };
  });
  $$('[data-like]', root).forEach(b => b.onclick = () => { like(list[b.dataset.like]); });
  $$('[data-menu]', root).forEach(b => b.onclick = () => trackMenu(list[b.dataset.menu], extra ? extra(Number(b.dataset.menu)) : []));
}
function cardRow(title, tracks, ctx, more) {
  if (!tracks.length) return '';
  return `<section class="row"><h2>${esc(title)}${more ? `<a href="${more}">Show all</a>` : ''}</h2><div class="cards" data-ctx="${esc(ctx)}">${tracks.slice(0, 20).map((t, i) => `<button class="card" data-i="${i}" aria-label="Play ${esc(t.t)}">${art(t)}<b>${esc(t.t)}</b><small>${esc(t.a)}</small><span class="fab">${I('play')}</span></button>`).join('')}</div></section>`;
}
function bindCards(root) { $$('.cards[data-ctx]', root).forEach(c => { const ctx = c.dataset.ctx; $$('.card', c).forEach(b => b.onclick = () => playList(S.lists[ctx], Number(b.dataset.i), ctx)); }); }
const loading = n => `<div class="cards">${'<div class="card"><div class="skel" style="aspect-ratio:1"></div><div class="skel" style="height:14px;margin-top:10px"></div></div>'.repeat(n)}</div>`;

// ---------- views ----------
function verifyBanner() {
  if (!S.user || S.user.verified || S.cfg.mail !== 'live') return '';
  return `<div class="banner" id="vb"><span>Confirm your email (${esc(S.user.email)}) to keep your account safe.</span><button class="chip" id="vb-resend">Resend email</button></div>`;
}
function bindVerify(main) { const b = $('#vb-resend', main); if (b) b.onclick = async () => { b.disabled = true; try { const r = await api('/api/auth/resend', { method: 'POST' }); toast(r.ok ? 'Sent. Check your inbox.' : 'Email sending is not set up yet.'); } catch (e) { toast(e.message); } }; }

// new mix each app open: rotation picks a different server slice, jitter reshuffles close scores, fresh pushes down songs just heard
const ROT = window.__rot ?? Math.floor(Math.random() * 12);
// install as an app (PWA): Chrome/Edge/Android give a prompt event; iPhone and Mac Safari use Add to Home Screen / Add to Dock
let installEvt = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (location.hash === '#/get') route(); });
addEventListener('appinstalled', () => { installEvt = null; toast('Niche is installed. Find it with your other apps.', 4000); if (location.hash === '#/get') route(); });
const getBanner = () => standalone() || localStorage.getItem('niche:getx') ? '' :
  `<div class="get-bar"><a href="#/get">${I('get')}<span><b>Get the Niche app</b><small class="muted">Free on your computer or phone. No store needed.</small></span></a><button class="ib" id="get-x" aria-label="Hide this">${I('x')}</button></div>`;
function viewGet(main) {
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  const ff = /Firefox|FxiOS/.test(ua), safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|FxiOS/.test(ua), mac = /Macintosh/.test(ua) && !ios;
  const steps = ios ? (safari ? ['Tap the Share button at the bottom of Safari.', 'Scroll down and tap <b>Add to Home Screen</b>.', 'Tap <b>Add</b>. Niche is now on your home screen.'] : ['Open this page in <b>Safari</b>.', 'Tap Share, then <b>Add to Home Screen</b>.'])
    : android ? ['Tap the <b>⋮</b> menu at the top right of Chrome.', 'Tap <b>Install app</b> (or <b>Add to Home screen</b>).', 'Tap <b>Install</b>. Niche shows up with your other apps.']
    : ff ? ['Firefox cannot install web apps.', 'Open this page in <b>Chrome</b> or <b>Edge</b>, then come back here.'] : mac && safari ? ['In the Safari menu bar, click <b>File</b>.', 'Click <b>Add to Dock</b>.']
    : ['Click the install icon at the right end of the address bar.', 'Or open the browser menu and pick <b>Install Niche</b> (Edge: <b>Apps → Install this site as an app</b>).', 'Niche opens in its own window and goes in your Start menu or Dock.'];
  main.innerHTML = `<div class="get-wrap"><div class="get-logo">${I('get')}</div><h1>Get the Niche app</h1>
    <p class="muted">Free on Windows, Mac, Chromebook, Android and iPhone. No app store, no download file, nothing to pay.</p>
    ${standalone() ? `<p class="get-ok">${I('check')}You are using the app right now.</p>` : installEvt ? `<button class="btn get-btn" id="get-go">${I('get')}Install Niche</button>` : `<ol class="get-steps">${steps.map(s => `<li>${s}</li>`).join('')}</ol>`}
    <ul class="get-why"><li>Opens in its own window, like any app</li><li>Music keeps playing with lock-screen controls</li><li>Updates by itself. Your playlists stay synced.</li></ul>
    <button class="chip" id="get-share">${I('share')}Send the app to a friend</button></div>`;
  const go = $('#get-go', main); if (go) go.onclick = async () => { const e = installEvt; installEvt = null; e.prompt(); const r = await e.userChoice.catch(() => ({})); if (r.outcome !== 'accepted') { installEvt = e; toast('No problem. You can install it any time.'); } };
  $('#get-share', main).onclick = async () => {
    const data = { title: 'Niche', text: 'Dig up songs nobody has heard yet. Free app:', url: location.origin + '/app/#/get' };
    try { if (navigator.share) await navigator.share(data); else { await navigator.clipboard.writeText(data.url); toast('Link copied'); } } catch { /* closed */ }
  };
}
const tossCta = `<a class="toss-cta" href="#/toss">${I('toss')}<span><b>Dig or Toss</b><small class="muted">Dig it or toss it, one song at a time</small></span></a>`;
// a song we can name from the listener's own lists (their YouTube songs are not in our catalog)
const findTrack = id => [Q.cur(), ...S.data.likes, ...S.data.recent, ...S.data.playlists.flatMap(p => p.tracks)].find(t => t && t.id === id);
const radioTail = t => t.yt ? `${t.id}?g=${encodeURIComponent(t.g || '')}&c=${encodeURIComponent(/^yc/.test(t.aid) ? t.aid : '')}&sc=${encodeURIComponent((t.tags || [])[0] || '')}` : encodeURIComponent(t.id);
const radio = id => { const t = findTrack(id); return getTracks('/api/m/radio/' + (t ? radioTail(t) : encodeURIComponent(id))).then(ts => t && ts.length && ts[0].id !== t.id ? [t, ...ts] : ts); };
function viewHome(main) {
  const hr = new Date().getHours(), greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const q = recsQuery(S.data); if (!q.g.length) q.g = topGenres([...S.data.likes, ...S.data.recent]);
  const g = q.g;
  const dark = document.documentElement.dataset.theme === 'dark';
  main.innerHTML = `<div class="view-h"><h1>${greet}</h1><button class="theme-btn" id="theme-btn" aria-label="${dark ? 'Switch to light mode' : 'Switch to dark mode'}">${dark ? SUN : MOON}</button></div>${verifyBanner()}${getBanner()}<div id="h-pl"></div>
    <div id="h-made">${'<section class="row"><h2>Made for you</h2>' + loading(6) + '</section>'}</div><div id="h-more"></div><div id="h-hits"></div>${tossCta}<div id="h-vs"></div><div id="h-new"></div><div id="h-vn"></div><div id="h-tt"></div><div id="h-mid"></div><div id="h-orb"></div><div id="h-gems"></div><div id="h-yt"></div><div id="h-jm"></div><div id="h-recent"></div><div id="h-because"></div><div id="h-party"></div><div id="h-genres"></div><div id="h-chill"></div><div id="h-trend"></div>`;
  bindVerify(main);
  const gx = $('#get-x', main); if (gx) gx.onclick = () => { localStorage.setItem('niche:getx', '1'); gx.parentElement.remove(); };
  $('#theme-btn', main).onclick = () => { setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); route(); };
  const put =(id, html) => { const el = $('#' + id, main); if (!el) return; el.innerHTML = html; bindCards(el); paint(el); };
  if (S.data.playlists.length) put('h-pl', `<section class="row"><h2>Your playlists<a href="#/library">Show all</a></h2><div class="cards">${S.data.playlists.slice(-10).reverse().map(p => `<a class="card" href="#/playlist/${p.id}">${art(p.tracks[0])}<b>${esc(p.name)}</b><small>${songs(p.tracks.length)}</small></a>`).join('')}</div></section>`);
  if (S.data.recent.length) { S.lists.recent = S.data.recent; put('h-recent', cardRow('Recently played', S.data.recent, 'recent', '#/recent')); }
  const recs = recsUrl(q, ''), gurl = x => '/api/m/trending?genre=' + encodeURIComponent(x);
  const seeds = S.data.likes.slice(0, 5).map(radioTail), uid = S.user && S.user.id, hits = hitsUrl(S.data, '');
  try { localStorage.setItem('niche:pre', JSON.stringify({ recs, hits, seeds, urls: g.slice(0, 2).map(gurl) })); } catch { /* full */ } // index.html prefetches these on the next open
  clearTimeout(viewHome.t); viewHome.t = setTimeout(() => { // while idle, fetch the NEXT open's mix (another rotation) so it shows instantly then
    const r = (ROT + 1 + Math.floor(Math.random() * 11)) % 12, urls = [recs + r, hits + r, ...g.slice(0, 2).map(gurl), '/api/m/trending', ...['catchy', 'party', 'chill'].map(s => '/api/m/gems?sort=' + s)];
    if (seeds.length) urls.push('/api/m/radio/' + seeds[r % seeds.length]);
    try { localStorage.setItem('niche:pre', JSON.stringify({ recs, hits, seeds, urls: g.slice(0, 2).map(gurl), r })); } catch { /* full */ } // no snapshot next time? that rotation is still warm in the server cache
    Promise.all(urls.map(u => fetch(u, { headers: { accept: 'application/json' } }).then(x => x.ok ? x.text() : Promise.reject(x.status)))).then(bodies => {
      if (!S.user || S.user.id !== uid) return;
      try { localStorage.setItem('niche:next', JSON.stringify({ uid, t: Date.now(), r, res: Object.fromEntries(urls.map((u, i) => [u, bodies[i]])) })); } catch { /* full */ }
    }).catch(() => {});
  }, 4000);
  // the mix: songs they know next to finds from small artists; hitShare moves the balance as they play, like and skip
  let err = null; const soft = p => p.catch(e => { err = e; return []; });
  Promise.all([soft(getTracks(hits + ROT)), soft(getTracks(g.length ? recs + ROT : '/api/m/gems?sort=catchy'))]).then(([hs, ts]) => {
    if (!hs.length && !ts.length) throw err || new Error('No songs came back.');
    const known = rankRecs(hs, S.data, 60, { fresh: true, jitter: .6, drop: .03 }), l = blendMix(known, rankRecs(cleanFinds(ts, S.data), S.data, 40, MIX), hitShare(S.data), 40, hitsFirst(S.data)); S.lists.made = l;
    put('h-made', `<button class="btn mix-play" id="mix-play">${I('play')}Play my mix</button>` + cardRow('Made for you', l, 'made')); const mp = $('#mix-play', main); if (mp) mp.onclick = () => playList(l, 0, 'made');
    const top = new Set(l.slice(0, 12).map(t => t.id)), h = known.filter(t => !top.has(t.id)); S.lists.hits = h; if (h.length >= 4) put('h-hits', cardRow('Hits for you', h, 'hits'));
    const n= newArtists(cleanFinds(ts, S.data), S.data, 12, new Set(l.slice(0, 10).map(t => t.id))); S.lists.newa = n; if (n.length >= 3) put('h-new', cardRow('New artists for you', n, 'newa')); })
    .catch(e => { const el = $('#h-made', main); if (el) oops(el, e, () => viewHome(main)); });
  if (S.user && S.user.owner) getTracks('/api/m/orb').then(ts => { S.lists.orb = ts; if (ts.length) put('h-orb', cardRow('OrbBeat · your channel', ts, 'orb')); }).catch(() => {});
  const seed = S.data.likes[ROT % Math.min(5, S.data.likes.length || 1)];
  const fav = (S.data.seeds || []).filter(s => s.tags && s.tags.length).sort((x, y) => y.x - x.x).slice(0, 8), more = fav.length ? [...new Set([fav[ROT % fav.length], fav[(ROT + 1) % fav.length]])] : [];
  Promise.all(more.map(s => getTracks(`/api/m/hits?n=${encodeURIComponent(s.an)}&sc=${encodeURIComponent(s.tags[0])}&r=${ROT}`).catch(() => []))).then(rows => {
    put('h-more', rows.map((ts, i) => { S.lists['more:' + i] = ts; return ts.length >= 4 ? cardRow(`More like ${more[i].a}`, ts, 'more:' + i) : ''; }).join('')); });
  if (seed) radio(seed.id).then(ts => { const l = ts.slice(1); S.lists.because = l; put('h-because', cardRow(`Because you liked ${seed.t}`, l, 'because', '#/radio/' + seed.id)); }).catch(() => {});
  Promise.all(g.slice(0, 2).map(x => getTracks(gurl(x)).then(ts => [x, ts]).catch(() => [x, []]))).then(rows => {
    put('h-genres', rows.map(([x, ts]) => { S.lists['g:' + x] = ts; return cardRow(`Top ${x} this week`, ts, 'g:' + x, '#/genre/' + encodeURIComponent(x)); }).join(''));
  });
  if (g[0]) getTracks('/api/m/jamendo?genre=' + encodeURIComponent(g[0]) + '&r=' + ROT).then(ts => { S.lists.jm = ts; if (ts.length >= 3) put('h-jm', cardRow(`Free ${g[0]} from Jamendo`, ts, 'jm')); }).catch(() => {});
  getTracks('/api/m/yt?genre=' + encodeURIComponent(g[0] || '') + '&r=' + ROT).then(ts => ts.length >= 3 || !g[0] ? ts : getTracks('/api/m/yt?r=' + ROT))
    .then(ts => { const l = rankRecs(ts, S.data, 20, { fresh: true, jitter: 4 }); S.lists.yt = l; if (l.length >= 3) put('h-yt', cardRow('Catchy new finds on YouTube', l, 'yt')); }).catch(() => {});
  getTracks('/api/m/mid?g=' + encodeURIComponent(g.slice(0, 4).join(',')) + '&r=' + ROT).then(ts => { const l = rankRecs(ts, S.data, 20, { fresh: true, jitter: .6 }); S.lists.mid = l; if (l.length >= 4) put('h-mid', cardRow('Rising artists', l, 'mid')); }).catch(() => {}); // under 1M followers
  for (const [k, u, title] of [['vs', '?small=1&r=', 'Viral songs, small artists'], ['vn', '?r=', 'Viral right now']]) getTracks('/api/m/viral' + u + ROT).then(ts => { const l = rankRecs(ts, S.data, 20, { fresh: true, jitter: 2 }); S.lists[k] = l; if (l.length >= 4) put('h-' + k, cardRow(title, l, k)); }).catch(() => {}); // TikTok and YouTube Shorts
  getTracks('/api/m/tiktok?r=' + ROT).then(ts => { const l = rankRecs(ts, S.data, 20, { fresh: true, jitter: 2 }); S.lists.tt = l; if (l.length >= 4) put('h-tt', cardRow('Big on TikTok', l, 'tt')); }).catch(() => {});
  getTracks('/api/m/trending').then(ts => { S.lists.trend = ts; put('h-trend', cardRow('Trending now', ts, 'trend', '#/genre/')); }).catch(() => {});
  for (const [k, sort] of [['gems', 'catchy'], ['party', 'party'], ['chill', 'chill']]) {
    getTracks('/api/m/gems?sort=' + sort).then(ts => { const l = rankRecs(ts, S.data, 20, { fresh: true, jitter: 6 }); S.lists[k] = l; put('h-' + k, cardRow(GEMS[sort].title, l, k, '#/gems/' + sort)); }).catch(() => {});
  }
}
// little-known songs scored for catchiness by an open music model (scripts/gems/score.py)
const GEMS = {
  catchy: { title: 'Hidden bangers', sub: 'Catchy songs with few plays yet', hue: 330 },
  party: { title: 'Party picks', sub: 'Underground songs made to dance to', hue: 20 },
  chill: { title: 'Chill finds', sub: 'Easy, calm songs few people know yet', hue: 200 }
};
function viewGems(main, sort) {
  const k = GEMS[sort] ? sort : 'catchy', m = GEMS[k];
  main.innerHTML = '<div class="spin"></div>';
  getTracks('/api/m/gems?sort=' + k).then(ts => listView(main, { title: m.title, sub: m.sub, tracks: ts, ctx: 'gems:' + k, cover: `<div class="ph cover" style="background:linear-gradient(135deg,hsl(${m.hue} 70% 45%),hsl(${(m.hue + 40) % 360} 70% 30%))!important">${I('music')}</div>` }))
    .catch(e => oops(main, e, () => viewGems(main, sort))).finally(() => paint(main));
}

// Dig: browse the scored gems catalog by style and vibe (#/dig/<vibe>/<genre>)
function viewDig(main, arg) {
  const [s0, ...gp] = String(arg || '').split('/'), sort = GEMS[s0] ? s0 : 'catchy';
  const g = gp.length ? gp.join('/') : (recsQuery(S.data).g[0] || ''), href = (s, x) => `#/dig/${s}/${encodeURIComponent(x)}`;
  main.innerHTML = `<div class="view-h"><h1>Dig</h1></div><p class="muted dig-sub">Hidden gems from small artists, scored for catchiness. Every artist here has under 100k followers.</p>
    <div class="chips dig-v" id="dig-v">${Object.entries(GEMS).map(([k, m]) => `<a class="chip" aria-pressed="${k === sort}" href="${href(k, g)}">${esc(m.title)}</a>`).join('')}</div>
    ${tossCta}
    <div class="chips dig-g" id="dig-g"></div><div id="dig-list"><div class="spin"></div></div>`;
  api('/api/m/gems/genres').then(j => {
    const gs = j.genres || [], el = $('#dig-g', main); if (!el) return;
    el.innerHTML = [`<a class="chip" aria-pressed="${!g}" href="${href(sort, '')}">All</a>`, ...gs.map(x => `<a class="chip" aria-pressed="${x.g === g}" href="${href(sort, x.g)}">${esc(x.g)} <small class="muted">${x.n}</small></a>`)].join('');
  }).catch(() => {});
  const list = $('#dig-list', main), ctx = `dig:${sort}:${g}`;
  getTracks(`/api/m/gems?sort=${sort}${g ? '&g=' + encodeURIComponent(g) : ''}`).then(ts => {
    if (!list.isConnected) return;
    if (g && !gp.length && ts.length < 10) return viewDig(main, sort + '/'); // your top style has too few gems: show all
    list.innerHTML = ts.length ? `<div class="actions dig-a"><button class="btn" id="dig-play">${I('play')}Play all</button><span class="muted">${songs(ts.length)}</span></div><div class="tracks" id="lt">${ts.map((t, i) => trRow(t, i)).join('')}</div>`
      : `<p class="empty">No gems in ${esc(g)} yet. New songs are scored every 6 hours.</p>`;
    bindTracks(list, ts, ctx); const b = $('#dig-play', list); if (b) b.onclick = () => playList(ts, 0, ctx);
  }).catch(e => oops(list, e, () => viewDig(main, arg))).finally(() => paint(main));
}

// Dig or Toss: one song card at a time with a short clip. Swipe right = dig it (the card gets buried in your pile),
// left = toss it (flung over your shoulder). The deck adapts (core nextToss); digs = likes, tosses = skips, so Home learns.
let toss = null; const tossLog = []; let digRun = 0, genreArt = null;
function stopToss() { if (toss) { toss.clip.pause(); toss.clip.removeAttribute('src'); toss = null; } }
const buzz = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch { /* not allowed */ } };
// songs swiped in earlier visits, so a new visit never starts with the same cards
const tossOld = new Set((() => { try { return JSON.parse(localStorage.getItem('niche:tossed')) || []; } catch { return []; } })());
function viewToss(main) {
  if (!audio.paused) { audio.pause(); syncPlay(); }
  const clip = new Audio(), pool = []; let cur = null, stopAt = 0, busy = null, loads = 0;
  main.innerHTML = `<div class="view-h"><h1>Dig or Toss</h1></div><p class="muted toss-n" id="toss-n"></p>
    <div class="toss"><div class="toss-deck" id="toss-deck"><div class="spin"></div></div><div class="toss-pile" id="toss-pile" aria-hidden="true"></div>
    <div class="tt-btns"><button class="tt-b toss-b" id="toss-toss" disabled>${I('toss')}Toss it</button><button class="tt-b love toss-b" id="toss-dig" disabled>${I('shovel')}Dig it</button></div>
    <p class="muted toss-taste" id="toss-taste"></p></div>`;
  const deck = $('#toss-deck', main), me = toss = { clip, key: k => k === 'ArrowRight' ? (fling(true), true) : k === 'ArrowLeft' ? (fling(false), true) : k === ' ' ? (clip.paused ? clip.play().catch(() => {}) : clip.pause(), true) : false };
  const stats = () => { const d = tossLog.filter(a => a.love).length, top = tossTaste(tossLog);
    $('#toss-n', main).textContent = tossLog.length ? `${d} dug · ${tossLog.length - d} tossed` : 'Right if you dig it. Left to toss it.';
    $('#toss-pile', main).style.setProperty('--h', Math.min(d, 30));
    $('#toss-taste', main).textContent = top.length ? 'Your dig pile: ' + top.join(', ') : ''; };
  const pop = msg => { const p = document.createElement('div'); p.className = 'toss-pop'; p.textContent = msg; deck.append(p); setTimeout(() => p.remove(), 1400); };
  const dirt = () => { for (let i = 0; i < 16; i++) { const s = document.createElement('i'); s.className = 'dirt';
    s.style.cssText = `left:${45 + Math.random() * 10}%;--x:${(Math.random() * 2 - 1) * 150}px;--y:${-(50 + Math.random() * 130)}px;--r:${Math.random() * 540}deg;--s:${0.6 + Math.random()}`;
    deck.append(s); setTimeout(() => s.remove(), 800); } };
  const fling = dig => {
    if (!cur || me !== toss) return; const t = cur, c = $('#toss-card', main);
    tossLog.push({ t, love: dig }); tossOld.add(t.id); localStorage.setItem('niche:tossed', JSON.stringify([...tossOld].slice(-1500)));
    if (dig) { if (!isLiked(S.data, t.id)) { toggleLike(S.data, t); ev(t, 'save'); api('/api/listen', { method: 'POST', body: { song: 'au:' + t.id, w: 1 } }).catch(() => {}); } }
    else { noteSkip(S.data, t, 0); ev(t, 'skip'); }
    save(); stats();
    digRun = dig ? digRun + 1 : 0;
    if (dig) { buzz([12, 40, 18]); dirt(); if ([3, 5, 10, 20].includes(digRun)) pop(`${digRun} digs in a row!`); } else buzz(8);
    if (c) { // old card animates out on top while the next one is already live, so fast taps never get lost
      c.removeAttribute('id'); c.classList.add('gone', dig ? 'dug' : 'tossed'); c.style.transition = ''; c.style.transform = '';
      c.style.setProperty('--x0', (parseFloat(c.dataset.dx) || 0) + 'px');
      setTimeout(() => c.remove(), 650);
    }
    next();
  };
  const drag = c => {
    let x0 = null, dx = 0, moved = false, armed = false;
    const set = v => { c.style.setProperty('--yes', Math.max(0, Math.min(1, v / 100))); c.style.setProperty('--no', Math.max(0, Math.min(1, -v / 100))); };
    c.onpointerdown = e => { x0 = e.clientX; dx = 0; moved = false; armed = false; c.style.transition = 'none'; };
    c.onpointermove = e => { if (x0 === null) return; dx = e.clientX - x0; if (!moved && Math.abs(dx) > 8) { moved = true; c.setPointerCapture(e.pointerId); }
      if (moved) { c.dataset.dx = dx; c.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`; set(dx); if (armed !== Math.abs(dx) > 90) { armed = !armed; if (armed) buzz(6); } } };
    c.onpointerup = c.onpointercancel = () => { if (x0 === null) return; x0 = null; if (moved && Math.abs(dx) > 90) return fling(dx > 0); c.style.transition = 'transform .2s'; c.style.transform = ''; set(0); };
    c.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  };
  const next = () => {
    if (me !== toss) return;
    cur = nextToss(pool, S.data, tossLog, tossOld);
    if (pool.filter(t => !tossOld.has(t.id)).length < 10) load(); // dig deeper before the pile runs out
    if (!cur && loads < 8) { clip.pause(); deck.innerHTML = '<div class="spin"></div>'; load().then(() => { if (pool.some(t => !tossOld.has(t.id))) next(); else { loads = 8; next(); } }); return; }
    if (!cur) { clip.pause(); deck.innerHTML = '<p class="empty">You dug through the whole pile. Fresh songs get buried here every 6 hours.</p>'; $('#toss-toss').disabled = $('#toss-dig').disabled = true; return; }
    for (const e of [...deck.children]) if (!e.matches('.gone,.dirt,.toss-pop')) e.remove(); // leave the running animation alone
    deck.insertAdjacentHTML('afterbegin', `<div class="toss-back"></div><div class="toss-card" id="toss-card" data-id="${esc(cur.id)}"><span class="toss-stamp yes">DIG IT</span><span class="toss-stamp no">TOSS IT</span>
      <button class="tt-art" id="toss-art" aria-label="Pause or play the clip"><img src="${esc(cur.art || '/app/icon-512.png')}" alt="" draggable="false"><span class="tt-pp">${I('pause')}</span></button>
      <b>${esc(cur.t)}</b><small>${esc(cur.a)}</small><span class="tt-tags">${esc([cur.m, cur.g].filter(Boolean).join(' · '))}</span><div class="tt-bar"><i id="toss-prog"></i></div></div>`);
    drag($('#toss-card', main));
    $('#toss-art', main).onclick = () => { clip.paused ? clip.play().catch(() => {}) : clip.pause(); };
    clip.src = STREAM(cur.id); stopAt = 0; clip.play().catch(() => {});
  };
  clip.onloadedmetadata = () => { const d = clip.duration || 0; if (d > 40) clip.currentTime = Math.min(d * 0.35, d - 20); stopAt = clip.currentTime + 15; };
  clip.ontimeupdate = () => { const p = $('#toss-prog', main); if (!stopAt) return; if (p) p.style.width = Math.min(100, 100 - (stopAt - clip.currentTime) / 15 * 100) + '%'; if (clip.currentTime >= stopAt) clip.pause(); };
  clip.onplay = clip.onpause = () => { const pp = $('.toss-card .tt-pp', main); if (pp) pp.innerHTML = I(clip.paused ? 'play' : 'pause'); };
  $('#toss-dig', main).onclick = () => fling(true); $('#toss-toss', main).onclick = () => fling(false);
  stats();
  const q = recsQuery(S.data); if (!q.g.length) q.g = topGenres([...S.data.likes, ...S.data.recent]);
  // live deck: a new random seed each visit pulls a different slice (underground trending, newest uploads, random gems) plus recs and Jamendo
  load().then(() => { if (me !== toss) return; $('#toss-toss', main).disabled = $('#toss-dig', main).disabled = false; next(); });
  function load() {
    if (busy) return busy; loads++;
    const g = q.g.slice(0, 3).map(encodeURIComponent).join(','), seed = () => Math.floor(Math.random() * 40), ids = new Set(pool.map(t => t.id));
    const srcs = ['/api/m/fresh?g=' + g + '&s=' + seed(), '/api/m/fresh?s=' + seed(), ...(loads === 1 ? [recsUrl(q, '') + seed() % 12] : []), ...(q.g[0] ? ['/api/m/jamendo?genre=' + encodeURIComponent(q.g[loads % q.g.length]) + '&r=' + seed() % 12] : [])];
    return (busy = Promise.all(srcs.map(u => getTracks(u).catch(() => []))).then(ls => {
      for (let i = 0; ls.some(l => l[i]); i++) for (const l of ls) { const t = l[i]; if (t && !ids.has(t.id)) { ids.add(t.id); pool.push(t); } }
      busy = null;
    }));
  }
}

// songs for one mood, in the listener's top genre (all genres when there is none)
function viewMood(main, mood) {
  const m = MOODS.includes(mood) ? mood : MOODS[0], g = recsQuery(S.data).g[0] || '';
  main.innerHTML = '<div class="spin"></div>';
  // a mood can be empty inside one genre: fall back to the mood across all genres
  getTracks(`/api/m/mood?m=${m}${g ? '&g=' + encodeURIComponent(g) : ''}`).then(ts => ts.length || !g ? [ts, g] : getTracks(`/api/m/mood?m=${m}`).then(t2 => [t2, ''])).then(([ts, g]) => listView(main, { title: `${m} songs`, sub: g ? `Mood mix in ${g}` : 'Mood mix', tracks: ts, ctx: 'mood:' + m, cover: `<div class="ph cover" style="background:linear-gradient(135deg,hsl(${hue(m)} 70% 45%),hsl(${(hue(m) + 40) % 360} 70% 30%))!important">${I('music')}</div>` }))
    .catch(e => oops(main, e, () => viewMood(main, mood))).finally(() => paint(main));
}

let searchT = 0;
function viewSearch(main) {
  const q0 = sessionStorage.getItem('niche:q') || '';
  main.innerHTML = `<div class="view-h"><h1>Search</h1></div><form class="search-box" role="search" id="sf">${I('search')}<input id="q" type="search" placeholder="Songs, artists, moods" autocomplete="off" value="${esc(q0)}" aria-label="Search"></form><div id="sr"></div>`;
  const sr = $('#sr', main), inp = $('#q', main);
  const genresGrid = () => `<section class="row"><h2>Browse by mood</h2><div class="chips" id="moods">${moodChips(S.data).map(m => `<a class="chip" href="#/mood/${m}">${m}</a>`).join('')}</div></section><section class="row"><h2>Browse genres</h2><div class="grid-g">${GENRES.map(g => `<a class="gtile" href="#/genre/${encodeURIComponent(g)}" data-gt="${esc(g)}" style="--h1:${hue(g)};--h2:${(hue(g) + 40) % 360}"><span>${esc(g)}</span></a>`).join('')}</div></section>`;
  // real song covers behind each genre tile; the CSS fade keeps the name readable
  const tileArt = () => (genreArt = genreArt || api('/api/m/genre-art?g=' + GENRES.map(encodeURIComponent).join(',')).then(j => j.art || {}).catch(() => (genreArt = null, {})))
    .then(art => {
      const miss = GENRES.filter(g => !art[g]);
      // the big batch can drop a few upstream covers: ask for each missing one alone (own small cached call)
      if (miss.length && !tileArt.retried) { tileArt.retried = true; Promise.all(miss.map(g => api('/api/m/genre-art?g=' + encodeURIComponent(g)).then(j => { if (j.art && j.art[g]) art[g] = j.art[g]; }).catch(() => {}))).then(() => paintTiles(art)); }
      paintTiles(art);
    });
  const paintTiles = art => $$('[data-gt]', sr).forEach(a => { const u = art[a.dataset.gt]; if (u) { a.style.setProperty('--img', `url("${u.replace(/["\\]/g, '')}")`); a.classList.add('has-art'); } });
  const list = (sl, ts, more = '') => { sl.innerHTML = ts.length ? `<section class="row"><h2>Songs</h2><div class="tracks">${ts.map((t, i) => trRow(t, i)).join('')}</div></section>${more}` : ''; bindTracks(sl, ts, 'search'); };
  const run = async () => {
    const q = inp.value.trim(); sessionStorage.setItem('niche:q', q);
    if (!q) {
      const rq = S.data.searches || [];
      sr.innerHTML = (rq.length ? `<section class="row" id="rq"><div class="view-h"><h2>Recent searches</h2><button class="chip" id="rq-clear">Clear</button></div><div class="recent-q">${rq.map(x => `<button class="chip" data-rq="${esc(x)}">${I('clock')}${esc(x)}</button>`).join('')}</div></section>` : '') + genresGrid(); tileArt();
      $$('[data-rq]', sr).forEach(b => b.onclick = () => { inp.value = b.dataset.rq; run(); });
      const cl = $('#rq-clear', sr); if (cl) cl.onclick = () => { S.data.searches = []; save(); run(); };
      return;
    }
    sr.innerHTML = '<div class="spin"></div>';
    try {
      const ts = await getTracks('/api/m/search?q=' + encodeURIComponent(q)); if (inp.value.trim() !== q) return;
      sr.innerHTML = '<div id="ask"></div><div id="sl"></div>'; const sl = $('#sl', sr), has = ts.some(t => fits(q, t));
      list(sl, ts, has ? '<p class="empty"><button class="chip" id="ask-go">Not here? Look for it</button></p>' : ''); paint(sr);
      if (has) $('#ask-go', sl).onclick = e => { e.currentTarget.parentNode.remove(); look(q, ts); inp.scrollIntoView({ block: 'center' }); };
      else { clearTimeout(run.a); run.a = setTimeout(() => look(q, ts), ts.length ? 1100 : 700); } // wait until the typing stops
      if (ts.length) { clearTimeout(run.k); run.k = setTimeout(() => { if (inp.value.trim() === q) { pushSearch(S.data, q); save(); } }, 1500); }
    } catch (e) { oops(sr, e, run); }
  };
  // no song fits the words: the server looks for it on the artist's own YouTube channel and keeps it
  const look = async (q, old) => {
    const box = $('#ask', sr), here = () => box && box.isConnected && inp.value.trim() === q; if (!here()) return;
    if (q.length < 3) { box.innerHTML = $('.tr', sr) ? '' : `<p class="empty">No songs found for "${esc(q)}".</p>`; return; }
    box.innerHTML = `<div class="spin"></div><p class="empty" role="status">Looking for "${esc(q)}"…</p>`;
    const r = await api('/api/m/ask', { method: 'POST', body: { q } }).catch(() => ({ tracks: [], busy: true })); if (!here()) return;
    const ts = r.tracks || [];
    if (!ts.length) { box.innerHTML = `<p class="empty" role="status">${r.known ? `We can't play "${esc(q)}" yet. We'll keep looking.` : r.busy ? 'We could not look right now. Try again later.' : `No songs found for "${esc(q)}".`}</p>`; return; }
    box.innerHTML = `<section class="row"><h2>Found for you</h2><div class="tracks">${ts.map((t, i) => trRow(t, i)).join('')}</div></section>`;
    const rest = old.filter(t => !ts.some(x => x.id === t.id)); if (rest.length < old.length) list($('#sl', sr), rest); // a found song shows once
    bindTracks(box, ts, 'search'); paint(sr); pushSearch(S.data, q); save();
  };
  inp.oninput = () => { clearTimeout(searchT); clearTimeout(run.a); searchT = setTimeout(run, 280); };
  $('#sf', main).onsubmit = e => { e.preventDefault(); clearTimeout(searchT); run(); inp.blur(); };
  run(); if (matchMedia('(pointer:fine)').matches) inp.focus();
}

function listView(main, { title, sub, tracks, ctx, cover, actions = '', extra, empty }) {
  main.innerHTML = `<div class="hero">${cover || art(tracks[0], 'cover')}<div><small class="muted">${esc(sub || '')}</small><h1>${esc(title)}</h1><span class="muted">${songs(tracks.length)}${tracks.some(t => t.d) ? ', ' + fmt(tracks.reduce((s, t) => s + (t.d || 0), 0)) : ''}</span>
    <div class="actions">${tracks.length ? `<button class="btn" id="l-play">${I('play')}Play</button><button class="ib" id="l-shuf" aria-label="Shuffle play">${I('shuffle')}</button>` : ''}${actions}</div></div></div>
    <div class="tracks" id="lt">${tracks.map((t, i) => trRow(t, i)).join('') || `<p class="empty">${esc(empty || 'Nothing here yet.')}</p>`}</div>`;
  bindTracks(main, tracks, ctx, extra);
  const p = $('#l-play', main); if (p) p.onclick = () => { Q.setShuffle(false); syncNp(); playList(tracks, 0, ctx); };
  const s = $('#l-shuf', main); if (s) s.onclick = () => { Q.shuffle = true; playList(tracks, Math.floor(Math.random() * tracks.length), ctx); };
}
function viewLiked(main) { listView(main, { title: 'Liked songs', sub: 'Playlist', tracks: S.data.likes, ctx: 'liked', cover: `<div class="ph cover">${I('heart', true)}</div>`, empty: 'Tap the heart on any song to save it here.' }); }
function viewRecent(main) { listView(main, { title: 'Recently played', sub: 'History', tracks: S.data.recent, ctx: 'recent', cover: `<div class="ph cover">${I('clock')}</div>`, empty: 'Songs you play show up here.' }); }
function viewGenre(main, g) {
  main.innerHTML = '<div class="spin"></div>';
  getTracks('/api/m/trending?genre=' + encodeURIComponent(g || '')).then(ts => listView(main, { title: g || 'Trending', sub: 'Trending this week', tracks: ts, ctx: 'genre:' + g, cover: `<div class="ph cover" style="background:linear-gradient(135deg,hsl(${hue(g || 'x')} 70% 45%),hsl(${(hue(g || 'x') + 40) % 360} 70% 30%))!important">${I('music')}</div>` }))
    .catch(e => oops(main, e, () => viewGenre(main, g))).finally(() => paint(main));
}
// load failed: say why (offline or the error) and offer a retry, never a dead end
function oops(el, e, retry) {
  el.innerHTML = `<div class="empty oops" id="oops"><p>${navigator.onLine === false ? 'You are offline. Check your connection.' : esc((e && e.message) || 'Something went wrong.')}</p><button class="btn" id="retry">Try again</button></div>`;
  $('#retry', el).onclick = () => { el.innerHTML = '<div class="spin"></div>'; retry(); };
}
function viewArtist(main, aid) {
  main.innerHTML = '<div class="spin"></div>';
  api('/api/m/artist/' + encodeURIComponent(aid)).then(j => {
    const ts = j.tracks || [], ar = j.artist, num = x => Number(x).toLocaleString('en-US'), plays = ts.reduce((s, t) => s + (t.p || 0), 0);
    const name = (ar && ar.name) || (ts[0] ? ts[0].a : 'Artist'), fol = isFollowing(S.data, aid);
    const btn = `<button class="btn${fol ? ' ghost' : ''}" id="ar-follow" aria-pressed="${fol}">${fol ? 'Following' : 'Follow'}</button>`;
    const stats = ar && !ar.big ? `<div class="artist-stats" id="ar-stats"><span class="chip">${num(ar.f)} follower${ar.f === 1 ? '' : 's'}</span><span class="chip">${num(plays)} plays</span>${ar.loc ? `<span class="chip">${esc(ar.loc)}</span>` : ''}${ar.f < 1000 ? '<span class="chip early" id="ar-early">You found them early</span>' : ''}</div>` : '';
    listView(main, { title: name, sub: ar && !ar.big && ar.f <= 1e6 ? (ar.f <= 1e5 ? 'Small artist' : 'Mid-size artist') : 'Artist', tracks: ts, ctx: 'artist:' + aid, actions: btn + stats });
    $('#ar-follow', main).onclick = e => {
      const on = toggleFollow(S.data, { id: aid, a: name, art: (ts[0] || {}).art }), b = e.currentTarget; save();
      b.textContent = on ? 'Following' : 'Follow'; b.classList.toggle('ghost', on); b.setAttribute('aria-pressed', on);
      toast(on ? `Following ${name}` : `Unfollowed ${name}`); buzz(on ? 12 : 6);
    };
  })
    .catch(e => oops(main, e, () => viewArtist(main, aid))).finally(() => paint(main));
}
function viewRadio(main, id) {
  main.innerHTML = '<div class="spin"></div>';
  radio(id).then(ts => listView(main, { title: (ts[0] ? ts[0].t : 'Song') + ' Radio', sub: 'Radio', tracks: ts, ctx: 'radio:' + id, cover: `<div class="ph cover">${I('radio')}</div>` }))
    .catch(e => oops(main, e, () => viewRadio(main, id))).finally(() => paint(main));
}
function viewLibrary(main) {
  const pl = S.data.playlists;
  main.innerHTML = `<div class="view-h"><h1>Your library</h1><div class="actions"><a class="btn ghost" id="lib-import" href="#/import">${I('import')}Import</a><button class="btn" id="new-pl">${I('plus')}New playlist</button></div></div>
    <div class="lib-list"><a class="lib-item" href="#/liked"><div class="ph">${I('heart', true)}</div><span><b>Liked songs</b><small>${songs(S.data.likes.length)}</small></span></a>
    <a class="lib-item" href="#/recent"><div class="ph" style="background:linear-gradient(135deg,#3d8bff,#7a2bff)!important">${I('clock')}</div><span><b>Recently played</b><small>${songs(S.data.recent.length)}</small></span></a>
    ${pl.map(p => `<a class="lib-item" href="#/playlist/${p.id}">${art(p.tracks[0])}<span><b>${esc(p.name)}</b><small>Playlist · ${songs(p.tracks.length)}</small></span></a>`).join('')}</div>
    <h2 class="lib-h">Artists you follow</h2><div class="lib-list" id="lib-artists">${(S.data.follows || []).map(x => `<a class="lib-item" href="#/artist/${encodeURIComponent(x.id)}">${x.art ? `<img class="round" src="${esc(x.art)}" alt="" loading="lazy">` : `<div class="ph round">${I('user')}</div>`}<span><b>${esc(x.a)}</b><small>Artist</small></span></a>`).join('') || '<p class="muted">Tap Follow on an artist page. Their songs show up more in Made for you.</p>'}</div>`;
  $('#new-pl', main).onclick = () => editPlaylist(null);
}
const plById = id => S.data.playlists.find(p => p.id === id);
function viewPlaylist(main, id) {
  const p = plById(id); if (!p) { main.innerHTML = '<p class="empty">This playlist is gone. <a class="link" href="#/library">Back to library</a></p>'; return; }
  listView(main, { title: p.name, sub: p.desc || 'Playlist', tracks: p.tracks, ctx: 'pl:' + id, empty: 'Add songs with the ⋯ menu or "Add to playlist" in the player.',
    actions: `${p.tracks.length ? `<button class="ib" id="pl-export" aria-label="Move playlist to another app">${I('get')}</button>` : ''}<button class="ib" id="pl-share" aria-label="Share playlist">${I('share')}</button><button class="ib" id="pl-edit" aria-label="Edit playlist">${I('edit')}</button><button class="ib" id="pl-del" aria-label="Delete playlist">${I('trash')}</button>`,
    extra: i => [
      ['up', 'Move up', () => { moveItem(p.tracks, i, i - 1); p.t = Date.now(); save(); route(); }],
      ['down', 'Move down', () => { moveItem(p.tracks, i, i + 1); p.t = Date.now(); save(); route(); }],
      ['trash', 'Remove from this playlist', () => { p.tracks.splice(i, 1); p.t = Date.now(); save(); toast('Removed'); route(); }]] });
  $('#pl-edit', main).onclick = () => editPlaylist(p);
  $('#pl-del', main).onclick = () => confirmSheet(`Delete "${p.name}"?`, 'Delete', () => { S.data.playlists = S.data.playlists.filter(x => x.id !== p.id); S.data.deleted = { ...(S.data.deleted || {}), [p.id]: Date.now() }; save(); toast('Playlist deleted'); location.hash = '#/library'; });
  $('#pl-share', main).onclick = () => sharePlaylist(p);
  if (p.tracks.length) $('#pl-export', main).onclick = () => exportSheet(p);
  if ((p.miss || []).length) {
    main.insertAdjacentHTML('beforeend', `<section id="pl-miss"><h2 class="lib-h">Not on Niche yet (${p.miss.length})</h2><ul class="miss">${missRows(p.miss)}</ul><button class="chip" id="miss-again">Look again</button></section>`);
    $('#miss-again', main).onclick = async e => {
      const b = e.target; b.disabled = true;
      try {
        const want = p.miss, got = await findSongs(want, n => { b.textContent = `Looking... ${n} of ${want.length}`; });
        const add = got.filter(Boolean); add.forEach(t => addToPlaylist(p, t)); p.miss = want.filter((x, i) => !got[i]); p.t = Date.now(); save();
        toast(add.length ? `Found ${songs(add.length)}` : 'No new songs found'); if (b.isConnected) route();
      } catch (er) { toast(er.message); b.disabled = false; b.textContent = 'Look again'; }
    };
  }
}
// ---------- playlists in and out ----------
const missRows = l => l.map(x => `<li><b>${esc(x.t)}</b>${x.a ? `<small>${esc(x.a)}</small>` : ''}</li>`).join('');
// names -> songs, 4 per call and 3 calls at once. Answer has one track or null per name.
async function findSongs(items, step) {
  const out = Array(items.length).fill(null); let todo = items.map((_, i) => i), next = 0, done = 0, bad = 0;
  const work = async () => {
    while (next < todo.length) {
      const at = todo.slice(next, next + 4), part = at.map(i => items[i]); next += 4; let r = null;
      for (let n = 0; n < 2 && !r; n++) r = await api('/api/import/find', { method: 'POST', body: { items: part } }).catch(() => null);
      if (r) r.tracks.forEach((t, k) => { out[at[k]] = t; }); else bad += part.length;
      done += part.length; step(Math.min(done, items.length));
    }
  };
  step(0); await Promise.all([work(), work(), work()]);
  if (bad === items.length) throw new Error("Couldn't look for songs right now. Try again.");
  todo = todo.filter(i => !out[i]); next = 0; // one more round for the rest: the server only searches YouTube for two songs a call
  if (todo.length) await Promise.all([work(), work(), work()]);
  return out;
}
// once a day: look again for songs an import missed, and add them (one playlist each time the app opens)
async function lookBack() {
  if (!S.user || !navigator.onLine) return;
  let last = {}; try { last = JSON.parse(localStorage.getItem('niche:looked') || '{}') || {}; } catch { /* bad json */ }
  const uid = S.user.id, p = (S.data.playlists || []).find(x => (x.miss || []).length && Date.now() - Math.max(last[x.id] || 0, x.created || 0) > 20 * 36e5); if (!p) return;
  try { localStorage.setItem('niche:looked', JSON.stringify({ ...last, [p.id]: Date.now() })); } catch { return; }
  const want = p.miss.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).slice(0, 40).map(x => x[1]), got = await findSongs(want, () => {}).catch(() => []);
  const now = S.user && S.user.id === uid && S.data.playlists.find(x => x.id === p.id), key = x => x.t + '|' + x.a, ok = new Set(want.filter((x, i) => got[i]).map(key)); if (!now || !ok.size) return;
  got.filter(Boolean).forEach(t => addToPlaylist(now, t)); now.miss = (now.miss || []).filter(x => !ok.has(key(x))); now.t = Date.now(); save();
  toast(`Found ${songs(ok.size)} for "${now.name}"`); if (location.hash.includes(now.id)) route();
}
function importBox(el, saveText, saved) {
  el.innerHTML = `<form id="f" style="max-width:560px"><label class="field"><span>Paste a playlist link, or one song per line</span><textarea name="text" placeholder="https://open.spotify.com/playlist/...&#10;or&#10;Artist - Song title"></textarea></label>
    <p class="muted imp-tip">Links from Spotify, Apple Music, YouTube Music, Deezer, Tidal, Audius and ListenBrainz work. The playlist must be public. For any other app, choose a file (CSV, TXT, M3U, PLS, XSPF or JSON).</p>
    <div class="err" id="ferr"></div><div class="actions"><button class="btn" id="imp-go">Import</button><button type="button" class="btn ghost" id="imp-pick">Choose a file</button><input type="file" id="imp-file" accept=".csv,.txt,.tsv,.m3u,.m3u8,.pls,.xspf,.jspf,.json,text/csv,text/plain" hidden></div></form><div id="imp-res"></div>`;
  const f = $('#f', el), go = $('#imp-go', el), err = $('#ferr', el), res = $('#imp-res', el);
  const run = async (text, name, list) => {
    if (go.disabled) return;
    go.disabled = true; go.textContent = 'Reading...'; err.textContent = ''; res.innerHTML = '';
    try {
      let r;
      if (list) r = list;
      else if (isLink(text)) { if (!(linkKind(text) || {}).kind) throw new Error(BADLINK); r = await api('/api/import', { method: 'POST', body: { url: text.trim() } }); }
      else {
        const ls = parseLists(text); if (!ls.length) throw new Error(name ? 'We found no songs in that file.' : 'Paste a link, or one song per line.');
        if (ls.length > 1) { // a Spotify data file: pick one of its playlists
          res.innerHTML = `<h2 class="lib-h">Which playlist?</h2><div class="actions" id="imp-lists" style="flex-wrap:wrap">${ls.map((x, i) => `<button type="button" class="chip" data-l="${i}">${esc(x.name || 'Playlist ' + (i + 1))} (${x.total})</button>`).join('')}</div>`;
          $$('[data-l]', res).forEach(b => b.onclick = () => run('', '', ls[+b.dataset.l]));
          go.textContent = 'Import'; go.disabled = false; return;
        }
        r = { ...ls[0], name: ls[0].name || name || 'My imported songs', total: ls[0].total || ls[0].items.length };
      }
      const ask = r.items.filter(x => !x.tr), hit = ask.length ? await findSongs(ask, n => { go.textContent = `Finding songs... ${n} of ${ask.length}`; }) : []; let at = 0;
      const got = r.items.map(x => x.tr || hit[at++]); // tr: a song we can play as it is (Audius)
      if (!el.isConnected) return;
      const seen = new Set(), tracks = got.filter(t => t && !seen.has(t.id) && seen.add(t.id)), miss = r.items.filter((x, i) => !got[i]).map(x => ({ t: x.t, a: x.a, ...(x.d ? { d: x.d } : {}) }));
      if (!tracks.length) throw new Error(`We couldn't find ${r.items.length === 1 ? 'that song' : `those ${r.items.length} songs`} on Niche.`);
      const short = r.cut ? `<p class="banner"><span>Tidal only shows us the first ${r.items.length} songs. If yours has more, save it as a file at <a class="link" href="https://www.tunemymusic.com/transfer" target="_blank" rel="noopener">tunemymusic.com</a>, then tap Choose a file.</span></p>` : r.total > r.items.length ? `<p class="banner"><span>${r.from === 'spotify' ? `Spotify only shows us the first ${r.items.length} of ${r.total} songs. To get them all, save the playlist as a file at <a class="link" href="https://exportify.net" target="_blank" rel="noopener">exportify.net</a>, then tap Choose a file.` : `We read the first ${r.items.length} of ${r.total} songs.`}</span></p>` : '';
      res.innerHTML = `<div class="row" style="margin-top:22px"><h2>Found ${tracks.length} of ${r.items.length} songs</h2>${short}<label class="field" style="max-width:560px"><span>Playlist name</span><input id="imp-name" maxlength="80" value="${esc(r.name || 'Imported playlist')}"></label><div class="tracks">${tracks.map((t, i) => trRow(t, i, { noMenu: true })).join('')}</div>
        ${miss.length ? `<h2 class="lib-h">Not on Niche yet (${miss.length})</h2><ul class="miss">${missRows(miss)}</ul>` : ''}</div><div class="ob-bar"><button class="btn" id="imp-save">${saveText}</button></div>`;
      bindTracks(res, tracks, 'import'); paint(res);
      $('#imp-save', res).onclick = e => {
        e.target.disabled = true; const now = Date.now(), p = { id: newId(), name: $('#imp-name', res).value.trim() || 'Imported playlist', desc: 'Imported playlist', tracks: tracks.map(slim), ...(miss.length ? { miss } : {}), created: now, t: now };
        S.data.playlists.push(p); save(); saved(p, tracks);
      };
      go.textContent = 'Import again';
    } catch (er) { err.textContent = er.message; go.textContent = 'Import'; }
    go.disabled = false;
  };
  f.onsubmit = e => { e.preventDefault(); run(f.text.value); };
  $('#imp-pick', el).onclick = () => $('#imp-file', el).click();
  $('#imp-file', el).onchange = async e => { const x = e.target.files[0]; e.target.value = ''; if (!x) return; if (x.size > 15e6) { err.textContent = 'That file is too big.'; return; } run(fileText(await x.arrayBuffer()), x.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 80)); };
}
function viewImport(main) {
  main.innerHTML = '<div class="view-h"><h1>Import a playlist</h1></div><div id="imp"></div>';
  importBox($('#imp', main), 'Save playlist', p => { toast('Playlist saved'); location.hash = '#/playlist/' + p.id; });
}
function exportSheet(p) {
  const y = ytLinks(p), all = p.tracks.length;
  openSheet(`<h3>Move "${esc(p.name)}"</h3>
    ${y.links.map((u, i) => `<a class="opt" data-yt href="${u}" target="_blank" rel="noopener">${I('play')}<span>Play it on YouTube${y.links.length > 1 ? ` (part ${i + 1})` : ''}<small class="muted">${y.n < all ? `${y.n} of ${all} songs are on YouTube` : 'Opens as one list'}</small></span></a>`).join('')}
    <button class="opt" id="ex-csv">${I('get')}<span>Download song list<small class="muted">A file that other music apps can read</small></span></button>
    <button class="opt" id="ex-copy">${I('list')}<span>Copy song list</span></button>
    <a class="opt" id="ex-tmm" href="https://www.tunemymusic.com/transfer" target="_blank" rel="noopener">${I('share')}<span>Send to Spotify, Apple Music or any other app<small class="muted">This copies your songs and opens TuneMyMusic, an outside site. Tap Free text, paste, then pick your app.</small></span></a>
    <div class="sheet-actions"><button class="btn ghost" data-close>Close</button></div>`);
  const copy = async () => { try { await navigator.clipboard.writeText(toText(p)); toast('Song list copied'); } catch { toast("Couldn't copy. Download the file instead."); } };
  $('#ex-copy').onclick = copy; $('#ex-tmm').addEventListener('click', copy);
  $('#ex-csv').onclick = () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([toCsv(p)], { type: 'text/csv;charset=utf-8' })); a.href = u; a.download = (p.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'playlist') + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
}
async function sharePlaylist(p) {
  try {
    const r = await api('/api/share', { method: 'POST', body: { id: p.shareId, name: p.name, desc: p.desc, by: S.user.name, tracks: p.tracks } });
    if (p.shareId !== r.id) { p.shareId = r.id; save(); }
    const link = `${location.origin}/app/#/p/${r.id}`;
    openSheet(`<h3>Share "${esc(p.name)}"</h3><p class="muted">Anyone with this link can listen. It updates when you share again.</p><label class="field"><input id="share-link" readonly value="${esc(link)}"></label>
      <div class="sheet-actions"><button class="btn ghost" data-close>Close</button><button class="btn" id="share-copy">${navigator.share ? 'Share' : 'Copy link'}</button></div>`);
    $('#share-link').select();
    $('#share-copy').onclick = async () => { try { if (navigator.share) await navigator.share({ title: p.name, url: link }); else { await navigator.clipboard.writeText(link); toast('Link copied'); } } catch { /* dismissed */ } };
  } catch (e) { toast(e.message); }
}
function viewShared(main, id) {
  main.innerHTML = '<div class="spin"></div>';
  api('/api/share/' + encodeURIComponent(id)).then(({ playlist: p }) => {
    listView(main, { title: p.name, sub: `Shared playlist${p.by ? ' by ' + p.by : ''}`, tracks: p.tracks, ctx: 'share:' + id, actions: `<button class="btn ghost" id="sh-save">${I('plus')}Save to library</button>` });
    $('#sh-save', main).onclick = () => { const now = Date.now(), nid = newId(); S.data.playlists.push({ id: nid, name: p.name, desc: p.desc || '', tracks: p.tracks.map(slim), created: now, t: now }); save(); toast('Saved to your library'); location.hash = '#/playlist/' + nid; };
    paint(main);
  }).catch(e => { if (e.status === 404) main.innerHTML = '<p class="empty">This shared playlist was not found.</p>'; else oops(main, e, () => viewShared(main, id)); });
}
function viewDonate(main, arg) {
  const sid = (String(arg || '').match(/^thanks\/(cs_[A-Za-z0-9_]+)$/) || [])[1], mode = S.cfg.donate;
  if (!mode && !sid) { location.hash = '#/home'; return; }
  main.innerHTML = `<div class="view-h"><h1>Support Niche</h1></div><section class="set-sec" id="dn">
    <p class="muted">Niche is free. Donations pay for servers and keep it ad-free. Payments run on Stripe; we never see your card.</p>
    ${!mode ? '' : `${mode === 'test' ? '<p class="muted" id="dn-test">Test mode: no real money moves.</p>' : ''}
    <div class="seg" role="group" aria-label="Amount">${[3, 5, 10, 25].map(a => `<button data-amt="${a}">$${a}</button>`).join('')}</div>
    <form id="dn-f" style="margin-top:14px;display:flex;gap:8px;align-items:center"><label>Other $<input id="dn-amt" type="number" min="1" max="500" step="1" value="5" style="width:90px"></label><button class="btn" id="dn-go">Donate</button></form><p class="err" id="dn-err"></p>`}</section>`;
  if (sid) api('/api/donate/' + sid).then(r => { $('#dn', main).innerHTML = r.paid ? `<h2 id="dn-thanks">Thank you!</h2><p class="muted">Your $${r.amount.toFixed(2)} donation went through.</p>` : '<p class="muted">Payment not finished.</p>'; }).catch(() => {});
  if (!mode || sid) return;
  $$('[data-amt]', main).forEach(b => b.onclick = () => { $('#dn-amt').value = b.dataset.amt; $$('[data-amt]', main).forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('#dn-f').onsubmit = async e => {
    e.preventDefault(); const b = $('#dn-go'); b.disabled = true; $('#dn-err').textContent = '';
    try { location.href = (await api('/api/donate', { method: 'POST', body: { amount: Number($('#dn-amt').value) } })).url; } catch (er) { $('#dn-err').textContent = er.message; b.disabled = false; }
  };
}
// who we owe thanks to. No outside code is copied into the converter today; if that changes, add its name and full license text here.
const CREDITS = [
  ['Music', [['Audius', 'https://audius.co', 'Songs and playlists, through its open API'], ['Jamendo', 'https://www.jamendo.com', 'Creative Commons songs'], ['YouTube', 'https://www.youtube.com', 'Videos play in the official YouTube player']]],
  ['Playlist converter', [['Exportify', 'https://github.com/pavelkomarov/exportify', 'Open source (MIT License), by Pavel Komarov. We link to it to save long Spotify playlists, and we read its files'], ['ListenBrainz', 'https://listenbrainz.org', 'Open playlists, by the MetaBrainz Foundation'], ['Deezer', 'https://developers.deezer.com', 'Playlist and artist names'], ['Wikidata', 'https://www.wikidata.org', 'Artist channels (CC0, free for all)'], ['XSPF and JSPF', 'https://www.xspf.org', 'Open playlist file formats, by Xiph.Org'], ['TuneMyMusic', 'https://www.tunemymusic.com', 'An outside site we link to, for sending playlists to other apps']]]
];
function viewCredits(main) {
  main.innerHTML = `<div class="view-h"><h1>Credits</h1></div>${CREDITS.map(([h, l]) => `<section class="set-sec"><h2>${h}</h2>${l.map(([n, u, d]) => `<p style="margin:0 0 12px"><a class="link" href="${u}" target="_blank" rel="noopener">${n}</a><br><small class="muted">${d}.</small></p>`).join('')}</section>`).join('')}
    <p class="muted">Niche is not made or backed by any of these. Names belong to their owners.</p>`;
}
function viewSettings(main) {
  const u = S.user, th = localStorage.getItem('niche:theme') || 'system';
  main.innerHTML = `<div class="view-h"><h1>Settings</h1></div>
    <section class="set-sec"><h2>Account</h2>
      <div class="set-row"><span><b id="set-name">${esc(u.name)}</b><br><small class="muted">${esc(u.email)}</small>${u.no ? `<br><small class="muted" id="set-no">Member #${u.no}</small>` : ''}</span><button class="chip" id="set-rename">${I('edit')}Change name</button></div>
      ${S.cfg.mail !== 'live' ? '' : `<div class="set-row"><span>Email ${u.verified ? '<span class="ok">confirmed</span>' : '<span class="muted">not confirmed</span>'}</span>${u.verified ? '' : '<button class="chip" id="vb-resend">Resend email</button>'}</div>`}
      ${u.hasPassword ? '' : '<div class="set-row"><span class="muted">You sign in with Google.</span></div>'}
    </section>
    <section class="set-sec"><h2>Look</h2><div class="set-row"><span>Theme</span><div class="seg" role="group" aria-label="Theme">${['system', 'dark', 'light'].map(x => `<button data-th="${x}" aria-pressed="${th === x}">${x[0].toUpperCase() + x.slice(1)}</button>`).join('')}</div></div></section>
    <section class="set-sec"><h2>App</h2><div class="set-row"><span>Install Niche on this computer or phone</span><a class="chip" href="#/get" id="set-get">${I('get')}Get the app</a></div></section>
    <section class="set-sec"><h2>Taste</h2><div class="set-row"><span class="muted">Genres: ${esc(S.data.genres.join(', ') || 'none yet')}</span><a class="chip" id="set-taste" href="#/welcome">${S.cfg.google ? 'Use my YouTube or pick artists' : 'Pick artists again'}</a></div></section>
    ${S.cfg.donate ? '<section class="set-sec"><h2>Support</h2><div class="set-row"><span>Help keep Niche free and ad-free</span><a class="chip" href="#/donate" id="set-donate">Donate</a></div></section>' : ''}
    <section class="set-sec"><h2>About</h2><p class="muted" style="margin:0">Music streams from independent artists on <a class="link" href="https://audius.co" target="_blank" rel="noopener">Audius</a>, who upload and allow streaming through its open API, and Creative Commons songs from <a class="link" href="https://www.jamendo.com" target="_blank" rel="noopener">Jamendo</a>.</p>
      <p style="margin:12px 0 0"><a class="link" href="#/credits" id="set-credits">Credits</a> · <a class="link" href="/terms.html">Terms</a> · <a class="link" href="/privacy.html">Privacy</a></p></section>
    <section class="set-sec"><div class="set-row"><button class="btn ghost" id="signout">Sign out</button><button class="link" id="del-acct" style="color:#ff5a5a;padding:12px 4px">Delete account</button></div></section>`;
  bindVerify(main);
  $$('[data-th]', main).forEach(b => b.onclick = () => { setTheme(b.dataset.th); $$('[data-th]', main).forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('#set-rename', main).onclick = () => openSheet(`<h3>Your name</h3><form id="rn"><label class="field"><input name="n" maxlength="60" value="${esc(u.name)}" required></label><div class="sheet-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn">Save</button></div></form>`, () => {
    $('#rn').onsubmit = async e => { e.preventDefault(); try { await api('/api/me/name', { method: 'POST', body: { name: e.target.n.value } }); u.name = e.target.n.value.trim(); closeSheet(); route(); } catch (er) { toast(er.message); } };
  });
  $('#signout', main).onclick = async () => { await flushAndStop(); await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); signedOut(); };
  $('#del-acct', main).onclick = () => confirmSheet('Delete your account and all your playlists? This cannot be undone.', 'Delete forever', async () => { await api('/api/me', { method: 'DELETE' }); localStorage.removeItem(localKey()); signedOut(); toast('Account deleted'); });
}
function setTheme(t) { localStorage.setItem('niche:theme', t); document.documentElement.dataset.theme = t === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t; }
function renderSidePl() { $('#side-pl').innerHTML = S.data.playlists.map(p => `<a href="#/playlist/${p.id}">${I('list')}<span>${esc(p.name)}</span></a>`).join(''); }

// ---------- sheets ----------
function openSheet(html, after) {
  const s = $('#sheet'), c = $('.sheet-card', s); c.innerHTML = html; s.hidden = false; paint(c);
  s.onclick = e => { if (e.target === s || e.target.closest('[data-close]')) closeSheet(); };
  if (after) after(c);
  const f = c.querySelector('input:not([readonly]),button.btn,button.opt'); if (f) f.focus();
}
function closeSheet() { $('#sheet').hidden = true; }
function confirmSheet(msg, yes, fn) {
  openSheet(`<h3>${esc(msg)}</h3><div class="sheet-actions"><button class="btn ghost" data-close>Cancel</button><button class="btn" id="cf-yes" style="background:#ff5a5a">${esc(yes)}</button></div>`);
  $('#cf-yes').onclick = async () => { closeSheet(); try { await fn(); } catch (e) { toast(e.message); } };
}
function editPlaylist(p, addTrack) {
  openSheet(`<h3>${p ? 'Edit playlist' : 'New playlist'}</h3><form id="pe"><label class="field"><span>Name</span><input name="name" maxlength="80" required value="${esc(p ? p.name : `My playlist #${S.data.playlists.length + 1}`)}"></label>
    <label class="field"><span>Description</span><input name="desc" maxlength="300" value="${esc(p ? p.desc || '' : '')}" placeholder="Optional"></label>
    ${p || addTrack ? '' : '<p class="muted">Have one already? <a class="link" href="#/import">Import it</a></p>'}<div class="sheet-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn" id="pe-save">${p ? 'Save' : 'Create'}</button></div></form>`);
  $('#pe').onsubmit = e => {
    e.preventDefault(); const f = e.target, now = Date.now();
    if (p) { p.name = f.name.value.trim() || p.name; p.desc = f.desc.value.trim(); p.t = now; save(); closeSheet(); route(); return; }
    const np = { id: newId(), name: f.name.value.trim() || 'My playlist', desc: f.desc.value.trim(), tracks: [], created: now, t: now };
    if (addTrack) addToPlaylist(np, addTrack);
    S.data.playlists.push(np); save(); closeSheet();
    toast(addTrack ? `Added to ${np.name}` : 'Playlist created');
    if (!addTrack) location.hash = '#/playlist/' + np.id; else renderSidePl();
  };
}
function addToPlaylistSheet(t) {
  openSheet(`<h3>Add to playlist</h3><button class="opt" id="atp-new">${I('plus')}New playlist</button>${S.data.playlists.map(p => `<button class="opt" data-pl="${p.id}">${I('list')}${esc(p.name)}<small class="muted" style="margin-left:auto">${p.tracks.length}</small></button>`).join('')}`);
  $('#atp-new').onclick = () => editPlaylist(null, t);
  $$('[data-pl]', $('#sheet')).forEach(b => b.onclick = () => { const p = plById(b.dataset.pl); closeSheet(); toast(addToPlaylist(p, t) ? `Added to ${p.name}` : `Already in ${p.name}`); save(); });
}
// a song link opens that song's radio (after sign up for new friends)
async function shareSong(t) {
  if (!t) return;
  const url = location.origin + '/app/#/radio/' + encodeURIComponent(t.id), text = `${t.t} by ${t.a} on Niche`;
  try { if (navigator.share) { await navigator.share({ title: text, url }); return; } await navigator.clipboard.writeText(url); toast('Song link copied'); }
  catch (e) { if (e && e.name !== 'AbortError') toast("Couldn't share. Try again."); }
}
// sleep timer: pause after N minutes or when the current song ends
let sleepAt = 0, sleepEnd = false, sleepT = 0;
function setSleep(min) {
  clearInterval(sleepT); sleepAt = 0; sleepEnd = min === 'end';
  if (typeof min === 'number' && min > 0) {
    sleepAt = Date.now() + min * 60000;
    sleepT = setInterval(() => { if (Date.now() >= sleepAt) { audio.pause(); setSleep(0); toast('Sleep timer: paused'); } else sleepLabel(); }, 15000);
  }
  sleepLabel();
}
function sleepLabel() {
  const el = $('#np-sleep-t'); if (!el) return;
  el.textContent = sleepEnd ? 'Sleep: end of song' : sleepAt ? `Sleep: ${Math.max(1, Math.ceil((sleepAt - Date.now()) / 60000))} min` : 'Sleep timer';
  $('#np-sleep').setAttribute('aria-pressed', !!(sleepAt || sleepEnd));
}
function sleepSheet() {
  const opts = [[15, '15 minutes'], [30, '30 minutes'], [45, '45 minutes'], [60, '1 hour'], ['end', 'End of this song'], [0, 'Turn off']];
  openSheet(`<h2>Sleep timer</h2><p class="muted">Music stops on its own.</p>${opts.map(o => `<button class="opt" data-sl="${o[0]}">${I(o[0] === 0 ? 'x' : 'moon')}${o[1]}</button>`).join('')}`);
  $$('[data-sl]', $('#sheet')).forEach(b => b.onclick = () => { const v = b.dataset.sl, m = v === 'end' ? 'end' : Number(v); closeSheet(); setSleep(m); toast(m === 0 ? 'Sleep timer off' : m === 'end' ? 'Stops after this song' : `Stops in ${m} min`); });
}
function trackMenu(t, extra = []) {
  const liked = isLiked(S.data, t.id);
  const opts = [['play', 'Play next', () => { Q.playNext(t); if (!Q.cur() || audio.src === '') startCur(); toast('Plays next'); renderSide(); }],
    ['list', 'Add to queue', () => { Q.enqueue(t); if (!audio.src) startCur(); toast('Added to queue'); renderSide(); }],
    ['heart', liked ? 'Remove from Liked' : 'Like', () => like(t)],
    ['plus', 'Add to playlist', () => addToPlaylistSheet(t)],
    ['radio', 'Go to song radio', () => { location.hash = '#/radio/' + t.id; }],
    ...(t.aid ? [['user', 'Go to artist', () => { location.hash = '#/artist/' + t.aid; }]] : []),
    ['share', 'Share song', () => shareSong(t)], ...extra];
  openSheet(`<div style="display:flex;gap:12px;align-items:center;margin-bottom:10px">${art(t)}<span><b>${esc(t.t)}</b><br><small class="muted">${esc(t.a)}</small></span></div>${opts.map((o, i) => `<button class="opt" data-o="${i}">${I(o[0], o[0] === 'heart' && liked)}${esc(o[1])}</button>`).join('')}`);
  $('.sheet-card img, .sheet-card .ph').style.cssText = 'width:52px;height:52px;border-radius:8px;object-fit:cover';
  $$('[data-o]', $('#sheet')).forEach(b => b.onclick = () => { const o = opts[b.dataset.o]; if (o[1] !== 'Add to playlist') closeSheet(); o[2](); });
}

// ---------- player ----------
function like(t) {
  if (!t) return;
  const on = toggleLike(S.data, t); save(); if (on) ev(t, 'save');
  api('/api/listen', { method: 'POST', body: { song: 'au:' + t.id, w: on ? 1 : -1 } }).catch(() => {});
  toast(on ? 'Added to Liked songs' : 'Removed from Liked songs');
  refreshLikes();
}
function refreshLikes() {
  $$('.tr').forEach(row => { const b = row.querySelector('[data-like]'); if (!b || !row._t) return; const on = isLiked(S.data, row._t.id); b.innerHTML = I('heart', on); b.setAttribute('aria-label', on ? 'Unlike' : 'Like'); });
  syncNp();
}
function playList(list, i, ctx) {
  if (!list || !list[i]) return;
  Q.set(list, i, ctx); startCur();
}
const STREAM = id => /^jm\d+$/.test(id) ? `https://mp3l.jamendo.com/?trackid=${id.slice(2)}&format=mp31` : `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=niche`;
let failCount = 0;
// stickiness signals for scored songs (server counts each listener once per song per kind)
const ev = (t, k) => { if (S.user && t && (t.yt || /^\d+$|^[A-Za-z0-9]{4,20}$/.test(t.id)) && !/^jm/.test(t.id)) api('/api/m/ev', { method: 'POST', body: { id: t.id, k } }).catch(() => {}); };
function startCur() {
  const t = Q.cur(); if (!t) return;
  buffering(true); audio.load(t); ev(t, 'start');
  pushRecent(S.data, t); save();
  $('#mini').hidden = false; $('#shell').classList.add('playing');
  updateMeta(); markCurrent();
}
function markCurrent() { const c = Q.cur(); $$('.tr').forEach(r => { if (r._t) r.classList.toggle('cur', !!(c && r._t.id === c.id)); }); }
function updateMeta() {
  const t = Q.cur(); if (!t) return;
  $('#mini-art').src = t.art || '/app/icon-192.png'; $('#mini-t').textContent = t.t; $('#mini-a').textContent = t.a;
  document.title = `${t.t} · ${t.a} | Niche`;
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: t.t, artist: t.a, album: 'Niche', artwork: t.art ? [{ src: t.art, sizes: '480x480', type: 'image/jpeg' }] : [{ src: '/app/icon-512.png', sizes: '512x512', type: 'image/png' }] });
  syncNp();
}
// spinning ring on the play buttons while a song loads or stalls, so play never looks frozen
const buffering = on => ['mini-play', 'np-play'].forEach(id => { const b = $('#' + id); if (b) { b.classList.toggle('buf', on); b.setAttribute('aria-busy', on); } });
function syncPlay() {
  const playing = !audio.paused;
  for (const id of ['mini-play', 'np-play']) { const b = $('#' + id); b.innerHTML = I(playing ? 'pause' : 'play'); b.setAttribute('aria-label', playing ? 'Pause' : 'Play'); }
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
}
function syncNp() {
  const t = Q.cur(); if (!t) return;
  const liked = isLiked(S.data, t.id);
  for (const id of ['mini-like', 'np-like']) { const b = $('#' + id); b.innerHTML = I('heart', liked); b.classList.toggle('on', liked); b.setAttribute('aria-label', liked ? 'Unlike' : 'Like'); }
  $('#np-shuffle').classList.toggle('on', Q.shuffle); $('#np-shuffle').setAttribute('aria-pressed', Q.shuffle);
  const rp = $('#np-repeat'); rp.classList.toggle('on', Q.repeat !== 'off'); rp.setAttribute('aria-label', 'Repeat: ' + Q.repeat); rp.dataset.mode = Q.repeat; rp.style.position = 'relative';
  rp.innerHTML = I('repeat') + (Q.repeat === 'one' ? '<small style="position:absolute;font-size:9px;font-weight:800;top:6px;right:6px">1</small>' : '');
  if ($('#np').hidden) return;
  $('#np-art').src = t.art || '/app/icon-512.png'; $('#np-t').textContent = t.t; $('#np-a').textContent = t.a; t.aid ? $('#np-a').href = '#/artist/' + t.aid : $('#np-a').removeAttribute('href');
  $('#np-ctx').textContent = Q.ctx.startsWith('radio') ? 'Song radio' : 'Now playing';
  $('#np').style.setProperty('--npc', `hsl(${hue(t.id)} 45% 22%)`);
  renderSide();
}
let sideTab = 'q';
function renderSide() {
  if ($('#np').hidden) return;
  const el = $('#np-side');
  if (sideTab === 'l') {
    const t = Q.cur(); if (!t) { el.innerHTML = '<p class="muted">Play a song to see its info.</p>'; return; }
    const src = t.yt ? 'YouTube (official player)' : String(t.id).startsWith('jm') ? 'Jamendo (Creative Commons)' : 'Audius (free, artist-uploaded)';
    const row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '';
    el.innerHTML = `<div class="np-info" id="np-info"><h3>Song info</h3><dl>${row('Title', esc(t.t))}${row('Artist', t.aid ? `<a href="#/artist/${encodeURIComponent(t.aid)}">${esc(t.a)}</a>` : esc(t.a))}${row('Genre', esc(t.g))}${row('Mood', esc(t.m))}${row('Length', t.d ? fmt(t.d) : '')}${row('Tags', esc((t.tags || []).join(', ')))}${row('Source', src)}</dl>
      <button class="chip" id="np-info-share">${I('share')}Share song</button></div>`;
    $('#np-info-share', el).onclick = () => shareSong(t); $('#np-info a', el)?.addEventListener('click', closeNp);
    return;
  }
  const c = Q.cur(), up = Q.upcoming().slice(0, 50);
  el.innerHTML = `<h3>Now playing</h3>${c ? `<div class="tr cur">${art(c)}<span class="tt"><b>${esc(c.t)}</b><small>${esc(c.a)}</small></span><span></span></div>` : ''}
    <h3 style="margin-top:16px">Next up</h3>${up.map((t, k) => `<div class="tr" data-k="${k}" role="button" tabindex="0">${art(t)}<span class="tt"><b>${esc(t.t)}</b><small>${esc(t.a)}</small></span><button class="ib" data-rm="${k}" aria-label="Remove from queue">${I('x')}</button></div>`).join('') || '<p class="muted">Queue is empty. Try Song radio.</p>'}`;
  $$('[data-k]', el).forEach(r => r.onclick = e => { if (e.target.closest('[data-rm]')) return; Q.jump(Number(r.dataset.k)); startCur(); });
  $$('[data-rm]', el).forEach(b => b.onclick = () => { Q.removeUpcoming(Number(b.dataset.rm)); renderSide(); });
}
function openNp() { $('#np').hidden = false; syncNp(); syncPlay(); paint($('#np')); }
function closeNp() { $('#np').hidden = true; }
const toggle = () => { if (!Q.cur()) return; if (audio.paused) { if (!audio.src) startCur(); else audio.play().catch(() => {}); } else audio.pause(); };
const next = (auto = false) => { // skip (<30%) and full play (80%+ or ended) both teach the recs
  const frac = auto ? 1 : audio.duration > 0 ? audio.currentTime / audio.duration : -1;
  if (frac >= 0.8) ev(Q.cur(), 'full'); else if (frac >= 0 && frac < 0.3) ev(Q.cur(), 'skip');
  if (frac >= 0 && (noteSkip(S.data, Q.cur(), frac) || notePlay(S.data, Q.cur(), frac))) save(); const t = Q.next(auto); if (t) { if (auto && Q.repeat === 'one') { ev(t, 'rep'); audio.currentTime = 0; audio.play().catch(() => {}); } else startCur(); } else if (auto) { audio.pause(); syncPlay(); } };
const prev = () => { if (audio.currentTime > 3) { if (audio.duration > 0 && audio.currentTime / audio.duration > 0.5) ev(Q.cur(), 'rep'); audio.currentTime = 0; return; } if (Q.prev()) startCur(); };
let seeking = false;
function wirePlayer() {
  $('#mini-play').onclick = toggle; $('#np-play').onclick = toggle;
  $('#mini-next').onclick = () => next(); $('#np-next').onclick = () => next();
  $('#mini-prev').onclick = prev; $('#np-prev').onclick = prev;
  $('#mini-like').onclick = () => like(Q.cur()); $('#np-like').onclick = () => like(Q.cur());
  $('#mini-open').onclick = openNp; $('#np-close').onclick = closeNp;
  $('#np-shuffle').onclick = () => { Q.setShuffle(!Q.shuffle); toast(Q.shuffle ? 'Shuffle on' : 'Shuffle off'); syncNp(); };
  $('#np-repeat').onclick = () => { const r = Q.cycleRepeat(); toast({ off: 'Repeat off', all: 'Repeat all', one: 'Repeat one' }[r]); syncNp(); };
  $('#np-add').onclick = () => Q.cur() && addToPlaylistSheet(Q.cur());
  $('#np-more').onclick = () => Q.cur() && trackMenu(Q.cur());
  $('#np-radio').onclick = async () => { const t = Q.cur(); if (!t) return; try { const ts = await radio(t.id); const rest = ts.filter(x => x.id !== t.id); Q.set([t, ...rest], 0, 'radio:' + t.id); toast(`Song radio: ${songs(rest.length)} queued`); syncNp(); } catch (e) { toast(e.message); } };
  $('#np-tab-q').onclick = () => { sideTab = 'q'; $('#np-tab-q').setAttribute('aria-pressed', true); $('#np-tab-l').setAttribute('aria-pressed', false); renderSide(); };
  $('#np-tab-l').onclick = () => { sideTab = 'l'; $('#np-tab-l').setAttribute('aria-pressed', true); $('#np-tab-q').setAttribute('aria-pressed', false); renderSide(); };
  const seek = $('#np-seek');
  seek.oninput = () => { seeking = true; $('#np-cur').textContent = fmt(seek.value / 1000 * (audio.duration || 0)); };
  seek.onchange = () => { if (audio.duration) audio.currentTime = seek.value / 1000 * audio.duration; seeking = false; };
  audio.addEventListener('play', syncPlay); audio.addEventListener('pause', syncPlay);
  audio.addEventListener('playing', () => { failCount = 0; buffering(false); });
  audio.addEventListener('waiting', () => buffering(true));
  for (const n of ['pause', 'error', 'ended']) audio.addEventListener(n, () => buffering(false));
  audio.addEventListener('ended', () => { if (sleepEnd) { setSleep(0); toast('Sleep timer: paused'); return; } next(true); });
  $('#np-sleep').onclick = sleepSheet; $('#np-share').onclick = () => shareSong(Q.cur());
  audio.addEventListener('error', () => { if (!audio.getAttribute('src')) return; failCount++; toast("Can't play this song. Skipping."); if (failCount < 4) setTimeout(() => next(), 800); });
  audio.addEventListener('timeupdate', () => {
    const d = audio.duration || (Q.cur() || {}).d || 0, c = audio.currentTime;
    $('#mini-fill').style.width = d ? (c / d * 100) + '%' : '0';
    if (!seeking && !$('#np').hidden) { seek.value = d ? Math.round(c / d * 1000) : 0; $('#np-cur').textContent = fmt(c); $('#np-dur').textContent = fmt(d); }
    if ('mediaSession' in navigator && navigator.mediaSession.setPositionState && audio.duration && isFinite(audio.duration)) { try { navigator.mediaSession.setPositionState({ duration: audio.duration, position: Math.min(c, audio.duration), playbackRate: audio.playbackRate }); } catch { /* bad state */ } }
  });
  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession, set = (a, f) => { try { ms.setActionHandler(a, f); } catch { /* unsupported */ } };
    set('play', () => audio.play()); set('pause', () => audio.pause()); set('nexttrack', () => next()); set('previoustrack', prev);
    set('seekto', d => { audio.currentTime = d.seekTime; }); set('seekbackward', d => { audio.currentTime = Math.max(0, audio.currentTime - (d.seekOffset || 10)); }); set('seekforward', d => { audio.currentTime += d.seekOffset || 10; });
  }
  document.addEventListener('keydown', e => {
    if (e.target.closest('input,textarea,[contenteditable]')) return;
    if (toss && !e.shiftKey && toss.key(e.key)) { e.preventDefault(); return; }
    if (e.key === ' '&& !e.target.closest('button,a,[role=button]')) { e.preventDefault(); toggle(); }
    else if (e.key === 'ArrowRight' && e.shiftKey) next(); else if (e.key === 'ArrowLeft' && e.shiftKey) prev();
    else if (e.key === 'Escape') { if (!$('#sheet').hidden) closeSheet(); else closeNp(); }
  });
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if ((localStorage.getItem('niche:theme') || 'system') === 'system') setTheme('system'); });
  window.addEventListener('online', () => toast('Back online')); window.addEventListener('offline', () => toast('You are offline'));
}
wirePlayer();
// a cover that fails (removed upstream) shows the app icon instead of a broken image
document.addEventListener('error', e => { const i = e.target; if (i.tagName === 'IMG' && !i.dataset.fb) { i.dataset.fb = 1; i.src = '/app/icon-512.png'; } }, true);
boot();
