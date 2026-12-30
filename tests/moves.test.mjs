import test from 'node:test';
import assert from 'node:assert/strict';
import { songKey, sameSong, linkKind, isLink, parseSongs, fileText, toText, toCsv, ytLinks } from '../app/moves.js';
import { readSpotify, readEmbed, readTidal, readApple } from '../moves.js';

test('songKey ignores video words, features and remasters', () => {
  for (const t of ['Numb', 'Numb (Official Video)', 'Numb [feat. X]', 'Numb - Remastered 2011', 'Numb feat. Jay-Z', 'Numb (Lyrics) | tired of being what you want']) assert.equal(songKey(t), 'numb', t);
});
test('sameSong: right artist and right version only', () => {
  const w = { t: 'Kiss Me More (feat. SZA)', a: 'Doja Cat, SZA' };
  assert.ok(sameSong(w, { t: 'Kiss Me More', a: 'Doja Cat' }));
  assert.ok(!sameSong(w, { t: 'Kiss Me More', a: 'Some Cover Band' }));
  assert.ok(!sameSong(w, { t: 'Kiss Me More (Remix)', a: 'Doja Cat' }));
  assert.ok(!sameSong(w, { t: 'Kiss Me More (Live)', a: 'Doja Cat' }));
  assert.ok(!sameSong(w, { t: 'Kiss Me More - Slowed', a: 'Doja Cat' }));
  assert.ok(!sameSong({ t: 'The Child (radio edit)', a: 'X' }, { t: 'The Child (Romanthony Mix)', a: 'X' })); assert.ok(sameSong({ t: 'The Child', a: 'X' }, { t: 'The Child (Original Mix)', a: 'X' })); assert.ok(!sameSong({ t: 'Go', a: 'X' }, { t: 'Go (Behind the Scenes)', a: 'X' }));
  assert.ok(!sameSong({ t: 'Stay', a: 'Rihanna' }, { t: 'Stay High', a: 'Rihanna' }));
  assert.ok(sameSong({ t: 'Alvvays Archie Marry Me', a: '' }, { t: 'Archie, Marry Me', a: 'Alvvays' }));
  assert.ok(!sameSong({ t: 'love', a: '' }, { t: 'Love Story for two people', a: 'Taylor' }));
});
test('linkKind: known playlist links only', () => {
  assert.deepEqual(linkKind('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=1'), { kind: 'spotify', id: '37i9dQZF1DXcBWIGoYBM5M' });
  assert.equal(linkKind('open.spotify.com/intl-de/playlist/37i9dQZF1DXcBWIGoYBM5M').id, '37i9dQZF1DXcBWIGoYBM5M');
  assert.equal(linkKind('https://music.apple.com/us/playlist/todays-hits/pl.f4d106fed2bd41149aaacabb233eb5eb').kind, 'apple');
  assert.deepEqual(linkKind('https://music.youtube.com/playlist?list=PLabc_123-x&si=2'), { kind: 'youtube', id: 'PLabc_123-x' });
  assert.equal(linkKind('https://spotify.link/abc').kind, 'short');
  assert.deepEqual(linkKind('https://www.deezer.com/en/playlist/3155776842'), { kind: 'deezer', id: '3155776842' });
  for (const bad of ['https://evil.com/playlist/37i9dQZF1DXcBWIGoYBM5M', 'https://open.spotify.com.evil.com/playlist/37i9dQZF1DXcBWIGoYBM5M', 'http://127.0.0.1/?list=PLabc']) assert.equal(linkKind(bad).kind, '', bad);
  assert.ok(isLink('open.spotify.com/playlist/x') && !isLink('Artist - Song'));
});
test('parseSongs: lines, Exportify, Soundiiz, Apple Music text', () => {
  assert.deepEqual(parseSongs('1. Daft Punk - One More Time\nJust a title\n\n  Bon Iver – Holocene '), [{ t: 'One More Time', a: 'Daft Punk' }, { t: 'Just a title', a: '' }, { t: 'Holocene', a: 'Bon Iver' }]);
  assert.deepEqual(parseSongs('"Track URI","Track Name","Album Name","Artist Name(s)","Track Duration (ms)"\r\n"x","Hey, ""You""","B","A,C","201000"\r\n'), [{ t: 'Hey, "You"', a: 'A,C', d: 201 }]);
  assert.deepEqual(parseSongs('title;artist;album\nA;B;C'), [{ t: 'A', a: 'B' }]);
  assert.deepEqual(parseSongs('Name\tArtist\tAlbum\tTime\rSong\tBand\tX\t215\r'), [{ t: 'Song', a: 'Band', d: 215 }]);
  assert.equal(parseSongs('a\n'.repeat(900)).length, 500);
  assert.equal(fileText(new Uint8Array([0xff, 0xfe, 65, 0, 66, 0]).buffer).replace(/^\W/, ''), 'AB');
});
test('export: text, csv (round trip, no formulas), YouTube links of 50', () => {
  const p = { name: 'My, mix', tracks: [{ id: 'yt' + 'a'.repeat(11), yt: 'a'.repeat(11), t: 'Song "One"', a: 'Band', aid: 'yc1' }, { id: '5', t: '=cmd()', a: 'Two' }], miss: [{ t: 'Gone', a: 'Three' }] };
  assert.equal(toText(p).split('\n').length, 3); assert.ok(toText(p).endsWith('Three - Gone'));
  const back = parseSongs(toCsv(p)); assert.equal(back.length, 3); assert.equal(back[0].vid, 'a'.repeat(11)); assert.equal(back[1].t, "'=cmd()"); assert.equal(back[2].a, 'Three');
  const y = ytLinks({ tracks: Array.from({ length: 120 }, (_, i) => ({ yt: String(i).padStart(11, 'x') })) }); assert.equal(y.links.length, 3); assert.equal(y.n, 120);
});
test('reads the song list inside Spotify and Apple Music pages', () => {
  const sp = { entities: { items: { 'spotify:playlist:x': { name: 'Mix', content: { totalCount: 50, items: [{ itemV3: { data: { identityTrait: { name: 'Déjà', contributors: { items: [{ name: 'A' }, { name: 'B' }] } }, consumptionExperienceTrait: { duration: { seconds: 200 } } } } }] } } } } };
  const html = '<script id="initialState" type="text/plain">' + Buffer.from(JSON.stringify(sp)).toString('base64') + '</script>';
  assert.deepEqual(readSpotify(html), { name: 'Mix', total: 50, items: [{ t: 'Déjà', a: 'A, B', d: 200 }] });
  const am = { data: [{ data: { sections: [{ itemKind: 'containerDetailHeaderLockup', items: [{ title: 'Hits' }] }, { itemKind: 'trackLockup', items: [{ title: 'S', subtitleLinks: [{ title: 'Z' }], duration: 180000 }] }] } }] };
  assert.deepEqual(readApple('<script type="application/json" id="serialized-server-data">' + JSON.stringify(am) + '</script>'), { name: 'Hits', total: 1, items: [{ t: 'S', a: 'Z', d: 180 }] });
  const em = '<script id="__NEXT_DATA__" type="application/json">' + JSON.stringify({ props: { pageProps: { state: { data: { entity: { name: 'Mix', trackList: [{ title: 'One', subtitle: 'A, B', duration: 198840 }] } } } } } }) + '</script>';
  assert.deepEqual(readEmbed(em), { name: 'Mix', total: 1, items: [{ t: 'One', a: 'A, B', d: 199 }] }); assert.equal(readEmbed('<html></html>'), null);
  const ti = '<h1 class="media-album" title="x"><a href="#">Pop &amp; More</a></h1><list-item role="listitem"><span slot="title">Don&#39;t</span><span slot="artist"><a href="#">A</a>, <a href="#">B</a></span><time slot="duration">3:29</time></list-item>';
  assert.deepEqual(readTidal(ti), { name: 'Pop & More', total: 1, items: [{ t: "Don't", a: 'A, B', d: 209 }] }); assert.equal(readTidal('<html></html>'), null);
  assert.equal(readTidal(ti.replace('</a>, <a', '</a><a')).items[0].a, 'A, B'); // Tidal often leaves the comma out
  assert.equal(linkKind('https://tidal.com/browse/playlist/36ea71a8-445e-41a4-82ab-6628c581535d').kind, 'tidal');
  assert.equal(readSpotify('<html></html>'), null); assert.equal(readApple('<html></html>'), null);
});
