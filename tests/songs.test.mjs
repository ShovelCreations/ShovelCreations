import test from 'node:test';
import assert from 'node:assert/strict';
import { mixBook, weave2, missKey } from '../songs.js';
import { pick } from '../moves.js';
import { NOW, TIKTOK, isNow } from '../scripts/yt/lists.mjs';
test('right now = new song, or many more lists of today than all-time ones', () => {
  assert.equal(isNow(28, 34, 2025, 2026), true); assert.equal(isNow(35, 16, 2015, 2026), true); // NO BATIDAO, Lush Life
  assert.equal(isNow(7, 9, 2011, 2026), false); assert.equal(isNow(2, 0, 2026, 2026), false); assert.equal(isNow(5, 6, 2094, 2026), false);
});
test('viral lists cover this year, Shorts and Reels', () => {
  const y = String(new Date().getUTCFullYear()); assert.ok(NOW.includes('tiktok viral ' + y)); assert.ok(NOW.some(q => /shorts/.test(q))); assert.ok(NOW.some(q => /reels/.test(q)));
  for (const l of [NOW, TIKTOK]) assert.equal(new Set(l).size, l.length);
});
test('pick finds the right video of an artist, not covers, live cuts or shorts', () => {
  const l = [['v1', 'Øneheart - snowfall (Official Audio)', 'c'], ['v2', 'snowfall #shorts', 'c'], ['v3', 'snowfall (Live)', 'c'], ['v4', 'apathy', 'c'], ['v5', 'Snowfall (Slowed)', 'c']];
  assert.deepEqual(pick('Snowfall', 'Øneheart', l).map(x => x.vid), ['v1']);
  assert.deepEqual(pick('Déjà Vu', 'X', [['v9', 'X - Deja Vu (Official Video)', 'c']]).map(x => x.vid), ['v9']);
  assert.deepEqual(pick('apathy', 'X', []), []);
});
test('mixBook keeps one song per artist and favours the most saved', () => {
  const l = Array.from({ length: 200 }, (_, i) => ({ id: 's' + i, aid: 'a' + (i >> 1) })), m = mixBook(l, 40);
  assert.equal(m.length, 40); assert.equal(new Set(m.map(x => x.aid)).size, 40);
  assert.deepEqual(mixBook(l, 2, 1, () => 0).map(x => x.id), ['s0', 's2']);
});
test('weave2 takes turns without repeats', () => assert.deepEqual(weave2([{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 3 }, { id: 4 }]).map(x => x.id), [1, 2, 3, 4]));
test('missKey is one row per song', () => assert.equal(missKey('drake', 'godsplan'), 'm|drake|godsplan'));
