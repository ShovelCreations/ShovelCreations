// The song book: finds the official YouTube video of songs people really put in playlists, so imports match more and Home can show
// "Big on TikTok" and more artists under 1M followers. Names come from public playlists (lists.mjs) and from songs an import could not find.
// Each song is only taken from the artist's own channels (own, VEVO or Topic). Metadata only; played through the official YouTube embed.
// Runs daily from .github/workflows/songs.yml, a quarter of the artists each day. DRY=1 measures and sends nothing. Always writes songs.json.
import fs from 'node:fs';
import { gather, TIKTOK, INDIE, HITS } from './lists.mjs';
import { cleanSong, nameKey, topicGenre } from '../../app/core.js';
import { sameTitle, songKey, splitArtists } from '../../app/moves.js';
const KEY = process.env.YOUTUBE_API_KEY, GEMS = process.env.GEMS_KEY, BASE = process.env.BASE_URL || 'https://niche-app.zingerergie.workers.dev', DRY = process.env.DRY === '1';
if (!KEY || !GEMS) { console.error('need YOUTUBE_API_KEY and GEMS_KEY'); process.exit(1); }
const MAX = +(process.env.UNITS || 3500), SEARCHES = +(process.env.SEARCHES || 35), PARTS = +(process.env.PARTS || 4), day = Math.floor(Date.now() / 864e5); // searches have their own limit: 100 a day for all jobs
const BAD = /#?shorts\b|full album|\bhours?\b|tutorial|reaction|type beat|slowed|sped up|nightcore|karaoke|teaser|trailer|interview|behind the scenes|dance practice|snippet|preview|8d audio|made famous|tribute/i;
let units = 0, searches = 0;
async function yt(path, q) {
  if (path === 'search') searches++; else if (++units > MAX) throw new Error('unit limit');
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...q, key: KEY })}`);
  if (!r.ok) throw new Error(`${path} ${r.status} ${(await r.text()).slice(0, 160).replace(/\s+/g, ' ')}`);
  return r.json();
}
const own = (path, body) => fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: { 'x-gems-key': GEMS, 'x-niche': '1', 'content-type': 'application/json' }, body: body && JSON.stringify(body) }).then(async r => { if (!r.ok) throw new Error(`${path} ${r.status} ${(await r.text()).slice(0, 120)}`); return r.json(); });
const secs = iso => { const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '') || []; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); };
let full = false; // out of units: stop asking, keep what we have
const pool = async (list, n, fn) => { const q = list.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length && !full) { const x = q.shift(); try { await fn(x); } catch (e) { if (/unit limit|quota/i.test(e.message)) { if (!full) console.log('stopped early:', e.message); full = true; } else if (!/ 404 /.test(e.message)) console.log(e.message); } } })); };
const chunk = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));

// 1) songs we want
const want = new Map(), add = (x, tag) => { const an = nameKey(x.a), k = songKey(x.t), id = an + '|' + k, o = want.get(id); if (!an || !k || BAD.test(x.t) || /^(various ?artists|promotingsounds|unknown)/.test(an)) return; if (o) { o.tags.add(tag); o.n = Math.max(o.n, x.n); o.ai = o.ai || x.ai; } else want.set(id, { t: x.t, a: x.a, an, k, d: x.d || 0, ai: x.ai || 0, n: x.n, tags: new Set([tag]) }); };
const miss = await own('/api/gems/songs').then(r => r.miss).catch(e => { if (!DRY) throw e; console.log('no miss list:', e.message); return []; });
for (const x of miss) add({ ...x, a: x.a.split(/\s*[,;]\s*/)[0], n: 1 }, 'miss');
for (const [q, tag, min] of [[TIKTOK, 'tiktok', 3], [INDIE, 'indie', 3], [HITS, 'hits', 4]]) for (const x of await gather(q, { min })) add(x, tag);
const by = new Map(); for (const w of want.values()) { const a = by.get(w.an) || { an: w.an, name: w.a, ai: 0, ch: new Map(), w: [] }; a.ai = a.ai || w.ai; a.w.push(w); by.set(w.an, a); }
const part = an => [...an].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PARTS;
const arts = [...by.values()].filter(a => part(a.an) === day % PARTS || a.w.some(w => w.tags.has('miss'))).sort((x, y) => Math.max(...y.w.map(w => w.n)) - Math.max(...x.w.map(w => w.n)));
const mine = arts.flatMap(a => a.w), found = l => l.filter(w => w.c && w.c.length).length, say = s => console.log(`${s}: ${found(mine)} of ${mine.length} songs, units ${units}, searches ${searches}`);
console.log(`want ${want.size} songs by ${by.size} artists, today ${mine.length} by ${arts.length}, missed imports ${miss.length}`);

// 2) channels: Wikidata (free, joined on the Deezer artist id), then handle guesses
for (const l of chunk(arts.filter(a => a.ai), 200)) {
  const q = 'SELECT ?d ?y WHERE { VALUES ?d {' + l.map(a => `"${a.ai}"`).join(' ') + '} ?i wdt:P2722 ?d; wdt:P2397 ?y. }', at = new Map(l.map(a => [String(a.ai), a]));
  const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', headers: { 'user-agent': 'playlist-match/1.0', accept: 'application/sparql-results+json', 'content-type': 'application/x-www-form-urlencoded' }, body: 'query=' + encodeURIComponent(q) }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!r) { console.log('wikidata did not answer'); continue; }
  for (const b of r.results.bindings) if (/^UC[\w-]{22}$/.test(b.y.value) && at.get(b.d.value).ch.size < 3) at.get(b.d.value).ch.set(b.y.value, 0);
}
console.log('channels from Wikidata:', arts.filter(a => a.ch.size).length);
await pool(arts, 8, async a => {
  const h = a.an.replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ł/g, 'l').replace(/đ/g, 'd'), wiki = a.ch.size;
  if (/^[a-z0-9]{2,30}$/.test(h)) for (const x of wiki ? [h + 'vevo'] : [h, h + 'music', h + 'official', h + 'vevo']) {
    if (!wiki && a.ch.size && x !== h + 'vevo') continue;
    const c = ((await yt('channels', { part: 'snippet,statistics', forHandle: x })).items || [])[0];
    if (c && nameKey(c.snippet.title) === a.an && (+c.statistics.subscriberCount || 0) >= 200) a.ch.set(c.id, +c.statistics.subscriberCount || 0);
  }
});
await pool(chunk([...new Set(arts.flatMap(a => [...a.ch].filter(c => !c[1]).map(c => c[0])))], 50), 6, async l => {
  const m = new Map(((await yt('channels', { part: 'statistics', id: l.join(','), maxResults: '50' })).items || []).map(c => [c.id, +c.statistics.subscriberCount || 0])); for (const a of arts) for (const c of a.ch.keys()) if (m.has(c)) a.ch.set(c, m.get(c));
});
console.log('artists with a channel:', arts.filter(a => a.ch.size).length);

// 3) their videos: the 50 most played and up to 200 uploads (100 when nothing is missing). All titles are kept (a.l), so later imports need no lookups.
const seen = new Map(), DEC = { amp: '&', quot: '"', '#39': "'", lt: '<', gt: '>' }, text = x => x.replace(/&(amp|quot|#39|lt|gt);/g, (m, k) => DEC[k]);
const take = (a, items) => { for (const [vid, title, ch] of items) { if (a.l.has(vid)) continue; a.l.set(vid, [vid, title.slice(0, 120), ch]); if (BAD.test(title)) continue; const c = cleanSong(title, a.name); for (const w of a.w) if (sameTitle(w.t, c.t)) { w.c = w.c || []; if (w.c.length < 6) { w.c.push(vid); seen.set(vid, ch); } } } };
const F = { part: 'snippet', maxResults: '50', fields: 'nextPageToken,items/snippet(title,resourceId/videoId)' }, open = a => a.w.some(w => !w.c);
for (const a of arts) { a.l = new Map(); a.tp = ''; a.done = new Set(); }
async function crawl(a, ch) {
  if (a.done.has(ch)) return; a.done.add(ch);
  const page = async (id, tok) => { const r = await yt('playlistItems', { ...F, playlistId: id, ...(tok ? { pageToken: tok } : {}) }).catch(e => { if (/ 404 /.test(e.message)) return {}; throw e; }); take(a, (r.items || []).map(x => [x.snippet.resourceId.videoId, x.snippet.title, ch])); return r.nextPageToken; };
  await page('UULP' + ch.slice(2));
  for (let i = 0, tok = ''; i < (open(a) ? 4 : 2); i++) if (!(tok = await page('UU' + ch.slice(2), tok))) break;
}
const top = a => [...a.ch].filter(c => c[0] !== a.tp).sort((x, y) => y[1] - x[1]).slice(0, 3).map(c => c[0]);
await pool(arts, 8, async a => { for (const ch of top(a)) await crawl(a, ch); });
say('from channels');

// 4) MusicBrainz (free, open data) knows more channels, and the "Topic" channel that holds an artist's full catalogue
const mb = async path => { for (let i = 0; i < 6; i++) { await new Promise(r => setTimeout(r, 1100 + i * 700)); try { const r = await fetch('https://musicbrainz.org/ws/2/' + path, { headers: { 'user-agent': 'playlist-match/1.0', accept: 'application/json' } }); if (r.ok) return r.json(); if (r.status === 404) return null; } catch { /* try again */ } } return null; };
const DZ = 'https://www.deezer.com/artist/', until = Date.now() + 15 * 6e4, score = a => a.w.reduce((n, w) => n + (w.c ? 0 : w.tags.has('miss') ? 50 : w.n), 0), wants = () => arts.filter(open).sort((x, y) => score(y) - score(x));
let asked = 0; const mbid = new Map();
for (const l of chunk(wants().filter(a => a.ai), 50)) for (const u of ((await mb('url?fmt=json&inc=artist-rels&' + l.map(a => 'resource=' + encodeURIComponent(DZ + a.ai)).join('&'))) || {}).urls || []) { const r = (u.relations || []).find(x => x.artist); if (r) mbid.set(+u.resource.split('/').pop(), r.artist.id); }
for (const a of wants()) {
  const id = mbid.get(a.ai); if (!id) continue; if (Date.now() > until) break; asked++;
  for (const r of ((await mb(`artist/${id}?fmt=json&inc=url-rels`)) || {}).relations || []) { const m = /^https:\/\/(www|music)\.youtube\.com\/channel\/(UC[\w-]{22})/.exec((r.url || {}).resource || ''); if (!m || r.ended || a.ch.has(m[2])) continue; a.ch.set(m[2], 0); if (m[1] === 'music' && !a.tp) a.tp = m[2]; }
}
full = false; await pool(arts.filter(open), 8, async a => { for (const ch of top(a)) await crawl(a, ch); });
console.log(`MusicBrainz: matched ${mbid.size}, asked ${asked}, with a Topic channel ${arts.filter(a => a.tp).length}`); say('after MusicBrainz');

// 5) searches (few a day): inside the Topic channel one search gives up to 50 songs; else look for one song, which often shows the Topic channel
const found1 = (a, items) => { const names = splitArtists(a.name), ok = items.filter(i => names.includes(nameKey(i.snippet.channelTitle)) || a.ch.has(i.snippet.channelId)); take(a, ok.map(i => [i.id.videoId, text(i.snippet.title), i.snippet.channelId])); for (const i of ok) { if (!a.ch.has(i.snippet.channelId)) a.ch.set(i.snippet.channelId, 0); if (!a.tp && / - Topic$/.test(i.snippet.channelTitle)) a.tp = i.snippet.channelId; } };
const inTopic = async a => { const l = a.w.filter(w => !w.c); found1(a, (await yt('search', { part: 'snippet', type: 'video', channelId: a.tp, maxResults: '50', ...(l.length > 1 ? { order: 'viewCount' } : { q: l[0].t }) })).items || []); a.dug = true; };
while (searches < SEARCHES) {
  const a = wants().find(x => x.tp ? !x.dug : !x.asked); if (!a) break;
  try {
    if (a.tp) { await inTopic(a); continue; }
    a.asked = true; const w = a.w.filter(x => !x.c).sort((x, y) => y.tags.has('miss') - x.tags.has('miss') || y.n - x.n)[0];
    found1(a, (await yt('search', { part: 'snippet', type: 'video', videoCategoryId: '10', videoEmbeddable: 'true', maxResults: '15', q: a.name + ' ' + w.t })).items || []);
    for (const ch of top(a)) if (open(a)) await crawl(a, ch);
  } catch (e) { console.log(e.message); if (/quota| 403 | 429 /i.test(e.message)) break; }
}
say('after search');

// 6) check each video and keep the best one per song
const info = new Map(), ids = [...seen.keys()];
await Promise.all(chunk(chunk(ids, 50), Math.max(1, Math.ceil(ids.length / 300))).map(async g => { for (const l of g) { units = Math.min(units, MAX - 1); const r = await yt('videos', { part: 'snippet,statistics,contentDetails,status,topicDetails', id: l.join(','), maxResults: '50' }).catch(e => { console.log(e.message); return {}; }); for (const v of r.items || []) info.set(v.id, v); } }));
const rows = [], why = {};
for (const a of arts) for (const w of a.w) {
  const l = (w.c || []).map(id => info.get(id)).filter(v => {
    const s = (v || {}).status || {}, cd = (v || {}).contentDetails || {}, rr = cd.regionRestriction || {}, d = secs(cd.duration), no = !v ? 'gone' : !s.embeddable ? 'no embed' : s.privacyStatus !== 'public' ? 'private' : (cd.contentRating || {}).ytRating ? 'age limit' : d < 60 || d > 720 ? 'length' : (rr.blocked || []).includes('US') || (rr.allowed && !rr.allowed.includes('US')) ? 'blocked in US' : '';
    if (no) why[no] = (why[no] || 0) + 1; return !no;
  }).map(v => { const d = secs(v.contentDetails.duration), n = +(v.statistics || {}).viewCount || 0; return { v, d, n, s: Math.log10(n + 1) * 10 - (w.d ? Math.min(40, Math.abs(w.d - d)) : 0) }; }).sort((x, y) => y.s - x.s);
  const b = l[0]; if (!b) continue;
  rows.push({ vid: b.v.id, ch: b.v.snippet.channelId, an: w.an, k: w.k, t: w.t, a: w.a, d: b.d, g: topicGenre((b.v.topicDetails || {}).topicCategories), views: b.n, f: Math.max(0, ...a.ch.values()), n: w.n, tag: w.tags.has('tiktok') ? 'tiktok' : w.tags.has('indie') ? 'indie' : '' });
}
const chans = arts.filter(a => a.ch.size).map(a => ({ an: a.an, ch: top(a), tp: a.tp, n: a.l.size, l: JSON.stringify([...a.l.values()].filter(x => !/#?shorts\b/i.test(x[1])).slice(0, 350)) }));
fs.writeFileSync('songs.json', JSON.stringify({ rows, chans }));
const rate = (n, f) => { const l = mine.filter(f), got = new Set(rows.map(r => r.an + '|' + r.k)); console.log(`${n}: ${l.filter(w => got.has(w.an + '|' + w.k)).length} of ${l.length}`); };
console.log('refused', JSON.stringify(why)); rate('all', () => true); for (const t of ['tiktok', 'indie', 'hits', 'miss']) rate(t, w => w.tags.has(t));
console.log('artists under 1M:', new Set(rows.filter(r => r.f > 0 && r.f <= 1e6).map(r => r.an)).size, 'units', units, 'searches', searches);
console.log('not found:', mine.filter(w => !w.c).slice(0, 60).map(w => `${w.a} - ${w.t} (${by.get(w.an).ch.size})`).join('; '));
console.log(rows.filter((_, i) => i % Math.ceil(rows.length / 40) === 0).map(r => `${r.a} | ${r.t} | ${r.g} | ${r.f} | ${r.tag} | ${r.vid}`).join('\n'));
if (!DRY) { let n = 0; for (const l of chunk(chans, 6)) await own('/api/gems/songs', { chans: l }); for (const l of [...chunk(rows, 50), []]) n += (await own('/api/gems/songs', { rows: l, last: !l.length })).loaded; console.log('loaded', n, 'artists', chans.length); }
if (rows.length < 50 && PARTS === 4) { console.error('too few songs'); process.exit(1); }
