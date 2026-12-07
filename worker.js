// Niche API: Google login, sessions, encrypted + gzipped user data, co-listen ("fans of X also play").
// Secrets: DATA_KEY (base64, 32 bytes). Vars: GOOGLE_CLIENT_ID. D1: DB.
const GUEST = /^[a-z0-9]{16,40}$/, USER = /^usr[a-z0-9]{21}$/, COOKIE = '__Host-nsess', DAY = 864e5, MAX_DATA = 512 * 1024;
const enc = new TextEncoder(), dec = new TextDecoder();
const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
const keyOk = k => typeof k === 'string' && k.length > 2 && k.length <= 200;
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const randId = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => '0123456789abcdefghijklmnopqrstuvwxyz'[b % 36]).join('');
const bytes = x => x instanceof ArrayBuffer ? new Uint8Array(x) : new Uint8Array(x || []);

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

async function api(req, env, url) {
  const p = url.pathname, m = req.method;
  if (m !== 'GET') { // stop other sites posting with your cookie
    const o = req.headers.get('origin');
    if (req.headers.get('x-niche') !== '1' || (o && o !== url.origin)) return json({ error: 'forbidden' }, 403);
  }
  const body = m === 'GET' || m === 'DELETE' ? {} : await req.json().catch(() => ({}));

  if (p === '/api/auth/google' && m === 'POST') {
    let g; try { g = await verifyGoogle(env, body.idToken, body.nonce); } catch (e) { console.log('login failed', String(e)); return json({ error: 'login failed' }, 401); }
    const subH = await lookup(env, 'google:' + g.sub), now = Date.now();
    let u = await env.DB.prepare('SELECT id FROM users WHERE sub_hash=?').bind(subH).first(), fresh = !u;
    const id = u ? u.id : 'usr' + randId(21);
    const prof = await seal(env, id, { email: g.email || '', name: g.name || '', pic: g.picture || '' });
    if (fresh) await env.DB.prepare('INSERT INTO users(id, sub_hash, profile, created, last) VALUES(?,?,?,?,?)').bind(id, subH, prof, now, now).run();
    else await env.DB.prepare('UPDATE users SET profile=?, last=? WHERE id=?').bind(prof, now, id).run();
    if (GUEST.test(body.guest || '') && !USER.test(body.guest)) { // bring guest likes into the account
      await env.DB.batch([env.DB.prepare('UPDATE OR IGNORE likes SET uid=? WHERE uid=?').bind(id, body.guest), env.DB.prepare('DELETE FROM likes WHERE uid=?').bind(body.guest)]);
    }
    const tok = b64u(crypto.getRandomValues(new Uint8Array(32)));
    await env.DB.batch([env.DB.prepare('INSERT INTO sessions(token_hash, user_id, created, expires) VALUES(?,?,?,?)').bind(await sha256(tok), id, now, now + 30 * DAY),
      env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(now)]);
    return json({ user: { id, name: g.name || '', pic: g.picture || '', email: g.email || '' }, fresh }, 200, { 'set-cookie': setCookie(tok, 30 * 86400) });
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
    await env.DB.prepare('DELETE FROM likes WHERE uid=?').bind(who).run();
    return json({ ok: true });
  }

  if (!uid) return json({ error: 'sign in first' }, 401);
  if (p === '/api/me' && m === 'GET') {
    const [u, d] = await env.DB.batch([env.DB.prepare('SELECT profile, created FROM users WHERE id=?').bind(uid), env.DB.prepare('SELECT blob, v, t FROM userdata WHERE user_id=?').bind(uid)]);
    const ur = u.results[0]; if (!ur) return json({ error: 'sign in first' }, 401);
    const dr = d.results[0], prof = await open(env, uid, ur.profile);
    return json({ user: { id: uid, ...prof, created: ur.created }, data: dr ? await open(env, uid, dr.blob) : null, v: dr ? dr.v : 0, t: dr ? dr.t : 0 });
  }
  if (p === '/api/me/data' && m === 'PUT') {
    const raw = JSON.stringify(body.data || null); if (raw.length > MAX_DATA) return json({ error: 'too big' }, 413);
    const cur = await env.DB.prepare('SELECT v FROM userdata WHERE user_id=?').bind(uid).first(), v = (cur ? cur.v : 0) + 1, t = Date.now();
    if (cur && typeof body.base === 'number' && body.base !== cur.v) return json({ error: 'stale', v: cur.v }, 409);
    await env.DB.prepare('INSERT OR REPLACE INTO userdata(user_id, blob, v, t) VALUES(?,?,?,?)').bind(uid, await seal(env, uid, body.data), v, t).run();
    return json({ ok: true, v, t });
  }
  if (p === '/api/me' && m === 'DELETE') {
    await env.DB.batch(['users WHERE id', 'sessions WHERE user_id', 'userdata WHERE user_id', 'likes WHERE uid'].map(w => env.DB.prepare(`DELETE FROM ${w}=?`).bind(uid)));
    return json({ ok: true }, 200, { 'set-cookie': setCookie('', 0) });
  }
  return json({ error: 'not found' }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { return await api(req, env, url); } catch (e) { console.log('api error', e && e.stack || e); return json({ error: 'server' }, 500); }
  }
};
