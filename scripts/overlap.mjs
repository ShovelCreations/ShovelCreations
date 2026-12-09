// Two home visits with the same taste: how many of the top 10 "Made for you" songs repeat?
import { rankRecs, emptyData } from '../app/core.js';
const B = process.env.BASE_URL || 'https://niche-app.zingerergie.workers.dev';
const d = emptyData(); d.genres = ['Electronic', 'Hip-Hop/Rap'];
const visit = async r => {
  const ts = await (await fetch(`${B}/api/m/recs?g=${encodeURIComponent(d.genres.join(','))}&a=&r=${r}`)).json();
  return rankRecs(ts.tracks || ts, d, 40, { fresh: true, jitter: 2.5 }).slice(0, 10).map(t => t.id);
};
const r1 = Math.floor(Math.random() * 12), r2 = (r1 + 1 + Math.floor(Math.random() * 11)) % 12;
const [a, b] = await Promise.all([visit(r1), visit(r2)]);
const same = a.filter(id => b.includes(id)).length;
console.log(JSON.stringify({ r1, r2, visit1: a, visit2: b, overlapOf10: same }));
