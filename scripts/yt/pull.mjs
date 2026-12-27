// Pulls new small and mid-size artist (under 1M followers) music videos from YouTube (Data API v3, metadata only) and sends them to the Worker,
// which scores them with sticky.js. Runs every 6h from .github/workflows/yt.yml. Quota: ~900 of 10,000 units per run.
// Two ways in: genre search for brand-new uploads (100 units each), and new uploads from good channels found before (1 unit each).
import { notSong, talkChannels } from '../../sticky.js';
const KEY = process.env.YOUTUBE_API_KEY, GEMS = process.env.GEMS_KEY, BASE = process.env.BASE_URL || 'https://niche-app.zingerergie.workers.dev';
if (!KEY || !GEMS) { console.error('need YOUTUBE_API_KEY and GEMS_KEY'); process.exit(1); }
const GENRES = ['Electronic', 'Hip-Hop/Rap', 'Lo-Fi', 'House', 'Pop', 'R&B/Soul', 'Rock', 'Alternative', 'Ambient', 'Techno', 'Trap', 'Jazz', 'Folk', 'Acoustic', 'Experimental', 'Dubstep', 'Drum & Bass', 'Funk', 'Soundtrack', 'Latin'];
const Q = { 'Hip-Hop/Rap': 'hip hop', 'R&B/Soul': 'r&b soul', 'Drum & Bass': 'drum and bass', 'Lo-Fi': 'lofi', Soundtrack: 'cinematic soundtrack' };
const DAY = 864e5, now = Date.now(), run = Math.floor(now / (6 * 36e5));
let units = 0;

async function yt(path, q, cost = 1) {
  units += cost;
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...q, key: KEY })}`);
  if (!r.ok) throw new Error(`${path} ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}
const secs = iso => { const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '') || []; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); };

const want = new Map(); // video id -> genre
// 1) genre search: a quarter of the genres each run (20 searches a day; the app's own search needs the rest), newest-first and best-match on turning days
const order = Math.floor(run / 4) % 2 ? 'date' : 'relevance';
for (const g of GENRES.filter((_, i) => i % 4 === run % 4)) {
  try {
    const r = await yt('search', { part: 'snippet', type: 'video', videoCategoryId: '10', videoEmbeddable: 'true', videoSyndicated: 'true', maxResults: '50', order,
      publishedAfter: new Date(now - 14 * DAY).toISOString(), q: (Q[g] || g.toLowerCase()) + ' song', relevanceLanguage: 'en' }, 100);
    for (const it of r.items || []) if (it.id && it.id.videoId && !want.has(it.id.videoId)) want.set(it.id.videoId, g);
  } catch (e) { console.error('search', g, e.message); }
}
const fromSearch = want.size;
// 2) new uploads from channels that scored well before (their UU uploads playlist)
const chs = await fetch(BASE + '/api/gems/ytch', { headers: { 'x-gems-key': GEMS } }).then(r => r.ok ? r.json() : { ch: [] }).then(j => j.ch || []).catch(() => []);
for (const c of chs) {
  try {
    const r = await yt('playlistItems', { part: 'contentDetails', playlistId: 'UU' + c.id.slice(2), maxResults: '10' });
    for (const it of r.items || []) { const d = it.contentDetails || {}; if (d.videoId && Date.parse(d.videoPublishedAt) > now - 14 * DAY && !want.has(d.videoId)) want.set(d.videoId, c.genre); }
  } catch (e) { if (!/404/.test(e.message)) console.error('uploads', c.id, e.message); }
}
// 3) details + filters
const vids = [], all = [], ids = [...want.keys()];
for (let i = 0; i < ids.length; i += 50) {
  const r = await yt('videos', { part: 'snippet,statistics,contentDetails,status', id: ids.slice(i, i + 50).join(','), maxResults: '50' });
  for (const v of r.items || []) {
    const s = v.snippet || {}, st = v.status || {}, cd = v.contentDetails || {}, d = secs(cd.duration), views = +(v.statistics || {}).viewCount || 0;
    all.push({ ch: s.channelId, t: s.title, cn: s.channelTitle });
    if (!st.embeddable || st.privacyStatus !== 'public' || s.liveBroadcastContent !== 'none' || s.categoryId !== '10' || st.madeForKids) continue;
    if (d < 90 || d > 600 || views > 1e7 || notSong(s.title, s.channelTitle)) continue;
    if (cd.regionRestriction && ((cd.regionRestriction.blocked || []).includes('US') || (cd.regionRestriction.allowed && !cd.regionRestriction.allowed.includes('US')))) continue;
    vids.push({ v, d, views });
  }
}
// 4) channel sizes (hidden counts are skipped: they could be big)
const subs = {}, chIds = [...new Set(vids.map(x => x.v.snippet.channelId))];
for (let i = 0; i < chIds.length; i += 50) {
  const r = await yt('channels', { part: 'statistics', id: chIds.slice(i, i + 50).join(','), maxResults: '50' });
  for (const c of r.items || []) if (!c.statistics.hiddenSubscriberCount) subs[c.id] = +c.statistics.subscriberCount || 0;
}
const talk = talkChannels(all);
const rows = vids.filter(x => !talk.has(x.v.snippet.channelId) && subs[x.v.snippet.channelId] != null && subs[x.v.snippet.channelId] <= 1e6).map(({ v, d, views }) => ({
  vid: v.id, t: v.snippet.title, ch: v.snippet.channelId, cn: v.snippet.channelTitle.replace(/ - Topic$/, ''), g: want.get(v.id), d, views,
  likes: +v.statistics.likeCount || 0, comments: +v.statistics.commentCount || 0, subs: subs[v.snippet.channelId],
  days: (now - Date.parse(v.snippet.publishedAt)) / DAY, pub: Date.parse(v.snippet.publishedAt) }));
// 5) send to the Worker in chunks of 50
let total = 0, loaded = 0;
for (let i = 0; i < rows.length; i += 50) {
  const r = await fetch(BASE + '/api/gems/yt', { method: 'POST', headers: { 'content-type': 'application/json', 'x-gems-key': GEMS, 'x-niche': '1' }, body: JSON.stringify({ rows: rows.slice(i, i + 50), last: i + 50 >= rows.length }) });
  if (!r.ok) { console.error('load', r.status, (await r.text()).slice(0, 200)); process.exitCode = 1; continue; }
  const j = await r.json(); loaded += j.loaded || 0; total = j.total || total;
}
console.log(`search ${fromSearch} + channel uploads ${want.size - fromSearch} (from ${chs.length} channels) -> kept ${rows.length}, loaded ${loaded}, catalog ${total}, quota ~${units} units`);
