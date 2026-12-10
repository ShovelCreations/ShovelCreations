/* global document, window, MutationObserver */
// Speed check on Pixel 7: cold load of /app/ until the first home song card shows, plus API times.
// node scripts/bench.cjs [runs=3]   (BASE_URL defaults to the preview). Uses a throwaway @example.com user and deletes it after.
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE_URL || 'https://niche-app.zingerergie.workers.dev', N = +process.argv[2] || 3;
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1];
(async () => {
  const b = await chromium.launch(), dev = devices['Pixel 7'];
  const setup = await b.newContext({ ...dev, baseURL: BASE }), p = await setup.newPage();
  await p.goto('/app/#/signup');
  await p.fill('input[name=name]', 'Bench'); await p.fill('input[name=email]', `bench+${Date.now()}@example.com`); await p.fill('input[name=password]', 'benchpass123');
  await p.click('#auth-go'); await p.click('#ob-genres');
  await p.locator('[data-g]').nth(0).click(); await p.locator('[data-g]').nth(1).click(); await p.click('#ob-next');
  for (let i = 0; i < 4; i++) { await p.locator('#tt-love:not([disabled])').waitFor(); await p.click(i % 2 ? '#tt-pass' : '#tt-love'); } // taste test: answer 4 clips
  await p.click('#tt-done'); await p.locator('#h-made [data-ctx] .card').first().waitFor({ timeout: 60000 });
  await p.waitForFunction(() => localStorage.getItem('niche:next'), null, { timeout: 30000 }).catch(() => console.log('no next-mix snapshot'));
  const state = await setup.storageState();
  const noNext = JSON.parse(JSON.stringify(state)); for (const o of noNext.origins) o.localStorage = o.localStorage.filter(x => x.name !== 'niche:next');
  const out = {};
  for (const [label, st] of [['firstOpen', noNext], ['repeatOpen', state]]) {
  const home = [], first = [];
  for (let i = 0; i < N; i++) { // fresh context = no service worker, no browser cache
    const c = await b.newContext({ ...dev, baseURL: BASE, storageState: st }), q = await c.newPage();
    // ms from navigation start until the element is in the page (not waiting for images or the load event)
    await q.addInitScript(() => { const w = window; w.__seen = {}; new MutationObserver(() => { for (const [k, s] of [['first', '.card'], ['made', '#h-made [data-ctx] .card']]) if (!w.__seen[k] && document.querySelector(s)) w.__seen[k] = performance.now(); }).observe(document, { childList: true, subtree: true }); });
    await q.goto('/app/', { waitUntil: 'commit' });
    await q.waitForFunction(() => window.__seen.made, null, { timeout: 60000 });
    const seen = await q.evaluate(() => window.__seen); first.push(Math.round(seen.first)); home.push(Math.round(seen.made));
    if (process.env.WATERFALL && i === 0) console.log((await q.evaluate(() => performance.getEntriesByType('resource').map(e => `${Math.round(e.startTime)}+${Math.round(e.duration)} ${e.transferSize}B ${e.name.replace(document.baseURI.split('/app')[0], '').slice(0, 90)}`))).join('\n'));
    await c.close();
  }
  out[label + 'FirstCardMs'] = med(first); out[label + 'MadeForYouMs'] = med(home); if (process.env.ALL) out[label + 'All'] = home.join(' ');
  }
  const api = async path => { const t0 = Date.now(); const r = await p.request.get(path); await r.body(); return Date.now() - t0; };
  const bust = () => Date.now() + '' + Math.random();
  const recsMiss = [], recsHit = [], gemsMiss = [], gemsHit = [];
  for (let i = 0; i < N; i++) {
    recsMiss.push(await api(`/api/m/recs?g=Electronic,Hip-Hop/Rap&r=${i}&z=${bust()}`)); recsHit.push(await api('/api/m/recs?g=Electronic,Hip-Hop/Rap&r=0'));
    gemsMiss.push(await api(`/api/m/gems?z=${bust()}`)); gemsHit.push(await api('/api/m/gems'));
  }
  if (process.env.SHOT) { await p.goto('/app/'); await p.locator('#h-made .card img').first().waitFor(); await p.waitForTimeout(1500); await p.screenshot({ path: process.env.SHOT }); }
  await p.request.delete('/api/me', { headers: { 'x-niche': '1' } });
  console.log(JSON.stringify({ ...out, recsMissMs: med(recsMiss), recsHitMs: med(recsHit), gemsMissMs: med(gemsMiss), gemsHitMs: med(gemsHit), runs: N }));
  await b.close();
})();
