import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../app/core.js';

const tr = id => ({ id, t: 'T' + id, a: 'A', aid: 'u', art: '', d: 100, g: 'House', m: '', tags: [] });
test('fmt', () => { assert.equal(C.fmt(0), '0:00'); assert.equal(C.fmt(65), '1:05'); assert.equal(C.fmt(3725), '1:02:05'); assert.equal(C.fmt(NaN), '0:00'); });
test('likes toggle + limits', () => {
  const d = C.emptyData();
  assert.equal(C.toggleLike(d, tr('1')), true); assert.ok(C.isLiked(d, '1'));
  assert.equal(C.toggleLike(d, tr('1')), false); assert.ok(!C.isLiked(d, '1')); assert.ok(d.unliked['1']);
  for (let i = 0; i < 1100; i++) C.toggleLike(d, tr('x' + i));
  assert.equal(d.likes.length, C.LIMITS.likes);
});
test('recent: newest first, unique, capped', () => {
  const d = C.emptyData();
  for (let i = 0; i < 60; i++) C.pushRecent(d, tr(String(i % 55)));
  assert.equal(d.recent.length, C.LIMITS.recent); assert.equal(d.recent[0].id, '4');
  assert.equal(new Set(d.recent.map(t => t.id)).size, d.recent.length);
});
test('playlist add/move', () => {
  const p = { tracks: [] };
  assert.ok(C.addToPlaylist(p, tr('a'))); assert.ok(!C.addToPlaylist(p, tr('a'))); C.addToPlaylist(p, tr('b'));
  C.moveItem(p.tracks, 1, 0); assert.deepEqual(p.tracks.map(t => t.id), ['b', 'a']);
  C.moveItem(p.tracks, 0, -1); assert.deepEqual(p.tracks.map(t => t.id), ['b', 'a']);
});
test('mergeData keeps both sides, respects deletes/unlikes', () => {
  const a = C.emptyData(), b = C.emptyData();
  C.toggleLike(a, tr('1')); C.toggleLike(b, tr('2')); C.toggleLike(b, tr('3'));
  a.unliked = { 3: Date.now() + 10 };
  a.playlists = [{ id: 'p1', name: 'new', tracks: [], t: 20, created: 1 }];
  b.playlists = [{ id: 'p1', name: 'old', tracks: [], t: 10, created: 1 }, { id: 'p2', name: 'gone', tracks: [], t: 5, created: 2 }];
  a.deleted = { p2: 1 }; b.onboarded = true;
  const m = C.mergeData(a, b);
  assert.deepEqual(m.likes.map(t => t.id).sort(), ['1', '2']);
  assert.deepEqual(m.playlists.map(p => p.name), ['new']);
  assert.equal(m.onboarded, true);
});
test('topGenres', () => { assert.deepEqual(C.topGenres([{ g: 'A' }, { g: 'B' }, { g: 'B' }, { g: '' }], 1), ['B']); });
test('Queue: next/prev/repeat', () => {
  const q = new C.Queue(), l = ['a', 'b', 'c'].map(tr);
  assert.equal(q.set(l, 1).id, 'b');
  assert.equal(q.next().id, 'c'); assert.equal(q.next(), null);
  q.cycleRepeat(); assert.equal(q.repeat, 'all'); assert.equal(q.next().id, 'a');
  assert.equal(q.prev().id, 'c');
  q.cycleRepeat(); assert.equal(q.repeat, 'one'); assert.equal(q.next(true).id, 'c'); assert.equal(q.next().id, 'a');
  q.cycleRepeat(); assert.equal(q.repeat, 'off');
});
test('Queue: shuffle keeps current first, all items, unshuffle restores order', () => {
  const q = new C.Queue(), l = [...Array(20)].map((_, i) => tr(String(i)));
  q.set(l, 5); q.setShuffle(true);
  assert.equal(q.cur().id, '5'); assert.equal(q.items.length, 20); assert.equal(new Set(q.items).size, 20);
  q.next(); const c = q.cur(); q.setShuffle(false);
  assert.equal(q.cur(), c); assert.deepEqual(q.items.map(t => t.id), l.map(t => t.id));
});
test('Queue: playNext, enqueue, remove, jump', () => {
  const q = new C.Queue(); q.set(['a', 'b'].map(tr), 0);
  q.playNext(tr('n')); q.enqueue(tr('z'));
  assert.deepEqual(q.upcoming().map(t => t.id), ['n', 'b', 'z']);
  q.removeUpcoming(1); assert.deepEqual(q.upcoming().map(t => t.id), ['n', 'z']);
  assert.equal(q.jump(1).id, 'z');
  const e = new C.Queue(); e.enqueue(tr('only')); assert.equal(e.cur().id, 'only');
});

test('recs: history changes the ranking', () => {
  const tr = (id, g, aid) => ({ id, t: id, a: aid, aid, g, tags: [] });
  const cands = [tr('r1', 'Rock', 'ar'), tr('h1', 'House', 'ah'), tr('j1', 'Jazz', 'aj')];
  const d = C.emptyData();
  C.toggleLike(d, tr('x1', 'Jazz', 'aj2'));
  assert.equal(C.rankRecs(cands, d)[0].id, 'j1');
  C.pushRecent(d, tr('x2', 'House', 'ah')); C.pushRecent(d, tr('x3', 'House', 'ah'));
  assert.equal(C.rankRecs(cands, d)[0].id, 'h1');
  for (const id of ['s1', 's2']) assert.ok(C.noteSkip(d, tr(id, 'House', 'ah'), 0.1));
  assert.equal(C.rankRecs(cands, d)[0].id, 'j1');
  assert.equal(C.noteSkip(d, tr('s3', 'Rock', 'ar'), 0.8), false);
  C.noteSkip(d, cands[0], 0.1); C.noteSkip(d, cands[0], 0.1);
  assert.ok(!C.rankRecs(cands, d).some(t => t.id === 'r1'));
  assert.ok(!C.rankRecs([...cands, tr('x1', 'Jazz', 'aj2')], d).some(t => t.id === 'x1'));
});

test('recs follow taste: liked genres and artists rise, skipped ones drop', () => {
  const tr = (id, g, aid) => ({ id, t: id, a: aid, aid, g, tags: [] });
  const pool = [tr('p1', 'Pop', 'ap'), tr('r1', 'Rock', 'ar'), tr('j1', 'Jazz', 'aj'), tr('j2', 'Jazz', 'aj9'), tr('h1', 'House', 'ah')];
  const d = C.emptyData(), ids = () => C.rankRecs(pool, d).map(t => t.id);
  assert.equal(ids()[0], 'p1');
  C.toggleLike(d, tr('l1', 'Jazz', 'aj'));
  assert.deepEqual(ids().slice(0, 2), ['j1', 'j2']);
  C.toggleLike(d, tr('l2', 'Rock', 'aj9')); C.toggleLike(d, tr('l3', 'Rock', 'aj9'));
  assert.equal(ids()[0], 'j2');
  for (const id of ['s1', 's2', 's3']) C.noteSkip(d, tr(id, 'Jazz', 'aj9'), 0.05);
  assert.equal(ids()[0], 'r1');
  assert.equal(ids().at(-1), 'j2');
});

test('recs never put one artist twice in a row when another fits', () => {
  const tr = (id, aid) => ({ id, t: id, a: aid, aid, g: 'Jazz', tags: [] });
  const d = C.emptyData(); C.toggleLike(d, tr('l', 'A'));
  const ids = C.rankRecs([tr('a1', 'A'), tr('a2', 'A'), tr('a3', 'A'), tr('b1', 'B'), tr('c1', 'C')], d).map(t => t.id);
  assert.deepEqual(ids, ['a1', 'b1', 'a2', 'c1', 'a3']);
});

test('rankRecs opts: fresh pushes down heard songs, jitter changes order', () => {
  const ts = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => tr(id, 'Jazz', 'ar' + i));
  const d = { likes: [], skips: {}, recent: [{ id: 'a' }] };
  assert.equal(C.rankRecs(ts, d)[0].id, 'a');
  assert.notEqual(C.rankRecs(ts, d, 40, { fresh: true })[0].id, 'a');
  let k = 0; const seq = [0.9, 0.1, 0.5, 0.2, 0.8, 0.3];
  const order = C.rankRecs(ts, d, 40, { jitter: 5, rnd: () => seq[k++ % 6] }).map(t => t.id).join('');
  assert.notEqual(order, 'abcdef');
});
