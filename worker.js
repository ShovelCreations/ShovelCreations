// Niche co-listen API: "people who like what you like also like". Anonymous ids only.
const UID = /^[a-z0-9]{16,40}$/;
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const keyOk = k => typeof k === 'string' && k.length > 2 && k.length <= 200;

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    if (!p.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      if (p === '/api/listen' && req.method === 'POST') {
        const { uid, song, w } = await req.json();
        if (!UID.test(uid || '') || !keyOk(song) || typeof w !== 'number') return json({ error: 'bad input' }, 400);
        if (w >= 1) await env.DB.prepare('INSERT OR REPLACE INTO likes(uid,song,w,t) VALUES(?,?,?,?)').bind(uid, song, Math.min(w, 50), Date.now()).run();
        else if (w < 0) await env.DB.prepare('DELETE FROM likes WHERE uid=? AND song=?').bind(uid, song).run();
        return json({ ok: true });
      }
      if (p === '/api/co' && req.method === 'GET') {
        const keys = (url.searchParams.get('k') || '').split('\n').filter(keyOk).slice(0, 20);
        if (!keys.length) return json({ pairs: [], totals: {} });
        const q = keys.map(() => '?').join(',');
        const pairs = await env.DB.prepare(`SELECT l1.song a, l2.song b, COUNT(*) n FROM likes l1 JOIN likes l2 ON l1.uid=l2.uid AND l2.song<>l1.song WHERE l1.song IN (${q}) GROUP BY a,b ORDER BY n DESC LIMIT 300`).bind(...keys).all();
        const songs = [...new Set([...keys, ...pairs.results.map(r => r.b)])];
        const totals = {};
        for (let i = 0; i < songs.length; i += 90) {
          const part = songs.slice(i, i + 90);
          const r = await env.DB.prepare(`SELECT song, COUNT(*) n FROM likes WHERE song IN (${part.map(() => '?').join(',')}) GROUP BY song`).bind(...part).all();
          for (const x of r.results) totals[x.song] = x.n;
        }
        return json({ pairs: pairs.results.map(r => [r.a, r.b, r.n]), totals });
      }
      if (p === '/api/forget' && req.method === 'POST') {
        const { uid } = await req.json();
        if (!UID.test(uid || '')) return json({ error: 'bad input' }, 400);
        await env.DB.prepare('DELETE FROM likes WHERE uid=?').bind(uid).run();
        return json({ ok: true });
      }
      return json({ error: 'not found' }, 404);
    } catch (e) { return json({ error: 'server' }, 500); }
  }
};
