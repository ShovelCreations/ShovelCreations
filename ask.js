// "Find it when asked": a search Niche has no song for. Deezer's open search turns the words into real songs, find() looks on the artist's own YouTube channel,
// and what it finds goes into the song book. Answers are kept, so the same question is free the next time.
import { nameKey, topicGenre } from './app/core.js';
import { fits, songKey } from './app/moves.js';
import { find, first, soon, spend, yt } from './moves.js';
import { without } from './trim.js';

const ASKS = 200, SEARCHES = 20, FOUND = 20 * 864e5, MISSED = 12 * 36e5; // ASKS: new questions a day for everyone (about 9 YouTube units each, out of the 3,000 imports may use); SEARCHES: YouTube searches a day, for artists whose channel we do not know
const FAKE = /karaoke|tribute|made (famous|popular)|in the style of|slowed|sped up|nightcore|\b8d\b|instrumental|[([][^)\]]*\bcover\b/i, REMIX = /remix|\bmix\b|\bflip\b|\blive\b|acoustic/i;

// Deezer rows [{ t, a, d, aid, id }] -> the few songs the words really mean. An artist's name alone gives four of their songs.
export function choose(q, rows) {
  const an = nameKey(q), ok = (r, re) => re.test(q) || !re.test(r.t + ' ' + r.a), seen = new Set();
  const real = rows.filter(r => r.t && r.a && ok(r, FAKE)), own = real.filter(r => nameKey(r.a) === an), hit = own.length ? own : real.filter(r => fits(q, r)), clean = hit.filter(r => ok(r, REMIX));
  return (clean.length ? clean : hit).filter(r => { const k = nameKey(r.a) + '|' + songKey(r.t); return !seen.has(k) && seen.add(k); }).slice(0, own.length ? 4 : 2);
}
async function meant(q) {
  const j = await soon('https://api.deezer.com/search?limit=25&q=' + encodeURIComponent(q)); if (!j || !Array.isArray(j.data)) return null;
  const rows = j.data.map(x => ({ t: String(x.title || ''), a: String((x.artist || {}).name || ''), d: +x.duration || 0, aid: +(x.artist || {}).id || 0, id: +x.id || 0 })), l = choose(q, rows); if (l.length) return l;
  // "yoga jidenna": Deezer lists it under Janelle Monáe only, so ask who else is on the songs whose title is in the words
  const near = rows.filter(r => r.id && fits(r.t, { t: q, a: '' })).slice(0, 3);
  const more = await Promise.all(near.map(async r => { const x = await soon('https://api.deezer.com/track/' + r.id); return { ...r, a: [r.a, ...((x || {}).contributors || []).map(c => c.name)].filter((n, i, s) => n && s.indexOf(n) === i).join(', ') }; }));
  return choose(q, more);
}
const parse = r => { try { return JSON.parse(r.j); } catch { return null; } };
// -> { tracks, known } known: it is a real song, so the daily job keeps looking; busy: could not look now
export async function ask(env, words) {
  const q = String(words || '').trim().slice(0, 100), key = 'q|' + nameKey(q).slice(0, 80); if (key.length < 5) return { tracks: [] };
  const had = await env.DB.prepare('SELECT j, t FROM imp WHERE k = ?').bind(key).first(), old = had && parse(had);
  if (old && Date.now() - had.t < (old.length ? FOUND : MISSED)) return { tracks: old, known: true };
  const want = await meant(q); if (!want) return { tracks: [], busy: true }; if (!want.length) return { tracks: [] };
  if (!await spend(env, 1, 'ask|', ASKS)) return { tracks: [], busy: true };
  const got = (await find(env, want, ['asks|', SEARCHES])).map((t, i) => [t, want[i]]).filter(([t]) => t), fresh = got.filter(([t]) => t.yt && t.p === undefined);
  if (fresh.length) await about(env, fresh).catch(e => console.log('ask', String(e)));
  const tracks = [...new Map(got.map(([t]) => [t.id, t])).values()];
  await env.DB.prepare('INSERT OR REPLACE INTO imp(k, j, t) VALUES(?,?,?)').bind(key, JSON.stringify(tracks), Date.now()).run();
  return { tracks, known: true };
}
// views, genre and fans of new finds, then into the song book. A song the clean-up dropped still plays, but does not come back into the lists.
async function about(env, fresh) {
  const chs = [...new Set(fresh.map(([t]) => t.aid.slice(2)).filter(Boolean))], aids = [...new Set(fresh.map(([, w]) => w.aid).filter(Boolean))]; await spend(env, 2);
  const [v, c, ...fans] = await Promise.all([yt(env, 'videos', { part: 'statistics,topicDetails', id: fresh.map(([t]) => t.yt).join(','), fields: 'items(id,statistics/viewCount,topicDetails/topicCategories)' }),
    yt(env, 'channels', { part: 'statistics', id: chs.join(','), fields: 'items(id,statistics/subscriberCount)' }), ...aids.map(id => soon('https://api.deezer.com/artist/' + id))]);
  const vs = new Map((v.items || []).map(x => [x.id, x])), subs = new Map((c.items || []).map(x => [x.id, +x.statistics.subscriberCount || 0])), fan = new Map(fans.filter(Boolean).map(x => [x.id, +x.nb_fan || 0]));
  for (const [t, w] of fresh) { const x = vs.get(t.yt) || {}; t.p = +(x.statistics || {}).viewCount || 0; t.g = topicGenre((x.topicDetails || {}).topicCategories); t.f = Math.max(subs.get(t.aid.slice(2)) || 0, fan.get(w.aid) || 0); if (!t.f || t.f > 1e6) t.hit = 1; }
  const rows = (await without(env, fresh.filter(([t]) => t.aid && vs.has(t.yt)), ([t]) => t.yt)).map(([t, w]) => [nameKey(first(w)), songKey(w.t), t]).filter(([a, k]) => a && k && a.length <= 80 && k.length <= 80);
  if (rows.length) await env.DB.batch(rows.map(([a, k, t]) => env.DB.prepare("INSERT OR IGNORE INTO songs(an, k, id, ch, tag, n, f, j, t) VALUES(?,?,?,?,'',1,?,?,?)").bind(a, k, t.yt, t.aid.slice(2), t.f, JSON.stringify(t), Date.now())));
}
