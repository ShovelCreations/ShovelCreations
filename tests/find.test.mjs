import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { artistsOf, parseLists } from '../app/moves.js';
import { credited, find, jobShare, official, share, spend } from '../moves.js';
import { loadSongs, missList } from '../songs.js';

const TOPIC = 'UC' + 'T'.repeat(22), vid = n => String(n).padEnd(11, 'v');
function fakeEnv() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE hits(id TEXT PRIMARY KEY, an TEXT, j TEXT); CREATE TABLE hitch(an TEXT PRIMARY KEY, ch TEXT); CREATE TABLE songs(an TEXT, k TEXT, id TEXT, ch TEXT, tag TEXT, n INTEGER, f INTEGER, j TEXT, t INTEGER, PRIMARY KEY(an, k)); CREATE TABLE imp(k TEXT PRIMARY KEY, j TEXT, t INTEGER)');
  const st = (sql, args = []) => ({ bind: (...a) => st(sql, a), first: async () => db.prepare(sql).get(...args) || null, all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => db.prepare(sql).run(...args) });
  return { db, YOUTUBE_API_KEY: 'k', DB: { prepare: sql => st(sql), batch: l => Promise.all(l.map(x => x.all())) }, row: k => { const r = db.prepare('SELECT j FROM imp WHERE k = ?').get(k); return r && JSON.parse(r.j); }, count: p => +((db.prepare('SELECT j FROM imp WHERE k LIKE ?').get(p + '%') || {}).j || 0) };
}
// YouTube with only a search: no channel by handle, every video plays
async function withYoutube(items, fn) {
  const real = globalThis.fetch, seen = [];
  globalThis.fetch = async u => { const x = new URL(String(u)); if (x.pathname.endsWith('/search') && x.host.includes('googleapis')) seen.push(x.searchParams); return new Response(JSON.stringify(!x.host.includes('googleapis') ? { data: [] } : x.pathname.endsWith('/search') ? { items } : x.pathname.endsWith('/videos') ? { items: x.searchParams.get('id').split(',').map(id => ({ id, status: { embeddable: true, privacyStatus: 'public' }, contentDetails: { duration: 'PT3M20S' } })) } : { items: [] })); };
  try { await fn(seen); } finally { globalThis.fetch = real; }
}
const hit = (n, title, by, about = '') => ({ id: { videoId: vid(n) }, snippet: { title, channelTitle: by, channelId: TOPIC, description: about } });

test('artistsOf: main artist first, guests apart, names with a comma whole', () => {
  for (const [a, w] of [['A, B', ['A', 'B']], ['A;B', ['A', 'B']], ['Queen feat. X', ['Queen', 'X']], ['Tyler, The Creator, SZA', ['Tyler, The Creator', 'SZA']], ['Earth, Wind & Fire', ['Earth, Wind & Fire']], ['', []]]) assert.deepEqual(artistsOf(a), w, a);
});
test('a Topic video counts when its text names the artist', () => {
  const about = 'Provided to YouTube by Tzadik Hebron · Spike Orchestra · John Zorn Cerberus';
  assert.ok(credited(['spikeorchestra'], about)); assert.ok(!credited(['spike'], 'Hebron · Spike Orchestra')); assert.ok(!credited(['hebron'], about));
  assert.ok(official(['spikeorchestra'], { by: 'John Zorn - Topic', title: 'Hebron', about })); assert.ok(!official(['spikeorchestra'], { by: 'Some fan', title: 'Hebron', about }));
});
test('daily searches: only real use counts, and the job leaves some', async () => {
  const env = fakeEnv(); assert.ok(await spend(env, 6, 'x|', 10)); assert.ok(!await spend(env, 6, 'x|', 10)); assert.ok(await spend(env, 4, 'x|', 10)); assert.equal(env.count('x|'), 10); assert.ok(!await spend(env, 11, 'y|', 10));
  assert.equal(share(0, 24), 35); assert.equal(share(0, 0), 72); assert.equal(share(70, 12), 0);
  assert.equal((await jobShare(env, false)).ran, false); const a = await jobShare(env, true); assert.ok(a.searches >= 35 && a.searches <= 72); assert.equal((await jobShare(env, false)).ran, true); assert.equal((await jobShare(env, true)).searches <= 1, true);
});
test('find: a search finds the song, and its other songs are free the next time', async () => {
  const env = fakeEnv();
  await withYoutube([hit(1, 'Lost Song', 'Rare Band - Topic'), hit(2, 'Second Song', 'Rare Band - Topic'), hit(3, 'Lost Song', 'Random Fan')], async seen => {
    env.db.prepare('INSERT INTO imp VALUES(?,?,?)').run('m|rareband|lostsong', '{"t":"Lost Song","a":"Rare Band"}', Date.now());
    const [t] = await find(env, [{ t: 'Lost Song', a: 'Rare Band feat. Guest', d: 200 }]); assert.equal(t.yt, vid(1)); assert.equal(seen.length, 1);
    assert.equal(env.row('m|rareband|lostsong'), undefined); // found: no longer on the list of missing songs
    assert.equal(env.row('av|rareband').tp, TOPIC);
    const [u] = await find(env, [{ t: 'Second Song', a: 'Rare Band' }]); assert.equal(u.yt, vid(2)); assert.equal(seen.length, 1);
    await find(env, [{ t: 'Third Song', a: 'Rare Band' }]); assert.equal(seen[1].get('channelId'), TOPIC); // looks inside the Topic channel
  });
});
test('find: a song that is not there is searched once a week, not each time', async () => {
  const env = fakeEnv();
  await withYoutube([], async seen => {
    const want = [{ t: 'No Such Song', a: 'Nobody Here' }]; assert.deepEqual(await find(env, want), [null]); assert.deepEqual(await find(env, want), [null]); assert.equal(seen.length, 1);
    assert.ok(env.row('m|nobodyhere|nosuchsong').s > 0); assert.deepEqual(await missList(env), []);
    env.db.exec("UPDATE imp SET j = json_set(j, '$.s', 5) WHERE k LIKE 'm|%'"); assert.equal((await missList(env)).length, 1);
    await loadSongs(env, { looked: [{ an: 'nobodyhere', k: 'nosuchsong' }] }, 864e5); assert.deepEqual(await missList(env), []);
  });
});
test('find: imports leave searches for Ask', async () => {
  const env = fakeEnv();
  await withYoutube([], async seen => {
    for (let i = 0; i < 80; i++) await spend(env, 1, 'srch|', 62);
    await find(env, [{ t: 'One Song', a: 'Band One' }]); assert.equal(seen.length, 0); await find(env, [{ t: 'One Song', a: 'Band One' }], 0); assert.equal(seen.length, 1);
  });
});
test('long lists: Exportify and Spotify data over 100 and over 500 songs', () => {
  const csv = (n, sep, len) => 'Track URI,Track Name,Album Name,Artist Name(s),Release Date,' + len + ',Popularity\r\n' + Array.from({ length: n }, (_, i) => `spotify:track:${i},"Song ${i}, part",Album,"A${i}${sep}B",2020-01-01,201000,5`).join('\r\n');
  for (const [sep, len] of [[',', 'Track Duration (ms)'], [';', 'Duration (ms)']]) {
    const [l] = parseLists(csv(240, sep, len)); assert.equal(l.items.length, 240); assert.equal(l.total, 240); assert.deepEqual(l.items[239], { t: 'Song 239, part', a: 'A239' + sep + 'B', d: 201 }); assert.equal(artistsOf(l.items[239].a)[0], 'A239');
    const [b] = parseLists(csv(730, sep, len)); assert.equal(b.items.length, 500); assert.equal(b.total, 730);
  }
  const [s] = parseLists(JSON.stringify({ playlists: [{ name: 'Big', lastModifiedDate: '2026-01-01', items: Array.from({ length: 320 }, (_, i) => ({ track: { trackName: 'S' + i, artistName: 'A', albumName: 'B', trackUri: 'spotify:track:' + i }, episode: null, localTrack: null, addedDate: '2026-01-01' })) }] }));
  assert.deepEqual([s.name, s.items.length, s.total], ['Big', 320, 320]);
});
