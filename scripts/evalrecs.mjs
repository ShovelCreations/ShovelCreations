// Offline check of "Made for you": 20 seeded simulated listeners with a hidden taste do 30 rounds of play/skip/like on real preview songs.
// node scripts/evalrecs.mjs   (BASE_URL defaults to the preview; songs are cached in the temp dir so reruns compare the same data; FRESH=1 refetches)
import * as C from '../app/core.js';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const B = process.env.BASE_URL || 'https://niche-app.zingerergie.workers.dev', CACHE = path.join(os.tmpdir(), 'niche-evalrecs.json');
const GENRES = ['Electronic', 'Hip-Hop/Rap', 'Lo-Fi', 'House', 'Pop', 'R&B/Soul', 'Rock', 'Alternative', 'Ambient', 'Techno', 'Trap', 'Jazz', 'Folk', 'Acoustic', 'Experimental', 'Dubstep', 'Drum & Bass', 'Funk', 'Soundtrack', 'Latin'];
const ONB = process.env.ONB || (C.tasteTest ? 'test' : 'pick3'), LISTENERS = 20, ROUNDS = 30, MIX = C.MIX || { fresh: true, jitter: 2.5 };
const disk = !process.env.FRESH && fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {}, mem = {};
const get = u => mem[u] ||= disk[u] ? Promise.resolve(disk[u]) : load(u).then(j => (disk[u] = j.tracks || []));
async function load(u, n = 0) {
  const r = await fetch(B + u).catch(() => null), s = r ? await r.text().catch(() => "") : "";
  try { return JSON.parse(s); } catch { if (n > 6) throw new Error(`${r && r.status} ${u} ${s.slice(0, 200)}`); await new Promise(f => setTimeout(f, 1500 * (n + 1))); return load(u, n + 1); }
}
const seeded = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const pick = (rnd, a) => a[Math.floor(rnd() * a.length)];
// the same query the app builds (core.recsQuery when it exists)
const query = d => {
  if (C.recsQuery) return C.recsQuery(d);
  const w = C.taste(d), top = (o, n) => Object.entries(o).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]).slice(0, n).map(x => x[0]);
  return { g: top(w.g, 4).length ? top(w.g, 4) : d.genres, a: top(w.a, 3) };
};
const url = (q, r) => C.recsUrl ? C.recsUrl(q, r) : `/api/m/recs?g=${encodeURIComponent(q.g.join(","))}&a=${q.a.join(",")}&r=${r}`;
const rank = async (d, r, rnd) => C.rankRecs(await get(url(query(d), r)), d, 40, { ...MIX, rnd }).slice(0, 10);

async function listener(i) {
  const rnd = seeded(1000 + i * 7919), gm = GENRES[i % GENRES.length];
  let gd = pick(rnd, GENRES); while (gd === gm) gd = pick(rnd, GENRES);
  const pool = await get(url({ g: [gm], a: [] }, 0)), moods = pool.map(t => t.m).filter(Boolean);
  const likeM = new Set(); while (likeM.size < 2 && new Set(moods).size >= 2) likeM.add(pick(rnd, moods));
  const favA = new Set([pick(rnd, pool).aid, pick(rnd, pool).aid]);
  const hit = t => t.g === gm && (likeM.has(t.m) || favA.has(t.aid));
  const d = C.emptyData(); d.onboarded = true; d.genres = [gm, gd]; // onboarding is noisy: one real genre, one decoy
  const heardA = new Set(), rate = ts => ts.filter(hit).length / 10;
  // onboarding: ONB=pick3 (old: tap 3 liked songs from 36), ONB=test (taste test: love or pass on 10 clips), ONB=none
  const ob = await get('/api/m/recs?g=' + encodeURIComponent(d.genres.join(',')));
  if (ONB === 'pick3') ob.slice(0, 36).filter(hit).slice(0, 3).reverse().forEach(t => C.toggleLike(d, t));
  if (ONB === 'test') C.applyTaste(d, C.tasteTest(ob, d.genres, 10, hit));
  let r0 = 0, r30 = 0, fresh = 0, over = 0;
  for (let round = 0; round <= ROUNDS; round++) {
    const top = await rank(d, round % 12, rnd);
    if (round === 0) { r0 = rate(top); if (process.env.DEBUG) console.log('r0', gm, r0, JSON.stringify(query(d)), top.map(t => (hit(t) ? '+' : '-') + t.g.slice(0, 5) + '/' + t.m).join(' ')); }
    if (round === ROUNDS) {
      if (process.env.DEBUG) { const q = query(d), p = await get(url(q, round % 12)), h = new Set([...d.recent.map(t => t.id), ...Object.keys(d.plays || {}), ...Object.keys(d.skips || {})]); console.log(gm, [...likeM], JSON.stringify(q), 'pool', p.length, 'hits', p.filter(hit).length, 'unheardHits', p.filter(t => hit(t) && !h.has(t.id)).length, 'newA', new Set(p.filter(t => !heardA.has(t.aid)).map(t=>t.aid)).size, 'newAhit', new Set(p.filter(t => hit(t) && !heardA.has(t.aid)).map(t=>t.aid)).size, 'top', top.map(t => (hit(t) ? '+' : '-') + t.m).join(' ')); }
      r30 = rate(top); fresh = top.filter(t => !heardA.has(t.aid)).length / 10;
      const b = await rank(d, (round + 5) % 12, seeded(99 + i)); over = top.filter(t => b.some(x => x.id === t.id)).length;
      break;
    }
    for (const t of top) { // listen through the list like a person: finish what fits, skip what doesn't, like some favourites
      C.pushRecent(d, t); heardA.add(t.aid);
      if (hit(t)) { if (C.notePlay) C.notePlay(d, t, 1); if (rnd() < 0.35 && !C.isLiked(d, t.id)) C.toggleLike(d, t); }
      else C.noteSkip(d, t, 0.1);
    }
  }
  return { r0, r30, fresh, over };
}
const res = []; // 4 at a time: 20 parallel listeners trip the upstream rate limit
for (let i = 0; i < LISTENERS; i += 4) res.push(...await Promise.all([0, 1, 2, 3].map(k => listener(i + k))));
fs.writeFileSync(CACHE, JSON.stringify(disk));
const avg = k => Math.round(res.reduce((s, x) => s + x[k], 0) / res.length * 1000) / 1000;
console.log(JSON.stringify({ onboarding: ONB, listeners: LISTENERS, rounds: ROUNDS, hitRate0: avg('r0'), hitRate30: avg('r30'), newArtistShare: avg('fresh'), visitOverlap: avg('over') }));
