const { test, expect } = require('@playwright/test');

// clean up: delete the account this test signed in with (no-op when signed out)
test.afterEach(async ({ page }) => { await page.request.delete('/api/me', { headers: { 'x-niche': '1' } }).catch(() => {}); });

test('sign up → onboarding → feed → play → playlist → sign out/in', async ({ page, request }, info) => {
  test.setTimeout(240000); // the full journey on live preview data
  const errors = [];
  // a YouTube thumbnail can 404 when the uploader removes it; the app swaps in its own art, so skip those
  const upstream = u => /i\.ytimg\.com/.test(u || '');
  page.on('console', m => { if (m.type() === 'error' && !upstream(m.location().url)) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('response', r => { if (r.status() >= 400 && !upstream(r.url())) errors.push(r.status() + ' ' + r.url()); });
  const email = `e2e+${Date.now()}-${info.project.name}@example.com`, pw = 'testpass123';
  const nav = async name => { await page.locator(`a[data-nav="${name}"]:visible`).first().click(); };

  // sign up
  await page.goto('/app/#/signup');
  await page.fill('input[name=name]', 'E2E Tester');
  await page.fill('input[name=email]', email);
  await page.fill('input[name=password]', pw);
  await page.click('#auth-go');
  await expect(page.locator('#ob-genres')).toBeVisible();

  // email verification link from the test outbox
  const r = await request.get('/api/test/outbox?to=' + encodeURIComponent(email), { headers: { 'x-test-key': process.env.TEST_KEY } });
  expect(r.status()).toBe(200);
  const link = (await r.json()).mail.body.match(/https?:\/\/\S+#\/verify\/[\w-]+/)[0];

  // onboarding: genres → taste test (10 real clips, love or pass, one artist each)
  await page.click('#ob-genres');
  await page.locator('[data-g]').nth(0).click();
  await page.locator('[data-g]').nth(1).click();
  await page.click('#ob-next');
  await expect(page.locator('#tt-n')).toHaveText('1 of 10');
  await expect(page.locator('#tt-done')).toBeHidden();
  const seen = [];
  for (let i = 0; i < 10; i++) {
    await expect(page.locator('#tt-n')).toHaveText(`${i + 1} of 10`);
    const card = page.locator('#tt-card');
    await expect(card.locator('img')).toHaveAttribute('src', /\S/);
    seen.push(await card.locator('small').textContent());
    if (i === 3) { await expect(page.locator('#tt-done')).toBeVisible(); await page.screenshot({ path: info.outputPath('taste.png') }); }
    await page.click(i % 3 === 0 ? '#tt-love' : '#tt-pass'); // loves 4 of 10
  }
  expect(new Set(seen).size).toBe(10);
  await expect(page).toHaveURL(/#\/home/);

  // feed
  await expect(page.locator('#h-made [data-ctx] .card').first()).toBeVisible();
  await page.goto(new URL(link).pathname + new URL(link).hash);
  await expect(page.locator('#toast')).toContainText('Email confirmed');
  await expect(page.locator('#h-made [data-ctx] .card').first()).toBeVisible();

  // hidden-gem rows (catchiness-scored, few plays) + their show-all page
  for (const k of ['gems', 'party', 'chill']) await expect(page.locator(`#h-${k} [data-ctx] .card`).first()).toBeVisible();
  await expect(page.locator('#h-gems h2')).toContainText('Hidden bangers');
  // YouTube finds row: auto-pulled + sticky-scored
  await expect(page.locator('#h-yt .card, #h-yt .tr, #h-yt [data-i]').first()).toBeVisible();
  await page.locator('#h-yt').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/${info.project.name}-yt.png` });
  await page.locator('#h-gems h2 a').click();
  await expect(page.locator('#main h1')).toHaveText('Hidden bangers');
  await expect(page.locator('#lt .tr, #lt > *').first()).toBeVisible();
  await page.goBack();

  // Dig or Toss: drag right = dig it, arrow left = toss it, Toss it button; counter + deck move on
  await nav('toss');
  await expect(page.locator('#main h1')).toHaveText('Dig or Toss');
  const card = page.locator('#toss-card');
  await expect(card).toBeVisible();
  const first = await card.getAttribute('data-id'), box = await card.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 30);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height - 30, { steps: 8 });
  await page.screenshot({ path: `test-results/${info.project.name}-toss.png` });
  await page.mouse.up();
  await page.waitForTimeout(180);
  await page.screenshot({ path: `test-results/${info.project.name}-toss-dig.png` }); // card being buried + dirt burst
  await expect(page.locator('#toss-n')).toHaveText('1 dug · 0 tossed');
  await expect(card).not.toHaveAttribute('data-id', first);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#toss-n')).toHaveText('1 dug · 1 tossed');
  await page.locator('#toss-toss').click();
  await expect(page.locator('#toss-n')).toHaveText('1 dug · 2 tossed');
  await expect(card).toBeVisible();

  // Dig: gems catalog by vibe + style, every artist small; then an artist page with real follower count
  await nav('dig');
  await expect(page.locator('#main h1')).toHaveText('Dig');
  await expect(page.locator('#lt .tr').nth(2)).toBeVisible();
  const style = page.locator('#dig-g .chip').nth(1), styleName = (await style.textContent()).replace(/\s*\d+\s*$/, '').trim();
  await style.click();
  await expect(page.locator('#dig-g .chip[aria-pressed=true]')).toContainText(styleName);
  await page.locator('#dig-v .chip').nth(1).click();
  await expect(page.locator('#dig-v .chip[aria-pressed=true]')).toHaveText('Party picks');
  await expect(page.locator('#dig-g .chip[aria-pressed=true]')).toContainText(styleName);
  await expect(page.locator('#lt .tr').first()).toBeVisible();
  await page.screenshot({ path: `test-results/${info.project.name}-dig.png` });
  await page.locator('#lt [data-menu="0"]').click();
  await page.locator('#sheet').getByText('Go to artist').click();
  await expect(page.locator('#ar-stats')).toContainText(/\d follower/);
  const followers = Number((await page.locator('#ar-stats .chip').first().textContent()).replace(/\D/g, ''));
  expect(followers).toBeLessThanOrEqual(100000);
  await expect(page.locator('#lt .tr').first()).toBeVisible();
  await page.screenshot({ path: `test-results/${info.project.name}-artist.png` });
  await nav('home');

  // discovery: "New artists for you" (one real song per unheard artist) + search mood chips → mood mix
  await expect(page.locator('#h-new h2')).toHaveText('New artists for you');
  const newCards = page.locator('#h-new [data-ctx] .card');
  await expect(newCards.nth(2)).toBeVisible();
  const artists = await newCards.locator('small').allTextContents();
  expect(new Set(artists).size).toBe(artists.length);
  await page.evaluate(() => { location.hash = '#/search'; });
  const chip = page.locator('#moods .chip').first(), mood = (await chip.textContent()).trim();
  await chip.click();
  await expect(page.locator('#main h1')).toHaveText(`${mood} songs`);
  await expect(page.locator('#lt .tr').nth(2)).toBeVisible();
  await page.evaluate(() => { location.hash = '#/home'; });
  await expect(page.locator('#h-made [data-ctx] .card').first()).toBeVisible();

  // play a track (Hidden bangers are plain audio; the mix opens with YouTube hits, tested below)
  await page.locator('#h-gems [data-ctx] .card').first().click();
  await expect(page.locator('#mini')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.getElementById('audio').currentTime), { timeout: 30000 }).toBeGreaterThan(0.5);
  const song = await page.locator('#mini-t').textContent();
  await page.screenshot({ path: `test-results/${info.project.name}-playing.png` });

  // add to a new playlist
  await page.click('#mini-open');
  await page.click('#np-add');
  await page.click('#atp-new');
  await page.fill('#pe input[name=name]', 'E2E Mix');
  await page.click('#pe-save');
  await page.click('#np-close');
  await nav('library');
  await page.locator('#main').getByText('E2E Mix').first().click();
  await expect(page.locator('#lt')).toContainText(song.trim());

  // sign out, then back in: data must come back from the server
  await nav('settings');
  await expect(page.locator('#set-no')).toHaveText(/^Member #\d+$/);
  await page.click('#signout');
  await expect(page.locator('#auth-go')).toBeVisible();
  await expect(page.locator('#auth-go')).toBeVisible();
  await page.evaluate(() => localStorage.clear());
  await page.goto('/app/#/signin');
  await page.fill('input[name=email]', email);
  await page.fill('input[name=password]', pw);
  await page.click('#auth-go');
  await expect(page.locator('#h-made [data-ctx] .card').first()).toBeVisible();
  await nav('library');
  await expect(page.locator('#main').getByText('E2E Mix').first()).toBeVisible();
  await page.screenshot({ path: `test-results/${info.project.name}-final.png` });

  // dark mode toggle
  await nav('settings');
  await page.click('[data-th="dark"]');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await nav('home');
  await expect(page.locator('#h-made [data-ctx] .card').first()).toBeVisible();
  await page.screenshot({ path: `test-results/${info.project.name}-dark.png` });
  // home theme button flips dark ↔ light
  await page.click('#theme-btn');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('#h-made [data-ctx] .card').first()).toBeVisible();
  await page.screenshot({ path: `test-results/${info.project.name}-light.png` });
  await page.click('#theme-btn');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  // donate shows only when Stripe is set up; nothing unfinished is visible
  await nav('settings');
  const cfg = await (await request.get('/api/config')).json();
  if (cfg.donate) {
    await page.click('#set-donate');
    await expect(page.locator('#main h1')).toHaveText('Support Niche');
  } else await expect(page.locator('#set-donate')).toHaveCount(0);
  if (cfg.mail !== 'live') await expect(page.locator('#main')).not.toContainText('Resend email');
  await expect(page.locator('#main')).not.toContainText(/coming soon|Lyrics|Forgot password/);

  // no fake counts on any screen; the member number matches the server
  const me = (await (await page.request.get('/api/me')).json()).user;
  for (const r of ['home', 'search', 'library', 'liked', 'recent', 'settings', 'gems/catchy', 'gems/party', 'gems/chill', 'welcome']) {
    await page.goto('/app/#/' + r); await page.waitForTimeout(600);
    const txt = await page.locator('body').innerText();
    expect(txt, r).not.toMatch(/\b\d[\d,.]*\s*[kKM]?\+?\s*(members|users|listeners|people|fans|downloads|streams)\b/i);
    for (const n of txt.matchAll(/member\s*#?\s*([\d,]+)/gi)) expect(Number(n[1].replace(/,/g, '')), r).toBe(me.no);
  }

  expect(errors, errors.join('\n')).toEqual([]);
});

test('forgot password → email link → new password → sign in', async ({ page, request }, info) => {
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('response', r => { if (r.status() >= 400 && !r.url().includes('/api/auth/login')) errors.push(r.status() + ' ' + r.url()); });
  const email = `e2e+r${Date.now()}-${info.project.name}@example.com`;
  const signIn = async pw => { await page.goto('/app/#/signin'); await page.fill('input[name=email]', email); await page.fill('input[name=password]', pw); await page.click('#auth-go'); };
  const mail = async () => (await (await request.get('/api/test/outbox?to=' + encodeURIComponent(email), { headers: { 'x-test-key': process.env.TEST_KEY } })).json()).mail;

  await page.goto('/app/#/signup');
  await page.fill('input[name=email]', email);
  await page.fill('input[name=password]', 'oldpass123');
  await page.click('#auth-go');
  await page.click('#ob-skip');
  await expect(page.locator('#main')).toBeVisible();
  await page.locator('a[data-nav="settings"]:visible').first().click();
  await page.click('#signout');
  await expect(page.locator('#auth-go')).toBeVisible();

  await page.goto('/app/#/forgot');
  await page.fill('input[name=email]', email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();
  let m = null;
  await expect.poll(async () => { m = await mail(); return m && m.subject; }, { timeout: 20000 }).toContain('Reset');
  const link = new URL(m.body.match(/https?:\/\/\S+#\/reset\/[\w-]+/)[0]);

  await page.goto(link.pathname + link.hash);
  await page.fill('input[name=password]', 'newpass456');
  await page.getByRole('button', { name: 'Save and sign in' }).click();
  await expect(page.locator('#toast')).toContainText('Password saved');
  await expect(page.locator('#shell')).toBeVisible();

  await page.locator('a[data-nav="settings"]:visible').first().click();
  await page.click('#signout');
  await expect(page.locator('#auth-go')).toBeVisible();
  expect(errors, errors.join(' | ')).toEqual([]);
  await signIn('oldpass123');
  await expect(page.locator('#ferr')).toContainText(/wrong|incorrect|match/i);
  errors.length = 0; // that 401 for the wrong password is on purpose
  await signIn('newpass456');
  await expect(page.locator('#shell')).toBeVisible();
  expect(errors, errors.join('\n')).toEqual([]);
});

test('YouTube song plays in the official YouTube player', async ({ page }, info) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/app/#/signup');
  await page.fill('input[name=email]', `e2e+y${Date.now()}-${info.project.name}@example.com`);
  await page.fill('input[name=password]', 'testpass123');
  await page.click('#auth-go');
  await page.click('#ob-skip');
  await expect(page.locator('#main')).toBeVisible();
  const vid = 'jfKfPfyJRdk';
  const id = await page.evaluate(async v => (await (await fetch('/api/share', { method: 'POST', headers: { 'x-niche': '1', 'content-type': 'application/json' }, body: JSON.stringify({ name: 'YT', tracks: [{ id: 'yt' + v, yt: v, t: 'lofi radio', a: 'Lofi Girl', aid: '', art: '', d: 0, g: '', tags: [] }] }) })).json()).id, vid);
  await page.goto('/app/#/p/' + id);
  await page.locator('.tr').first().click();
  await expect(page.locator('#yt-box')).toBeVisible();
  await expect(page.locator('#yt-box iframe')).toHaveAttribute('src', new RegExp('youtube[.]com/embed/' + vid));
  expect(errors, errors.join('\n')).toEqual([]);
});

test('find it when asked: a missing song is looked up, shown and plays', async ({ page }, info) => {
  test.setTimeout(120000);
  // hide the saved song from the normal search, so the real finder has to answer
  await page.route('**/api/m/search?*', async r => { const w = await r.fetch(), j = await w.json(); await r.fulfill({ json: { tracks: j.tracks.filter(t => !/^yt/.test(t.id)) } }); });
  await page.goto('/app/#/signup');
  await page.fill('input[name=email]', `e2e+q${Date.now()}-${info.project.name}@example.com`);
  await page.fill('input[name=password]', 'testpass123');
  await page.click('#auth-go');
  await page.click('#ob-skip');
  await expect(page.locator('#main h1')).toBeVisible(); // Home opens first, else it covers Search
  await page.goto('/app/#/search');
  await page.fill('#q', 'misery pupsies');
  const more = page.locator('#ask-go'), found = page.locator('#ask .tr').first();
  await expect(more.or(found).first()).toBeVisible({ timeout: 20000 });
  if (await more.isVisible()) await more.click(); // a cover on Audius can hold the same words
  await expect(page.locator('#ask h2')).toHaveText('Found for you', { timeout: 20000 });
  await expect(found).toContainText('misery'); await expect(found).toContainText('pupsies');
  await expect(page.locator('#sr .tr').filter({ hasText: /misery[.]\s*pupsies/ })).toHaveCount(1); // never twice
  await page.waitForTimeout(1200); await page.screenshot({ path: info.outputPath('ask-found.png') });
  await found.click();
  await expect(page.locator('#mini-t')).toContainText('misery');
  await expect(page.locator('#yt-box iframe')).toHaveAttribute('src', /youtube[.]com\/embed\//);
  // words that are no song
  await page.goto('/app/#/search'); await page.fill('#q', 'zzqxv blorptang');
  await expect(page.locator('#ask .empty')).toHaveText('No songs found for "zzqxv blorptang".', { timeout: 20000 });
});

test('Jamendo song plays from its artist page', async ({ page }, info) => {
  test.skip(!process.env.BASE_URL, 'the Jamendo key exists only on the live preview');
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/app/#/signup');
  await page.fill('input[name=email]', `e2e+j${Date.now()}-${info.project.name}@example.com`);
  await page.fill('input[name=password]', 'testpass123');
  await page.click('#auth-go');
  await page.click('#ob-skip');
  await expect(page.locator('#main')).toBeVisible();
  const aid = await page.evaluate(async () => (await (await fetch('/api/m/jamendo?genre=Lo-Fi')).json()).tracks[0].aid);
  expect(aid).toMatch(/^jm\d+$/);
  await page.goto('/app/#/artist/' + aid);
  await page.locator('.tr').first().click();
  await expect.poll(() => page.evaluate(() => document.querySelector('#audio').src)).toContain('jamendo.com');
  await expect.poll(() => page.evaluate(() => document.querySelector('#audio').currentTime), { timeout: 15000 }).toBeGreaterThan(0.5);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('Get the app: home banner, install page, hide banner', async ({ page }, info) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/app/#/signup');
  await page.fill('input[name=email]', `e2e+g${Date.now()}-${info.project.name}@example.com`);
  await page.fill('input[name=password]', 'testpass123');
  await page.click('#auth-go');
  await page.click('#ob-skip');
  await page.locator('.get-bar a').click();
  await expect(page.locator('#main h1')).toHaveText('Get the Niche app');
  await expect(page.locator('#get-go, .get-steps').first()).toBeVisible();
  await page.screenshot({ path: info.outputPath('get.png') });
  await page.goto('/app/#/home');
  await page.click('#get-x');
  await expect(page.locator('.get-bar')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#main h1')).toBeVisible();
  await expect(page.locator('.get-bar')).toHaveCount(0);
  // search genre tiles show real covers
  await page.goto('/app/#/search');
  await expect.poll(() => page.locator('.gtile.has-art').count()).toBeGreaterThanOrEqual(17); // a few may miss on an Audius blip (colored tile fallback)
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(600); // cover fade-in
  await page.screenshot({ path: info.outputPath('search.png') });
  // Dig or Toss never restarts on a song already swiped
  await page.goto('/app/#/toss');
  const first = await page.locator('#toss-card').getAttribute('data-id');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#toss-n')).toHaveText('0 dug · 1 tossed');
  await page.reload();
  await expect(page.locator('#toss-card')).toBeVisible();
  expect(await page.locator('#toss-card').getAttribute('data-id')).not.toBe(first);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('extras: song info, follow artist, sleep timer, share song, recent searches, retry on error', async ({ page }, info) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => { navigator.share = async d => { window.__shared = d; }; });
  await page.goto('/app/#/signup');
  await page.fill('input[name=email]', `e2e+x${Date.now()}-${info.project.name}@example.com`);
  await page.fill('input[name=password]', 'testpass123');
  await page.click('#auth-go');
  await page.click('#ob-skip');
  // play: the play button shows a loading ring until sound starts (skipped onboarding: no Made for you, so any audio row)
  await page.locator('#h-gems [data-ctx] .card').first().click();
  await expect(page.locator('#mini')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.getElementById('audio').currentTime), { timeout: 30000 }).toBeGreaterThan(0.5);
  await expect(page.locator('#mini-play')).not.toHaveClass(/buf/);
  // song info tab (no fake lyrics)
  await page.click('#mini-open');
  await page.click('#np-tab-l');
  await expect(page.locator('#np-info')).toContainText('Source');
  await page.screenshot({ path: info.outputPath('song-info.png') });
  // sleep timer
  await page.click('#np-sleep');
  await page.locator('[data-sl="15"]').click();
  await expect(page.locator('#np-sleep-t')).toHaveText('Sleep: 15 min');
  await page.click('#np-sleep');
  await page.locator('[data-sl="0"]').click();
  await expect(page.locator('#np-sleep-t')).toHaveText('Sleep timer');
  // share song
  await page.click('#np-share');
  await expect.poll(() => page.evaluate(() => window.__shared && window.__shared.url)).toContain('/app/#/radio/');
  // follow the artist from song info, see them in the library, still there after reload
  await page.locator('#np-info a').click();
  await expect(page.locator('#ar-follow')).toHaveText('Follow');
  const artist = (await page.locator('#main h1').textContent()).trim();
  await page.click('#ar-follow');
  await expect(page.locator('#ar-follow')).toHaveText('Following');
  await page.waitForTimeout(1500); // save to server
  await page.goto('/app/#/library');
  await expect(page.locator('#lib-artists')).toContainText(artist);
  await page.reload();
  await expect(page.locator('#lib-artists')).toContainText(artist);
  await page.screenshot({ path: info.outputPath('library-artists.png') });
  // recent searches
  await page.goto('/app/#/search');
  await page.fill('#q', 'chill');
  await expect(page.locator('#sr .tr').first()).toBeVisible();
  await page.waitForTimeout(1800);
  await page.fill('#q', '');
  await expect(page.locator('#rq')).toContainText('chill');
  await page.locator('[data-rq="chill"]').click();
  await expect(page.locator('#sr .tr').first()).toBeVisible();
  // a failed load (offline; the service worker fetch fails too) shows a retry that works
  const rid = await page.locator('#sr .tr').nth(1).evaluate(e => e._t.id);
  await page.context().setOffline(true);
  await page.evaluate(id => { location.hash = '#/radio/' + encodeURIComponent(id); }, rid);
  await expect(page.locator('#oops #retry')).toBeVisible();
  await page.screenshot({ path: info.outputPath('error-retry.png') });
  await page.context().setOffline(false);
  await page.click('#retry');
  await expect(page.locator('#lt .tr').first()).toBeVisible();
  expect(errors).toEqual([]);
});

const join = async (page, info, k) => {
  await page.goto('/app/#/signup');
  await page.fill('input[name=email]', `e2e+${k}${Date.now()}-${info.project.name}@example.com`);
  await page.fill('input[name=password]', 'testpass123');
  await page.click('#auth-go');
  await expect(page.locator('#ob-artists')).toBeVisible();
};

test('new listener: pick artists → a mix that opens with known hits → plays', async ({ page }, info) => {
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await join(page, info, 'a');
  await page.click('#ob-artists');
  await expect(page.locator('.faces .pick').first()).toBeVisible();
  expect(await page.locator('.faces .pick').count()).toBeGreaterThan(30);
  await page.fill('#ar-q', 'drake');
  await page.locator('.faces .pick', { hasText: 'Drake' }).first().click();
  await expect(page.locator('#ar-q')).toHaveValue(''); // similar artists slide in next to the pick
  const names = await page.locator('.faces .pick b').allTextContents();
  await page.locator('.faces .pick[aria-pressed=false]').nth(1).click();
  await page.locator('.faces .pick[aria-pressed=false]').nth(4).click();
  await expect(page.locator('#ar-next')).toHaveText('Start my mix (3)');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `test-results/${info.project.name}-artists.png` });
  expect(names.length).toBeGreaterThan(30);
  await page.click('#ar-next');
  const cards = page.locator('#h-made [data-ctx] .card');
  await expect(cards.first()).toBeVisible();
  await expect(page.locator('#h-hits [data-ctx] .card').first()).toBeVisible();
  await expect(page.locator('#h-more h2').first()).toContainText('More like');
  await expect(page.locator('#h-made')).toContainText('Drake');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `test-results/${info.project.name}-home-hits.png` });
  await page.click('#mix-play');
  await expect(page.locator('#yt-box')).toBeVisible();
  await expect(page.locator('#yt-box iframe')).toHaveAttribute('src', /youtube[.]com\/embed\//);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('Use my YouTube: likes and channels become the mix, the pass is not kept', async ({ page }, info) => {
  const errors = [], sent = []; page.on('pageerror', e => errors.push(String(e)));
  page.on('request', r => { if (r.url().includes('/api/')) sent.push(r.url() + (r.postData() || '')); });
  let ask; // Google's side is faked: the real screen needs a person
  await page.route('https://accounts.google.com/o/oauth2/**', r => { ask = new URL(r.request().url()); return r.fulfill({ status: 302, headers: { location: ask.searchParams.get('redirect_uri') + '#access_token=SECRETPASS&token_type=Bearer&state=' + ask.searchParams.get('state') } }); });
  await page.route('https://www.googleapis.com/youtube/**', r => {
    const u = new URL(r.request().url()), k = u.pathname.split('/').pop(), headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
    if (u.searchParams.get('playlistId') === 'LM') return r.fulfill({ status: 404, headers, json: {} });
    const items = { videos: [{ id: 'xpVfcZ0ZcFM', snippet: { title: "Drake - God's Plan", channelTitle: 'DrakeVEVO', categoryId: '10' }, status: { embeddable: true } }, { id: 'aaaaaaaaaaa', snippet: { title: 'Funny cat', channelTitle: 'Cats', categoryId: '23' } }],
      subscriptions: [{ snippet: { title: 'SZA' } }, { snippet: { title: 'MrBeast' } }], playlists: [] }[k] || [];
    return r.fulfill({ headers, json: { items } });
  });
  await join(page, info, 't');
  await page.screenshot({ path: `test-results/${info.project.name}-welcome.png` });
  await page.click('#ob-yt');
  await expect(page.locator('#yt-sum')).toHaveText(/2 artists and 1 song you like/);
  expect(ask.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/youtube.readonly');
  expect(page.url()).not.toContain('SECRETPASS');
  await page.screenshot({ path: `test-results/${info.project.name}-yt-taste.png` });
  await page.click('#yt-go');
  await expect(page.locator('#h-made [data-ctx] .card').first()).toBeVisible();
  await expect(page.locator('#h-pl')).toContainText('From your YouTube');
  await expect(page.locator('#h-more h2').first()).toContainText(/More like (Drake|SZA)/);
  expect(sent.join(' ')).not.toContain('SECRETPASS');
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain('SECRETPASS');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('move playlists: import a list, a file and an Apple Music link, then export', async ({ page }, info) => {
  test.setTimeout(240000);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  const shot = n => page.screenshot({ path: `test-results/${info.project.name}-${n}.png` });
  await join(page, info, 'm');
  await page.click('#ob-import');
  await page.fill('textarea[name=text]', "Drake - God's Plan\nSZA - Kill Bill\nNobody Zzqx - Not A Real Song 99");
  await page.click('#imp-go');
  await expect(page.locator('#imp-res h2').first()).toHaveText('Found 2 of 3 songs');
  await expect(page.locator('#imp-res .miss li')).toHaveCount(1);
  await page.fill('#imp-name', 'My list'); await shot('import');
  await page.click('#imp-save');
  await expect(page.locator('#h-made [data-ctx] .card').first()).toBeVisible();
  // artists with under 1M followers get their own row
  await expect(page.locator('#h-mid h2')).toHaveText('Rising artists');
  await page.locator('#h-mid').scrollIntoViewIfNeeded(); await page.waitForTimeout(1200); await shot('rising');
  // new on TikTok and Shorts, and viral songs by artists under 1M followers
  for (const [id, h] of [['vs', 'Viral songs, small artists'], ['vn', 'Viral right now']]) { await expect(page.locator(`#h-${id} h2`)).toHaveText(h); expect(await page.locator(`#h-${id} .card`).count()).toBeGreaterThan(9); await page.locator('#h-' + id).scrollIntoViewIfNeeded(); await page.waitForTimeout(1200); await shot('viral-' + id); }
  // songs people know from TikTok (the song book)
  await expect(page.locator('#h-tt h2')).toHaveText('Big on TikTok'); expect(await page.locator('#h-tt .card').count()).toBeGreaterThan(9);
  await page.locator('#h-tt').scrollIntoViewIfNeeded(); await page.waitForTimeout(1200); await shot('tiktok');
  // the saved playlist: the lost song stays listed, and can be looked up again
  await page.goto('/app/#/library'); await page.locator('.lib-item', { hasText: 'My list' }).click();
  await expect(page.locator('#pl-miss')).toContainText('Not A Real Song 99');
  await page.click('#miss-again'); await expect(page.locator('#toast')).toContainText('No new songs found');
  // out: a file, a copied list, YouTube
  await page.click('#pl-export');
  await expect(page.locator('[data-yt]')).toHaveAttribute('href', /youtube[.]com\/watch_videos[?]video_ids=/); await shot('export');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#ex-csv')]);
  expect(dl.suggestedFilename()).toBe('My list.csv'); const csv = require('fs').readFileSync(await dl.path());
  expect(csv.toString()).toContain('Kill Bill'); await page.click('[data-close]');
  // our own file comes back in
  await page.goto('/app/#/library'); await page.click('#lib-import');
  await page.setInputFiles('#imp-file', { name: 'My_list.csv', mimeType: 'text/csv', buffer: csv });
  await expect(page.locator('#imp-res h2').first()).toHaveText(/Found 2 of [23] songs/);
  // a real public playlist link
  await page.fill('textarea[name=text]', 'https://music.apple.com/us/playlist/todays-hits/pl.f4d106fed2bd41149aaacabb233eb5eb');
  await page.click('#imp-go');
  await expect(page.locator('#imp-name')).toHaveValue(/Today.s Hits/, { timeout: 90000 });
  await expect(page.locator('#imp-res h2').first()).toHaveText(/Found [0-9]+ of 50 songs/);
  console.log(await page.locator('#imp-res h2').first().textContent());
  await shot('import-apple');
  await page.fill('textarea[name=text]', 'https://example.com/playlist/1'); await page.click('#imp-go');
  await expect(page.locator('#imp #ferr')).toContainText("We can't read that link");
  expect(errors, errors.join('\n')).toEqual([]);
});

test('move playlists: Audius and ListenBrainz links, Spotify data file, credits', async ({ page }, info) => {
  test.setTimeout(240000);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await join(page, info, 'c'); await page.click('#ob-skip'); await page.waitForURL(/#\/home/); await page.goto('/app/#/import');
  const h = page.locator('#imp-res h2').first(), shot = n => page.screenshot({ path: `test-results/${info.project.name}-${n}.png` });
  const pl = (await (await page.request.get('https://api.audius.co/v1/playlists/trending?limit=1')).json()).data[0];
  await page.fill('textarea[name=text]', 'https://audius.co' + pl.permalink); await page.click('#imp-go');
  await expect(h).toHaveText(/Found [1-9][0-9]* of [0-9]+ songs/); console.log('Audius', await h.textContent());
  expect(await page.locator('#imp-name').inputValue()).toBe(pl.playlist_name.trim().slice(0, 80)); await shot('import-audius');
  const t0 = page.locator('#imp-res .tr').first(); await t0.click();
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('audio')].some(a => a.currentTime > 0.5)), { timeout: 30000 }).toBe(true);
  await shot('import-playing'); await page.click('#imp-save'); await expect(page).toHaveURL(/#\/playlist\//);
  await page.goto('/app/#/import');
  await page.fill('textarea[name=text]', 'https://listenbrainz.org/playlist/8357d30f-beac-4639-bdf3-b969d3a5c424'); await page.click('#imp-go');
  await expect(h).toHaveText(/Found [1-9][0-9]* of [0-9]+ songs/, { timeout: 120000 }); console.log('ListenBrainz', await h.textContent());
  const mine = { playlists: [{ name: 'Gym', items: [{ track: { trackName: 'Kill Bill', artistName: 'SZA' } }] }, { name: 'Car', items: [{ track: { trackName: "God's Plan", artistName: 'Drake' } }] }] };
  await page.setInputFiles('#imp-file', { name: 'Playlist1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(mine)) });
  await expect(page.locator('#imp-lists .chip')).toHaveCount(2); await shot('import-pick');
  await page.click('#imp-lists [data-l="1"]'); await expect(h).toHaveText('Found 1 of 1 songs'); await expect(page.locator('#imp-name')).toHaveValue('Car');
  await page.goto('/app/#/settings'); await page.click('#set-credits');
  await expect(page.locator('#main')).toContainText('MIT License'); await shot('credits');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('move playlists: a day later the app looks again for a missing song and adds it', async ({ page }, info) => {
  await join(page, info, 'd'); await page.click('#ob-skip'); await page.waitForURL(/#\/home/); await page.goto('/app/#/library'); await page.waitForTimeout(2500);
  const st = await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json(), data = me.data || {}; data.playlists = [{ id: 'pold1', name: 'Old list', created: Date.now() - 2 * 864e5, tracks: [], miss: [{ t: 'Giozum', a: 'Timudej', d: 204 }, { t: 'No Such Song Zq', a: 'Nobody Zq' }] }]; data.t = Date.now();
    const r = await fetch('/api/me/data', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-niche': '1' }, body: JSON.stringify({ data, base: me.v }) });
    Object.keys(localStorage).filter(k => k.startsWith('niche:data:')).forEach(k => localStorage.removeItem(k)); return r.status;
  });
  expect(st).toBe(200); await page.goto('/app/#/playlist/pold1'); await page.reload();
  await expect(page.locator('body')).toContainText('Found 1 song for "Old list"', { timeout: 60000 });
  await expect(page.locator('#main .tr')).toHaveCount(1); await expect(page.locator('#main')).toContainText('Giozum'); await page.screenshot({ path: `test-results/${info.project.name}-look-again.png` });
});

test('Dig or Toss: opens from Home, silent swipes, animation stays with reduced motion', async ({ page }, info) => {
  const sfx = []; page.on('request', r => { if (/\/sfx\//.test(r.url())) sfx.push(r.url()); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await join(page, info, 'd');
  await page.click('#ob-skip');
  await page.locator('#main .toss-cta').click();
  await expect(page.locator('#toss-card')).toBeVisible();
  await expect(page.locator('#toss-snd')).toHaveCount(0);
  for (const [btn, anim] of [['#toss-dig', 'dug'], ['#toss-toss', 'tossed']]) {
    const got = await page.evaluate(b => { document.querySelector(b).click(); const s = q => { const e = document.querySelector(q); return e ? getComputedStyle(e).animationName + ' ' + getComputedStyle(e).animationDuration : ''; }; return [s('.toss-card.gone:last-of-type') || s('.toss-card.gone'), s('.dirt')]; }, btn);
    expect(got[0]).toMatch(new RegExp('^' + anim + ' 0[.]')); if (anim === 'dug') expect(got[1]).toMatch(/^dirt 0[.]75s/);
    await page.waitForTimeout(200); await page.screenshot({ path: `test-results/${info.project.name}-toss-${anim}.png` });
    await page.waitForTimeout(700);
  }
  await expect(page.locator('#toss-n')).toHaveText('1 dug · 1 tossed');
  expect(sfx).toEqual([]);
});
