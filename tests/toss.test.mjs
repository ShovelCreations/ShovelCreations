import test from 'node:test';
import assert from 'node:assert/strict';
import { nextToss, tossTaste, emptyData, toggleLike } from '../app/core.js';

const T = (id, aid, m, g = 'Pop', yt) => ({ id, t: 'S' + id, a: 'A' + aid, aid, m, g, ...(yt ? { yt } : {}) });
const pool = [T('1', 'a', 'Chill'), T('2', 'b', 'Energetic'), T('3', 'c', 'Chill'), T('4', 'd', 'Dark'), T('5', 'e', 'Energetic'), T('6', 'f', 'Chill', 'Pop', 'x9'), T('7', 'a', 'Chill')];

test('nextToss skips seen, liked, YouTube and recent artists', () => {
  const d = emptyData(); toggleLike(d, pool[1]);
  const answers = [{ t: pool[0], love: true }];
  const seen = new Set();
  for (let t; (t = nextToss(pool, d, answers));) { assert.ok(!t.yt && t.id !== '2' && !seen.has(t.id)); seen.add(t.id); answers.push({ t, love: false }); }
  assert.ok(!seen.has('7'), 'artist a was in the last 6 cards');
});

test('nextToss leans toward loved moods, away from passed', () => {
  const d = emptyData();
  const t = nextToss(pool, d, [{ t: T('9', 'z', 'Chill'), love: true }, { t: T('8', 'y', 'Energetic'), love: false }]);
  assert.equal(t.m, 'Chill');
});

test('tossTaste lists top loved moods', () => {
  assert.deepEqual(tossTaste([{ t: pool[0], love: true }, { t: pool[2], love: true }, { t: pool[1], love: true }, { t: pool[3], love: false }]), ['Chill', 'Energetic']);
});
