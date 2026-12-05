# ShovelCreations

Live site: https://shovelcreations.com (Cloudflare Workers, auto-deploys on every push to `main`).

## Work on it in your browser
1. Open this repo on GitHub → green **Code** button → **Codespaces** → **Create codespace on main**.
2. Preview: run `wrangler dev` in the terminal, the site opens on port 8787.
3. Save, then commit and push (Source Control tab). Cloudflare puts it live in about a minute.

Quick edits without a terminal: press `.` on the repo page (github.dev).
Edit together live: Live Share button in the codespace's status bar, send the link.

## Files
- `index.html` — the whole site
- `wrangler.jsonc` — Cloudflare config (serves this folder as static files)
