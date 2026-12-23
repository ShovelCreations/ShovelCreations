import test from 'node:test';
import assert from 'node:assert/strict';
import { nameKey, cleanSong, topicGenre, ytTaste, seedOf, addSeeds, hitsUrl, hitShare, blendMix, hitsFirst, cleanFinds, emptyData, taste, recsQuery, rankRecs } from '../app/core.js';
import { hitRadio, loadHits, midList, plain } from '../hits.js';
import { ARTISTS, MID } from '../scripts/yt/artists.mjs';

const CH = 'UC' + 'a'.repeat(22), drake = { an: 'drake', name: 'Drake', g: 'Hip-Hop/Rap', sc: 'rap', ch: CH }, sza = { an: 'sza', name: 'SZA', g: 'R&B/Soul', sc: 'rnb', ch: 'UC' + 'b'.repeat(22) };
const tr = (id, o = {}) => ({ id, t: id, a: 'A' + id, aid: 'a' + id, g: 'Pop', m: '', tags: [], ...o });

test('artist names match across spellings', () => {
  assert.equal(nameKey('Beyoncé'), nameKey('BeyonceVEVO')); assert.equal(nameKey('A$AP Rocky'), nameKey('ASAP Rocky - Topic'));
  const all = [...ARTISTS, ...MID].map(a => nameKey(a.name)); assert.deepEqual(all.filter((n, i) => all.indexOf(n) !== i), [], 'an artist is listed twice');
  const scenes = new Set(ARTISTS.map(a => a.g + '|' + a.sc)); assert.deepEqual([...new Set(MID.map(a => a.g + '|' + a.sc))].filter(s => !scenes.has(s)), [], 'a scene has no big artists');
});
test('mid-size artists are kept apart from the famous ones', async () => {
  const saved = [], sql = [], env = { DB: { prepare: q => { sql.push(q); return { bind: (...a) => ({ q, a, all: async () => ({ results: [] }), run: async () => ({}), first: async () => ({ n: 3 }) }), all: async () => ({ results: [] }), run: async () => ({}), first: async () => ({ n: 3 }) }; }, batch: async o => { saved.push(...o); return []; } } };
  const row = (vid, f) => ({ vid, ch: CH, an: 'x', t: 'Song', a: 'X', d: 200, views: 5e6, g: 'Pop', sc: 'pop', f, score: 80 });
  await loadHits(env, { rows: [row('a'.repeat(11), 4e5), row('b'.repeat(11), 5e6), row('c'.repeat(11), 0)], artists: [] }, 864e5);
  const js = saved.filter(o => /INTO hits\(/.test(o.q)).map(o => JSON.parse(o.a[5])); assert.deepEqual(js.map(j => [j.f, j.hit]), [[4e5, undefined], [5e6, 1], [0, 1]]);
  sql.length = 0; await midList(env, new URL('http://x/?g=Pop,Rock')); assert.match(sql[0], /IS NULL AND genre IN \(\?,\?\)/);
});
test('song titles lose the video noise', () => {
  assert.deepEqual(cleanSong("Drake - God's Plan (Official Music Video)", 'DrakeVEVO'), { t: "God's Plan", a: 'Drake' });
  assert.deepEqual(cleanSong('Kill Bill', 'SZA - Topic'), { t: 'Kill Bill', a: 'SZA' });
  assert.deepEqual(cleanSong('Numb (Official Music Video) [4K UPGRADE] – Linkin Park', 'Linkin Park'), { t: 'Numb', a: 'Linkin Park' });
  assert.deepEqual(cleanSong('Metallica: One (Official Music Video)', 'Metallica'), { t: 'One', a: 'Metallica' });
  assert.equal(topicGenre(['https://en.wikipedia.org/wiki/Hip_hop_music']), 'Hip-Hop/Rap');
});
test('YouTube taste: only music counts, known artists win, junk is skipped', () => {
  const like = (id, title, channelTitle, categoryId = '10', embeddable = true) => ({ id, snippet: { title, channelTitle, categoryId }, status: { embeddable } });
  const r = ytTaste({ likes: [like('v1', "Drake - God's Plan (Official Video)", 'DrakeVEVO'), like('v2', 'Minecraft part 9', 'Gamer', '20'), like('v3', 'x', 'SZA - Topic', '10', false), like('v1', 'again', 'DrakeVEVO')],
    songs: [{ vid: 'v4', title: 'Kill Bill', ch: 'SZA - Topic' }, { vid: 'v5', title: 'My vlog', ch: 'Some Guy' }], subs: ['Drake', 'MrBeast', undefined] }, [drake, sza]);
  assert.deepEqual(r.tracks.map(t => t.yt), ['v1', 'v4']); assert.deepEqual(r.seeds.map(s => s.an), ['drake', 'sza']);
  assert.equal(r.seeds[0].x, 2.5); assert.deepEqual(r.genres, ['Hip-Hop/Rap', 'R&B/Soul']); assert.equal(r.tracks[0].aid, 'yc' + CH);
  assert.deepEqual(ytTaste({}, []), { seeds: [], tracks: [], genres: [] });
});
test('picked artists steer taste and the request for hits', () => {
  const d = emptyData(); addSeeds(d, [seedOf(drake, 3)]); addSeeds(d, [seedOf(drake, 3), seedOf(sza, 1)]);
  assert.equal(d.seeds.length, 2); assert.equal(taste(d).a['yc' + CH], 3); assert.deepEqual(recsQuery(d).a, []); // YouTube ids never go to the Audius picks
  const u = new URL('http://x' + hitsUrl(d, 4)); assert.equal(u.searchParams.get('n'), 'drake,sza'); assert.equal(u.searchParams.get('sc'), 'rap,rnb'); assert.ok(u.searchParams.get('c').startsWith(CH)); assert.equal(u.searchParams.get('r'), '4');
  d.likes = [tr('au1', { tags: ['lofi'] })]; assert.ok(!hitsUrl(d, 1).includes('lofi')); // Audius tags are not our scenes
});
test('the mix opens with known songs, then follows the listener', () => {
  const hits = Array.from({ length: 40 }, (_, i) => tr('yt' + i, { yt: 'v' + i })), finds = Array.from({ length: 40 }, (_, i) => tr('f' + i)), d = emptyData();
  assert.equal(hitShare(d), .75); const m = blendMix(hits, finds, hitShare(d), 40);
  assert.equal(m.length, 40); assert.ok(m[0].yt); assert.equal(m.filter(t => t.yt).length, 30); assert.ok(m.slice(0, 8).some(t => !t.yt));
  const digger = { ...d, likes: finds.slice(0, 20) }, fan = { ...d, likes: hits.slice(0, 20) };
  assert.ok(hitShare(digger) < .3); assert.ok(hitShare(fan) > .84);
  assert.equal(blendMix([], finds, .75, 10).length, 10); assert.equal(blendMix(hits, [], .2, 10).length, 10); assert.deepEqual(blendMix([], [], .5), []);
  assert.deepEqual(rankRecs(hits.slice(0, 5), d, 5, { drop: .03 }).map(t => t.id), ['yt0', 'yt1', 'yt2', 'yt3', 'yt4']);
});
test('newcomers hear 8 hits before any find, and no spam finds', () => {
  const hits = Array.from({ length: 40 }, (_, i) => tr('yt' + i, { yt: 'v' + i })), finds = Array.from({ length: 40 }, (_, i) => tr('f' + i)), d = emptyData();
  const m = blendMix(hits, finds, hitShare(d), 40, hitsFirst(d)); assert.ok(m.slice(0, 8).every(t => t.yt)); assert.ok(m.slice(8, 14).some(t => !t.yt)); assert.equal(m.length, 40);
  assert.equal(hitsFirst({ ...d, plays: Object.fromEntries(hits.slice(0, 9).map(t => [t.id, { n: 1 }])) }), 0); assert.equal(hitsFirst({ ...d, likes: finds.slice(0, 20) }), 0);
  const odd = [tr('a', { t: 'New haryanvi song' }), tr('b', { t: '五星通缉' }), tr('c', { t: 'Tú y Yo' }), tr('d', { t: 'A | B | C' })];
  assert.deepEqual(cleanFinds(odd, d).map(t => t.id), ['c']); assert.deepEqual(cleanFinds(odd, { ...d, likes: [tr('z', { t: '夜に駆ける' })] }).map(t => t.id), ['b', 'c']);
  assert.ok(hitShare({ ...d, likes: hits.slice(0, 20).map(t => ({ ...t, f: 900 })) }) < .3);
});
test('every picked artist shows up at the top of the mix', () => {
  const by = a => [1, 2, 3].map(i => tr(a + i, { aid: a, yt: a + i })), m = blendMix([...by('x'), ...by('y'), ...by('z')], [], .75, 9);
  assert.equal(new Set(m.slice(0, 4).map(t => t.aid)).size, 3); assert.equal(m.length, 9);
});
test('radio of a famous song keeps the seed first and mixes in small artists', async () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ j: JSON.stringify(tr('yt' + i)) }));
  const env = { DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: rows }) }) }) } };
  const r = await hitRadio(env, tr('ytseed', { aid: 'yc' + CH, tags: ['rap'] }), [tr('small')]);
  assert.equal(r.tracks[0].id, 'ytseed'); assert.equal(r.tracks[5].id, 'small'); assert.equal(plain('  Beyoncé—Halo! '), 'beyonce halo');
});
