// Music source: Audius open API (artists upload and allow streaming through it). Pure helpers + fetchers.
export const API = 'https://api.audius.co/v1';
export const APP = 'niche';
export const GENRES = ['Electronic', 'Hip-Hop/Rap', 'Lo-Fi', 'House', 'Pop', 'R&B/Soul', 'Rock', 'Alternative', 'Ambient', 'Techno', 'Trap', 'Jazz', 'Folk', 'Acoustic', 'Experimental', 'Dubstep', 'Drum & Bass', 'Funk', 'Soundtrack', 'Latin'];

// Audius art lives on many nodes and some are down; route it through our /api/m/art proxy, which tries the mirrors
export function artUrl(art) {
  const m = String((art && (art['480x480'] || art['150x150'])) || '').match(/^https:\/\/([a-z0-9.-]+)\/content\/([a-z0-9]{20,120})\/(480x480|150x150)\.jpg$/i);
  if (!m) return '';
  const hosts = [m[1], ...((art.mirrors || []).map(u => (String(u).match(/^https:\/\/([a-z0-9.-]+)\/?$/i) || [])[1]).filter(Boolean))].slice(0, 5);
  return `/api/m/art/${m[2]}/${m[3]}?h=${hosts.join(',')}`;
}

// Audius gets hundreds of ads a day posted as songs ("Buy Old Gmail Accounts"): drop them and everyone who posts them
const NET = 'gmail|facebook|fb|instagram|ig|tiktok|telegram|twitter|linkedin|tinder|snapchat|discord|apple id|icloud|paypal|cash ?app|payoneer|skrill|stripe|kucoin|binance|bybit|kraken|coinbase|noones|oracle cloud|yelp|trustpilot|google';
const AD = new RegExp(`\\b(?:buy|buying|purchase|purchasing|sell|selling|for sale)\\b.*\\b(?:accounts|acc|followers|subscribers|reviews|licen[cs]es)\\b|\\b(?:buy|buying|purchase)\\b.*\\b(?:${NET})\\b|\\baccounts for sale\\b|\\b(?:${NET})\\b.*\\b(?:accounts?|acc?|reviews|profiles)\\b|\\b(?:aged|verified) (?:${NET})\\b|\\b(?:sites|websites|marketplaces|platforms|places) (?:to|for) (?:buy|purchas|sell)|\\b(?:customer (?:service|support|care)|toll[- ]free|helpline|support) (?:phone )?number\\b|\\bkyc\\b|\\bsmm|seo ?shop|digital marketing|happyscribe|ttsmaker|\\bsperm\\b`, 'i');
export const isAd = (title, artist) => AD.test(title || '') || AD.test(artist || '');

// keep only what the app needs; drop gated or unstreamable tracks
export function normTrack(t) {
  if (!t || !t.id || !t.title || t.is_streamable === false || t.is_stream_gated || t.is_delete || t.is_unlisted || isAd(t.title, t.user && t.user.name)) return null;
  return {
    id: String(t.id), t: String(t.title).slice(0, 200), a: String((t.user && t.user.name) || 'Unknown').slice(0, 120),
    aid: String((t.user && t.user.id) || ''), art: artUrl(t.artwork), d: Number(t.duration) || 0,
    g: t.genre || '', m: t.mood || '', tags: String(t.tags || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 6),
    p: Number(t.play_count) || 0, f: Number(t.user && t.user.follower_count) || 0
  };
}
export const normList = arr => {
  const seen = new Set(), out = [], sellers = new Set((arr || []).filter(x => x && x.user && isAd(x.title, x.user.name)).map(x => String(x.user.id)));
  for (const x of arr || []) { const n = normTrack(x); if (n && !sellers.has(n.aid) && !seen.has(n.id)) { seen.add(n.id); out.push(n); } }
  return out;
};
// the niche rule: no artist over 100k followers, no song over 1M plays, in any discovery feed or the gems catalog
export const MID = { followers: 1e6, plays: 1e7 }; // YouTube finds: small and mid-size artists
export const NICHE = { followers: 100000, plays: 1000000 };
export const isNiche = t => !!t && (t.p || 0) <= NICHE.plays && (t.f || 0) <= NICHE.followers;
export const nicheList = arr => normList(arr).filter(t => isNiche(t) && !(t.d > 0 && t.d < 40) && !/podcast|spoken|audiobook/i.test(t.g)); // under 40 s is a clip or an ad, not a song
export const streamUrl = id => `${API}/tracks/${encodeURIComponent(id)}/stream?app_name=${APP}`;

// radio: same artist + same genre/mood + matching tags, seed first, no repeats, artists spread out
export function mixRadio(seed, pools, max = 40) {
  const seen = new Set([seed.id]), out = [seed], byArtist = {};
  const all = pools.flat().filter(t => t && !seen.has(t.id) && (seen.add(t.id) || true));
  const score = t => (t.g === seed.g ? 2 : 0) + (t.m && t.m === seed.m ? 1 : 0) + t.tags.filter(x => seed.tags.includes(x)).length + (t.aid === seed.aid ? 1.5 : 0);
  all.sort((x, y) => score(y) - score(x));
  for (const t of all) {
    if (out.length >= max) break;
    byArtist[t.aid] = (byArtist[t.aid] || 0) + 1;
    if (byArtist[t.aid] > 3) continue;
    out.push(t);
  }
  return out;
}

export async function audius(path, params = {}) {
  const u = new URL(API + path);
  for (const [k, v] of Object.entries({ ...params, app_name: APP })) if (v !== undefined && v !== '') u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { accept: 'application/json' }, cf: { cacheTtl: path.includes('/search') ? 300 : 900, cacheEverything: true } }); // edge-cache Audius so other users/rotations reuse it
  if (!r.ok) throw new Error('audius ' + r.status);
  return (await r.json()).data;
}

// Jamendo: Creative Commons songs from independent artists (free API key, non-commercial use). Ids get a 'jm' prefix.
const JM_TAG = { 'Hip-Hop/Rap': 'hiphop', 'Lo-Fi': 'lofi', 'R&B/Soul': 'rnb', 'Drum & Bass': 'drumnbass' };
export const jmTag = g => JM_TAG[g] || String(g).toLowerCase().replace(/[^a-z]/g, '');
export const jmGenre = tags => { for (const x of tags || []) { const g = GENRES.find(y => jmTag(y) === x); if (g) return g; } return ''; };
export function jmTrack(t, g = '') {
  if (!t || !t.id || !t.name || !t.audio) return null;
  const tags = ((t.musicinfo && t.musicinfo.tags && t.musicinfo.tags.genres) || []).slice(0, 6);
  return { id: 'jm' + t.id, t: String(t.name).slice(0, 200), a: String(t.artist_name || 'Unknown').slice(0, 120), aid: 'jm' + t.artist_id, art: String(t.image || t.album_image || ''),
    d: Number(t.duration) || 0, g: g || jmGenre(tags), m: '', tags, p: Number(t.stats && t.stats.rate_listened_total) || 0, f: 0 };
}
export const jmList = (arr, g) => (arr || []).map(t => jmTrack(t, g)).filter(isNiche);
export async function jamendo(env, path, params = {}) {
  if (!env.JAMENDO_ID) return []; // no key: the source is simply off
  const u = new URL(`https://api.jamendo.com/v3.0/${path}/`);
  for (const [k, v] of Object.entries({ client_id: env.JAMENDO_ID, format: 'json', include: 'musicinfo stats', audioformat: 'mp32', ...params })) if (v !== undefined && v !== '') u.searchParams.set(k, v);
  const r = await fetch(u, { cf: { cacheTtl: 900, cacheEverything: true } });
  if (!r.ok) throw new Error('jamendo ' + r.status);
  return (await r.json()).results || [];
}
