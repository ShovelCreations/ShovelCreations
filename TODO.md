# TODO

## Now
- Clean-up (trim.js rule, scripts/trim.mjs, trim.yml daily 13:20 UTC, max 2,000 cuts a run): a song gets 3 weeks, then needs 50 plays (Audius), 1,000 views + reactions (YouTube) or 10,000 views (song book); caps per artist and genre, best 100 per genre stay, saved songs never go. 2026-12-26: 23,019 → 13,512. Look at the first scheduled run; bring songs back from C:/Users/corba/ShovelCreations-backup-2026-12-26/songs.sql (delete it after 2027-01-26). App plays do not count yet for song book and hits (/api/m/ev). Country (6) and Soul (43) gems are thin.
- Playlist converter on the preview since 2026-12-22 (moves.js, app/moves.js). In: Spotify (first 100), Apple, YouTube, Deezer, Tidal (first 50), Audius, ListenBrainz links, or a file (CSV, TXT, M3U, PLS, XSPF, JSON, Spotify data file); long Spotify lists via an exportify.net file. Credits page at #/credits: add a row for each new source; use MIT code only, no GPL/AGPL. Full Spotify needs a key (code ready, not tried with a real key): Personal tier = 5 other users, Business tier = everyone, needs a registered business; other apps via a tunemymusic.com file. Out: YouTube list, CSV, copy + TuneMyMusic (16 apps). Proven on live 2026-12-30: Deezer 18 of 18, Apple 50 of 50, a very rare ListenBrainz list 39 of 50. The app looks twice, then once a day for songs still missing (lookBack). Not tried with real files yet: Exportify, Spotify data.
- Song book (songs.js, scripts/yt/songs.mjs + lists.mjs, songs.yml daily 10:41 UTC, 5,000 units): 3,907 songs on 2026-12-26 (1,511 viral, 573 of those by artists under 1M). Wants 6,818; new songs first, small viral artists on top, ~700 artists a day, about 4 more days to try the rest. Songs people ask for are added too (ask.js). A run by hand in the last 6 h makes the daily one skip. Shorts top 10 of 2026: all in since 2026-12-26.
- D1 free limit (5M row reads/day, resets 00:00 UTC) ran out 2026-12-23. Since then: indexes + one query per genre (topOf), search from a kept word list, job cleanup only on the `last` batch, old copies for a week when D1 is down (cached() _old). 2026-12-24: 310k reads in the first 46 min with e2e runs in it; check a full day.
- Friends test on preview. Still hidden until keys exist: password reset + email confirm (Resend key + domain), Spotify import (user's Spotify dev app), donate (Stripe; Jamendo is non-commercial: ask licensing@jamendo.com first).
- gems.yml runs every 6h via GEMS_KEY (Worker secret + GitHub secret); 4397 gems on 2026-12-10. Runs can fail on a flaky apt mirror (ffmpeg); add a retry if it repeats.
- yt.yml pulls new small-channel YouTube music every 6h (YOUTUBE_API_KEY + GEMS_KEY secrets, ~1k quota units/run); 180 songs on 2026-12-12. Sticky score = sticky.js (likes/talk/reach/pace + in-app plays). Junk filters: notSong/talkChannels (sticky.js), isAd (music.js); alive.mjs drops deleted videos after each pull (`only_check` input = no searches). Scheduled runs failed 2026-12-23 while D1 was out; check the next one passes.
- YouTube searches: 100 a day in all (day starts 00:00 California time) = yt 20, hits 8, and 72 shared by imports, Ask and the song book job (moves.js SEARCHES; imports leave 10 for Ask; the job takes what is left through POST /api/gems/searches). A failed search waits 7 days. Check the first songs.yml run after 2026-12-30: it must load songs and not run twice.
- Find it when asked (ask.js, POST /api/m/ask, signed in only): a search with no match looks on Deezer, then the artist's own YouTube channel, plays it and keeps it. 200 new questions a day, 20 YouTube searches.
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
- 2026-12-30: Converter finds far more: one search budget for all, answers kept, Topic text read, guests split off, second round, daily look-again; 106 unit, live e2e 13 desktop + 13 phone.
- 2026-12-29: Converter: Audius + ListenBrainz links, more file types, playlist picker, Credits page, Save button no longer under the player; 99 unit, live e2e 2 desktop + 2 phone.
- 2026-12-26: Find it when asked: missing songs are looked up, played and saved from Search; 95 unit, live e2e 11 desktop + 11 phone.
- 2026-12-26: Song clean-up: 9,507 weak, dead or flooding songs cut, daily job, shared links to cut YouTube songs still open; 91 unit, live e2e 10 desktop + 10 phone.
- 2026-12-24: Viral songs: 779 → 1,971; 38 more TikTok/Shorts/Reels searches, "right now" tag, Home rows "Viral songs, small artists" and "Viral right now"; 83 unit, live e2e 10 desktop + 10 phone.
- 2026-12-24: Junk out: 238 quiz/news/lesson videos, 68 dead videos, 16 ad gems; ads and same-name artists kept out of rows; Tidal artist names split; 81 unit, live e2e 10 desktop + 10 phone; 0 test users left.
- 2026-12-23: Fix pass: D1 reads cut, home rows survive a D1 outage, gem covers on genre tiles (wrong field name), "busy" message, jobs retry, GitHub Actions on new versions, `npm run seed:local` (local e2e 12 failed → 0, Jamendo skipped: no key); 79 unit, 18 e2e.
- 2026-12-22: Hook new listeners: known hits (hits.js, /api/m/hits), first 8 songs hits only then finds (blendMix/hitsFirst), spam finds out, artist picker, Use my YouTube, Play my mix; Dig or Toss silent + on desktop Home; eval 0.83/0.86/0.56 same, 67 unit, 18 e2e.
- 2026-12-14: Friends-ready pass: follow artists (library + recs boost), sleep timer, share song, Song info tab (replaced fake Lyrics), recent searches, retry on every error, play buffering ring, genre cover retry, no "coming soon"; eval 0.83/0.86/0.56 same, audit 0, 59 unit, e2e.
- 2026-12-12: Genre tiles show real covers + dark fade (/api/m/genre-art), live Dig or Toss deck (/api/m/fresh: underground trending + new uploads + random gems, swiped ids in niche:tossed, never repeats), artist retry, Get the app page; 10 e2e.