const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../niche-core.js');
const fs = require('node:fs');
const path = require('node:path');

const NOW = Date.UTC(2026, 11, 5);
const H = 3600e3, D = 24 * H;
const mk = (id, sub, by, reposts, velocity, hrsAgo, extra = {}) => ({ id, sub, by, title: 'T' + id, reposts, velocity, postedAt: NOW - hrsAgo * H, ...extra });
const ITEMS = [
  mk('a', 'Jazz', 'Nubya Garcia', 23, 0.6, 4), mk('b', 'Jazz', 'Makaya McCraven', 41, 0.7, 5),
  mk('c', 'Punk', 'Mannequin Pussy', 8, 0.5, 1), mk('d', 'Pop', 'Magdalena Bay', 981, 3.2, 46),
  mk('e', 'Rock', 'Geese', 71, 0.9, 7), mk('f', 'Folk', 'Big Thief', 266, 1.5, 18),
  mk('g', 'Country', 'Old Timer', 120, 0.4, 40 * 24), mk('h', 'Electronic', 'Four Tet', 1000, 0, 90, { maxedAt: NOW - 20 * H }),
  mk('i', 'Indie', 'Snail Mail', 1000, 0, 80, { maxedAt: NOW - 3 * H }), mk('j', 'R&B', 'Liv.e', 4, 0.4, 1.5)
];

test('iTunes Search URL is free, keyless and JSONP-ready', () => {
  const u = new URL(C.itunesSearchUrl('Big Thief Vampire Empire', 10, 'cb1'));
  assert.equal(u.host, 'itunes.apple.com');
  assert.equal(u.searchParams.get('term'), 'Big Thief Vampire Empire');
  assert.equal(u.searchParams.get('entity'), 'song');
  assert.equal(u.searchParams.get('callback'), 'cb1');
  assert.ok(![...u.searchParams.keys()].some(k => /key|token/i.test(k)));
});

test('pickPreview matches artist and title, needs a previewUrl', () => {
  const rs = [{ artistName: 'Big Thief', trackName: 'Not', previewUrl: '' },
    { artistName: 'Someone', trackName: 'Vampire Empire', previewUrl: 'x' },
    { artistName: 'Big Thief', trackName: 'Vampire Empire', previewUrl: 'https://p/1.m4a' }];
  assert.equal(C.pickPreview(rs, 'Vampire Empire', 'Big Thief').previewUrl, 'https://p/1.m4a');
  assert.equal(C.pickPreview([], 'x', 'y'), null);
});

test('cover art: pickTrack needs the artist, coverUrl upsizes iTunes art', () => {
  const rs = [{ artistName: 'Other', trackName: 'Not', artworkUrl100: 'x' },
    { artistName: 'Big Thief', trackName: 'Not', artworkUrl100: 'https://is1.mzstatic.com/a/b/100x100bb.jpg' }];
  assert.equal(C.pickTrack(rs, 'Not', 'Big Thief').artistName, 'Big Thief');
  assert.equal(C.pickTrack(rs, 'Song', 'Nobody'), null);
  assert.equal(C.coverUrl(rs[1], 300), 'https://is1.mzstatic.com/a/b/300x300bb.jpg');
  assert.equal(C.coverUrl({}), '');
});

test('all 7 sign-in services exist; unconfigured ones fall back to YouTube', () => {
  assert.deepEqual(Object.keys(C.PROVIDERS).sort(), ['amazon', 'apple', 'deezer', 'soundcloud', 'spotify', 'tidal', 'ytmusic']);
  for (const k of Object.keys(C.PROVIDERS)) {
    const p = C.resolveProvider(k, { clientIds: {} });
    assert.equal(p.key, 'youtube'); assert.equal(p.wanted, k);
    assert.equal(C.buildAuthUrl(k, { clientIds: {} }), null);
  }
  assert.match(C.FALLBACK.search('a b'), /youtube\.com\/results\?search_query=a%20b/);
});

test('configured services build correct OAuth URLs', () => {
  const cfg = { redirectUri: 'https://niche.test/', clientIds: { spotify: 'sp1', google: 'g1', soundcloud: 'sc1', amazon: 'am1', deezer: 'dz1', tidal: 'td1' }, appleDeveloperToken: 'jwt' };
  const sp = new URL(C.buildAuthUrl('spotify', cfg, { state: 's', codeChallenge: 'cc' }));
  assert.equal(sp.host, 'accounts.spotify.com');
  assert.equal(sp.searchParams.get('client_id'), 'sp1');
  assert.equal(sp.searchParams.get('response_type'), 'code');
  assert.equal(sp.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(sp.searchParams.get('redirect_uri'), 'https://niche.test/');
  const yt = new URL(C.buildAuthUrl('ytmusic', cfg, { state: 's' }));
  assert.equal(yt.searchParams.get('client_id'), 'g1'); assert.equal(yt.searchParams.get('response_type'), 'token');
  assert.match(yt.searchParams.get('scope'), /youtube\.readonly/);
  // Niche login asks only for name, email and photo, so Google needs no app review.
  const gl = new URL(C.buildAuthUrl('google', cfg, { state: 's', nonce: 'n1' }));
  assert.equal(gl.searchParams.get('client_id'), 'g1'); assert.equal(gl.searchParams.get('response_type'), 'id_token');
  assert.equal(gl.searchParams.get('scope'), 'openid email profile'); assert.equal(gl.searchParams.get('nonce'), 'n1');
  assert.equal(C.resolveProvider('google', cfg).flow, 'id');
  assert.deepEqual(C.parseCallback('https://x/#id_token=i.j.k&state=s'), { idToken: 'i.j.k', state: 's' });
  const dz = new URL(C.buildAuthUrl('deezer', cfg, {}));
  assert.equal(dz.searchParams.get('app_id'), 'dz1'); assert.ok(dz.searchParams.get('perms'));
  for (const k of ['soundcloud', 'tidal']) assert.equal(new URL(C.buildAuthUrl(k, cfg, {})).searchParams.get('response_type'), 'code');
  assert.equal(new URL(C.buildAuthUrl('amazon', cfg, {})).host, 'www.amazon.com');
  assert.equal(C.buildAuthUrl('apple', cfg), null); // Apple uses MusicKit, not a redirect
  assert.equal(C.resolveProvider('apple', cfg).key, 'apple');
});

test('parseCallback reads code, token and errors', () => {
  assert.deepEqual(C.parseCallback('https://x/?code=abc&state=s1'), { code: 'abc', state: 's1' });
  assert.equal(C.parseCallback('https://x/#access_token=t&state=s&expires_in=60').token, 't');
  assert.equal(C.parseCallback('https://x/?error=access_denied').error, 'access_denied');
  assert.equal(C.parseCallback('https://x/'), null);
});

test('PKCE challenge is S256 base64url (RFC 7636 example)', async () => {
  assert.equal(await C.pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  const v = C.randomVerifier(); assert.equal(v.length, 64); assert.match(v, /^[A-Za-z0-9\-._~]+$/);
});

test('listen time matters: full listens beat short ones; early skips hurt most', () => {
  assert.ok(C.eventWeight({ type: 'listen', seconds: 30, duration: 30 }) > C.eventWeight({ type: 'listen', seconds: 5, duration: 30 }));
  assert.ok(C.eventWeight({ type: 'skip', seconds: 2 }) < C.eventWeight({ type: 'skip', seconds: 20 }));
  assert.ok(C.eventWeight({ type: 'repost' }) > C.eventWeight({ type: 'save' }));
});

test('genre affinity steers recommendations; skips push songs down', () => {
  const p = C.newProfile();
  C.recordEvent(p, ITEMS[0], { type: 'listen', seconds: 30, duration: 30 }, NOW);
  C.recordEvent(p, ITEMS[1], { type: 'save' }, NOW);
  C.recordEvent(p, ITEMS[2], { type: 'skip', seconds: 2 }, NOW);
  assert.ok(p.genres.Jazz > 0 && p.genres.Punk < 0);
  const recs = C.recommend(p, ITEMS, { n: 5, explore: 0, now: NOW });
  assert.equal(recs[0].item.sub, 'Jazz');
  assert.ok(!recs.some(r => r.item.id === 'c'), 'early-skipped punk song should not be a top match');
  assert.ok(!recs.some(r => r.item.reposts >= 1000), 'maxed songs are never recommended');
});

test('explore mix adds songs from genres you have not shown taste for', () => {
  const p = C.newProfile();
  for (let k = 0; k < 4; k++) C.recordEvent(p, ITEMS[0], { type: 'repost' }, NOW);
  const recs = C.recommend(p, ITEMS, { n: 5, explore: 0.4, now: NOW, seed: 7 });
  const ex = recs.filter(r => r.why === 'explore');
  assert.equal(ex.length, 2);
  assert.ok(ex.every(r => r.item.sub !== 'Jazz'));
  assert.equal(new Set(recs.map(r => r.item.id)).size, recs.length, 'no duplicates');
});

test('old taste decays over time', () => {
  const p = C.newProfile();
  C.recordEvent(p, ITEMS[0], { type: 'repost' }, NOW);
  const before = p.genres.Jazz;
  C.recordEvent(p, ITEMS[4], { type: 'listen', seconds: 1, duration: 30 }, NOW + 14 * D);
  assert.ok(Math.abs(p.genres.Jazz - before / 2) < 1e-9);
});

test('Rising, New Artists and Gold Nuggets rows', () => {
  const r = C.rising(ITEMS, 3);
  assert.equal(r[0].id, 'd'); assert.ok(r.every(i => i.reposts < 1000));
  const na = C.newArtists(ITEMS, NOW);
  assert.ok(na.length > 0);
  assert.ok(na.every(a => a.reposts < 300));
  assert.ok(!na.some(a => a.name === 'Old Timer'), 'old artist is not new');
  assert.equal(na[0].name, 'Liv.e');
  assert.deepEqual(C.goldNuggets(ITEMS).map(i => i.id), ['i', 'h']);
});

test('song radio keeps the genre, skips the seed and maxed songs', () => {
  const r = C.radio(C.newProfile(), ITEMS, ITEMS[0], 4, NOW);
  assert.equal(r[0].sub, 'Jazz');
  assert.ok(!r.some(i => i.id === 'a' || i.reposts >= 1000));
  assert.equal(r.length, 4);
});

test('artist page lists their songs; share links round-trip', () => {
  assert.deepEqual(C.byArtist(ITEMS, 'Geese').map(i => i.id), ['e']);
  const u = C.shareUrl('https://niche.test/#app', 'x 1');
  assert.equal(u, 'https://niche.test/#song=x%201');
  assert.equal(C.parseShare(new URL(u).hash), 'x 1');
  assert.equal(C.parseShare('#app'), null);
});

test('co-listen: fans of songs you like lift what they also play', () => {
  const p = C.newProfile();
  const kA = C.songKey(ITEMS[0]), kE = C.songKey(ITEMS[4]), kF = C.songKey(ITEMS[5]), kC = C.songKey(ITEMS[2]);
  assert.equal(C.noteLike(p, ITEMS[0], 2), 2);
  assert.deepEqual(C.likedKeys(p, ITEMS), [kA]);
  const co = C.coScores([[kA, kE, 6], [kA, kF, 1], [kC, kF, 9]], { [kA]: 8, [kE]: 7, [kF]: 20, [kC]: 9 }, [kA]);
  assert.equal(co[kE].score, 1); assert.equal(co[kE].from, kA);
  assert.ok(co[kF].score < 0.2, 'pairs from songs you do not like are ignored');
  const byId = { e: co[kE], f: co[kF] };
  const recs = C.recommend(p, ITEMS, { n: 3, explore: 0, now: NOW, co: byId });
  assert.equal(recs[0].item.id, 'e'); assert.equal(recs[0].why, 'co'); assert.equal(recs[0].from, kA);
  assert.equal(C.noteLike(p, ITEMS[0], -5), 0); assert.deepEqual(C.likedKeys(p, ITEMS), []);
});

test('not for me hides songs and artists; insights sum up your sound', () => {
  const p = C.newProfile();
  C.block(p, 'songs', 'a'); C.block(p, 'artists', 'Geese');
  const ids = C.recommend(p, ITEMS, { n: 10, explore: 0, now: NOW }).map(r => r.item.id);
  assert.ok(!ids.includes('a') && !ids.includes('e'));
  assert.ok(!C.radio(p, ITEMS, ITEMS[1], 10, NOW).some(i => i.id === 'a' || i.id === 'e'));
  C.recordEvent(p, ITEMS[1], { type: 'listen', seconds: 30, duration: 30 }, NOW);
  C.recordEvent(p, ITEMS[5], { type: 'listen', seconds: 90, duration: 30 }, NOW);
  const s = C.insights(p, ITEMS);
  assert.equal(s.genres[0].name, 'Jazz'); assert.equal(s.songs, 2); assert.equal(s.minutes, 2);
  assert.ok(s.niche > 70 && s.niche <= 100);
});

test('app page loads core + config and shows the three rows and sign-ins', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /<script src="config\.js"><\/script>/);
  assert.match(html, /<script src="niche-core\.js"><\/script>/);
  for (const s of ['For you', 'Rising', 'New Artists', 'Gold Nuggets', 'Sign in', 'Continue without signing in', 'Play Flow', 'Song radio', 'manifest.webmanifest']) assert.ok(html.includes(s), s);
  const cfg = fs.readFileSync(path.join(__dirname, '..', 'config.js'), 'utf8');
  assert.ok(!/secret\w*\s*:/i.test(cfg), 'no client secrets in config');
  const vals = [...cfg.matchAll(/:\s*'([^']{8,})'/g)].map(m => m[1]);
  assert.ok(vals.every(v => /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(v)), 'only public Google client IDs are filled in');
});
