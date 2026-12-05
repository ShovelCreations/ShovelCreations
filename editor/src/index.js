// code.shovelcreations.com — browser editor for the ShovelCreations repo, behind Cloudflare Access.
import PAGE from './page.html';

const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json' } });

const b64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
let certs = { at: 0, keys: [] };

async function accessEmail(req, env) {
  if (env.DEV_EMAIL) return env.DEV_EMAIL; // local `wrangler dev` only (.dev.vars)
  const jwt = req.headers.get('cf-access-jwt-assertion');
  if (!jwt || !env.TEAM_DOMAIN || !env.POLICY_AUD) return null;
  const [h, p, s] = jwt.split('.');
  const head = JSON.parse(new TextDecoder().decode(b64url(h)));
  const body = JSON.parse(new TextDecoder().decode(b64url(p)));
  if (Date.now() - certs.at > 3600e3) {
    certs = { at: Date.now(), keys: (await (await fetch(`https://${env.TEAM_DOMAIN}/cdn-cgi/access/certs`)).json()).keys };
  }
  const jwk = certs.keys.find(k => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(s), new TextEncoder().encode(`${h}.${p}`));
  const aud = [].concat(body.aud);
  if (!ok || !aud.includes(env.POLICY_AUD) || body.exp * 1000 < Date.now() || body.iss !== `https://${env.TEAM_DOMAIN}`) return null;
  const email = String(body.email || '').toLowerCase();
  return email.endsWith('@' + env.EMAIL_DOMAIN) ? email : null;
}

function gh(env, path, init = {}) {
  return fetch(`https://api.github.com/repos/${env.REPO}${path}`, {
    ...init,
    headers: { ...(env.GITHUB_TOKEN ? { authorization: `Bearer ${env.GITHUB_TOKEN}` } : {}), accept: 'application/vnd.github+json', 'user-agent': 'sc-editor', 'x-github-api-version': '2022-11-28', ...(init.headers || {}) },
  });
}

const toB64 = str => { const b = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, '')), c => c.charCodeAt(0)));
const safePath = p => typeof p === 'string' && p.length && !p.startsWith('/') && !p.split('/').includes('..');

export default {
  async fetch(req, env) {
    const email = await accessEmail(req, env);
    if (!email) return new Response('Sign in with your company email.', { status: 403 });
    const url = new URL(req.url);

    if (url.pathname === '/') return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    if (url.pathname === '/api/me') return json({ email, repo: env.REPO, branch: env.BRANCH });

    if (url.pathname === '/api/tree') {
      const r = await gh(env, `/git/trees/${env.BRANCH}?recursive=1`);
      if (!r.ok) return json({ error: `GitHub ${r.status}` }, 502);
      return json((await r.json()).tree.filter(t => t.type === 'blob').map(t => t.path));
    }

    if (url.pathname === '/api/file') {
      if (req.method === 'GET') {
        const path = url.searchParams.get('path');
        if (!safePath(path)) return json({ error: 'bad path' }, 400);
        const r = await gh(env, `/contents/${encodeURI(path)}?ref=${env.BRANCH}`);
        if (r.status === 404) return json({ content: '', sha: null });
        if (!r.ok) return json({ error: `GitHub ${r.status}` }, 502);
        const f = await r.json();
        if (f.content == null) return json({ error: 'file too big for the editor' }, 413);
        return json({ content: fromB64(f.content), sha: f.sha });
      }
      if (req.method === 'PUT' || req.method === 'DELETE') {
        const { path, content, sha, message } = await req.json();
        if (!safePath(path)) return json({ error: 'bad path' }, 400);
        const who = email.split('@')[0];
        const body = {
          message: (message || `${req.method === 'PUT' ? 'Edit' : 'Delete'} ${path}`) + `\n\nvia code.shovelcreations.com by ${email}`,
          branch: env.BRANCH,
          author: { name: who, email },
          ...(sha ? { sha } : {}),
          ...(req.method === 'PUT' ? { content: toB64(content) } : {}),
        };
        const r = await gh(env, `/contents/${encodeURI(path)}`, { method: req.method, body: JSON.stringify(body) });
        const d = await r.json();
        if (r.status === 409 || r.status === 422) return json({ error: 'Someone else changed this file. Reload it first.' }, 409);
        if (!r.ok) return json({ error: d.message || `GitHub ${r.status}` }, 502);
        return json({ sha: d.content?.sha || null, commit: d.commit?.sha });
      }
    }
    return new Response('Not found', { status: 404 });
  },
};
