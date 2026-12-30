// Playlist import. names(): read the song names behind a public link. find(): match a few names to songs Niche can play.
// Reads only public pages and official APIs; YouTube songs play through the official embed.
import { nameKey, cleanSong } from './app/core.js';
import { BADLINK, artistsOf, linkKind, readJspf, sameSong, sameTitle, songKey, splitArtists } from './app/moves.js';
import { audius, normList, normTrack } from './music.js';
import { HIT_CH } from './hits.js';
import { bookOf, missKey } from './songs.js';

const UA = 'NicheApp/1.0 (playlist import)', MAX = 500, DAY = 864e5, UNITS = 3000, SEARCHES = 72, ASK = 10, WAIT = 7 * DAY; // UNITS: YouTube quota imports may use per day (the jobs share the same 10,000). SEARCHES: of YouTube's 100 a day, 72 are for imports, Ask and the song book job together; imports leave ASK of them. WAIT: a song a search did not find is not searched again before this
const VID = /^[A-Za-z0-9_-]{11}$/, s = (x, n = 200) => String(x || '').trim().slice(0, n);
const CLOSED = { error: 'Could not read that playlist. Make sure it is public.', status: 400 };
const page = url => fetch(url, { headers: { 'user-agent': UA, accept: 'text/html', 'accept-language': 'en' }, redirect: 'follow' });
const script = (html, mark) => { const i = html.indexOf(mark); if (i < 0) return ''; const a = html.indexOf('>', i) + 1; return html.slice(a, html.indexOf('</script>', a)); };
const secs = iso => { const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '') || []; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); };

const bytes = b64 => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b64); const x = atob(b64), out = new Uint8Array(x.length); for (let i = 0; i < x.length; i++) out[i] = x.charCodeAt(i); return out; }; // a plain loop: the page is 400 KB and CPU time is short
export function readSpotify(html) {
  const raw = script(html, 'id="initialState"'); if (!raw) return null;
  const j = JSON.parse(new TextDecoder().decode(bytes(raw.trim())));
  const p = Object.entries((j.entities || {}).items || {}).find(([k, v]) => k.startsWith('spotify:playlist:') && v && v.content); if (!p) return null;
  const items = (p[1].content.items || []).map(x => {
    const d = (x.itemV3 || {}).data || {}, id = d.identityTrait || {}, v2 = (x.itemV2 || {}).data || {}, a = ((id.contributors || {}).items || []).map(y => y.name), b = ((v2.artists || {}).items || []).map(y => (y.profile || {}).name);
    return { t: s(id.name || v2.name), a: s((a.length ? a : b).filter(Boolean).join(', ')), d: ((d.consumptionExperienceTrait || {}).duration || {}).seconds || 0 };
  }).filter(x => x.t);
  return { name: s(p[1].name, 80), items, total: +p[1].content.totalCount || items.length };
}
export function readApple(html) {
  const raw = script(html, 'serialized-server-data'); if (!raw) return null;
  const j = JSON.parse(raw), secsOf = (((j.data || j)[0] || {}).data || {}).sections || [], head = secsOf.find(x => /HeaderLockup/.test(x.itemKind || '')), h = ((head || {}).items || [])[0] || {};
  const who = s((((h.subtitleLinks || [])[0]) || {}).title), album = /album/i.test((h.contentDescriptor || {}).kind || '');
  const items = secsOf.filter(x => x.itemKind === 'trackLockup').flatMap(x => x.items || []).map(x => ({ t: s(x.title), a: s((x.subtitleLinks || []).map(y => y.title).join(', ') || x.artistName || (album ? who : '')), d: Math.round((x.duration || 0) / 1000) })).filter(x => x.t);
  return { name: s(h.title, 80), items, total: items.length };
}

// ---- YouTube Data API, with a daily limit so imports can't starve the music jobs ----
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }); // YouTube's day starts at midnight in California
export async function spend(env, n, what = 'units|', max = UNITS) {
  if (n > max) return false; // only what is really used is counted
  return !!await env.DB.prepare('INSERT INTO imp(k, j, t) VALUES(?, ?, ?) ON CONFLICT(k) DO UPDATE SET j = CAST(CAST(imp.j AS INTEGER) + ? AS TEXT) WHERE CAST(imp.j AS INTEGER) + ? <= ? RETURNING j').bind(what + today(), String(n), Date.now(), n, n, max).first();
}
// the song book job takes the searches nobody used, and leaves some for the hours the day still has
export const share = (used, hours) => Math.max(0, SEARCHES - used - Math.ceil(37 * hours / 24));
export async function jobShare(env, take) {
  const d = today(), r = await env.DB.prepare('SELECT k, j FROM imp WHERE k IN (?, ?)').bind('srch|' + d, 'job|' + d).all(), n = k => +((r.results.find(x => x.k === k + d) || {}).j || 0), ran = r.results.some(x => x.k === 'job|' + d);
  if (!take) return { ran };
  const [h, m] = new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles' }).split(':'), s = share(n('srch|') + n('job|'), 24 - h - m / 60);
  await env.DB.prepare('INSERT OR REPLACE INTO imp(k, j, t) VALUES(?, ?, ?)').bind('job|' + d, String(n('job|') + s), Date.now()).run();
  return { ran, searches: s };
}
const searchOk = async (env, keep) => { const r = await env.DB.prepare('SELECT j FROM imp WHERE k = ?').bind('job|' + today()).first(); return spend(env, 1, 'srch|', SEARCHES - keep - (r ? +r.j || 0 : 0)); };
export const yt = async (env, path, q) => { const r = await fetch('https://www.googleapis.com/youtube/v3/' + path + '?' + new URLSearchParams({ ...q, key: env.YOUTUBE_API_KEY })); if (!r.ok) throw Object.assign(new Error('youtube ' + r.status), { status: r.status }); return r.json(); };
const VF = 'items(id,status(embeddable,privacyStatus),contentDetails(duration,regionRestriction))'; // ask only for what we read
const playable = v => { const st = v.status || {}, r = (v.contentDetails || {}).regionRestriction || {}; return !!st.embeddable && st.privacyStatus !== 'private' && !(r.blocked || []).includes('US') && !(r.allowed && !r.allowed.includes('US')); };
async function readYoutube(env, id) {
  if (!env.YOUTUBE_API_KEY) return { error: 'YouTube import is not set up yet.', status: 501 };
  if (/^(LM|LL|WL|RD)/.test(id)) return { error: 'That list is private to you. Make a normal playlist, set it to public or unlisted, and paste its link.', status: 400 };
  if (!await spend(env, 9)) return { error: 'Too many YouTube imports today. Try again tomorrow, or paste a song list.', status: 429 };
  try {
    const list = [], info = yt(env, 'playlists', { part: 'snippet', id, fields: 'items/snippet/title' }).catch(() => ({})); let tok = '', total = 0;
    for (let i = 0; i < 4; i++) { const r = await yt(env, 'playlistItems', { part: 'snippet', maxResults: 50, playlistId: id, fields: 'nextPageToken,pageInfo/totalResults,items/snippet(title,videoOwnerChannelTitle,resourceId/videoId)', ...(tok ? { pageToken: tok } : {}) }); total = (r.pageInfo || {}).totalResults || 0; list.push(...(r.items || [])); if (!(tok = r.nextPageToken)) break; }
    const rows = list.map(i => ({ vid: ((i.snippet || {}).resourceId || {}).videoId || '', title: (i.snippet || {}).title || '', ch: (i.snippet || {}).videoOwnerChannelTitle || '' })).filter(x => VID.test(x.vid) && x.title !== 'Private video' && x.title !== 'Deleted video');
    const ok = new Map(), packs = []; for (let i = 0; i < rows.length; i += 50) packs.push(rows.slice(i, i + 50).map(x => x.vid));
    for (const r of await Promise.all(packs.map(p => yt(env, 'videos', { part: 'status,contentDetails', id: p.join(','), maxResults: 50, fields: VF })))) for (const v of r.items || []) ok.set(v.id, { on: playable(v), d: secs((v.contentDetails || {}).duration) });
    const items = rows.map(x => { const c = cleanSong(x.title, x.ch), o = ok.get(x.vid) || {}; return { t: s(c.t), a: s(c.a), d: o.d || 0, ...(o.on ? { vid: x.vid } : {}) }; }).filter(x => x.t);
    return { name: s((((await info).items || [])[0] || { snippet: {} }).snippet.title, 80), items, total: Math.max(total, items.length) };
  } catch (e) { return e.status === 403 ? { error: 'YouTube is busy. Try again later, or paste a song list.', status: 503 } : CLOSED; }
}
async function spotifyApi(env, id) { // used when the owner has a Spotify developer app
  const t = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { authorization: 'Basic ' + btoa(env.SPOTIFY_CLIENT_ID + ':' + env.SPOTIFY_CLIENT_SECRET), 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials' }).then(r => r.json());
  const get = async path => { const r = await fetch('https://api.spotify.com/v1/playlists/' + id + path, { headers: { authorization: 'Bearer ' + t.access_token } }); return r.ok ? r.json() : null; };
  const [p, one] = await Promise.all([get('?fields=name'), get('/items?limit=100&offset=0')]); if (!one) return null; // 404: a list made by Spotify itself
  const more = []; for (let i = 100; i < Math.min(one.total || 0, MAX); i += 100) more.push(get('/items?limit=100&offset=' + i));
  const pages = [one, ...await Promise.all(more)]; if (pages.some(x => !x)) return null;
  const items = pages.flatMap(x => x.items || []).map(i => i.item || i.track).filter(x => x && x.name && x.type !== 'episode').map(x => ({ t: s(x.name), a: s((x.artists || []).map(y => y.name).join(', ')), d: Math.round((x.duration_ms || 0) / 1000) }));
  return { name: s((p || {}).name, 80), items, total: one.total || items.length };
}
// the small player page lists up to 100 songs; the full page only 30
export function readEmbed(html) {
  const raw = script(html, 'id="__NEXT_DATA__"'), e = raw && ((((JSON.parse(raw).props || {}).pageProps || {}).state || {}).data || {}).entity; if (!e || !Array.isArray(e.trackList)) return null;
  const items = e.trackList.map(x => ({ t: s(x.title), a: s(String(x.subtitle || '').replace(/\s+/g, ' ')), d: Math.round((+x.duration || 0) / 1000) })).filter(x => x.t);
  return { name: s(e.name || e.title, 80), items, total: items.length };
}
async function spotifyPages(id) {
  const get = async (path, read) => { try { const w = await page('https://open.spotify.com/' + path + id); return w.ok ? read(await w.text()) : null; } catch { return null; } };
  const a = await get('embed/playlist/', readEmbed); if (a && a.items.length && a.items.length < 100) return a;
  const b = await get('playlist/', readSpotify); return a && a.items.length ? { ...a, total: Math.max(a.total, (b || {}).total || 0) } : b;
}
async function readDeezer(id) { // Deezer's open API: no key, 100 songs a page
  const get = async p => { const r = await fetch('https://api.deezer.com/playlist/' + id + p, { headers: { 'user-agent': UA } }), j = await r.json(); return r.ok && !j.error ? j : null; };
  const p = await get(''), items = []; if (!p) return null;
  for (let i = 0; i < Math.min(p.nb_tracks || 0, MAX); i += 100) { const l = ((await get(`/tracks?limit=100&index=${i}`)) || {}).data || []; if (!l.length) break; items.push(...l); }
  return { name: s(p.title, 80), items: items.map(x => ({ t: s(x.title), a: s((x.artist || {}).name), d: +x.duration || 0 })).filter(x => x.t), total: p.nb_tracks || items.length };
}
async function readAudius(path) { // Audius' open API: these are songs Niche plays already, so no search is needed
  const [who, slug] = path.split('/'), p = [].concat(await audius('/playlists/by_permalink/' + encodeURIComponent(who) + '/' + encodeURIComponent(decodeURIComponent(slug))))[0]; if (!p || p.is_private || p.is_delete) return null;
  const items = (p.tracks || []).map(x => ({ t: s(x.title), a: s((x.user || {}).name), d: +x.duration || 0, tr: normTrack(x) || undefined })).filter(x => x.t);
  return { name: s(p.playlist_name, 80), items, total: Math.max(p.track_count || 0, items.length) };
}
async function readListenBrainz(id) { // open API of the MetaBrainz Foundation
  const r = await fetch('https://api.listenbrainz.org/1/playlist/' + id, { headers: { 'user-agent': UA } }); if (!r.ok) return null;
  const p = readJspf((await r.json()).playlist || {}); return { ...p, total: p.items.length };
}
const plain = x => s(String(x || '').replace(/<[^>]*>/g, '').replace(/&#x([0-9a-f]{1,6});|&#(\d{1,7});/gi, (m, a, b) => { const c = a ? parseInt(a, 16) : +b; return c <= 0x10ffff ? String.fromCodePoint(c) : ''; }).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
export function readTidal(html) { // Tidal's small player page: the first 50 songs, with no count of the rest
  const slot = (x, n) => (new RegExp('slot="' + n + '"[^>]*>([\\s\\S]*?)</(?:span|time)>').exec(x) || [])[1];
  const items = html.split('<list-item ').slice(1).map(x => ({ t: plain(slot(x, 'title')), a: plain(String(slot(x, 'artist') || '').replace(/<\/a>\s*<a/g, '</a>, <a')), d: String(slot(x, 'duration') || '').split(':').reduce((n, v) => n * 60 + (+v || 0), 0) })).filter(x => x.t);
  return items.length ? { name: plain((/class="media-album"[^>]*>([\s\S]*?)<\/h1>/.exec(html) || [])[1]).slice(0, 80), items, total: items.length, ...(items.length >= 50 ? { cut: 1 } : {}) } : null;
}
export async function names(env, url) {
  let l = linkKind(url);
  for (let i = 0; l && l.kind === 'short' && i < 3; i++) { const r = await fetch(l.url, { redirect: 'manual', headers: { 'user-agent': UA } }), to = r.headers.get('location'); l = to ? linkKind(new URL(to, l.url).href) : null; }
  if (!l || !l.kind || l.kind === 'short') return { error: BADLINK, status: 400 };
  let r = null;
  if (l.kind === 'youtube') r = await readYoutube(env, l.id);
  else if (l.kind === 'tidal') r = await page('https://embed.tidal.com/playlists/' + l.id).then(async w => w.ok ? readTidal(await w.text()) : null).catch(() => null);
  else if (l.kind === 'audius') r = await readAudius(l.path).catch(() => null);
  else if (l.kind === 'listenbrainz') r = await readListenBrainz(l.id).catch(() => null);
  else if (l.kind === 'deezer') r = await readDeezer(l.id).catch(() => null);
  else {
    if (l.kind === 'spotify' && env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET) r = await spotifyApi(env, l.id).catch(() => null);
    if (!r && l.kind === 'spotify') r = await spotifyPages(l.id);
    else if (!r) { const w = await page(l.url).catch(() => null), html = w && w.ok ? await w.text() : ''; try { r = html && readApple(html); } catch { r = null; } }
  }
  if (!r) return CLOSED; if (r.error) return r;
  return r.items.length ? { from: l.kind, name: r.name, items: r.items.slice(0, MAX), total: r.total, ...(r.cut ? { cut: 1 } : {}) } : CLOSED;
}

const parse = j => { try { return JSON.parse(j); } catch { return null; } };
const marks = l => l.map(() => '?').join(',');
const vidTrack = it => ({ id: 'yt' + it.vid, yt: it.vid, t: s(it.t), a: s(it.a, 120) || 'YouTube', aid: it.ch ? 'yc' + it.ch : '', art: 'https://i.ytimg.com/vi/' + it.vid + '/hqdefault.jpg', d: it.d || 0, g: '', m: '', tags: [] });
const best = (want, l) => l.filter(t => sameSong(want, t)).map(t => [(want.d && t.d ? Math.min(60, Math.abs(want.d - t.d)) : 30) + (songKey(want.t) === songKey(t.t) ? 0 : 20), t]).sort((x, y) => x[0] - y[0]).map(x => x[1])[0] || null;
// an artist's own channels: Wikidata (joined on the Deezer artist id, no key), else handle guesses; plus their VEVO channel
export const soon = (url, o = {}) => fetch(url, { ...o, headers: { 'user-agent': UA, ...(o.headers || {}) }, signal: AbortSignal.timeout(5000) }).then(r => r.ok ? r.json() : null).catch(() => null);
async function wikiChannels(list) { // [[key, name]] -> Map key -> [channel ids]
  const ids = new Map(), out = new Map();
  await Promise.all(list.map(async ([k, n]) => { const j = await soon('https://api.deezer.com/search/artist?limit=5&q=' + encodeURIComponent(n)), a = ((j || {}).data || []).filter(x => nameKey(x.name) === k).sort((x, y) => y.nb_fan - x.nb_fan)[0]; if (a) ids.set(String(a.id), k); }));
  if (!ids.size) return out;
  const q = 'SELECT ?d ?y WHERE { VALUES ?d {' + [...ids.keys()].map(x => '"' + x + '"').join(' ') + '} ?i wdt:P2722 ?d; wdt:P2397 ?y. }', j = await soon('https://query.wikidata.org/sparql?query=' + encodeURIComponent(q), { headers: { accept: 'application/sparql-results+json' } });
  for (const b of (((j || {}).results || {}).bindings) || []) { const k = ids.get(b.d.value); if (k && HIT_CH.test(b.y.value)) out.set(k, [...(out.get(k) || []), b.y.value].slice(0, 2)); }
  return out;
}
// the 50 most played videos and up to 150 uploads of an artist; kept 25 days, so the next import is free
const LF = { part: 'snippet', maxResults: 50, fields: 'nextPageToken,items/snippet(title,resourceId/videoId)' };
async function artistVideos(env, an, known) {
  const chs = [...(known || [])], hn = an.replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ł/g, 'l').replace(/đ/g, 'd'); // handles are plain letters: BØRNS -> borns
  if (chs.length < 2 && /^[a-z0-9]{2,30}$/.test(hn)) for (const h of chs.length ? [hn + 'vevo'] : [hn, hn + 'music', hn + 'vevo']) {
    const c = ((await yt(env, 'channels', { part: 'snippet,statistics', forHandle: h, fields: 'items(id,snippet/title,statistics/subscriberCount)' })).items || [])[0];
    if (c && nameKey(c.snippet.title) === an && (+c.statistics.subscriberCount || 0) >= 200 && !chs.includes(c.id)) chs.push(c.id);
  }
  const l = new Map(), take = (ch, r) => { for (const x of r.items || []) l.set(x.snippet.resourceId.videoId, [x.snippet.resourceId.videoId, x.snippet.title.slice(0, 120), ch]); return r.nextPageToken; };
  const get = (id, tok) => yt(env, 'playlistItems', { ...LF, playlistId: id, ...(tok ? { pageToken: tok } : {}) }).catch(e => { if (e.status === 404) return {}; throw e; });
  for (const [n, ch] of chs.slice(0, 2).entries()) { const [a, b] = await Promise.all([get('UULP' + ch.slice(2)), get('UU' + ch.slice(2))]); take(ch, a); const tok = take(ch, b); if (tok && !n) take(ch, await get('UU' + ch.slice(2), tok)); }
  const v = { ch: chs, l: [...l.values()] };
  await env.DB.prepare('INSERT OR REPLACE INTO imp(k, j, t) VALUES(?,?,?)').bind('av|' + an, JSON.stringify(v), Date.now()).run();
  return v;
}
// videos of this artist with the wanted title. The long-word check first: cleaning hundreds of titles costs too much CPU.
export function pick(want, name, l) {
  const low = x => String(x).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase(), w = low(want).replace(/[([].*$/, '').split(/[^\p{L}\p{N}]+/u).sort((x, y) => y.length - x.length)[0] || '';
  return l.filter(y => low(y[1]).includes(w) && !/#?shorts\b/i.test(y[1])).map(y => ({ vid: y[0], t: s(cleanSong(y[1], name).t), a: name, ch: y[2] })).filter(y => sameTitle(want, y.t)).slice(0, 6);
}
export const first = x => artistsOf(x.a)[0] || '';
// one YouTube search per call for a song no channel list had. Official places only: the artist's own channel, a Topic channel (made by YouTube)
// with their name in it ("Alvin And The Chipmunks - Topic"), or a VEVO channel whose title names them ("WondalandVEVO": "Janelle Monáe, Jidenna - Yoga")
// A Topic video also says who plays: "Provided to YouTube by Label Song · Artist · Other artist Album" (the channel can be another artist on the song).
export function credited(names, text) {
  if (!/^Provided to YouTube by /.test(text || '')) return false;
  return text.split(' · ').slice(1).some(p => { let k = ''; return p.split(/\s+/).slice(0, 8).some(w => names.includes(k += nameKey(w))); });
}
export function official(names, i) {
  const by = nameKey(i.by); if (names.includes(by)) return true;
  if (/ - Topic$/.test(i.by)) return names.some(n => n.length >= 8 && by.includes(n)) || credited(names, i.about);
  return /VEVO$/.test(i.by) && / [-–—] /.test(i.title) && splitArtists(cleanSong(i.title, i.by).a).some(n => names.includes(n));
}
// -> { l: official videos of these artists, for the store; hits: the wanted song; tp, own: the artist's Topic and own channel when seen }
async function searchSong(env, x, tp) {
  // "klutz!!!!!!" finds nothing: words only. 50 results cost the same as 10, and the other songs help later imports
  const n = first(x), k = nameKey(n), names = splitArtists(x.a), say = q => q.replace(/[^\p{L}\p{M}\p{N}'’&$]+/gu, ' ').trim(), r = await yt(env, 'search', { part: 'snippet', type: 'video', videoCategoryId: '10', videoEmbeddable: 'true', maxResults: 50, ...(tp ? { q: say(x.t) || x.t, channelId: tp } : { q: say(n + ' ' + x.t) || x.t }), fields: 'items(id/videoId,snippet(title,description,channelTitle,channelId))' });
  const l = (r.items || []).map(i => ({ vid: i.id.videoId, title: plain(i.snippet.title), by: plain(i.snippet.channelTitle), ch: i.snippet.channelId, about: plain(i.snippet.description) })).filter(i => official(names, i)), at = re => (l.find(i => nameKey(i.by) === k && re.test(i.by)) || {}).ch || '';
  return { l: l.filter(i => official([k], i)).map(i => [i.vid, i.title.slice(0, 120), i.ch]), hits: l.map(i => ({ vid: i.vid, t: s(cleanSong(i.title, i.by).t), a: n, ch: i.ch })).filter(i => sameTitle(x.t, i.t)).slice(0, 8), tp: at(/ - Topic$/), own: at(/^(?!.* - Topic$)/) };
}
// items: up to 6 { t, a, d, vid } (the app sends 4). Answer: one track or null for each. (Small groups keep each call inside the free plan's limits.)
export async function find(env, list, keep = ASK) { // keep: searches of the day to leave for others
  const items = (Array.isArray(list) ? list : []).slice(0, 6).map(x => ({ t: s(x && x.t), a: s(x && x.a), d: Math.max(0, Number(x && x.d) || 0), vid: VID.test((x && x.vid) || '') ? x.vid : '' })), out = items.map(x => x.vid ? vidTrack(x) : null);
  const open = () => items.map((x, i) => [x, i]).filter(([x, i]) => !out[i] && x.t), put = (i, t) => { if (t) out[i] = t; };
  // 1) songs we already list
  const ans = [...new Set(open().flatMap(([x]) => splitArtists(x.a)))].slice(0, 30);
  if (ans.length) {
    const l = (await env.DB.batch([bookOf(env, ans), env.DB.prepare('SELECT j FROM hits WHERE an IN (' + marks(ans) + ') LIMIT 300').bind(...ans)])).flatMap(r => r.results).map(r => parse(r.j)).filter(Boolean);
    for (const [x, i] of open()) put(i, best(x, l));
  }
  // 2) Audius, only when the artist is the same
  await Promise.all(open().map(async ([x, i]) => put(i, best(x, await audius('/tracks/search', { query: (x.a.split(',')[0] + ' ' + x.t).trim().slice(0, 100), limit: 5 }).then(normList).catch(() => [])))));
  // 3) the artists' own YouTube channels, then a search
  const left = open().filter(([x]) => x.a), who = x => artistsOf(x.a).slice(0, 3), name = new Map(), key = x => missKey(nameKey(first(x)), songKey(x.t)), looked = new Set(), rows = new Set();
  for (const n of [0, 1, 2]) for (const [x] of left) { const a = who(x)[n], k = nameKey(a); if (k && !name.has(k)) name.set(k, a); }
  if (name.size && env.YOUTUBE_API_KEY) try {
    const ks = [...name.keys()], ms = left.map(([x]) => key(x)), [c, h, m] = await env.DB.batch([env.DB.prepare('SELECT k, j FROM imp WHERE t > ? AND k IN (' + marks(ks) + ')').bind(Date.now() - 25 * DAY, ...ks.map(k => 'av|' + k)), env.DB.prepare('SELECT an, ch FROM hitch WHERE an IN (' + marks(ks) + ')').bind(...ks), env.DB.prepare('SELECT k, j FROM imp WHERE k IN (' + marks(ms) + ')').bind(...ms)]);
    const have = new Map(c.results.map(r => [r.k.slice(3), parse(r.j)])), known = new Map(h.results.map(r => [r.an, [r.ch]])), old = new Set(m.results.filter(r => Date.now() - ((parse(r.j) || {}).s || 0) < WAIT).map(r => r.k)); for (const r of m.results) rows.add(r.k);
    const look = x => { for (const n of who(x)) { const v = have.get(nameKey(n)), l = v ? pick(x.t, n, v.l) : []; if (l.length) return l; } return []; };
    // read the channel of the first artist we know nothing about; the second artist's turn comes when the first one does not have the song
    const need = [...new Set(left.filter(([x]) => !look(x).length).map(([x]) => who(x).map(nameKey).find(k => k && !have.get(k))).filter(Boolean))].slice(0, 4);
    if (need.length && await spend(env, need.length * 7)) {
      const wiki = await wikiChannels(need.filter(k => !known.has(k)).map(k => [k, name.get(k)]));
      await Promise.all(need.map(async k => have.set(k, await artistVideos(env, k, known.get(k) || wiki.get(k)).catch(() => null))));
    }
    const cand = left.map(([x, i]) => [x, i, look(x)]);
    let n = need.length > 2 ? 1 : 2; // each call may only make so many requests
    for (const y of cand) {
      if (y[2].length || old.has(key(y[0]))) continue;
      if (n-- < 1 || !await searchOk(env, keep)) break;
      const k = nameKey(first(y[0])); let v = have.get(k); const r = await searchSong(env, y[0], (v || {}).tp).catch(e => { console.log('search', String(e)); return null; }); if (!r) break;
      looked.add(key(y[0]));
      if (v) { // now we know more of the artist's songs and channels: the next import needs no search for them
        if (r.own && !(v.ch || []).length && await spend(env, 5)) v = await artistVideos(env, k, [r.own]).catch(() => null) || v;
        const has = new Set(v.l.map(z => z[0])), more = r.l.filter(z => !has.has(z[0]));
        if (more.length || (r.tp && !v.tp)) { v = { ...v, tp: v.tp || r.tp, l: [...more, ...v.l].slice(0, 500) }; await env.DB.prepare('UPDATE imp SET j = ? WHERE k = ?').bind(JSON.stringify(v), 'av|' + k).run(); }
        have.set(k, v);
      }
      y[2] = r.hits; for (const z of cand) if (!z[2].length) z[2] = look(z[0]);
    }
    const ids = [...new Set(cand.flatMap(y => y[2].map(z => z.vid)))].slice(0, 50);
    if (ids.length) {
      const ok = new Map(((await yt(env, 'videos', { part: 'status,contentDetails', id: ids.join(','), maxResults: 50, fields: VF })).items || []).filter(playable).map(v => [v.id, secs(v.contentDetails.duration)]));
      for (const [x, i, l] of cand) put(i, best(x, l.filter(y => ok.get(y.vid) >= 60 && ok.get(y.vid) <= 1200).map(y => vidTrack({ ...y, d: ok.get(y.vid) }))));
    }
  } catch (e) { console.log('import youtube', String(e)); }
  // 4) still missing: ask the daily job to look (song names only, never who asked)
  const miss = open().map(([x]) => ({ an: nameKey(first(x)), k: songKey(x.t), t: x.t, a: x.a, d: x.d, s: looked.has(key(x)) ? Date.now() : 0 })).filter(x => x.an && x.k && x.an.length <= 60 && x.k.length <= 80), done = left.filter(([x, i]) => out[i] && rows.has(key(x))).map(([x]) => key(x));
  const ops = miss.map(x => env.DB.prepare("INSERT INTO imp(k, j, t) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET t = excluded.t, j = CASE WHEN json_extract(excluded.j, '$.s') > 0 THEN excluded.j ELSE json_set(excluded.j, '$.s', COALESCE(json_extract(imp.j, '$.s'), 0)) END").bind(missKey(x.an, x.k), JSON.stringify({ t: x.t, a: x.a, d: x.d, s: x.s }), Date.now())); // s: when a search last failed
  if (done.length) ops.push(env.DB.prepare('DELETE FROM imp WHERE k IN (' + marks(done) + ')').bind(...done)); // found now
  if (ops.length) await env.DB.batch(ops).catch(e => console.log('miss', String(e)));
  return out;
}
export const tidy = env => env.DB.prepare('DELETE FROM imp WHERE t < ?').bind(Date.now() - 28 * DAY).run(); // YouTube data is refreshed or dropped within 30 days
