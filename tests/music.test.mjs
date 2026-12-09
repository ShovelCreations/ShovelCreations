import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../music.js';

const raw = (id, o = {}) => ({ id, title: 'Song ' + id, duration: 200, genre: 'House', mood: 'Cool', tags: 'a,b', is_streamable: true, user: { id: 'u1', name: 'Art' }, artwork: { '480x480': 'https://n1.example/content/baeaaaiqsebdgogydbrdwsbkj6w2k2y77o/480x480.jpg', mirrors: ['https://n2.example', 'javascript:x'] }, ...o });
test('normTrack keeps needed fields, drops gated/unstreamable', () => {
  assert.deepEqual(M.normTrack(raw('A1')), { id: 'A1', t: 'Song A1', a: 'Art', aid: 'u1', art: '/api/m/art/baeaaaiqsebdgogydbrdwsbkj6w2k2y77o/480x480?h=n1.example,n2.example', d: 200, g: 'House', m: 'Cool', tags: ['a', 'b'], p: 0, f: 0 });
  assert.equal(M.normTrack(raw('A2', { is_streamable: false })), null);
  assert.equal(M.normTrack(raw('A3', { is_stream_gated: true })), null);
  assert.equal(M.normTrack(null), null);
});
test('normList dedupes', () => { assert.equal(M.normList([raw('A'), raw('A'), raw('B')]).length, 2); });
test('nicheList drops stars: >100k followers or >1M plays', () => {
  const big = { id: 'u9', name: 'Star', follower_count: 100001 };
  const out = M.nicheList([raw('ok', { play_count: 1000000, user: { id: 'u1', name: 'Art', follower_count: 100000 } }), raw('fol', { user: big }), raw('pl', { play_count: 1000001 })]);
  assert.deepEqual(out.map(t => t.id), ['ok']);
  assert.equal(out[0].p, 1000000); assert.equal(out[0].f, 100000);
});
test('streamUrl uses Audius with app name', () => { assert.equal(M.streamUrl('Ab1'), 'https://api.audius.co/v1/tracks/Ab1/stream?app_name=niche'); });
test('mixRadio: seed first, no repeats, max 3 per artist, best matches first', () => {
  const seed = M.normTrack(raw('S'));
  const pool = [...Array(8)].map((_, i) => M.normTrack(raw('x' + i, { user: { id: 'same', name: 'Same' } })));
  const other = M.normTrack(raw('o', { genre: 'Rock', mood: '', tags: '' , user: { id: 'z', name: 'Z' } }));
  const good = M.normTrack(raw('g', { user: { id: 'u1', name: 'Art' } }));
  const out = M.mixRadio(seed, [pool, [other, good, seed]]);
  assert.equal(out[0].id, 'S');
  assert.equal(new Set(out.map(t => t.id)).size, out.length);
  assert.ok(out.filter(t => t.aid === 'same').length <= 3);
  assert.equal(out[1].id, 'g');
  assert.equal(out[out.length - 1].id, 'o');
});
test('parseLines', () => {
  assert.deepEqual(M.parseLines('1. Daft Punk - One More Time\nJust a title\n\n  Bon Iver – Holocene '), [{ a: 'Daft Punk', t: 'One More Time' }, { a: '', t: 'Just a title' }, { a: 'Bon Iver', t: 'Holocene' }]);
  assert.equal(M.parseLines('a\n'.repeat(300), 40).length, 40);
});
test('artUrl rejects odd URLs', () => {
  assert.equal(M.artUrl({ '480x480': 'http://n1/content/abc/480x480.jpg' }), '');
  assert.equal(M.artUrl({ '480x480': 'https://evil.com/x.jpg' }), '');
  assert.equal(M.artUrl(null), '');
});
