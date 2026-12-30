// Moving playlists in and out of Niche. Pure helpers (no DOM), shared by the app and the Worker. Tested in tests/moves.test.mjs.
import { nameKey, cleanSong, LIMITS } from './core.js';

const BOM = String.fromCharCode(0xfeff);
// one key per song: "Numb (Official Video) [feat. X] - Remastered 2011" and "Numb" are the same song
const TAIL = /\s+[-–—]\s+[^-–—]*\b(remaster(ed)?|radio edit|single version|album version|original mix|mono|stereo|deluxe|from .*|bonus track|live|acoustic|demo|remix|cover|instrumental|edit|mix|version)\b.*$/i;
export const songKey = t => { const s = String(t || ''), base = s.replace(/\s+[|｜]\s.*$/, '').replace(/\s*[([][^)\]]*[)\]]/g, ' ').replace(TAIL, '').replace(/\s+(ft|feat|featuring)\b\.?\s.*$/i, ''); return nameKey(base) || nameKey(s); };
const KINDS = [/remix|bootleg|\bflip\b|mashup/i, /\bcover\b|tribute|made famous|in the style of/i, /karaoke|instrumental/i, /slowed|sped up|nightcore|8d audio|reverb/i];
const SOFT = [/\blive\b/i, /acoustic|unplugged/i, /\bdemo\b/i, /reaction|tutorial|lesson|teaser|trailer|snippet|preview|behind the scenes|making of/i, /[([](?!original|radio|extended|stereo|mono|album|single|final|main|full|new|\d)[^)\]]*\bmix[)\]]/i]; // the last one: somebody else's mix
export const splitArtists = a => { const s = String(a || ''); return [...new Set([s, ...s.split(/\s*(?:[,;&]|\bfeat\.?|\bft\.?|\bx\b|\bwith\b|\band\b)\s*/i)].map(nameKey).filter(Boolean))].slice(0, 5); };
// "Above & Beyond feat. Zoë Johnston, X" -> each artist as written, the main one first. Names that hold a comma stay whole.
const COMMA = /tyler, the creator|earth, wind & fire|blood, sweat & tears|emerson, lake & palmer|crosby, stills(, nash)?( & (nash|young))?|\d,\d{3}\b/gi;
export const artistsOf = a => String(a || '').replace(COMMA, m => m.replace(/,/g, '¤')).split(/\s*[,;]\s*|\s+[([]?(?:feat|ft|featuring)\b\.?\s+/i).map(x => x.replace(/¤/g, ',').trim()).filter(Boolean);
export function sameTitle(want, got) {
  const x = songKey(want), y = songKey(got); if (!x || !y) return false;
  if (KINDS.some(r => r.test(want) !== r.test(got)) || SOFT.some(r => r.test(got) && !r.test(want))) return false;
  const [s, l] = x.length < y.length ? [x, y] : [y, x];
  return x === y || (s.length >= 6 && l.startsWith(s) && s.length / l.length >= 0.6);
}
// want and got = { t, a }; with no artist to check, the whole line has to be in the song's own words
export function sameSong(want, got) {
  if (!want.a) { const all = nameKey(got.a) + '|' + nameKey(got.t), w = String(want.t).split(/\s+/).map(nameKey).filter(Boolean); return w.length > 0 && w.every(x => all.includes(x)) && KINDS.every(r => r.test(want.t) === r.test(got.t)) && (songKey(want.t) === songKey(got.t) || w.join('').length >= nameKey(got.t).length * 0.8); }
  const a = splitArtists(want.a), b = splitArtists(got.a);
  return a.some(x => b.includes(x)) && sameTitle(want.t, got.t);
}

// every word of a search is in the song's name or its artist ("misery pupsies"); the end of a long word may be missing
const words = s => String(s || '').normalize('NFKD').replace(/\p{M}|['’‘]/gu, '').replace(/\$/g, 's').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
export function fits(q, got) { const w = words(q), all = words(got.t + ' ' + got.a); return w.length > 0 && w.every(x => all.some(y => y === x || (x.length >= 4 && y.startsWith(x)))); }

// which service a pasted link belongs to
export function linkKind(url) {
  let u; try { u = new URL(String(url).trim().replace(/^(?!https?:)(?=[\w.-]+\.[a-z]{2,}\/)/i, 'https://')); } catch { return null; }
  const h = u.hostname.toLowerCase(), id = (u.pathname.match(/\/playlist\/([A-Za-z0-9]{10,40})/) || [])[1], list = u.searchParams.get('list');
  if (h === 'open.spotify.com' && id) return { kind: 'spotify', id };
  if (/^(spotify\.link|spotify\.app\.link)$/.test(h)) return { kind: 'short', url: 'https://' + h + u.pathname + u.search };
  if (/^(music\.|embed\.music\.)?apple\.com$/.test(h) && /^\/[a-z]{2}\/(playlist|album)\/[^?#]{3,300}$/i.test(u.pathname)) return { kind: 'apple', url: 'https://music.apple.com' + u.pathname };
  const dz = /^\/(?:[a-z]{2}\/)?playlist\/(\d{1,20})/.exec(u.pathname);
  if (/^(www\.)?deezer\.com$/.test(h) && dz) return { kind: 'deezer', id: dz[1] };
  const td = /\/playlist\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/i.exec(u.pathname);
  if (/^((www|listen|embed)\.)?tidal\.com$/.test(h) && td) return { kind: 'tidal', id: td[1].toLowerCase() };
  const au = /^\/([\w.-]{1,40})\/(playlist|album)\/([^/?#]{1,200})\/?$/.exec(u.pathname), lb = /^\/playlist\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/i.exec(u.pathname);
  if (/^(www\.)?audius\.co$/.test(h) && au) return { kind: 'audius', path: au[1] + '/' + au[3] };
  if (/^(www\.)?listenbrainz\.org$/.test(h) && lb) return { kind: 'listenbrainz', id: lb[1].toLowerCase() };
  if (h === 'link.deezer.com') return { kind: 'short', url: 'https://' + h + u.pathname + u.search };
  if (/^((www|m|music)\.)?youtube\.com$|^youtu\.be$/.test(h) && list && /^[A-Za-z0-9_-]{2,60}$/.test(list)) return { kind: 'youtube', id: list.replace(/^VL/, '') };
  return { kind: '' };
}
export const BADLINK = "We can't read that link. Spotify, Apple Music, YouTube Music, Deezer, Tidal, Audius and ListenBrainz playlist links work. From any other app: save the playlist as a CSV file at tunemymusic.com, then tap Choose a file.";
export const isLink = s => /^\s*(https?:\/\/)?[\w.-]+\.[a-z]{2,}\/\S+\s*$/i.test(String(s || ''));

function csvRows(text, sep) { // quotes, doubled quotes and line breaks inside quotes
  const rows = []; let row = [], c = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const x = text[i];
    if (q) { if (x === '"') { if (text[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; continue; }
    if (x === '"' && !c) q = true;
    else if (x === sep) { row.push(c); c = ''; }
    else if (x === '\n' || x === '\r') { if (x === '\r' && text[i + 1] === '\n') i++; row.push(c); c = ''; if (row.some(y => y.trim())) rows.push(row); row = []; }
    else c += x;
  }
  row.push(c); if (row.some(y => y.trim())) rows.push(row);
  return rows;
}
const COL = { t: /^(track ?name|title|song|song ?name|track|name|track title)$/i, a: /^(artist ?names?(\(s\))?|artist ?name\(s\)|artists?|creator|performer)$/i, d: /^(track duration \(ms\)|duration \(ms\)|duration_ms|time|duration)$/i, v: /^(video ?id|youtube ?id|youtube - id)$/i };
// a song list in any shape people have: CSV (Exportify, TuneMyMusic, Soundiiz, ours), Apple Music's tab text, or "Artist - Title" lines
export function parseSongs(text, max = LIMITS.perList) {
  text = String(text || ''); if (text[0] === BOM) text = text.slice(1);
  const first = text.split(/\r?\n|\r/, 1)[0], sep = first.includes('\t') ? '\t' : first.split(';').length > first.split(',').length ? ';' : ',';
  const head = csvRows(first, sep)[0] || [], at = k => head.findIndex(h => COL[k].test(h.trim())), it = at('t'), ia = at('a');
  if (it >= 0 && ia >= 0) {
    const id = at('d'), iv = at('v'), ms = id >= 0 && /ms/i.test(head[id]);
    return csvRows(text, sep).slice(1).map(r => {
      const o = { t: (r[it] || '').trim().slice(0, 200), a: (r[ia] || '').trim().slice(0, 200) }, d = id >= 0 ? String(r[id] || '').trim() : '', v = iv >= 0 ? (r[iv] || '').trim() : '';
      if (/^\d+$/.test(d)) o.d = Math.round(ms ? d / 1000 : +d); else if (/^\d+:\d\d$/.test(d)) o.d = d.split(':').reduce((s, x) => s * 60 + +x, 0);
      if (/^[A-Za-z0-9_-]{11}$/.test(v)) o.vid = v;
      return o;
    }).filter(o => o.t).slice(0, max);
  }
  return text.split(/\r?\n/).map(l => l.replace(/^\s*\d+[.)]\s+/, '').trim()).filter(Boolean).slice(0, max).map(l => {
    const m = l.split(/\s+[-–—]\s+/), x = m.length >= 2 ? { a: m[0].trim(), t: m.slice(1).join(' - ').trim() } : { a: '', t: l };
    return { t: x.t.slice(0, 200), a: x.a.slice(0, 200) };
  });
}
// other playlist files: M3U, PLS, XSPF, JSPF (open formats) and the JSON files Spotify sends when you ask for your data
const cut = (x, n = 200) => String(x ?? '').trim().slice(0, n);
const line = x => { const m = cut(x, 400).split(/\s+[-–—]\s+/); return m.length > 1 ? { a: cut(m[0]), t: cut(m.slice(1).join(' - ')) } : { a: '', t: cut(m[0]) }; };
const stem = x => { let p = cut(x, 2000).split(/[\\/]/).pop().replace(/\.\w{2,4}$/, ''); try { p = decodeURIComponent(p); } catch { /* a plain % in the name */ } return p.replace(/^\d{1,3}[\s._-]+(?=\D)/, ''); };
const unxml = x => String(x || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (m, a) => a.replace(/&/g, '&amp;')).replace(/&#x([0-9a-f]{1,6});|&#(\d{1,7});/gi, (m, a, b) => { const c = a ? parseInt(a, 16) : +b; return c <= 0x10ffff ? String.fromCodePoint(c) : ''; }).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const tag = (x, n) => unxml((new RegExp('<' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + n + '>', 'i').exec(x) || [])[1]);
const row = (t, a, ms) => ({ t: cut(t), a: cut(a), ...(+ms > 0 ? { d: Math.round(ms / 1000) } : {}) });
export const readJspf = p => ({ name: cut(p.title, 80), items: (Array.isArray(p.track) ? p.track : []).map(x => row((x || {}).title, (x || {}).creator, (x || {}).duration)).filter(x => x.t) });
function jsonLists(j) {
  if (j && j.playlist && !Array.isArray(j.playlist)) return [readJspf(j.playlist)];
  if (j && Array.isArray(j.playlists)) return j.playlists.map(p => ({ name: cut((p || {}).name, 80), items: (Array.isArray((p || {}).items) ? p.items : []).map(x => (x || {}).track).filter(Boolean).map(x => row(x.trackName, x.artistName)).filter(x => x.t) }));
  if (j && Array.isArray(j.tracks)) return [{ name: 'Liked songs', items: j.tracks.map(x => row((x || {}).track, (x || {}).artist)).filter(x => x.t) }];
  return [];
}
// any file or pasted text -> [{ name, items }]; a Spotify data file holds many playlists
export function parseLists(text, max = LIMITS.perList) {
  text = String(text || ''); if (text[0] === BOM) text = text.slice(1);
  const head = text.trimStart().slice(0, 400); let l;
  if (/^[{[]\s*["{}\]]/.test(head)) { try { l = jsonLists(JSON.parse(text)); } catch { l = null; } }
  else if (/^#EXTM3U|^#EXTINF:/i.test(head)) {
    const items = []; let name = '', inf = null;
    for (const x of text.split(/\r?\n|\r/).map(y => y.trim()).filter(Boolean)) {
      const e = /^#EXTINF:\s*(-?[\d.]+)[^,]*,(.*)$/i.exec(x), n = /^#PLAYLIST:(.*)$/i.exec(x);
      if (n) name = cut(n[1], 80); else if (e) inf = { ...line(e[2]), ...(+e[1] > 0 ? { d: Math.round(+e[1]) } : {}) };
      else if (x[0] !== '#') { items.push(inf && inf.t ? inf : line(stem(x))); inf = null; }
    }
    l = [{ name, items }];
  } else if (/^\[playlist\]/i.test(head)) {
    const m = new Map(); for (const [, k, n, v] of text.matchAll(/^(File|Title|Length)(\d+)=(.*)$/gim)) m.set(+n, { ...m.get(+n), [k.toLowerCase()]: v.trim() });
    l = [{ name: '', items: [...m].sort((x, y) => x[0] - y[0]).map(([, x]) => ({ ...line(x.title || stem(x.file)), ...(+x.length > 0 ? { d: +x.length } : {}) })) }];
  } else if (/^<(\?xml|playlist)/i.test(head) && /<playlist[\s>]/i.test(text)) {
    l = [{ name: cut(tag(text.split(/<trackList/i)[0], 'title'), 80), items: text.split(/<track(?=[\s>])/i).slice(1).map(x => { const t = tag(x, 'title'), a = tag(x, 'creator'); return t ? row(t, a, tag(x, 'duration')) : line(stem(tag(x, 'location'))); }) }];
  } else { const all = parseSongs(text, 1e4); return all.length ? [{ name: '', items: all.slice(0, max), total: all.length }] : []; }
  return (l || []).map(x => { const items = x.items.filter(y => y.t); return { name: x.name, items: items.slice(0, max), total: items.length }; }).filter(x => x.items.length);
}
// a file's bytes -> text (Apple Music on Windows saves UTF-16)
export function fileText(buf) {
  const b = new Uint8Array(buf), enc = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8';
  return new TextDecoder(enc).decode(b);
}

// ---- out ----
const songsOf = p => [...p.tracks.map(t => ({ ...(t.yt ? cleanSong(t.t, t.a) : { t: t.t, a: t.a }), ...(t.aid && t.a ? { a: t.a } : {}), yt: t.yt || '' })), ...(p.miss || []).map(m => ({ t: m.t, a: m.a, yt: '' }))];
export const toText = p => songsOf(p).map(s => (s.a ? s.a + ' - ' : '') + s.t).join('\n');
const cell = s => { s = String(s || '').replace(/[\r\n]+/g, ' '); if (/^[=+@\t]/.test(s)) s = "'" + s; return /[",]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; // a name that starts like a formula must not run in Excel
export const toCsv = p => BOM + ['Track name,Artist name,Playlist name,YouTube id', ...songsOf(p).map(s => [s.t, s.a, p.name, s.yt].map(cell).join(','))].join('\r\n') + '\r\n';
// YouTube opens up to 50 videos as one list; longer playlists get one link per part
export function ytLinks(p) {
  const ids = [...new Set(p.tracks.map(t => t.yt).filter(x => /^[A-Za-z0-9_-]{11}$/.test(x || '')))], out = [];
  for (let i = 0; i < ids.length; i += 50) out.push('https://www.youtube.com/watch_videos?video_ids=' + ids.slice(i, i + 50).join(','));
  return { links: out, n: ids.length };
}
