import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { judge, unsafe, today, fold, RULE, trimRows, trimSave, without, gemSkip } from '../trim.js';
const DAY = 864e5, now = 2e12, gem = (id, plays, days, o = {}) => ({ id, kind: 'gem', g: 'Rock', by: 'a' + id, pub: now - days * DAY, at: now - Math.min(days, 40) * DAY, plays, score: 60, ...o });
const R = { ...RULE, min: 0 }, why = (rows, r = R) => Object.fromEntries(judge(rows, now, r).cut.map(c => [c.id, c.why]));

test('clean-up: old and unplayed goes; new, played and liked stay', () => {
  assert.deepEqual(why([gem('old', 5, 60), gem('new', 0, 5), gem('hit', 80, 60), gem('liked', 0, 60, { liked: true }), gem('late', 0, 90, { at: now - 2 * DAY }), gem('undated', 0, NaN)]), { old: 'weak' });
});
test('clean-up: a genre keeps its best weak songs, a few per artist', () => {
  const rows = Array.from({ length: 10 }, (_, i) => gem('s' + i, i, 60, { by: 'x' + (i % 5) }));
  assert.deepEqual(judge(rows, now, { ...RULE, min: 4 }).keep.map(r => r.id).sort(), ['s6', 's7', 's8', 's9']);
  assert.equal(judge(rows.map(r => ({ ...r, by: 'one' })), now, { ...RULE, min: 5 }).keep.length, 5); // one artist may fill a thin genre
  assert.equal(judge(Array.from({ length: 40 }, (_, i) => gem('o' + i, i, 60, { by: 'one' })), now, RULE).keep.length, RULE.fresh.gem);
});
test('clean-up: no artist or genre takes over, and a star artist still gets new songs in', () => {
  const flood = Array.from({ length: 30 }, (_, i) => gem('f' + i, 0, 3, { by: 'flood' })), star = Array.from({ length: 30 }, (_, i) => gem('b' + i, 900, 90, { by: 'star' })), r = judge([...flood, ...star, gem('fresh', 0, 2, { by: 'star' })], now, R);
  assert.equal(r.keep.filter(x => x.by === 'flood').length, RULE.fresh.gem); assert.equal(r.keep.filter(x => x.by === 'star').length, RULE.best.gem + 1);
  assert.equal(judge(Array.from({ length: 500 }, (_, i) => gem('g' + i, 900, 90)), now, R).keep.length, RULE.max.gem);
  assert.equal(judge(Array.from({ length: 20 }, (_, i) => gem('h' + i, 900, 5, { by: 'rising' })), now, R).keep.length, 20); // new songs people already play are not capped at 10
});
test('clean-up: with enough listeners our own app decides', () => {
  assert.deepEqual(why([gem('hated', 9999, 60, { ev: { starts: 40, full: 1, skips: 38 } }), gem('loved', 3, 60, { ev: { starts: 40, full: 38, skips: 1, reps: 0, saves: 0, x: 1 } }), gem('few', 9999, 60, { ev: { starts: 3, skips: 3 } })], { ...R, good: 45 }), { hated: 'skipped' });
});
test('clean-up: YouTube needs views and a real reaction, the song book needs songs people know', () => {
  const o = k => ({ kind: k });
  assert.deepEqual(why([gem('bought', 2e6, 60, { ...o('yt'), score: 12 }), gem('good', 1500, 60, o('yt')), gem('low', 200, 60, o('yt')), gem('cover', 400, 60, o('song')), gem('viral', 5e6, 60, { ...o('song'), score: 0 })]), { bought: 'weak', low: 'weak', cover: 'weak' });
});
test('clean-up stops when a source looks broken or the cut is too big', () => {
  const rows = Array.from({ length: 1000 }, (_, i) => gem('r' + i, 0, 60)), cut = (n, w) => rows.slice(0, n).map(r => ({ id: r.id, kind: 'gem', why: w }));
  assert.match(unsafe(rows, cut(200, 'gone')), /look gone/); assert.match(unsafe(rows, cut(700, 'weak')), /too many/); assert.equal(unsafe(rows, cut(500, 'weak')), '');
  assert.match(unsafe(rows.map(r => ({ ...r, was: 90 })), []), /answers badly/); assert.equal(unsafe(rows.map(r => ({ ...r, was: 90, plays: 95 })), []), '');
  const part = today(rows, [...cut(600, 'weak'), { id: 'r900', kind: 'gem', why: 'gone' }], 3000); assert.equal(part.length, 250); assert.equal(part[0].id, 'r900'); assert.equal(today(rows, cut(600, 'weak'), 100).length, 100);
});
test('free-text genres fold into the ones the app shows', () => {
  for (const [a, b] of [['Rock', 'Rock'], ['Dub Raggae', 'Reggae'], ['Electronic/dance', 'Electronic'], ['Blluuueeegrraaassss', 'Country'], ['Raw Country Torch Waltz, Tender And Stub', 'Country'], ['Baile Funk', 'Latin'], ['Progressive House', 'House'], ['Pop/rock', 'Rock'], ['Persian Street Rap, Boom Bap', 'Hip-Hop/Rap'], ['Electronic, Drum & Bass', 'Drum & Bass'], ['Griefwave', ''], ['Dub Techno', 'Techno'], ['', '']]) assert.equal(fold(a), b, a);
});

function db() { // the real SQL on a real SQLite
  const d = new DatabaseSync(':memory:'); d.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const st = (sql, a = []) => ({ bind: (...x) => st(sql, x), all: async () => ({ results: d.prepare(sql).all(...a) }), first: async () => d.prepare(sql).get(...a) || null, run: async () => d.prepare(sql).run(...a), go: () => (/^\s*SELECT/i.test(sql) ? { results: d.prepare(sql).all(...a) } : d.prepare(sql).run(...a)) });
  return { d, env: { DB: { prepare: s => st(s), batch: async l => l.map(x => x.go()) } } };
}
test('clean-up database: cuts are remembered, saved songs survive, numbers and genres update', async () => {
  const { d, env } = db(), g = d.prepare('INSERT INTO gems(id, raw, genre, catchy, plays, t, j, f) VALUES(?, ?, ?, 50, 0, ?, ?, 0)');
  for (const id of ['aaa', 'bbb', 'ccc', 'ddd', 'eee']) g.run(id, '{}', 'Dub Raggae', Date.now(), JSON.stringify({ id, genre: 'Dub Raggae', play_count: 0, user: { id: 'u1', follower_count: 0 } }));
  d.exec("INSERT INTO yt(id, ch, genre, j, meta, sticky, views, subs, t) VALUES('AAAAAAAAAAA','c','Pop','{\"p\":1}',10,10,1,1,1),('BBBBBBBBBBB','c','Pop','{\"p\":1}',10,10,1,1,1); INSERT INTO ev(id, saves) VALUES('ytBBBBBBBBBBB',1),('bbb',1); INSERT INTO likes VALUES('u','au:ccc',1,1); INSERT INTO songs(an,k,id,j) VALUES('a','k','CCCCCCCCCCC','{\"t\":\"x\",\"p\":5}'); INSERT INTO gone VALUES('older', 1)");
  const all = await trimRows(env, 'gem', ''); assert.equal(all.rows.length, 5); assert.equal(all.next, null); assert.equal((await trimRows(env, 'gem', 'ccc')).rows.length, 2); assert.equal((await trimRows(env, 'song', '')).rows[0].plays, 5); assert.equal((await trimRows(env, 'yt', '')).rows.length, 2); assert.deepEqual((await trimRows(env, 'ev', '')).likes, ['au:ccc']);
  await trimSave(env, { cut: [...['aaa', 'bbb', 'ccc'].map(id => ({ id, kind: 'gem' })), { id: 'AAAAAAAAAAA', kind: 'yt' }, { id: 'BBBBBBBBBBB', kind: 'yt' }, { id: 'CCCCCCCCCCC', kind: 'song' }, { id: "x'; DROP", kind: 'gem' }, { id: 'aaa', kind: 'users' }], dead: [{ id: 'ddd', kind: 'gem' }] });
  const ids = t => d.prepare('SELECT id FROM ' + t + ' ORDER BY id').all().map(r => r.id);
  assert.deepEqual([ids('gems'), ids('yt'), ids('songs'), ids('gone')], [['bbb', 'ccc', 'eee'], ['BBBBBBBBBBB'], [], ['AAAAAAAAAAA', 'CCCCCCCCCCC', 'aaa', 'older']]);
  const end = await trimSave(env, { fresh: [{ id: 'eee', kind: 'gem', plays: 77, f: 9 }, { id: 'BBBBBBBBBBB', kind: 'yt', plays: 500, score: 40, sticky: 41 }], folds: [{ id: 'eee', kind: 'gem', g: 'Dub Raggae' }], last: true });
  assert.deepEqual([end.gems, end.yt, end.songs], [3, 1, 0]); assert.ok(!ids('gone').includes('older'));
  const e = d.prepare("SELECT genre, plays, f, j FROM gems WHERE id = 'eee'").get(), j = JSON.parse(e.j); assert.deepEqual([e.genre, e.plays, e.f, j.genre, j.play_count, j.user.follower_count], ['Reggae', 77, 9, 'Reggae', 77, 9]);
  assert.deepEqual(await without(env, [{ v: 'AAAAAAAAAAA' }, { v: 'ZZZZZZZZZZZ' }], r => r.v), [{ v: 'ZZZZZZZZZZZ' }]); assert.ok((await gemSkip(env)).ids.includes('aaa'));
});
