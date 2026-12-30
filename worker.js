// Niche API: email + Google login, sessions, encrypted user data, shared playlists, music (Audius), co-listen.
// Secrets: DATA_KEY (base64, 32 bytes); optional RESEND_API_KEY + MAIL_FROM (real email), TEST_KEY (test outbox),
// SPOTIFY_CLIENT_ID + SPOTIFY_CLIENT_SECRET, YOUTUBE_API_KEY (imports). Vars: GOOGLE_CLIENT_ID. D1: DB.
// Optional: STRIPE_SECRET_KEY (sk_test_ on preview) + STRIPE_WEBHOOK_SECRET (donations).
import { normEmail, validEmail, passwordProblem, hashPassword, verifyPassword } from './niche-auth.js';
import { meta as stickyMeta, blend, notSong } from './sticky.js';
import { audius, isAd, normList, nicheList, normTrack, mixRadio, NICHE, MID, jamendo, jmList, jmTag } from './music.js';
import { names as importNames, find as importFind, tidy as importTidy, jobShare } from './moves.js';
import { kept, hitList, midList, hitArtists, hitSearch, hitTrack, hitsOf, hitRadio, loadHits, HIT_CH } from './hits.js';
import { ask } from './ask.js';
import { goneTrack, fold, trimRows, trimSave, without, gemSkip } from './trim.js';
import { loadSongs, missList, heldList, triedList, viralList, tiktokList, risingList, weave2, bookSearch, bookTrack, bookCh } from './songs.js';

const GUEST = /^[a-z0-9]{16,40}$/, USER = /^usr[a-z0-9]{21}$/, COOKIE = '__Host-nsess', DAY = 864e5, MAX_DATA = 512 * 1024;
const TRACK_ID = /^[A-Za-z0-9]{1,20}$/, SHARE_ID = /^[a-z0-9]{10}$/;
const enc = new TextEncoder(), dec = new TextDecoder();
const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
const keyOk = k => typeof k === 'string' && k.length > 2 && k.length <= 200;
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const randId = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => '0123456789abcdefghijklmnopqrstuvwxyz'[b % 36]).join('');
const bytes = x => x instanceof ArrayBuffer ? new Uint8Array(x) : new Uint8Array(x || []);
const newToken = () => b64u(crypto.getRandomValues(new Uint8Array(32)));

// ---- keys: one secret, two derived keys (AES-GCM for data, HMAC for lookups) ----
let KEYS = null;
async function keys(env) {
  if (KEYS) return KEYS;
  const base = await crypto.subtle.importKey('raw', unb64u(env.DATA_KEY), 'HKDF', false, ['deriveKey']);
  const d = (info, alg, use) => crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: enc.encode(info) }, base, alg, false, use);
  KEYS = { aes: await d('niche-data-v1', { name: 'AES-GCM', length: 256 }, ['encrypt', 'decrypt']), mac: await d('niche-lookup-v1', { name: 'HMAC', hash: 'SHA-256', length: 256 }, ['sign']) };
  return KEYS;
}
const lookup = async (env, s) => hex(await crypto.subtle.sign('HMAC', (await keys(env)).mac, enc.encode(s)));
async function gzip(str) { return new Uint8Array(await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); }
async function gunzip(b) { return await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
// blob = [version 1][iv 12][AES-GCM(gzip(json))], bound to the user id so blobs can't be swapped between users
async function seal(env, uid, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(uid) }, (await keys(env)).aes, await gzip(JSON.stringify(obj))));
  const out = new Uint8Array(13 + ct.length); out[0] = 1; out.set(iv, 1); out.set(ct, 13); return out;
}
async function open(env, uid, blob) {
  const b = bytes(blob); if (!b.length || b[0] !== 1) return null;
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(1, 13), additionalData: enc.encode(uid) }, (await keys(env)).aes, b.slice(13));
  return JSON.parse(await gunzip(new Uint8Array(pt)));
}

// ---- Google ID token check (RS256 against Google's public keys) ----
let JWKS = { at: 0, keys: [] };
async function googleKeys() {
  if (Date.now() - JWKS.at < 3600e3 && JWKS.keys.length) return JWKS.keys;
  const r = await fetch('https://www.googleapis.com/oauth2/v3/certs'); JWKS = { at: Date.now(), keys: (await r.json()).keys }; return JWKS.keys;
}
async function verifyGoogle(env, token, nonce) {
  const [h, p, s] = (token || '').split('.'); if (!s) throw 'format';
  const head = JSON.parse(dec.decode(unb64u(h))), body = JSON.parse(dec.decode(unb64u(p)));
  const jwk = (await googleKeys()).find(k => k.kid === head.kid); if (!jwk || head.alg !== 'RS256') throw 'key';
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(s), enc.encode(h + '.' + p))) throw 'sig';
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(body.iss)) throw 'iss';
  if (body.aud !== env.GOOGLE_CLIENT_ID) throw 'aud';
  if (body.exp * 1000 < Date.now() - 60e3) throw 'exp';
  if (!nonce || body.nonce !== nonce) throw 'nonce';
  if (!body.sub) throw 'sub';
  return body;
}

// ---- sessions: random token in an HttpOnly cookie, only its SHA-256 is stored ----
const cookieOf = req => ((req.headers.get('cookie') || '').match(new RegExp('(?:^|; )' + COOKIE + '=([^;]+)')) || [])[1];
const setCookie = (tok, maxAge) => `${COOKIE}=${tok}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
async function session(req, env) {
  const tok = cookieOf(req); if (!tok) return null;
  const row = await env.DB.prepare('SELECT user_id, expires FROM sessions WHERE token_hash=?').bind(await sha256(tok)).first();
  if (!row || row.expires < Date.now()) return null;
  if (row.expires - Date.now() < 15 * DAY) await env.DB.prepare('UPDATE sessions SET expires=? WHERE token_hash=?').bind(Date.now() + 30 * DAY, await sha256(tok)).run();
  return row.user_id;
}
async function startSession(env, id) {
  const tok = newToken(), now = Date.now();
  await env.DB.batch([env.DB.prepare('INSERT INTO sessions(token_hash, user_id, created, expires) VALUES(?,?,?,?)').bind(await sha256(tok), id, now, now + 30 * DAY),
    env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(now)]);
  return { 'set-cookie': setCookie(tok, 30 * 86400) };
}
async function userView(env, id) {
  const [u, a, n] = await env.DB.batch([env.DB.prepare('SELECT profile, created FROM users WHERE id=?').bind(id), env.DB.prepare('SELECT verified, pass FROM accounts WHERE user_id=?').bind(id),
    // member number = real join order (earlier signups, ties broken by id)
    env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE created < (SELECT created FROM users WHERE id=?1) OR (created = (SELECT created FROM users WHERE id=?1) AND id <= ?1)').bind(id)]);
  const ur = u.results[0]; if (!ur) return null;
  const ar = a.results[0], prof = await open(env, id, ur.profile) || {};
  return { id, no: n.results[0].n, name: prof.name || '', email: prof.email || '', pic: prof.pic || '', created: ur.created, verified: ar ? !!ar.verified : true, hasPassword: !!(ar && ar.pass), ...(isOwner(env, id) ? { owner: true } : {}) };
}

// ---- email: Resend if configured, else a test outbox (only readable with TEST_KEY), else nothing ----
async function sendMail(env, to, subject, text) {
  if (env.RESEND_API_KEY && env.MAIL_FROM) {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ from: env.MAIL_FROM, to, subject, text }) });
    if (!r.ok) console.log('mail failed', r.status);
    return r.ok;
  }
  if (env.TEST_KEY) { await env.DB.prepare('INSERT INTO outbox(to_addr, subject, body, t) VALUES(?,?,?,?)').bind(to, subject, text, Date.now()).run(); return true; }
  console.log('mail not configured'); return false;
}
async function mailToken(env, origin, uid, email, kind) {
  const recent = await env.DB.prepare('SELECT created FROM tokens WHERE user_id=? AND kind=? ORDER BY created DESC LIMIT 1').bind(uid, kind).first();
  if (recent && Date.now() - recent.created < 30e3) return false; // slow down repeats
  const tok = newToken(), now = Date.now(), ttl = kind === 'reset' ? 3600e3 : DAY;
  await env.DB.batch([env.DB.prepare('DELETE FROM tokens WHERE user_id=? AND kind=?').bind(uid, kind),
    env.DB.prepare('INSERT INTO tokens(hash, user_id, kind, created, expires) VALUES(?,?,?,?,?)').bind(await sha256(tok), uid, kind, now, now + ttl)]);
  const link = `${origin}/app/#/${kind}/${tok}`;
  return kind === 'reset'
    ? sendMail(env, email, 'Reset your Niche password', `Someone asked to reset your Niche password.\n\nSet a new one here (works for 1 hour):\n${link}\n\nIf this wasn't you, ignore this email.`)
    : sendMail(env, email, 'Confirm your email for Niche', `Welcome to Niche!\n\nConfirm your email here:\n${link}\n\nIf you didn't sign up, ignore this email.`);
}
async function useToken(env, tok, kind) {
  if (typeof tok !== 'string' || tok.length < 20 || tok.length > 100) return null;
  const h = await sha256(tok), row = await env.DB.prepare('SELECT user_id, expires FROM tokens WHERE hash=? AND kind=?').bind(h, kind).first();
  if (!row) return null;
  await env.DB.prepare('DELETE FROM tokens WHERE hash=?').bind(h).run();
  return row.expires < Date.now() ? null : row.user_id;
}

// ---- music: Audius via the worker, small normalized payloads, edge-cached ----
// cover art: try each Audius node in turn, cache the first real image; if all are down, a plain placeholder (never a broken image)
const ART_PH = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="#2a2a30"/><path d="M20 32V16l12-3v16" fill="none" stroke="#77777f" stroke-width="2.5"/><circle cx="17" cy="32" r="3.5" fill="#77777f"/><circle cx="29" cy="29" r="3.5" fill="#77777f"/></svg>';
async function artProxy(req, ctx, cid, size, hosts) {
  const c = caches.default, key = new Request(`${new URL(req.url).origin}/api/m/art/${cid}/${size}`);
  const hit = await c.match(key); if (hit) return hit;
  for (const h of hosts) {
    try {
      const r = await fetch(`https://${h}/content/${cid}/${size}.jpg`, { signal: AbortSignal.timeout(4000), redirect: 'follow' });
      const type = r.headers.get('content-type') || '';
      const buf = r.ok && type.startsWith('image/') ? await r.arrayBuffer() : null; // read it all, so a node that drops mid-file counts as down
      if (buf && buf.byteLength > 100) {
        const out = new Response(buf, { headers: { 'content-type': type, 'cache-control': 'public, max-age=2592000, immutable', 'x-content-type-options': 'nosniff' } });
        ctx.waitUntil(c.put(key, out.clone()));
        return out;
      }
    } catch { /* node down, try the next one */ }
  }
  return new Response(ART_PH, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=300' } });
}
// gems keep a slim track JSON (j) and follower count (f), filled once at load, so reads skip the full Audius blobs (they were slow and CPU-heavy)
const GEM_FILL = `UPDATE gems SET f = COALESCE(json_extract(raw,'$.user.follower_count'),0), j = json_object('id',id,'title',json_extract(raw,'$.title'),'duration',json_extract(raw,'$.duration'),'genre',genre,'mood',json_extract(raw,'$.mood'),
  'tags',json_extract(raw,'$.tags'),'play_count',plays,'artwork',json(json_extract(raw,'$.artwork')),'user',json_object('id',json_extract(raw,'$.user.id'),'name',json_extract(raw,'$.user.name'),'follower_count',json_extract(raw,'$.user.follower_count'))) WHERE j IS NULL AND json_valid(raw)`;
const GEM_SQL = `SELECT j FROM gems WHERE j IS NOT NULL AND plays <= ${NICHE.plays} AND f <= ${NICHE.followers}`;
const GEM_RANK = 'COALESCE(sticky, catchy)';
// best rows of each genre, taking turns: one query per genre walks its index, so only the rows shown are read (IN (...) read whole genres)
async function topOf(env, sql, order, genres, limit, offset) {
  const n = genres.length || 1, lim = Math.ceil(limit / n), off = Math.floor(offset / n);
  const st = env.DB.prepare(`${sql}${genres.length ? ' AND genre = ?' : ''} ORDER BY ${order} DESC LIMIT ? OFFSET ?`);
  const rs = await env.DB.batch((genres.length ? genres.map(g => [g]) : [[]]).map(a => st.bind(...a, lim, off)));
  return Array.from({ length: lim }, (_, i) => rs.map(r => r.results[i])).flat().filter(Boolean).map(r => { try { return JSON.parse(r.j); } catch { return null; } }).filter(Boolean);
}
async function gemTracks(env, sort, genres = [], limit = 400, offset = 0) {
  const col = { party: 'party', chill: 'chill' }[sort] || GEM_RANK, per = {};
  return nicheList(await topOf(env, GEM_SQL, col, genres, limit, offset)).filter(t => (per[t.aid] = (per[t.aid] || 0) + 1) <= 2);
}
// YouTube finds: pulled every 6h by scripts/yt/pull.mjs, ranked by sticky.js; played only through the official embed
const YT_VID = /^[A-Za-z0-9_-]{11}$/, YT_CH = /^UC[A-Za-z0-9_-]{22}$/;
async function ytTracks(env, genres = [], limit = 120, offset = 0, ch = '') {
  const per = {}, sql = `SELECT j FROM yt WHERE views <= ${MID.plays} AND subs <= ${MID.followers}`;
  const l = ch ? (await env.DB.prepare(sql + ' AND ch = ? ORDER BY sticky DESC LIMIT ? OFFSET ?').bind(ch, limit, offset).all()).results.map(r => { try { return JSON.parse(r.j); } catch { return null; } }) : await topOf(env, sql, 'sticky', genres, limit, offset);
  return l.filter(t => t && (ch || (per[t.aid] = (per[t.aid] || 0) + 1) <= 2));
}
async function cached(req, ctx, ttl, fn) {
  const ku = new URL(req.url); ku.searchParams.set('_cv', '15'); // bump when the track shape changes
  const c = caches.default, key = new Request(ku.toString(), { method: 'GET' });
  const hit = await c.match(key); if (hit) return hit;
  const old = new Request(ku.toString() + '&_old=1', { method: 'GET' }); // last good answer, kept a week for when the database or a music source is down
  let body; try { body = await fn(); } catch (e) {
    const was = await c.match(old); if (!was) throw e;
    console.log('served old copy', String(e)); return new Response(was.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-old': '1' } });
  }
  const empty = Array.isArray(body && body.tracks) && !body.tracks.length; // an empty list is usually a brief upstream error: never cache it
  if (body && body._ttl) { ttl = body._ttl; delete body._ttl; }
  const r = json(body, 200, { 'cache-control': empty ? 'no-store' : `public, max-age=${ttl}` });
  if (!empty) ctx.waitUntil(Promise.all([c.put(key, r.clone()), c.put(old, new Response(r.clone().body, { headers: { 'cache-control': 'public, max-age=604800' } }))]));
  return r;
}
export const ytTrack = it => ({ id: 'yt' + it.vid, yt: it.vid, t: String(it.t).slice(0, 200), a: String(it.a || it.ch || 'YouTube').slice(0, 120), aid: '', art: `https://i.ytimg.com/vi/${it.vid}/hqdefault.jpg`, d: 0, g: '', m: '', tags: [] });
// owner-only row: the owner's own YouTube channel (OrbBeat), played through the official embed player.
// The public RSS feed holds the newest 15 videos; each one seen is kept in D1, so the row grows over time.
const isOwner = (env, uid) => !!uid && String(env.OWNER_IDS || '').split(',').includes(uid);
const ORB_FEED = 'https://www.youtube.com/feeds/videos.xml?channel_id=UCWJ9Pcvmoo2Dizq-ihOb80A';
const unxml = s => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]);
async function orbTracks(env) {
  const r = await fetch(ORB_FEED, { cf: { cacheTtl: 1800, cacheEverything: true } }).catch(() => null);
  if (r && r.ok) {
    const rows = [...(await r.text()).matchAll(/<entry>[\s\S]*?<yt:videoId>([\w-]{11})<\/yt:videoId>[\s\S]*?<title>([^<]*)<\/title>[\s\S]*?<published>([^<]+)<\/published>/g)];
    if (rows.length) await env.DB.batch(rows.map(x => env.DB.prepare('INSERT OR IGNORE INTO orb(vid, t, pub) VALUES(?,?,?)').bind(x[1], unxml(x[2]).slice(0, 200), Date.parse(x[3]) || 0)));
  }
  // only videos whose owner allows embedding can play in the app; oEmbed says 401 when it's off. Re-check those every 6h.
  const now = Date.now(), { results: todo } = await env.DB.prepare('SELECT vid FROM orb WHERE chk IS NULL OR (ok=0 AND chk<?) LIMIT 25').bind(now - 6 * 36e5).all();
  if (todo.length) await env.DB.batch(await Promise.all(todo.map(async o => {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${o.vid}`).catch(() => null);
    return env.DB.prepare('UPDATE orb SET ok=?, chk=? WHERE vid=?').bind(r && r.ok ? 1 : 0, now, o.vid);
  })));
  const { results } = await env.DB.prepare('SELECT vid, t FROM orb WHERE ok=1 ORDER BY pub DESC LIMIT 200').all();
  return results.map(o => ytTrack({ vid: o.vid, t: o.t, a: 'OrbBeat' }));
}

async function stripe(env, method, path, form) {
  const r = await fetch('https://api.stripe.com/v1' + path, { method, headers: { authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) }, body: form ? new URLSearchParams(Object.entries(form).map(([k, v]) => [k, String(v)])) : undefined });
  return r.json();
}
const recordDonation = (env, s) => env.DB.prepare('INSERT OR IGNORE INTO donations(id, user_id, amount, currency, live, t) VALUES (?,?,?,?,?,?)')
  .bind(s.id, s.client_reference_id || null, s.amount_total, s.currency, s.livemode ? 1 : 0, Date.now()).run();
// Stripe webhook: check the Stripe-Signature HMAC, then record paid checkouts
export async function verifyStripeSig(raw, header, secret, now = Date.now()) {
  const parts = Object.fromEntries(String(header || '').split(',').map(x => x.split('=')).filter(x => x.length === 2));
  const t = Number(parts.t); if (!t || !parts.v1 || Math.abs(now / 1000 - t) > 300) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${raw}`)))].map(b => b.toString(16).padStart(2, '0')).join('');
  return mac.length === parts.v1.length && [...mac].reduce((d, c, i) => d | (c.charCodeAt(0) ^ parts.v1.charCodeAt(i)), 0) === 0;
}
async function stripeHook(req, env) {
  const raw = await req.text();
  if (!env.STRIPE_WEBHOOK_SECRET || !(await verifyStripeSig(raw, req.headers.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET))) return json({ error: 'bad signature' }, 400);
  const ev = JSON.parse(raw);
  if (ev.type === 'checkout.session.completed' && ev.data.object.payment_status === 'paid') await recordDonation(env, ev.data.object);
  return json({ ok: true });
}

async function api(req, env, url, ctx) {
  const p = url.pathname, m = req.method;
  if (p === '/api/stripe/webhook' && m === 'POST') return stripeHook(req, env);
  if (m !== 'GET') { // stop other sites posting with your cookie
    const o = req.headers.get('origin');
    if (req.headers.get('x-niche') !== '1' || (o && o !== url.origin)) return json({ error: 'forbidden' }, 403);
  }
  const body = m === 'GET' || m === 'DELETE' ? {} : await req.json().catch(() => ({}));
  let mm;

  if (p === '/api/config' && m === 'GET') return json({ google: env.GOOGLE_CLIENT_ID || '', mail: env.RESEND_API_KEY ? 'live' : env.TEST_KEY ? 'test' : 'off', donate: env.STRIPE_SECRET_KEY ? (env.STRIPE_SECRET_KEY.startsWith('sk_live_') ? 'live' : 'test') : '' });

  // ---- donations (Stripe Checkout; card data never touches us) ----
  if (p === '/api/donate' && m === 'POST') {
    if (!env.STRIPE_SECRET_KEY) return json({ error: 'Donations are not set up yet.' }, 501);
    const cents = Math.round(Number(body.amount) * 100);
    if (!(cents >= 100 && cents <= 50000)) return json({ error: 'Pick an amount from $1 to $500.' }, 400);
    const uid = await session(req, env);
    const s = await stripe(env, 'POST', '/checkout/sessions', {
      mode: 'payment', submit_type: 'donate', 'line_items[0][quantity]': 1, 'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][unit_amount]': cents, 'line_items[0][price_data][product_data][name]': 'Donation to Niche',
      success_url: `${url.origin}/app/#/donate/thanks/{CHECKOUT_SESSION_ID}`, cancel_url: `${url.origin}/app/#/donate`,
      ...(uid ? { client_reference_id: uid } : {})
    });
    return s.url ? json({ url: s.url }) : json({ error: 'Could not start checkout.' }, 502);
  }
  if ((mm = p.match(/^\/api\/donate\/(cs_[A-Za-z0-9_]{10,200})$/)) && m === 'GET') { // confirm after redirect
    if (!env.STRIPE_SECRET_KEY) return json({ error: 'off' }, 501);
    const s = await stripe(env, 'GET', '/checkout/sessions/' + mm[1]);
    if (s.payment_status !== 'paid') return json({ paid: false });
    await recordDonation(env, s);
    return json({ paid: true, amount: s.amount_total / 100, currency: s.currency });
  }

  // ---- music (public) ----
  const am = m === 'GET' && p.match(/^\/api\/m\/art\/([a-z0-9]{20,120})\/(480x480|150x150)$/i);
  if (am) return artProxy(req, ctx, am[1], am[2], (url.searchParams.get('h') || '').split(',').filter(h => /^[a-z0-9.-]{3,80}$/i.test(h)).slice(0, 5));
  if (p === '/api/m/search' && m === 'GET') {
    const q = (url.searchParams.get('q') || '').trim().slice(0, 100); if (!q) return json({ tracks: [] });
    return cached(req, ctx, 300, async () => { const [hits, more] = await Promise.all([Promise.all([hitSearch(env, q).catch(() => []), bookSearch(env, q).catch(() => [])]).then(([a, b]) => weave2(a, b).slice(0, 20)), audius('/tracks/search', { query: q, limit: 40 }).then(normList).catch(e => e)]);
      if (more instanceof Error && !hits.length) throw more;
      return { tracks: [...hits, ...(more instanceof Error ? [] : more)] }; });
  }
  if (p === '/api/m/hits' && m === 'GET') return cached(req, ctx, 900, async () => ({ tracks: await hitList(env, url) })); // known songs, by favourite artists, scenes and genres
  if (p === '/api/m/hit-artists' && m === 'GET') return cached(req, ctx, 3600, async () => { const artists = await hitArtists(env); return { artists, ...(artists.length ? {} : { _ttl: 60 }) }; });
  if (p === '/api/m/gems' && m === 'GET') { // little-known songs scored offline by scripts/gems/score.py
    const g = (url.searchParams.get('g') || '').slice(0, 40);
    return cached(req, ctx, 900, async () => ({ tracks: (await gemTracks(env, url.searchParams.get('sort'), g ? [g] : [], g ? 200 : 260)).slice(0, 200) }));
  }
  if (p === '/api/m/gems/genres' && m === 'GET') { // Dig screen chips: genres in the gems catalog, biggest first
    return cached(req, ctx, 900, async () => ({ genres: await kept(env, 'gem-genres', 864e5, async () => (await env.DB.prepare("SELECT genre g, COUNT(*) n FROM gems WHERE genre != '' GROUP BY genre HAVING n >= 5 ORDER BY n DESC").all()).results) }));
  }
  if (p === '/api/m/genre-art' && m === 'GET') { // Search tiles: one cover per genre from its best-scored gem, changes daily
    const day = Math.floor(Date.now() / 864e5) % 5;
    return cached(req, ctx, 21600, async () => {
      const gs = (url.searchParams.get('g') || '').split(',').filter(x => /^[\w &/-]{1,30}$/.test(x)).slice(0, 24), st = env.DB.prepare(`${GEM_SQL} AND genre = ? ORDER BY ${GEM_RANK} DESC LIMIT 1 OFFSET ?`);
      const rs = gs.length ? await env.DB.batch(gs.map(g => st.bind(g, day))).catch(() => []) : []; // database down: the live covers below still work
      const art = {}; rs.forEach((r, i) => { try { const t = normTrack(JSON.parse(r.results[0].j)); if (t && t.art) art[gs[i]] = t.art; } catch { /* no gem in this genre yet */ } });
      const want = gs.filter(g => !art[g]); // not in gems yet: use this week's trending cover
      const fill = (g, time) => audius('/tracks/trending', { genre: g, time, limit: 8 }).then(l => { const t = normList(l).find(x => x.art); if (t) art[g] = t.art; }).catch(() => {});
      await Promise.all(want.map(g => fill(g, 'week')));
      await Promise.all(want.filter(g => !art[g]).map(g => fill(g, 'allTime'))); // quiet genres: no trending this week
      await Promise.all(want.filter(g => !art[g]).map(g => audius('/tracks/search', { genre: g, sort_method: 'popular', limit: 8 }).then(l => { const t = normList(l).find(x => x.art); if (t) art[g] = t.art; }).catch(() => {})));
      return { art, ...(want.some(g => !art[g]) ? { _ttl: 120 } : {}) }; // missing covers: retry soon instead of caching gaps for hours
    });
  }
  if (p === '/api/m/fresh' && m === 'GET') { // Dig or Toss deck: live every time (underground trending, newest uploads) + a random slice of gems and YouTube finds
    const g = (url.searchParams.get('g') || '').split(',').filter(x => /^[\w &/-]{1,30}$/.test(x)).slice(0, 3), s = Math.abs(parseInt(url.searchParams.get('s'), 10) || 0) % 40;
    return cached(req, ctx, 600, async () => {
      const pick = g[s % (g.length || 1)], pool = x => kept(env, 'gems|' + x, 4 * 36e5, async () => (await env.DB.prepare(`${GEM_SQL}${x ? ' AND genre = ?' : ''} ORDER BY random() LIMIT ${x ? 150 : 300}`).bind(...(x ? [x] : [])).all()).results.map(r => r.j));
      const [ug, nw, gm] = await Promise.all([
        audius('/tracks/trending/underground', { limit: 60, offset: (s % 5) * 60 }).catch(() => []),
        pick ? audius('/tracks/search', { genre: pick, sort_method: 'recent', limit: 40 }).catch(() => []) : [],
        Promise.all((g.length ? g : ['']).map(pool)).then(l => l.flat().sort(() => Math.random() - 0.5).slice(0, 90).map(x => { try { return JSON.parse(x); } catch { return null; } })).catch(() => []),
      ]);
      const out = [...nicheList(ug).filter((t, i) => !g.length || g.includes(t.g) || i % 3 === 0), ...nicheList(nw), ...nicheList(gm)]; // mostly the listener's genres, some wildcards
      for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
      return { tracks: out };
    });
  }
  if (p === '/api/m/trending' && m === 'GET') {
    const genre = (url.searchParams.get('genre') || '').slice(0, 40);
    const get = () => audius('/tracks/trending', { genre, time: 'week', limit: 40 }); // one retry: upstream hiccups were failing whole home rows
    return cached(req, ctx, 900, async () => ({ tracks: nicheList(await get().catch(() => new Promise(f => setTimeout(f, 500)).then(get))) }));
  }
  if (p === '/api/m/mood' && m === 'GET') { // songs that fit one mood, popular + new, in the listener's genre when given
    const mood = url.searchParams.get('m') || '', genre = (url.searchParams.get('g') || '').slice(0, 40);
    if (!/^[A-Za-z]{2,20}$/.test(mood)) return json({ error: 'Bad mood' }, 400);
    return cached(req, ctx, 900, async () => {
      const q = { mood, ...(genre ? { genre } : {}) };
      const [pop, fresh] = await Promise.all([audius('/tracks/search', { ...q, limit: 30, sort_method: 'popular' }).catch(() => []), audius('/tracks/search', { ...q, limit: 20, sort_method: 'recent' }).catch(() => [])]);
      const seen = new Set(), out = [];
      for (const t of [...nicheList(pop), ...nicheList(fresh)]) if (t.m === mood && !seen.has(t.id)) { seen.add(t.id); out.push(t); }
      return { tracks: out };
    });
  }
  if ((mm = p.match(/^\/api\/m\/(track|artist|radio)\/jm([0-9]{1,12})$/)) && m === 'GET') return cached(req, ctx, 900, async () => { // Jamendo songs and artists
    if (mm[1] === 'artist') { const ts = jmList(await jamendo(env, 'tracks', { artist_id: mm[2], limit: 50, order: 'popularity_total' })); return { tracks: ts, artist: ts[0] ? { name: ts[0].a, f: 0, n: ts.length, loc: '' } : null }; }
    const seed = jmList(await jamendo(env, 'tracks', { id: mm[2] }))[0]; if (mm[1] === 'track') return { track: seed || null };
    if (!seed) return { tracks: [] };
    const [byArtist, byTag] = await Promise.all([jamendo(env, 'tracks', { artist_id: seed.aid.slice(2), limit: 20 }).catch(() => []), jamendo(env, 'tracks', { tags: seed.tags[0] || jmTag(seed.g), limit: 40, order: 'popularity_month' }).catch(() => [])]);
    return { tracks: mixRadio(seed, [jmList(byArtist, seed.g), jmList(byTag, seed.g)]) };
  });
  if (p === '/api/m/jamendo' && m === 'GET') { const g = url.searchParams.get('genre') || '', r = Math.min(11, Math.max(0, parseInt(url.searchParams.get('r'), 10) || 0));
    return cached(req, ctx, 900, async () => ({ tracks: jmList(await jamendo(env, 'tracks', { ...(g ? { tags: jmTag(g) } : {}), limit: 30, offset: 30 * (r % 4), order: 'popularity_month' }), g) })); }
  if (p === '/api/m/mid' && m === 'GET') return cached(req, ctx, 900, async () => { const g = (url.searchParams.get('g') || '').split(',').filter(Boolean).slice(0, 4), [a, b] = await Promise.all([midList(env, url), risingList(env, g).catch(() => [])]); return { tracks: weave2(a, b).slice(0, 40) }; }); // artists with under 1M followers
  if (p === '/api/m/viral' && m === 'GET') return cached(req, ctx, 900, async () => ({ tracks: await viralList(env, url.searchParams.get('small') === '1') })); // new on TikTok and Shorts
  if (p === '/api/m/tiktok' && m === 'GET') return cached(req, ctx, 900, async () => ({ tracks: await tiktokList(env) })); // songs people know from TikTok
  if (p === '/api/m/yt' && m === 'GET') { const g = (url.searchParams.get('genre') || '').slice(0, 40), r = Math.min(11, Math.max(0, parseInt(url.searchParams.get('r'), 10) || 0));
    return cached(req, ctx, 900, async () => ({ tracks: (await ytTracks(env, g ? [g] : [], 90, 30 * (r % 3))).slice(0, 40) })); }
  if ((mm = p.match(/^\/api\/m\/(track|radio)\/yt([A-Za-z0-9_-]{11})$/)) && m === 'GET') return cached(req, ctx, 900, async () => {
    const row = await env.DB.prepare('SELECT j, ch, genre FROM yt WHERE id=?').bind(mm[2]).first(), seed = row ? JSON.parse(row.j) : null;
    if (!seed) { // a known hit, or a song from the listener's own YouTube (then the app sends its genre, artist channel and scene)
      const q = k => (url.searchParams.get(k) || '').slice(0, 40), hit = await hitTrack(env, mm[2]) || await bookTrack(env, mm[2]) || await goneTrack(env, mm[2], q('g')); if (mm[1] === 'track') return { track: hit };
      const s = hit || { id: 'yt' + mm[2], g: q('g'), m: '', tags: q('sc') ? [q('sc')] : [], aid: HIT_CH.test(q('c').slice(2)) ? q('c') : '' };
      const r = await hitRadio(env, s, s.g || hit ? await ytTracks(env, s.g ? [s.g] : [], 20).catch(() => []) : []); return hit ? r : { tracks: r.tracks.slice(1) };
    }
    if (mm[1] === 'track') return { track: seed };
    if (!seed) return { tracks: [] };
    return { tracks: mixRadio(seed, [await ytTracks(env, [], 20, 0, row.ch), await ytTracks(env, [row.genre], 60)]) };
  });
  if ((mm = p.match(/^\/api\/m\/artist\/yc(UC[A-Za-z0-9_-]{22})$/)) && m === 'GET') return cached(req, ctx, 900, async () => {
    const own = await ytTracks(env, [], 50, 0, mm[1]), top = weave2(await hitsOf(env, mm[1]), await bookCh(env, mm[1])), has = new Set(top.map(t => t.id)), ts = [...top, ...own.filter(t => !has.has(t.id))];
    return { tracks: ts, artist: ts[0] ? { name: ts[0].a, f: ts[0].f, ...(ts[0].hit ? { big: 1 } : {}), n: ts.length, loc: '' } : null };
  });
  if ((mm = p.match(/^\/api\/m\/track\/([A-Za-z0-9]{1,20})$/)) && m === 'GET') return cached(req, ctx, 3600, async () => ({ track: normTrack(await audius('/tracks/' + mm[1])) }));
  if ((mm = p.match(/^\/api\/m\/artist\/([A-Za-z0-9]{1,20})$/)) && m === 'GET') return cached(req, ctx, 900, async () => {
    const [ts, u] = await Promise.all([audius(`/users/${mm[1]}/tracks`, { limit: 50, sort: 'plays' }), audius('/users/' + mm[1]).catch(() => new Promise(f => setTimeout(f, 400)).then(() => audius('/users/' + mm[1]))).catch(() => null)]);
    return { ...(u ? {} : { _ttl: 60 }), tracks: normList(ts), artist: u ? { name: String(u.name || '').slice(0, 120), f: Number(u.follower_count) || 0, n: Number(u.track_count) || 0, loc: String(u.location || '').slice(0, 60) } : null };
  });
  if ((mm = p.match(/^\/api\/m\/radio\/([A-Za-z0-9]{1,20})$/)) && m === 'GET') {
    return cached(req, ctx, 900, async () => {
      // one retry on an Audius blip, then an empty (uncached) list instead of a 500
      const seed = normTrack(await audius('/tracks/' + mm[1]).catch(() => new Promise(f => setTimeout(f, 400)).then(() => audius('/tracks/' + mm[1]))).catch(() => null)); if (!seed) return { tracks: [] };
      const [byArtist, inGenre, byTag] = await Promise.all([
        seed.aid ? audius(`/users/${seed.aid}/tracks`, { limit: 20, sort: 'plays' }).catch(() => []) : [],
        audius('/tracks/trending', { genre: seed.g, limit: 50 }).catch(() => []),
        audius('/tracks/search', { query: seed.tags[0] || seed.m || seed.g, limit: 30 }).catch(() => [])]);
      return { tracks: mixRadio(seed, [nicheList(byArtist), nicheList(inGenre), nicheList(byTag)]) };
    });
  }
  if (p === '/api/m/orb' && m === 'GET') { // owner only; everyone else gets an empty list
    const uid = await session(req, env);
    return json({ tracks: isOwner(env, uid) ? await orbTracks(env) : [] });
  }
  if (p === '/api/m/recs' && m === 'GET') {
    const gs = (url.searchParams.get('g') || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 4);
    const as = (url.searchParams.get('a') || '').split(',').filter(x => TRACK_ID.test(x)).slice(0, 3);
    const ms = (url.searchParams.get('m') || '').split(',').filter(x => /^[A-Za-z]{2,20}$/.test(x)).slice(0, 2); // listener's top moods
    const r = Math.min(11, Math.max(0, parseInt(url.searchParams.get('r'), 10) || 0)); // client picks a rotation so each visit draws a different slice
    return cached(req, ctx, 900, async () => {
      let failed = 0; // one retry, then an empty list; a partly failed shelf is cached for 60s only
      const soft = (path, q) => audius(path, q).catch(() => new Promise(f => setTimeout(f, 400)).then(() => audius(path, q))).catch(() => (failed++, []));
      // kept small: the free plan has ~10ms CPU, and parsing big upstream lists hits error 1102
      const deep = g => [['week', 0], r % 2 ? ['month', 20 * (r % 3)] : ['allTime', 20 * (r % 4)]].map(([time, offset]) => soft('/tracks/trending', { genre: g, time, limit: 20, offset }));
      // taste-shaped shelf: popular + brand-new songs in the listener's best genres AND moods (new uploads = new artists to discover)
      const moody = gs.slice(0, 2).flatMap((g, gi) => ms.slice(0, gi ? 1 : 2).flatMap(mood => [soft('/tracks/search', { genre: g, mood, limit: 35, offset: 35 * (r % 4), sort_method: 'popular' }),
        soft('/tracks/search', { genre: g, mood, limit: 15, offset: 15 * (r % 3), sort_method: 'recent' })]))
        .concat(gs.slice(0, ms.length ? 1 : 2).map(g => soft('/tracks/search', { genre: g, limit: 25, offset: 25 * (r % 3), sort_method: 'recent' }))); // small new artists even before moods are known
      // last list: scored hidden gems in the listener's genres from D1 (already slim and niche-checked)
      const gems = gs.length ? gemTracks(env, ['catchy', 'party', 'chill'][r % 3], gs.slice(0, 2), 30, 15 * (r % 4)).catch(() => []) : [];
      const yts = gs.length ? ytTracks(env, gs.slice(0, 2), 20, 10 * (r % 4)).catch(() => []) : []; // sticky YouTube finds, also pre-slim
      const mids = gs.length ? midList(env, url, 20).catch(() => []) : []; // mid-size artists, also pre-slim
      const lists = await Promise.all([...moody, ...gs.flatMap(deep), ...as.map(a => soft(`/users/${a}/tracks`, { limit: 10, sort: 'plays' })), gems, yts, mids]);
      const norm = lists.map((l, i) => i >= lists.length - 3 ? l : nicheList(l)), out = [], seen = new Set();
      for (let i = 0; out.length < 250 && norm.some(l => l.length > i); i++) for (const l of norm) { const t = l[i]; if (t && !seen.has(t.id)) { seen.add(t.id); out.push(t); } }
      return { tracks: out, ...(failed ? { _ttl: 60 } : {}) };
    });
  }
  if ((mm = p.match(/^\/api\/share\/([a-z0-9]{10})$/)) && m === 'GET') {
    const row = await env.DB.prepare('SELECT blob, t FROM shared WHERE id=?').bind(mm[1]).first();
    return row ? json({ playlist: JSON.parse(row.blob), t: row.t }) : json({ error: 'not found' }, 404);
  }
  if (p.startsWith('/api/gems/')) { // scoring job (GitHub Action): needs the GEMS_KEY secret
    const k = req.headers.get('x-gems-key') || '';
    if (!env.GEMS_KEY || k.length !== env.GEMS_KEY.length || await sha256(k) !== await sha256(env.GEMS_KEY)) return json({ error: 'not found' }, 404);
    if (p === '/api/gems/ids' && m === 'GET') return json(await gemSkip(env));
    if (p === '/api/gems/trim' && m === 'GET') return json(await trimRows(env, url.searchParams.get('kind') || '', url.searchParams.get('after') || '')); // daily clean-up: scripts/trim.mjs
    if (p === '/api/gems/trim' && m === 'POST') return json(await trimSave(env, body));
    if (p === '/api/gems/load' && m === 'POST') {
      const small = r => !isAd(r.raw.title, r.raw.user && r.raw.user.name) && (Number(r.plays) || 0) <= NICHE.plays && (Number(r.raw.user && r.raw.user.follower_count) || 0) <= NICHE.followers;
      const now = Date.now(), rows = await without(env, (Array.isArray(body.rows) ? body.rows : []).filter(r => r && TRACK_ID.test(String(r.id)) && r.raw && typeof r.raw === 'object' && small(r)).slice(0, 500), r => String(r.id));
      const n = x => Math.max(0, Math.min(100, Number(x) || 0));
      const st = env.DB.prepare('INSERT OR REPLACE INTO gems(id, raw, genre, catchy, party, chill, plays, t) VALUES(?,?,?,?,?,?,?,?)');
      if (rows.length) await env.DB.batch(rows.map(r => st.bind(String(r.id), JSON.stringify(r.raw).slice(0, 8000), fold(r.genre), n(r.catchy), n(r.party), n(r.chill), Math.max(0, r.plays | 0), now)));
      if (rows.length) await env.DB.prepare(GEM_FILL + ' AND id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(rows.map(r => String(r.id)))).run();
      if (!body.last) return json({ loaded: rows.length }); // whole-table work only once per job, on the last batch
      return json({ loaded: rows.length, total: (await env.DB.prepare('SELECT COUNT(*) n FROM gems').first()).n });
    }
    if (p === '/api/gems/ytids' && m === 'GET') return json({ ids: (await env.DB.prepare('SELECT id FROM yt').all()).results.map(r => r.id) });
    if (p === '/api/gems/ytgone' && m === 'POST') { // videos their owners deleted or made private (scripts/yt/alive.mjs)
      const ids = (Array.isArray(body.ids) ? body.ids : []).filter(x => YT_VID.test(x)).slice(0, 500);
      if (ids.length) await env.DB.prepare('DELETE FROM yt WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(ids)).run();
      return json({ gone: ids.length });
    }
    if (p === '/api/gems/ytch' && m === 'GET') return json({ ch: (await env.DB.prepare(`SELECT id, genre FROM ytch WHERE subs <= ${MID.followers} ORDER BY seen DESC LIMIT 300`).all()).results });
    if (p === '/api/gems/hitch' && m === 'GET') return json({ ch: await hitArtists(env, true) });
    if (p === '/api/gems/songs' && m === 'GET') { const q = url.searchParams; return json(q.has('held') ? await heldList(env, q.get('an') || '', q.get('k') || '') : { miss: await missList(env), tried: await triedList(env), ...await jobShare(env, false) }); }
    if (p === '/api/gems/searches' && m === 'POST') return json(await jobShare(env, true)); // the song book job takes its searches for today
    if (p === '/api/gems/songs' && m === 'POST') return json(await loadSongs(env, body, DAY));
    if (p === '/api/gems/hits' && m === 'POST') return json(await loadHits(env, body, DAY));
    if (p === '/api/gems/yt' && m === 'POST') { // rows from scripts/yt/pull.mjs: public stats only, score computed here
      const now = Date.now(), s = (x, n) => String(x || '').slice(0, n), num = x => Math.max(0, Math.floor(Number(x) || 0));
      const rows = await without(env, (Array.isArray(body.rows) ? body.rows : []).filter(r => r && YT_VID.test(r.vid) && YT_CH.test(r.ch) && r.t && !notSong(r.t, r.cn) && num(r.views) <= MID.plays && num(r.subs) <= MID.followers).slice(0, 50), r => r.vid);
      if (!rows.length) return json({ loaded: 0 });
      const evs = Object.fromEntries((await env.DB.prepare(`SELECT * FROM ev WHERE id IN (${rows.map(() => '?').join(',')})`).bind(...rows.map(r => 'yt' + r.vid)).all()).results.map(e => [e.id, e]));
      const st = env.DB.prepare('INSERT INTO yt(id, ch, genre, j, meta, sticky, views, subs, t) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET j=excluded.j, genre=excluded.genre, meta=excluded.meta, sticky=excluded.sticky, views=excluded.views, subs=excluded.subs');
      const sc = env.DB.prepare('INSERT INTO ytch(id, genre, subs, seen) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET subs=excluded.subs, seen=excluded.seen');
      const ops = [];
      for (const r of rows) {
        const mt = stickyMeta({ views: num(r.views), likes: num(r.likes), comments: num(r.comments), subs: num(r.subs), days: Math.max(1, Number(r.days) || 1) });
        const j = { id: 'yt' + r.vid, yt: r.vid, t: s(r.t, 200), a: s(r.cn, 120) || 'Unknown', aid: 'yc' + r.ch, art: `https://i.ytimg.com/vi/${r.vid}/hqdefault.jpg`, d: num(r.d), g: s(r.g, 40), m: '', tags: [], p: num(r.views), f: num(r.subs) };
        ops.push(st.bind(r.vid, r.ch, j.g, JSON.stringify(j), mt, blend(mt, evs['yt' + r.vid]), j.p, j.f, Number(r.pub) || now));
        if (mt >= 40) ops.push(sc.bind(r.ch, j.g, j.f, now)); // good channel: the job pulls its next uploads cheaply
      }
      await env.DB.batch(ops);
      if (!body.last) return json({ loaded: rows.length });
      return json({ loaded: rows.length, total: (await env.DB.prepare('SELECT COUNT(*) n FROM yt').first()).n });
    }
    return json({ error: 'not found' }, 404);
  }
  if (p === '/api/test/outbox' && m === 'GET') { // e2e only: needs the TEST_KEY secret
    const k = req.headers.get('x-test-key') || '';
    if (!env.TEST_KEY || k.length !== env.TEST_KEY.length || await sha256(k) !== await sha256(env.TEST_KEY)) return json({ error: 'not found' }, 404);
    const row = await env.DB.prepare('SELECT subject, body, t FROM outbox WHERE to_addr=? ORDER BY id DESC LIMIT 1').bind(normEmail(url.searchParams.get('to'))).first();
    await env.DB.prepare('DELETE FROM outbox WHERE t<?').bind(Date.now() - DAY).run();
    return json({ mail: row || null });
  }
  if (p === '/api/test/purge' && (m === 'GET' || m === 'POST')) { // TEST_KEY only: GET lists, POST deletes users whose email is @example.com (reserved, never real)
    const k = req.headers.get('x-test-key') || '';
    if (!env.TEST_KEY || k.length !== env.TEST_KEY.length || await sha256(k) !== await sha256(env.TEST_KEY)) return json({ error: 'not found' }, 404);
    const all = (await env.DB.prepare('SELECT id, profile FROM users').all()).results, ids = [];
    for (const u of all) { const pr = await open(env, u.id, u.profile).catch(() => null); if (/@example\.com$/i.test((pr && pr.email) || '')) ids.push(u.id); }
    const orphan = 'SELECT COUNT(*) AS n FROM sessions WHERE user_id NOT IN (SELECT id FROM users)';
    if (m === 'POST') {
      for (const id of ids) await env.DB.batch(['users WHERE id', 'sessions WHERE user_id', 'userdata WHERE user_id', 'likes WHERE uid', 'evu WHERE uid', 'accounts WHERE user_id', 'tokens WHERE user_id', 'shared WHERE user_id', 'donations WHERE user_id'].map(w => env.DB.prepare(`DELETE FROM ${w}=?`).bind(id)));
      await env.DB.batch([env.DB.prepare("DELETE FROM outbox WHERE to_addr LIKE '%@example.com'"), env.DB.prepare('DELETE FROM sessions WHERE user_id NOT IN (SELECT id FROM users)'),
        env.DB.prepare('DELETE FROM userdata WHERE user_id NOT IN (SELECT id FROM users)'), env.DB.prepare('DELETE FROM accounts WHERE user_id NOT IN (SELECT id FROM users)')]);
    }
    return json({ users: all.length, test: ids.length, deleted: m === 'POST' ? ids.length : 0, orphanSessions: (await env.DB.prepare(orphan).first()).n });
  }

  // ---- email + password auth ----
  if (p === '/api/auth/signup' && m === 'POST') {
    const email = normEmail(body.email), name = String(body.name || '').trim().slice(0, 60), bad = passwordProblem(body.password);
    if (!validEmail(email)) return json({ error: 'Enter a real email address.' }, 400);
    if (bad) return json({ error: bad }, 400);
    const eh = await lookup(env, 'email:' + email);
    if (await env.DB.prepare('SELECT 1 FROM accounts WHERE email_hash=?').bind(eh).first()) return json({ error: 'That email already has an account. Sign in instead.' }, 409);
    const id = 'usr' + randId(21), now = Date.now();
    await env.DB.batch([
      env.DB.prepare('INSERT INTO users(id, sub_hash, profile, created, last) VALUES(?,?,?,?,?)').bind(id, eh, await seal(env, id, { email, name: name || email.split('@')[0], pic: '' }), now, now),
      env.DB.prepare('INSERT INTO accounts(user_id, email_hash, pass, verified, fails, lock_until) VALUES(?,?,?,0,0,0)').bind(id, eh, await hashPassword(body.password))]);
    await mailToken(env, url.origin, id, email, 'verify');
    return json({ user: await userView(env, id), fresh: true }, 200, await startSession(env, id));
  }
  if (p === '/api/auth/login' && m === 'POST') {
    const email = normEmail(body.email), eh = await lookup(env, 'email:' + email), now = Date.now();
    const a = validEmail(email) ? await env.DB.prepare('SELECT user_id, pass, fails, lock_until FROM accounts WHERE email_hash=?').bind(eh).first() : null;
    if (a && a.lock_until > now) return json({ error: 'Too many tries. Wait 15 minutes or reset your password.' }, 429);
    const ok = await verifyPassword(body.password, a && a.pass);
    if (!a || !ok) {
      if (a) { const f = a.fails + 1; await env.DB.prepare('UPDATE accounts SET fails=?, lock_until=? WHERE user_id=?').bind(f >= 5 ? 0 : f, f >= 5 ? now + 15 * 60e3 : 0, a.user_id).run(); }
      return json({ error: a && !a.pass ? 'This account uses Google. Sign in with Google or reset your password.' : 'Wrong email or password.' }, 401);
    }
    await env.DB.batch([env.DB.prepare('UPDATE accounts SET fails=0, lock_until=0 WHERE user_id=?').bind(a.user_id), env.DB.prepare('UPDATE users SET last=? WHERE id=?').bind(now, a.user_id)]);
    return json({ user: await userView(env, a.user_id), fresh: false }, 200, await startSession(env, a.user_id));
  }
  if (p === '/api/auth/forgot' && m === 'POST') { // same answer whether or not the email exists
    const email = normEmail(body.email);
    if (validEmail(email)) {
      const a = await env.DB.prepare('SELECT user_id FROM accounts WHERE email_hash=?').bind(await lookup(env, 'email:' + email)).first();
      if (a) await mailToken(env, url.origin, a.user_id, email, 'reset');
    }
    return json({ ok: true });
  }
  if (p === '/api/auth/reset' && m === 'POST') {
    const bad = passwordProblem(body.password); if (bad) return json({ error: bad }, 400);
    const id = await useToken(env, body.token, 'reset'); if (!id) return json({ error: 'This link is old or used. Ask for a new one.' }, 400);
    await env.DB.batch([env.DB.prepare('UPDATE accounts SET pass=?, verified=1, fails=0, lock_until=0 WHERE user_id=?').bind(await hashPassword(body.password), id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(id)]);
    return json({ user: await userView(env, id) }, 200, await startSession(env, id));
  }
  if (p === '/api/auth/verify' && m === 'POST') {
    const id = await useToken(env, body.token, 'verify'); if (!id) return json({ error: 'This link is old or used. Send a new one from Settings.' }, 400);
    await env.DB.prepare('UPDATE accounts SET verified=1 WHERE user_id=?').bind(id).run();
    return json({ ok: true });
  }

  if (p === '/api/auth/google' && m === 'POST') {
    let g; try { g = await verifyGoogle(env, body.idToken, body.nonce); } catch (e) { console.log('login failed', String(e)); return json({ error: 'Google sign-in failed.' }, 401); }
    const subH = await lookup(env, 'google:' + g.sub), now = Date.now(), email = normEmail(g.email);
    const eh = email && g.email_verified ? await lookup(env, 'email:' + email) : null;
    let u = await env.DB.prepare('SELECT id FROM users WHERE sub_hash=?').bind(subH).first();
    if (!u && eh) { const a = await env.DB.prepare('SELECT user_id id FROM accounts WHERE email_hash=?').bind(eh).first(); if (a) u = a; } // same email: same account
    const fresh = !u, id = u ? u.id : 'usr' + randId(21);
    const old = u ? await env.DB.prepare('SELECT profile FROM users WHERE id=?').bind(id).first() : null, prev = old ? await open(env, id, old.profile) || {} : {};
    const prof = await seal(env, id, { email: email || prev.email || '', name: prev.name || g.name || '', pic: g.picture || prev.pic || '' });
    if (fresh) await env.DB.prepare('INSERT INTO users(id, sub_hash, profile, created, last) VALUES(?,?,?,?,?)').bind(id, subH, prof, now, now).run();
    else await env.DB.prepare('UPDATE users SET profile=?, last=? WHERE id=?').bind(prof, now, id).run();
    if (eh) await env.DB.prepare('INSERT INTO accounts(user_id, email_hash, pass, verified, fails, lock_until) VALUES(?,?,NULL,1,0,0) ON CONFLICT(user_id) DO UPDATE SET verified=1').bind(id, eh).run().catch(() => {});
    if (GUEST.test(body.guest || '') && !USER.test(body.guest)) { // bring guest likes into the account
      await env.DB.batch([env.DB.prepare('UPDATE OR IGNORE likes SET uid=? WHERE uid=?').bind(id, body.guest), env.DB.prepare('DELETE FROM likes WHERE uid=?').bind(body.guest)]);
    }
    return json({ user: await userView(env, id), fresh }, 200, await startSession(env, id));
  }

  if (p === '/api/me' && m === 'GET') { // hot path on every open: session + user + data in ONE D1 batch, not two trips
    const tok = cookieOf(req); if (!tok) return json({ user: null });
    const h = await sha256(tok), U = '(SELECT user_id FROM sessions WHERE token_hash=?1)';
    const [s, u, a, n, d] = await env.DB.batch([env.DB.prepare('SELECT user_id, expires FROM sessions WHERE token_hash=?1').bind(h),
      env.DB.prepare(`SELECT profile, created FROM users WHERE id=${U}`).bind(h), env.DB.prepare(`SELECT verified, pass FROM accounts WHERE user_id=${U}`).bind(h),
      env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE created < (SELECT created FROM users WHERE id=${U}) OR (created = (SELECT created FROM users WHERE id=${U}) AND id <= ${U})`).bind(h),
      env.DB.prepare(`SELECT blob, v, t FROM userdata WHERE user_id=${U}`).bind(h)]);
    const sr = s.results[0], ur = u.results[0]; if (!sr || sr.expires < Date.now() || !ur) return json({ user: null });
    const id = sr.user_id, ar = a.results[0], dr = d.results[0], prof = await open(env, id, ur.profile) || {};
    if (sr.expires - Date.now() < 15 * DAY) ctx.waitUntil(env.DB.prepare('UPDATE sessions SET expires=? WHERE token_hash=?').bind(Date.now() + 30 * DAY, h).run());
    const user = { id, no: n.results[0].n, name: prof.name || '', email: prof.email || '', pic: prof.pic || '', created: ur.created, verified: ar ? !!ar.verified : true, hasPassword: !!(ar && ar.pass), ...(isOwner(env, id) ? { owner: true } : {}) };
    return json({ user, data: dr ? await open(env, id, dr.blob) : null, v: dr ? dr.v : 0, t: dr ? dr.t : 0 });
  }
  const uid = await session(req, env);
  if (p === '/api/auth/logout' && m === 'POST') {
    const tok = cookieOf(req); if (tok) await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256(tok)).run();
    return json({ ok: true }, 200, { 'set-cookie': setCookie('', 0) });
  }

  // co-listen works for guests (random id) and signed-in users (session id)
  if (p === '/api/listen' && m === 'POST') {
    const who = uid || (GUEST.test(body.uid || '') && !USER.test(body.uid) ? body.uid : null);
    if (!who || !keyOk(body.song) || typeof body.w !== 'number') return json({ error: 'bad input' }, 400);
    if (body.w >= 1) await env.DB.prepare('INSERT OR REPLACE INTO likes(uid,song,w,t) VALUES(?,?,?,?)').bind(who, body.song, Math.min(body.w, 50), Date.now()).run();
    else if (body.w < 0) await env.DB.prepare('DELETE FROM likes WHERE uid=? AND song=?').bind(who, body.song).run();
    return json({ ok: true });
  }
  if (p === '/api/m/ev' && m === 'POST') { // stickiness signal: each listener counts once per song per kind
    const k = { start: 'starts', full: 'full', skip: 'skips', rep: 'reps', save: 'saves' }[body.k], id = String(body.id || '');
    if (!uid || !k) return json({ ok: false });
    const isYt = /^yt[A-Za-z0-9_-]{11}$/.test(id); if (!isYt && !TRACK_ID.test(id)) return json({ ok: false });
    const base = isYt ? await env.DB.prepare('SELECT meta b FROM yt WHERE id=?').bind(id.slice(2)).first() : await env.DB.prepare('SELECT catchy b FROM gems WHERE id=?').bind(id).first();
    if (!base) return json({ ok: true }); // only scored catalog songs keep counts
    const fresh = await env.DB.prepare('INSERT OR IGNORE INTO evu(uid, id, k) VALUES(?,?,?)').bind(uid, id, k).run();
    if (!fresh.meta.changes) return json({ ok: true });
    const e = await env.DB.prepare(`INSERT INTO ev(id, ${k}) VALUES(?, 1) ON CONFLICT(id) DO UPDATE SET ${k} = ${k} + 1 RETURNING *`).bind(id).first();
    await env.DB.prepare(isYt ? 'UPDATE yt SET sticky=? WHERE id=?' : 'UPDATE gems SET sticky=? WHERE id=?').bind(blend(base.b, e), isYt ? id.slice(2) : id).run();
    return json({ ok: true });
  }
  if (p === '/api/co' && m === 'GET') {
    const ks = (url.searchParams.get('k') || '').split('\n').filter(keyOk).slice(0, 20);
    if (!ks.length) return json({ pairs: [], totals: {} });
    const pairs = await env.DB.prepare(`SELECT l1.song a, l2.song b, COUNT(*) n FROM likes l1 JOIN likes l2 ON l1.uid=l2.uid AND l2.song<>l1.song WHERE l1.song IN (${ks.map(() => '?').join(',')}) GROUP BY a,b ORDER BY n DESC LIMIT 300`).bind(...ks).all();
    const songs = [...new Set([...ks, ...pairs.results.map(r => r.b)])], totals = {};
    for (let i = 0; i < songs.length; i += 90) {
      const part = songs.slice(i, i + 90);
      const r = await env.DB.prepare(`SELECT song, COUNT(*) n FROM likes WHERE song IN (${part.map(() => '?').join(',')}) GROUP BY song`).bind(...part).all();
      for (const x of r.results) totals[x.song] = x.n;
    }
    return json({ pairs: pairs.results.map(r => [r.a, r.b, r.n]), totals }, 200, { 'cache-control': 'public, max-age=30' });
  }
  if (p === '/api/forget' && m === 'POST') {
    const who = uid || (GUEST.test(body.uid || '') && !USER.test(body.uid) ? body.uid : null);
    if (!who) return json({ error: 'bad input' }, 400);
    await env.DB.batch(['likes', 'evu'].map(tb => env.DB.prepare(`DELETE FROM ${tb} WHERE uid=?`).bind(who)));
    return json({ ok: true });
  }

  if (!uid) return json({ error: 'sign in first' }, 401);
  if (p === '/api/me/data' && m === 'PUT') {
    const raw = JSON.stringify(body.data || null); if (raw.length > MAX_DATA) return json({ error: 'too big' }, 413);
    const cur = await env.DB.prepare('SELECT v FROM userdata WHERE user_id=?').bind(uid).first(), v = (cur ? cur.v : 0) + 1, t = Date.now();
    if (cur && typeof body.base === 'number' && body.base !== cur.v) return json({ error: 'stale', v: cur.v }, 409);
    await env.DB.prepare('INSERT OR REPLACE INTO userdata(user_id, blob, v, t) VALUES(?,?,?,?)').bind(uid, await seal(env, uid, body.data), v, t).run();
    return json({ ok: true, v, t });
  }
  if (p === '/api/auth/resend' && m === 'POST') {
    const user = await userView(env, uid); if (!user || user.verified) return json({ ok: true });
    return json({ ok: await mailToken(env, url.origin, uid, user.email, 'verify') });
  }
  if (p === '/api/me/name' && m === 'POST') {
    const name = String(body.name || '').trim().slice(0, 60); if (!name) return json({ error: 'Enter a name.' }, 400);
    const row = await env.DB.prepare('SELECT profile FROM users WHERE id=?').bind(uid).first(), prof = await open(env, uid, row.profile) || {};
    await env.DB.prepare('UPDATE users SET profile=? WHERE id=?').bind(await seal(env, uid, { ...prof, name }), uid).run();
    return json({ ok: true });
  }
  if (p === '/api/share' && m === 'POST') { // publish (or update) a read-only copy of a playlist
    const tracks = (Array.isArray(body.tracks) ? body.tracks : []).slice(0, 500).filter(t => t && (TRACK_ID.test(String(t.id)) || (/^yt[A-Za-z0-9_-]{11}$/.test(String(t.id)) && t.yt === String(t.id).slice(2))));
    const pl = { name: String(body.name || 'Playlist').slice(0, 80), desc: String(body.desc || '').slice(0, 300), by: String(body.by || '').slice(0, 60), tracks };
    const raw = JSON.stringify(pl); if (raw.length > MAX_DATA) return json({ error: 'too big' }, 413);
    let id = SHARE_ID.test(body.id || '') ? body.id : null;
    if (id) { const own = await env.DB.prepare('SELECT user_id FROM shared WHERE id=?').bind(id).first(); if (!own || own.user_id !== uid) id = null; }
    id = id || randId(10);
    await env.DB.prepare('INSERT OR REPLACE INTO shared(id, user_id, blob, t) VALUES(?,?,?,?)').bind(id, uid, raw, Date.now()).run();
    return json({ id });
  }
  if (p === '/api/import' && m === 'POST') { // the song names behind a public playlist link
    const r = await importNames(env, String(body.url || '').slice(0, 500)); ctx.waitUntil(importTidy(env).catch(() => {}));
    return r.error ? json({ error: r.error }, r.status) : json(r);
  }
  if (p === '/api/m/ask' && m === 'POST') return json(await ask(env, body.q)); // no song for these words yet: go and look for it (signed in only: it uses the day's YouTube searches)
  if (p === '/api/import/find' && m === 'POST') return json({ tracks: await importFind(env, body.items) }); // up to 6 names -> songs we can play
  if (p === '/api/me' && m === 'DELETE') {
    await env.DB.batch(['users WHERE id', 'sessions WHERE user_id', 'userdata WHERE user_id', 'likes WHERE uid', 'evu WHERE uid', 'accounts WHERE user_id', 'tokens WHERE user_id', 'shared WHERE user_id'].map(w => env.DB.prepare(`DELETE FROM ${w}=?`).bind(uid)));
    return json({ ok: true }, 200, { 'set-cookie': setCookie('', 0) });
  }
  return json({ error: 'not found' }, 404);
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    // preview only: the root page is the old fake-data demo, so send people to the real app
    // (any page outside /app/ too, or unknown paths fall back to that demo)
    if (url.hostname.endsWith('.workers.dev') && !url.pathname.startsWith('/api/') && !url.pathname.startsWith('/app/') && !/^\/(privacy|terms)(\.html)?$|\.(css|svg|png|webmanifest)$/.test(url.pathname)) return Response.redirect(url.origin + '/app/', 302);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { return await api(req, env, url, ctx); } catch (e) { console.log('api error', e && e.stack || e); const full = /D1.*(limit|exceeded|overloaded)/i.test(String(e)); return json({ error: full ? 'Niche is very busy right now. Please try again later.' : 'Something went wrong. Try again.' }, full ? 503 : 500); }
  }
};
