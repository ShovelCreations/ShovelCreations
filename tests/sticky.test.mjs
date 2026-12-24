import test from 'node:test';
import assert from 'node:assert/strict';
import { meta, app, blend, notSong, talkChannels } from '../sticky.js';

test('notSong: quizzes, lessons and music news out, real songs stay', () => {
  for (const t of ['Guess The Queen Song in 0.5 Seconds #queen', 'Making a song from scratch in Ableton #edm', 'How to make HOUSE using your voice', '10 Rock Songs That Helped Bring Heavy Metal to the Mainstream', 'Top 7 male metalcore singers, at the end of 2026', 'The Story Behind the Song “Zombie”']) assert.ok(notSong(t, 'X'), t);
  assert.ok(notSong('Ave Maria', 'Virgin Mary Prayer Songs'));
  for (const t of ['Like a Prayer', 'Guess I’m in Love', 'My Love Story', 'Secrets', '21 Guns', 'Top of the World', 'How to Save a Life', 'Best Song Ever', '99 Problems']) assert.ok(!notSong(t, 'X'), t);
  assert.deepEqual([...talkChannels([{ ch: 'a', t: 'Guess the song' }, { ch: 'a', t: 'Music quiz 2' }, { ch: 'b', t: 'Guess the song' }, { ch: 'b', t: 'Rain' }])], ['a']);
});

test('meta: loved, shared song beats an ignored one', () => {
  const hit = meta({ views: 20000, likes: 1600, comments: 200, subs: 800, days: 10 });
  const flop = meta({ views: 20000, likes: 40, comments: 2, subs: 50000, days: 300 });
  assert.ok(hit > 70 && flop < 30, `${hit} ${flop}`);
});
test('meta: 3 views with 3 likes is not a top score', () => {
  assert.ok(meta({ views: 3, likes: 3, subs: 10, days: 1 }) < 50);
});
test('meta: stays 0-100 and survives junk', () => {
  for (const v of [{}, { views: -5, likes: 'x' }, { views: 1e12, likes: 1e12, comments: 1e12, days: 0 }]) { const s = meta(v); assert.ok(s >= 0 && s <= 100, String(s)); }
});
test('app: replays and saves raise it, skips lower it', () => {
  assert.equal(app({}), null);
  const good = app({ starts: 50, full: 45, reps: 15, saves: 10, skips: 2 }), bad = app({ starts: 50, full: 5, skips: 40 });
  assert.ok(good > 75 && bad < 30, `${good} ${bad}`);
});
test('blend: app plays take over as they grow', () => {
  assert.equal(blend(60, null), 60);
  const few = blend(60, { starts: 2, full: 0, skips: 2 }), many = blend(60, { starts: 200, full: 10, skips: 180 });
  assert.ok(few > 50 && many < 30, `${few} ${many}`);
});
