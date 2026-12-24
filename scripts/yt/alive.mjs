// Drops YouTube finds whose video was deleted, made private or closed to embedding. 1 quota unit per 50 videos (~55 a run). Runs in yt.yml.
const KEY = process.env.YOUTUBE_API_KEY, GEMS = process.env.GEMS_KEY, BASE = process.env.BASE_URL || 'https://niche-app.zingerergie.workers.dev';
if (!KEY || !GEMS) { console.error('need YOUTUBE_API_KEY and GEMS_KEY'); process.exit(1); }
const head = { 'x-gems-key': GEMS, 'x-niche': '1', 'content-type': 'application/json' };
const get = await fetch(BASE + '/api/gems/ytids', { headers: head });
if (!get.ok) { console.error('ids', get.status); process.exit(1); }
const ids = (await get.json()).ids, gone = []; let seen = 0;
for (let i = 0; i < ids.length; i += 50) {
  const part = ids.slice(i, i + 50), r = await fetch('https://www.googleapis.com/youtube/v3/videos?' + new URLSearchParams({ part: 'status', id: part.join(','), maxResults: '50', key: KEY }));
  if (!r.ok) { console.error('videos', r.status); break; } // out of quota: judge only what was really checked
  const ok = new Set(((await r.json()).items || []).filter(v => v.status.embeddable && v.status.privacyStatus !== 'private').map(v => v.id));
  seen += part.length; gone.push(...part.filter(x => !ok.has(x)));
}
if (gone.length > 50 && gone.length > seen / 4) { console.error(`${gone.length} of ${seen} look gone: too many to be true, nothing removed`); process.exit(1); }
for (let i = 0; i < gone.length; i += 500) { const r = await fetch(BASE + '/api/gems/ytgone', { method: 'POST', headers: head, body: JSON.stringify({ ids: gone.slice(i, i + 500) }) }); if (!r.ok) { console.error('remove', r.status); process.exitCode = 1; } }
console.log(`checked ${seen} of ${ids.length} videos, removed ${gone.length}`);
