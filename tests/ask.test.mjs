import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSong } from '../app/core.js';
import { fits } from '../app/moves.js';
import { official } from '../moves.js';
import { choose } from '../ask.js';
import { cuts } from '../songs.js';

const S = (t, a) => ({ t, a });
test('fits: every word is in the song or artist', () => {
  assert.ok(fits('misery pupsies', S('misery.', 'pupsies'))); assert.ok(fits('dont stop', S("Don't Stop", 'X'))); assert.ok(fits('beyonce halo', S('Halo', 'Beyoncé'))); assert.ok(fits('misery pups', S('misery.', 'pupsies')));
  assert.ok(!fits('misery pupsies', S('Misery', 'Maroon 5'))); assert.ok(!fits('hal', S('Halo', 'X'))); assert.ok(!fits('  ', S('a', 'b')));
});
test('choose: the real song, not a copy; an artist name gives their songs', () => {
  assert.deepEqual(choose('misery pupsies', [S('Misery. (sped up)', 'pupsies'), S('misery.', 'pupsies'), S('Misery', 'Other')]).map(x => x.t), ['misery.']);
  assert.deepEqual(choose('pupsies', [S('misery.', 'pupsies'), S('Pupsies', 'Sia'), S('klutz', 'pupsies'), S('misery. (Live)', 'pupsies')]).map(x => x.t), ['misery.', 'klutz']);
  assert.deepEqual(choose('bang lil yappa', [S('Bang (lil yappa remix)', 'Lil Yappa')]).length, 1);
  assert.deepEqual(choose('yoga', [S('Yoga (Made Popular By X)', 'Karaoke')]), []); assert.deepEqual(choose('asdf qwer', [S('Yoga', 'X')]), []);
});
test('official channels only, and odd titles', () => {
  const v = (title, by) => ({ title, by });
  assert.equal(cleanSong('pupsies- misery. (Official Visualizer)', 'pupsies').t, 'misery.'); assert.equal(cleanSong('pupsies ‘misery.’ (Official Lyric Video)', 'pupsies').t, 'misery.'); assert.equal(cleanSong('Queensway', 'Queen').t, 'Queensway');
  assert.ok(official(['janellemonae'], v('Janelle Monáe, Jidenna - Yoga (Official Video)', 'WondalandVEVO'))); assert.ok(!official(['janellemonae'], v('Jidenna - Classic Man', 'WondalandVEVO')));
  assert.ok(official(['thechipmunks'], v('You Spin Me Round', 'Alvin And The Chipmunks - Topic'))); assert.ok(!official(['pupsies'], v('pupsies - misery. (Lyrics)', '7clouds'))); assert.ok(!official(['queen'], v('One', 'Queens - Topic')));
});
test('cuts: artist and song both ways round', () => { const c = cuts('misery pupsies').map(x => x.join('|')); assert.deepEqual(c, ['misery|pupsies', 'pupsies|misery']); assert.deepEqual(cuts('one'), []); });
