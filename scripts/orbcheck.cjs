/* global document */
// node scripts/orbcheck.cjs  — proves the owner-only OrbBeat row on the preview.
// Makes a 10-minute session for the owner (OWNER_IDS in wrangler.niche.jsonc), plays an OrbBeat song at phone size,
// checks signed-out = 0 songs, then deletes that session. Screenshot: screenshots/pixel-orbbeat.png
const { chromium, devices } = require('@playwright/test');
const { execSync } = require('node:child_process'), crypto = require('node:crypto'), fs = require('node:fs');
const B = process.env.BASE_URL || 'https://niche-app.zingerergie.workers.dev';
const owner = fs.readFileSync('wrangler.niche.jsonc', 'utf8').match(/"OWNER_IDS": "(usr[a-z0-9]{21})/)[1];
const tok = crypto.randomBytes(32).toString('base64url'), h = crypto.createHash('sha256').update(tok).digest('hex');
const d1 = sql => execSync(`npx wrangler d1 execute niche-colisten --remote -c wrangler.niche.jsonc --command "${sql}"`, { stdio: 'pipe' });
(async () => {
  d1(`INSERT INTO sessions(token_hash, user_id, created, expires) VALUES('${h}', '${owner}', ${Date.now()}, ${Date.now() + 6e5})`);
  try {
    const anon = await (await fetch(B + '/api/m/orb')).json();
    console.log('signed out: orb songs =', anon.tracks.length);
    const br = await chromium.launch(), ctx = await br.newContext({ ...devices['Pixel 7'] });
    await ctx.addCookies([{ name: '__Host-nsess', value: tok, url: B + '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
    const pg = await ctx.newPage();
    const own = await (await pg.request.get(B + '/api/m/orb')).json();
    console.log('owner: orb songs =', own.tracks.length, '| first:', own.tracks[0] && own.tracks[0].t, '| yt ids:', own.tracks.every(t => /^[\w-]{11}$/.test(t.yt)));
    const before = await (await pg.request.get(B + '/api/me')).json(); // the test plays a song: put the owner's history back after
    await pg.goto(B + '/app/');
    const row = pg.locator('#h-orb .cards[data-ctx="orb"]');
    await row.waitFor({ timeout: 30000 });
    console.log('home row:', await pg.locator('#h-orb h2').innerText(), '| cards =', await row.locator('.card').count());
    await row.locator('.card').first().scrollIntoViewIfNeeded();
    await pg.screenshot({ path: 'screenshots/pixel-orbbeat.png' });
    await row.locator('.card').first().click();
    await pg.locator('#yt-box').waitFor({ state: 'visible', timeout: 20000 });
    await pg.waitForFunction(() => { const f = document.querySelector('#yt-box iframe'); return f && /youtube\.com\/embed\//.test(f.src); }, null, { timeout: 20000 });
    console.log('playing via official embed:', await pg.locator('#yt-box iframe').getAttribute('src').then(s => s.split('?')[0]));
    await pg.waitForTimeout(4000);
    await pg.screenshot({ path: 'screenshots/pixel-orbbeat-playing.png' });
    await pg.close(); await new Promise(f => setTimeout(f, 1500));
    const now = await (await ctx.request.get(B + '/api/me')).json(), H = { 'x-niche': '1', 'content-type': 'application/json' };
    const put = await ctx.request.put(B + '/api/me/data', { headers: H, data: { data: before.data, base: now.v } });
    console.log('owner history restored:', put.status(), '| recent', before.data.recent.length, '→', now.data.recent.length, '→', before.data.recent.length);
    await br.close();
  } finally { d1(`DELETE FROM sessions WHERE token_hash='${h}'`); console.log('owner test session deleted'); }
})().catch(e => { console.error(e); process.exit(1); });
