# Niche app (ShovelCreations)

## Rules
- Repo is the source of truth: github.com/ShovelCreations/ShovelCreations, branch main. Keep all Niche app work here.
- Previews deploy to Worker `niche-app` (`wrangler deploy -c wrangler.niche.jsonc`, workers.dev only).
- Never deploy `wrangler.jsonc` (prod, shovelcreations.com) or touch DNS/domains without asking.
- Only licensed or legal audio sources. No secrets in code, chat or commits (use `wrangler secret put`).
- Ask before sending email to real users or publishing anywhere.
- Discovery decks/feeds: pull live sources with a random seed and skip ids the user already saw (localStorage); e2e must prove a reload shows a new first card. Image tiles need e2e wait for art before the screenshot.
- Done = build/tests pass + e2e at desktop and phone size + screenshot; show output.

@TODO.md

## Structure map
- worker.js, hits.js, songs.js, ask.js, moves.js, music.js, sticky.js, trim.js, niche-core.js, config.js, logos.js
- app/: app.js, core.js, moves.js, app.css, sw.js; scripts/yt/: hits.mjs, artists.mjs, pull.mjs, alive.mjs, songs.mjs, lists.mjs; scripts/trim.mjs; e2e/niche.spec.js
- index.html, privacy.html, terms.html, legal.css, manifest.webmanifest, icon.svg, og.png
- schema.sql
- tests/: ask.test.mjs, core.test.js, hits.test.mjs, moves.test.mjs, movesfiles.test.mjs, songs.test.mjs, trim.test.mjs
- editor/: src/, wrangler.jsonc (code.shovelcreations.com editor)
- wrangler.jsonc (prod), wrangler.niche.jsonc (preview)
- .devcontainer/
