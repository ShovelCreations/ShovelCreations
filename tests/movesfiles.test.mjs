import test from 'node:test';
import assert from 'node:assert/strict';
import { linkKind, parseLists } from '../app/moves.js';
import { names } from '../moves.js';

test('links: Audius and ListenBrainz', () => {
  assert.deepEqual(linkKind('https://audius.co/gnouniverse/playlist/gnos-rotation'), { kind: 'audius', path: 'gnouniverse/gnos-rotation' });
  assert.equal(linkKind('https://listenbrainz.org/playlist/8357d30f-beac-4639-bdf3-b969d3a5c424/').kind, 'listenbrainz');
  for (const bad of ['https://audius.co.evil.com/a/playlist/b', 'https://audius.co/a/b', 'https://listenbrainz.org/playlist/x']) assert.equal(linkKind(bad).kind, '', bad);
});
test('files: M3U, PLS, XSPF, JSPF', () => {
  assert.deepEqual(parseLists('#EXTM3U\r\n#PLAYLIST:Road\r\n#EXTINF:201 x="1",SZA - Kill Bill\r\nC:\\m\\a.mp3\r\n/music/02 - Bon%20Iver - Holocene.flac\r\n'), [{ name: 'Road', total: 2, items: [{ a: 'SZA', t: 'Kill Bill', d: 201 }, { a: 'Bon Iver', t: 'Holocene' }] }]);
  assert.deepEqual(parseLists('[playlist]\nFile1=a.mp3\nTitle1=SZA - Kill Bill\nLength1=153\nNumberOfEntries=1')[0].items, [{ a: 'SZA', t: 'Kill Bill', d: 153 }]);
  const x = parseLists('<?xml version="1.0"?><playlist version="1" xmlns="http://xspf.org/ns/0/"><title>A &amp; B</title><trackList><track><title>Don&#39;t &amp;amp;</title><creator>C</creator><duration>61000</duration></track><track><location>file:///x/D%20-%20E.mp3</location></track></trackList></playlist>');
  assert.deepEqual(x, [{ name: 'A & B', total: 2, items: [{ t: "Don't &amp;", a: 'C', d: 61 }, { a: 'D', t: 'E' }] }]);
  assert.deepEqual(parseLists('{"playlist":{"title":"J","track":[{"title":"T","creator":"A","duration":170000},null]}}'), [{ name: 'J', total: 1, items: [{ t: 'T', a: 'A', d: 170 }] }]);
});
test('files: Spotify data has many playlists; empty, local and podcast rows go', () => {
  const l = parseLists(JSON.stringify({ playlists: [{ name: 'One', items: [{ track: { trackName: 'T', artistName: 'A' } }, { track: null, episode: {} }] }, { name: 'Empty', items: [] }, { name: 'Two', items: Array(600).fill({ track: { trackName: 'X', artistName: 'Y' } }) }] }));
  assert.deepEqual(l.map(x => [x.name, x.items.length, x.total]), [['One', 1, 1], ['Two', 500, 600]]);
  assert.equal(parseLists('{"tracks":[{"artist":"A","album":"B","track":"C"}]}')[0].items[0].t, 'C');
  for (const bad of ['{"a":1}', '{"playlists":[null]}', '{"broken', '[]', '']) assert.deepEqual(parseLists(bad), [], bad);
  assert.deepEqual(parseLists('[Intro] Band - Song')[0].items, [{ a: '[Intro] Band', t: 'Song' }]); // a pasted line, not JSON
});
test('Spotify API: reads every page; Audius songs come ready to play', async () => {
  const real = globalThis.fetch, seen = [];
  globalThis.fetch = async u => {
    u = String(u); seen.push(u); const off = +(/offset=(\d+)/.exec(u) || [])[1] || 0;
    const j = u.includes('/api/token') ? { access_token: 'x' } : u.includes('/items') ? { total: 250, items: Array.from({ length: Math.min(100, 250 - off) }, (_, i) => ({ item: { type: 'track', name: 'S' + (off + i), artists: [{ name: 'A' }], duration_ms: 1000 } })) }
      : u.includes('by_permalink') ? { data: [{ playlist_name: 'P', track_count: 1, tracks: [{ id: 'abc', title: 'T', duration: 9, user: { id: 'u', name: 'A' } }] }] } : { name: 'Big' };
    return new Response(JSON.stringify(j));
  };
  try {
    const r = await names({ SPOTIFY_CLIENT_ID: 'a', SPOTIFY_CLIENT_SECRET: 'b' }, 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M');
    assert.deepEqual([r.name, r.items.length, r.total, r.items[249].t], ['Big', 250, 250, 'S249']);
    const a = await names({}, 'https://audius.co/x/playlist/y'); assert.equal(a.items[0].tr.id, 'abc'); assert.equal(a.from, 'audius');
  } finally { globalThis.fetch = real; }
});
