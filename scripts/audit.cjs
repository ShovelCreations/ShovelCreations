// UX audit: node scripts/audit.cjs  (BASE_URL defaults to preview). Writes shots + report to $TEMP/audit.
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE_URL || 'https://niche-app.zingerergie.workers.dev';
const OUT = path.join(process.env.TEMP || '/tmp', 'audit'); fs.mkdirSync(OUT, { recursive: true });
const ROUTES = process.env.ONLY ? process.env.ONLY.split(',') : ['home', 'dig', 'toss', 'search', 'library', 'liked', 'recent', 'settings', 'genre/Electronic', 'mood/chill', 'gems/hidden', 'playlist/nope', 'get'];
const CHECK = () => {
  const out = [], vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const name = e => (e.getAttribute('aria-label') || e.getAttribute('title') || e.textContent || '').trim() || e.querySelector('img[alt]')?.alt;
  document.querySelectorAll('button, a[href], [role=button], input, select').forEach(e => {
    if (!vis(e)) return;
    const r = e.getBoundingClientRect(), id = e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + [...e.classList].join('.');
    if (!name(e) && !(e.labels && e.labels.length) && !e.placeholder) out.push('no-name ' + id + ' ' + e.outerHTML.slice(0, 90));
    if ((r.width < 32 || r.height < 32) && e.tagName !== 'INPUT' && !e.closest('p')) out.push(`small-tap ${Math.round(r.width)}x${Math.round(r.height)} ${id} "${(e.textContent || '').trim().slice(0, 20)}"`);
  });
  document.querySelectorAll('img').forEach(i => { if (vis(i) && !i.hasAttribute('alt')) out.push('img-no-alt ' + i.src.slice(0, 60)); if (vis(i) && i.complete && !i.naturalWidth) out.push('img-broken ' + i.src.slice(0, 80)); });
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('h-overflow ' + document.documentElement.scrollWidth + '>' + innerWidth);
  document.querySelectorAll('main *').forEach(e => { if (!vis(e) || e.children.length) return; const r = e.getBoundingClientRect(); if (r.right > innerWidth + 1 && !e.closest('.cards,.chips,.scroll,.toss-stage')) out.push('off-right ' + e.tagName + '.' + e.className + ' "' + e.textContent.trim().slice(0, 25) + '"'); });
  [...document.querySelectorAll('main p, main small, main span, main b, main h1, main h2, main a, main button')].filter(vis).forEach(e => {
    const s = getComputedStyle(e); if (parseFloat(s.fontSize) < 11 && e.textContent.trim()) out.push('tiny-text ' + s.fontSize + ' "' + e.textContent.trim().slice(0, 25) + '"');
  });
  return [...new Set(out)];
};
(async () => {
  const b = await chromium.launch(), report = [];
  for (const [dev, opt] of [['pixel', devices['Pixel 7']], ['desktop', { viewport: { width: 1280, height: 800 } }]]) {
    const ctx = await b.newContext(opt), p = await ctx.newPage(), errs = [];
    p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 150)); });
    p.on('pageerror', e => errs.push('PAGEERR ' + String(e).slice(0, 150)));
    p.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url().replace(BASE, '')); });
    const shot = async n => { await p.waitForTimeout(1800); await p.screenshot({ path: path.join(OUT, `${dev}-${n.replace(/\W/g, '_')}.png`) }); report.push(`[${dev}] ${n}: ` + ((await p.evaluate(CHECK)).join(' | ') || 'ok') + (errs.length ? ' ERR: ' + errs.splice(0).join(' ; ') : '')); };
    for (const n of ['signin', 'signup']) { await p.goto(BASE + '/app/#/' + n); await shot(n); }
    await p.fill('input[name=name]', 'Audit'); await p.fill('input[name=email]', `e2e+audit${Date.now()}${dev}@example.com`); await p.fill('input[name=password]', 'testpass123');
    await p.click('#auth-go'); await p.waitForSelector('#ob-genres'); await shot('welcome');
    await p.click('#ob-genres'); await shot('genres'); await p.locator('[data-g]').nth(0).click(); await p.click('#ob-next'); await shot('taste');
    await p.goto(BASE + '/app/#/home'); await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('niche:data') || '{}'); }).catch(() => {});
    const sk = p.locator('#ob-skip'); if (await sk.count()) await sk.click();
    for (const r of ROUTES) { await p.goto(BASE + '/app/#/' + r); await shot(r); }
    await p.goto(BASE + '/app/#/home'); await p.waitForTimeout(2500); const c = p.locator('.card').first(); if (await c.count()) { await c.click(); await shot('playing'); }
    await ctx.close();
  }
  await b.close(); fs.writeFileSync(path.join(OUT, 'report.txt'), report.join('\n')); console.log(report.join('\n'));
})();
