// Known hits for new listeners (/api/m/hits): the most-watched songs of the artists in artists.mjs + the US music chart.
// Metadata only; songs play through the official YouTube embed. Runs daily from .github/workflows/hits.yml. Quota: ~700 units (first run ~2,500).
// LIST=mid does the mid-size artists (under 1M followers) instead: no searches, no chart, ~700 units, every 3rd day.
import { ARTISTS as BIG, MID as MIDS } from './artists.mjs';
import { cleanSong, nameKey, topicGenre } from '../../app/core.js';
const KEY = process.env.YOUTUBE_API_KEY, GEMS = process.env.GEMS_KEY, BASE = process.env.BASE_URL || 'https://niche-app.zingerergie.workers.dev';
if (!KEY || !GEMS) { console.error('need YOUTUBE_API_KEY and GEMS_KEY'); process.exit(1); }
const BAD = /#?shorts\b|full album|compilation|\bhours?\b|podcast|tutorial|reaction|\blive\b|type beat|slowed|sped up|nightcore|karaoke|playlist|trailer|teaser|interview|behind the scenes|making of|\bvlog|documentary|episode|instrumental|\bcover\b|unboxing|\btour\b|dance practice|megamix|performance|snippet|preview|commentary/i;
const MID = process.env.LIST === 'mid', ARTISTS = MID ? MIDS : BIG, CAP = 1e6, SEARCHES = MID ? 0 : +(process.env.SEARCHES || 20), PER = MID ? 8 : 12, now = Date.now(), YEAR = 3.156e10;
if (MID && process.env.GITHUB_EVENT_NAME === 'schedule' && Math.floor(now / 864e5) % 3) { console.log('mid-size artists: not today'); process.exit(0); }
if (MID && !(await fetch(BASE + '/app/app.js').then(r => r.text())).includes('/api/m/mid')) { console.log('mid-size artists: this Worker version has no place for them yet'); process.exit(0); } // an older Worker would call them famous
let units = 0, searches = 0;
async function yt(path, q, cost = 1) {
  units += cost;
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...q, key: KEY })}`);
  if (!r.ok) throw new Error(`${path} ${r.status} ${(await r.text()).slice(0, 160).replace(/\s+/g, ' ')}`);
  return r.json();
}
const own = (path, body) => fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: { 'x-gems-key': GEMS, 'x-niche': '1', 'content-type': 'application/json' }, body: body && JSON.stringify(body) }).then(async r => { if (!r.ok) throw new Error(`${path} ${r.status} ${(await r.text()).slice(0, 120)}`); return r.json(); });
const secs = iso => { const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '') || []; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); };
const pool = async (list, n, fn) => { const q = list.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); })); };

// 1) channel of each artist: saved from earlier runs, else a handle guess (1 unit), else a few searches per run (100 units)
const saved = new Map((await own('/api/gems/hitch')).ch.map(c => [c.an, c])), arts = [], lost = [];
const info = c => ({ ch: c.id, title: c.snippet.title, subs: +c.statistics.subscriberCount || 0, img: ((c.snippet.thumbnails || {}).medium || {}).url || '' });
const PART = { part: 'snippet,statistics' };
await pool(ARTISTS, 6, async a => {
  const an = nameKey(a.name), old = saved.get(an); if (old) { arts.push({ ...a, an, ch: old.ch, img: old.img, subs: old.subs }); return; }
  let best = null;
  for (const h of [an, an + 'vevo', an + 'official', 'official' + an]) {
    if (!/^[a-z0-9]+$/.test(h)) break;
    try { const c = ((await yt('channels', { ...PART, forHandle: h })).items || [])[0]; if (c) { const i = info(c); if (nameKey(i.title) === an && i.subs >= (MID ? 2e3 : 2e4) && (!best || i.subs > best.subs)) best = i; } } catch (e) { if (/quota/i.test(e.message)) throw e; }
    if (best && best.subs > 5e5) break;
  }
  if (best) arts.push({ ...a, an, ch: best.ch, img: best.img, subs: best.subs }); else lost.push(a);
});
// follower counts change: ask again for the saved channels (50 per unit)
for (let i = 0, l = arts.filter(a => saved.has(a.an)); i < l.length; i += 50) {
  const m = new Map(((await yt('channels', { ...PART, id: l.slice(i, i + 50).map(a => a.ch).join(','), maxResults: '50' })).items || []).map(c => [c.id, info(c)]));
  for (const a of l.slice(i, i + 50)) { const n = m.get(a.ch); if (n) { a.subs = n.subs || a.subs; a.img = n.img || a.img; } }
}
if (MID) { const big = arts.filter(a => a.subs > CAP); console.log('over 1M, left out:', big.map(a => a.name).join(', ') || 'none'); arts.splice(0, arts.length, ...arts.filter(a => a.subs <= CAP)); }
// searches go to the biggest names first, then move through the rest day by day, so one bad name can't use them all up
const FIRST = ['Bad Bunny', 'Zach Bryan', 'Peso Pluma', 'Eagles', 'Pop Smoke', 'PARTYNEXTDOOR', 'Steve Lacy', 'PinkPantheress', 'A$AP Rocky', 'Rauw Alejandro', 'Alan Walker', 'Kygo'], ALIAS = { BTS: 'BANGTANTV' };
const day = Math.floor(now / 864e5), odd = day % 2, rest = lost.filter(a => odd || !FIRST.includes(a.name)), at = rest.length ? day * 7 % rest.length : 0;
const line = [...(odd ? [] : lost.filter(a => FIRST.includes(a.name))), ...rest.slice(at), ...rest.slice(0, at)].slice(0, SEARCHES);
await pool(line, 4, async a => { searches++;
  const an = nameKey(a.name), ok = nameKey(ALIAS[a.name] || a.name), r = await yt('search', { part: 'snippet', type: 'channel', maxResults: '5', q: (ALIAS[a.name] || a.name) + ' official' }, 100), ids = (r.items || []).map(x => x.id.channelId);
  const best = ids.length && ((await yt('channels', { ...PART, id: ids.join(',') })).items || []).map(info).filter(i => { const k = nameKey(i.title); return k === ok || (ok.length > 5 && k.startsWith(ok) && i.subs >= 1e6); }).sort((x, y) => y.subs - x.subs)[0];
  if (best) { arts.push({ ...a, an, ch: best.ch, img: best.img, subs: best.subs }); lost.splice(lost.indexOf(a), 1); }
});
console.log(`artists: ${arts.length} of ${ARTISTS.length}, searched ${searches}, not found: ${lost.map(a => a.name).join(', ') || 'none'}`);

// 2) their most-watched uploads ("UULP" = the channel's Popular list), and the US music chart
const from = new Map(), byAn = new Map(arts.map(a => [a.an, a])); let empty = 0;
await pool(arts, 6, async a => {
  try { for (const it of (await yt('playlistItems', { part: 'contentDetails', playlistId: 'UULP' + a.ch.slice(2), maxResults: '50' })).items || []) from.set(it.contentDetails.videoId, a); }
  catch (e) { empty++; if (/quota/i.test(e.message)) throw e; }
});
const PV = { part: 'snippet,statistics,contentDetails,status,topicDetails', maxResults: '50' }, vids = [];
for (let tok = '', i = 0; i < 4 && !MID; i++) { const r = await yt('videos', { ...PV, chart: 'mostPopular', videoCategoryId: '10', regionCode: 'US', ...(tok ? { pageToken: tok } : {}) }); vids.push(...(r.items || []).map(v => ({ v, chart: true }))); if (!(tok = r.nextPageToken)) break; }
const nChart = vids.length, ids = [...from.keys()], packs = []; for (let i = 0; i < ids.length; i += 50) packs.push(ids.slice(i, i + 50));
await pool(packs, 6, async p => { vids.push(...((await yt('videos', { ...PV, id: p.join(',') })).items || []).map(v => ({ v, a: from.get(v.id) }))); });

// 3) filters + score: views, freshness and like rate; one version per song, PER songs per artist
const rows = [];
for (const { v, a: a0, chart } of vids) {
  const s = v.snippet || {}, st = v.status || {}, cd = v.contentDetails || {}, n = v.statistics || {}, d = secs(cd.duration), views = +n.viewCount || 0, rr = cd.regionRestriction || {};
  if (!st.embeddable || st.privacyStatus !== 'public' || s.liveBroadcastContent !== 'none' || s.categoryId !== '10' || st.madeForKids || (cd.contentRating || {}).ytRating) continue;
  if (d < 90 || d > 480 || BAD.test(s.title || '') || views < (chart ? 5e6 : MID ? 2e4 : 1e5) || (rr.blocked || []).includes('US') || (rr.allowed && !rr.allowed.includes('US'))) continue;
  const c = cleanSong(s.title, s.channelTitle), a = a0 || byAn.get(nameKey(c.a)) || byAn.get(nameKey(s.channelTitle)), g = a ? a.g : topicGenre((v.topicDetails || {}).topicCategories);
  if (!g || !c.t) continue;
  const age = (now - Date.parse(s.publishedAt)) / YEAR;
  rows.push({ vid: v.id, ch: a ? a.ch : s.channelId, an: a ? a.an : nameKey(c.a), sc: a ? a.sc : '', g, t: c.t, a: a ? a.name : c.a, d, views, f: a ? a.subs : 0,
    score: Math.log10(views + 1) * 14 + (age < 1 ? 6 : age < 3 ? 3 : 0) + (chart ? 6 : 0) + Math.min(6, 100 * (+n.likeCount || 0) / (views || 1)) });
}
rows.sort((x, y) => y.score - x.score);
const per = {}, seen = new Set(), out = rows.filter(r => { const k = r.an + '|' + nameKey(r.t.replace(/\s*[([]?\b(ft|feat)\b.*/i, '')); if (seen.has(k) || (per[r.an] || 0) >= PER) return false; seen.add(k); per[r.an] = (per[r.an] || 0) + 1; return true; });
const live = arts.filter(a => per[a.an] >= 2); // the artist picker shows only artists we can play
let loaded = 0, total = 0;
for (let i = 0; i < Math.max(out.length, live.length); i += 50) { const r = await own('/api/gems/hits', { rows: out.slice(i, i + 50), artists: live.slice(i, i + 50) }); loaded += r.loaded; total = r.total || total; }
const byG = {}; for (const r of out) byG[r.g] = (byG[r.g] || 0) + 1;
console.log(`chart ${nChart}, uploads ${ids.length}, no popular list ${empty}, kept ${out.length}, loaded ${loaded}, total ${total}, units ${units}`);
console.log(JSON.stringify(byG)); console.log('no songs:', arts.filter(a => !per[a.an]).map(a => a.name).join(', ') || 'none');
console.log(out.filter((_, i) => i % Math.ceil(out.length / 40) === 0).map(r => `${r.a} | ${r.t} | ${r.g}`).join('\n'));
if (out.length < (MID ? 100 : 200)) { console.error('too few hits'); process.exit(1); }
