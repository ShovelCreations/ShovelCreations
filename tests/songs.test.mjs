import test from 'node:test';
import assert from 'node:assert/strict';
import { mixBook, weave2, missKey } from '../songs.js';
import { pick } from '../moves.js';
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
