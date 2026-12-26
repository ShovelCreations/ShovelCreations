import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';

const store = new Map();
globalThis.caches = { default: { match: async k => { const r = store.get(k.url); return r && r.clone(); }, put: async (k, r) => { store.set(k.url, r); } } };
let down = false; const seen = [];
const row = i => ({ j: JSON.stringify({ id: 'yt' + String(i).padStart(11, 'a'), t: 'S' + i, a: 'A', aid: 'c' + i, d: 200, g: 'Pop' }) });
const run = q => { seen.push(q); if (down) throw new Error('D1_ERROR: Your account has exceeded D1\'s maximum account storage limit'); return { results: /FROM (songs|yt)/.test(q) ? [1, 2, 3].map(row) : [] }; };
const st = q => ({ q, bind: () => st(q), all: async () => run(q), run: async () => run(q), first: async () => { run(q); return /COUNT/.test(q) ? { n: 7 } : null; } });
const env = { GEMS_KEY: 'k', DB: { prepare: st, batch: async l => l.map(s => run(s.q)) } };
const call = async (path, o) => { const wait = []; const r = await worker.fetch(new Request('https://x.test' + path, o), env, { waitUntil: p => wait.push(p) }); await Promise.all(wait); return r; };

test('database down: home rows show the last good songs', async () => {
  const a = await call('/api/m/yt?genre=Pop'); assert.equal(a.status, 200); assert.equal((await a.json()).tracks.length, 3);
  for (const k of [...store.keys()]) if (!k.includes('_old=1')) store.delete(k); // the 15 minutes are over
  down = true;
  const b = await call('/api/m/yt?genre=Pop'); assert.equal(b.status, 200); assert.equal(b.headers.get('x-old'), '1'); assert.equal((await b.json()).tracks.length, 3);
  const c = await call('/api/m/yt?genre=Rock'); assert.equal(c.status, 503); assert.match((await c.json()).error, /busy/);
  down = false;
});
test('jobs clean up and count only on the last batch', async () => {
  const load = body => { seen.length = 0; return call('/api/gems/load', { method: 'POST', headers: { 'x-gems-key': 'k', 'x-niche': '1', 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()); };
  const rows = [{ id: 'abc12', genre: 'Pop', catchy: 50, party: 1, chill: 1, plays: 5, raw: { title: 'x', user: { follower_count: 3 } } }];
  assert.deepEqual(await load({ rows }), { loaded: 1 }); assert.ok(!seen.some(q => /DELETE|COUNT/.test(q)));
  assert.ok(seen.some(q => /UPDATE gems SET f/.test(q) && /json_each/.test(q)));
  assert.deepEqual(await load({ rows, last: true }), { loaded: 1, total: 7 }); assert.ok(seen.some(q => /COUNT/.test(q)) && !seen.some(q => /DELETE FROM gems/.test(q))); // only trim.js decides what goes
});
