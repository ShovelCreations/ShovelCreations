# TODO

## Now
- Playlist converter on the preview since 2026-12-22 (moves.js, app/moves.js). In: Spotify (first 100), Apple, YouTube, Deezer, Tidal (first 50) links, or CSV/pasted list; other apps via a tunemymusic.com file. Out: YouTube list, CSV, copy + TuneMyMusic (16 apps). YouTube links not yet proven on live.
- Song book since 2026-12-23 (songs.js, scripts/yt/songs.mjs, songs.yml daily 10:41 UTC): real YouTube videos for TikTok hits, indie and chart songs + every artist's video titles for imports; a quarter of ~2,200 artists a day. First load 779 songs, 478 artists (73% of the songs wanted; 415 TikTok, 299 by artists under 1M). Misses are mostly songs only on "Topic" channels: 35 searches a day chip away. Check the daily run and that home rows "Big on TikTok" and "Rising artists" show on live.
- D1 free limit (5M row reads/day, resets 00:00 UTC) ran out 2026-12-23. Since then: indexes + one query per genre (topOf), search from a kept word list, job cleanup only on the `last` batch, old copies for a week when D1 is down (cached() _old). Measure reads/day, run the live e2e once, purge @example.com users.
- Friends test on preview. Still hidden until keys exist: password reset + email confirm (Resend key + domain), Spotify import (user's Spotify dev app), donate (Stripe; Jamendo is non-commercial: ask licensing@jamendo.com first).
- gems.yml runs every 6h via GEMS_KEY (Worker secret + GitHub secret); 4397 gems on 2026-12-10. Runs can fail on a flaky apt mirror (ffmpeg); add a retry if it repeats.
- yt.yml pulls new small-channel YouTube music every 6h (YOUTUBE_API_KEY + GEMS_KEY secrets, ~1k quota units/run); 180 songs on 2026-12-12. Sticky score = sticky.js (likes/talk/reach/pace + in-app plays). Watch for junk titles; extend BAD in scripts/yt/pull.mjs.
- YouTube searches: 100 a day in all = songs 35, yt 40, hits 8, live imports 12.
- hits.yml refreshes known hits daily (09:23 UTC); 3249 songs, 259 of 325 artists on 2026-12-22. Check that Bad Bunny, Zach Bryan and BTS got found. YouTube quota is 10k units/day shared with yt.yml; manual runs do 0 searches.
- "Use my YouTube" (youtube.readonly, read in the browser only): Google app is unverified, so a warning screen + 100 users for life. Not tried with a real account yet; verify the app before a big launch.
- Free plan 10ms CPU: recs and PBKDF2 signup sit near the limit; heavy eval runs cause brief 1102s. Run e2e with BASE_URL=preview (local dev has no gems/keys).

## Next up
- More legal sources: Internet Archive netlabels, ccMixter.
- Google sign-in e2e test (works by hand 2026-12-07).
- Test install + lock-screen controls on a real Android phone.
- Native Android build (Play Store internal test).
- Prod launch on shovelcreations.com (domain waits on GoDaddy SMS code).

## Later

## Done (last 10)
- 2026-12-23: Fix pass: D1 reads cut, home rows survive a D1 outage, gem covers on genre tiles (wrong field name), "busy" message, jobs retry, GitHub Actions on new versions, `npm run seed:local` (local e2e 12 failed → 0, Jamendo skipped: no key); 79 unit, 18 e2e.
- 2026-12-22: Hook new listeners: known hits (hits.js, /api/m/hits), first 8 songs hits only then finds (blendMix/hitsFirst), spam finds out, artist picker, Use my YouTube, Play my mix; Dig or Toss silent + on desktop Home; eval 0.83/0.86/0.56 same, 67 unit, 18 e2e.
- 2026-12-14: Friends-ready pass: follow artists (library + recs boost), sleep timer, share song, Song info tab (replaced fake Lyrics), recent searches, retry on every error, play buffering ring, genre cover retry, no "coming soon"; eval 0.83/0.86/0.56 same, audit 0, 59 unit, e2e.
- 2026-12-12: Genre tiles show real covers + dark fade (/api/m/genre-art), live Dig or Toss deck (/api/m/fresh: underground trending + new uploads + random gems, swiped ids in niche:tossed, never repeats), artist retry, Get the app page; 10 e2e.
- 2026-12-12: Dig or Toss (#/toss): Dig it (right, like + save) / Toss it (left, skip) on 15s clips, adaptive deck, dirt burst, spin toss, dig pile, streaks, haptics, radio seed retry; 57 unit, 8 e2e.
- 2026-12-10: OrbBeat embedding on (16/16), Jamendo CC source (home row, artist/radio, JAMENDO_ID), YouTube import live (YOUTUBE_API_KEY, orbbeat project), owner test play removed; eval 0.83/0.86/0.56, home 419ms, 8 e2e.
- 2026-12-10: Fuller + real: 4397 gems (0 big), owner-only OrbBeat row (embeddable videos), old demo page gone, taste test asks likely moods, /api/me one D1 trip; eval 0.805/0.94/0.57, home 420ms, 6 e2e.
- 2026-12-10: Bigger + stricter niche: gems 665→2151, cap ≤100k followers / ≤1M plays on every feed, Dig screen, artist stats + early-fan tag, gems + new uploads in recs; eval 0.84/0.98/0.57, home 377ms, 6 e2e.
- 2026-12-08: Onboarding taste test: genres → love/pass on 10 adaptive clips (nextTaste/applyTaste); eval hit@10 at signup 0.16→0.79.
- 2026-12-08: Better recs (scripts/evalrecs.mjs): hit@10 round 30 0.195→0.8, new artists 0.21→0.53, overlap 0.45; mood taste, full plays, discovery slots, New artists row, mood chips (/api/m/mood).