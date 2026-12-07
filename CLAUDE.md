# Niche app (ShovelCreations)

## Rules
- Repo is the source of truth: github.com/ShovelCreations/ShovelCreations, branch main. Keep all Niche app work here.
- Previews deploy to Worker `niche-app` (`wrangler deploy -c wrangler.niche.jsonc`, workers.dev only).
- Never deploy `wrangler.jsonc` (prod, shovelcreations.com) or touch DNS/domains without asking.
- Only licensed or legal audio sources. No secrets in code, chat or commits (use `wrangler secret put`).
- Ask before sending email to real users or publishing anywhere.
- Done = build/tests pass + e2e at desktop and phone size + screenshot; show output.

@TODO.md

## Structure map
- worker.js, niche-core.js, config.js, logos.js
- index.html, privacy.html, terms.html, legal.css, manifest.webmanifest, icon.svg, og.png
- schema.sql
- tests/: core.test.js
- editor/: src/, wrangler.jsonc (code.shovelcreations.com editor)
- wrangler.jsonc (prod), wrangler.niche.jsonc (preview)
- .devcontainer/
