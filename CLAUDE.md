# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Frontend (run from `frontend/`):

```bash
npm install
npm run dev       # Vite dev server
npm run build     # production build to frontend/dist
npm run preview   # serve the built bundle
```

There is no linter or test suite configured. Verify changes with `npm run build` and by running the app.

Data pipeline (run from `data-prep/`, needs network access to database.lichess.org):

```bash
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt   # requests, zstandard
python build_dataset.py
```

Deployment: every push to `main` builds and deploys to GitHub Pages via `.github/workflows/deploy.yml` (Node 20, `npm ci` in `frontend/`). `npm run deploy` (gh-pages) is a manual alternative.

## Architecture

A React 18 + Vite single-page app with no app server. Puzzle data is bundled at build time. Supabase is used only for optional accounts and cross-device stats sync.

### Puzzle data flow
- `data-prep/build_dataset.py` downloads the Lichess puzzle CSV (`.csv.zst`, cached locally and gitignored), filters it by `MIN_RATING`/`MAX_RATING`/`MIN_NB_PLAYS`, and caps each primary theme at `MAX_PER_THEME`. It writes one shard per theme to `frontend/src/data/puzzles/<theme>.json` and writes `frontend/src/data/meta.json` (the theme list and rating range). Its paths are relative, so it must be run from inside `data-prep/`.
- `frontend/src/lib/puzzleData.js` loads **all** shards eagerly with `import.meta.glob(..., { eager: true })`, so every puzzle ships in the JS bundle and filtering happens in memory (`filterPuzzles`). The shard files are therefore part of the source tree and are committed.
- Puzzle shape: `{ id, fen, moves[] (UCI), rating, popularity, nbPlays, themes[], gameUrl, openingTags[] }`.

### Puzzle-solving convention (`components/PuzzleBoard.jsx`)
This follows the Lichess convention: `fen` is the position *before* `moves[0]`. `moves[0]` is auto-played as the opponent's setup move, so the board is oriented for the side to move *after* it. The player must find the odd-indexed moves (1, 3, 5…), and the even-indexed replies are auto-played. Moves are compared as UCI strings, and promotion defaults to queen.

### Stats and sync (`lib/stats.js`)
- `localStorage` (key `squarerb:puzzle-stats:v1`) is the primary store. `recordResult` updates counts, streaks, per-theme breakdown, history (capped at 200) and an Elo-style rating estimate. Hinted solves do not change the rating.
- When a user is signed in (`setSyncUser`), every save also triggers a debounced (800 ms) upsert of the whole stats blob to the Supabase `user_stats` table, plus a `record_solve` RPC call. The RPC feeds tamper-resistant server-side counters, and the community totals in `GlobalStats` (`get_global_stats` RPC) are computed from those counters, not from the jsonb blob.
- The stats blob also holds `ratingHistory` (one point per active day, for the long-term chart), `review` (spaced-repetition schedule for missed puzzles; logic in `lib/review.js`) and `daily` (first result per day for the daily puzzle; the puzzle is picked by hashing the date in `lib/daily.js`, so it's the same for everyone without a server). New fields must get a default in `defaultStats()`, because old saved blobs are merged over the defaults.
- The blob also holds `themeRatings` (per-theme Elo, unhinted attempts only), `byOpening` (counts per opening family, the first `openingTags` entry) and Puzzle Rush records (`rushBest`, `rushRuns`). `migrate()` in `loadStats` rebuilds `themeRatings` and `byOpening` from history for blobs saved before those fields existed.
- The Solve tab has four modes in `App.jsx`: free play (filters, optionally matched to the player's rating via `pickNearRating`; with a single theme filter it aims at that theme's rating), daily, review, and Puzzle Rush (`PuzzleRush.jsx`, which drives `PuzzleBoard` with `rush`/`onPuzzleEnd` and records nothing to the regular stats).
- `syncStatsOnSignIn` runs once per user per session (tracked in a module-level Set). If local and cloud stats both have progress and disagree, it asks the user with `window.confirm` which copy to keep.
- The Supabase schema, RLS policies and RPC functions are **not in this repo**; they live in the Supabase project. Network failures in sync paths are swallowed on purpose, because local data is the source of truth.

### Auth
- `lib/supabaseClient.js` holds the public anon key; access control comes from RLS. `lib/useAuthSession.js` is the single shared auth-state subscription.
- Sign-in and sign-up (`AuthPanel.jsx`) require a Cloudflare Turnstile token. `Turnstile.jsx` must use the real site key, not Cloudflare's test key, because Supabase validates tokens against one fixed secret. For local dev, `localhost` has to be an allowed domain on the widget. Tokens are single-use, so the widget is reset after every attempt.

### Gotchas
- `vite.config.js` sets `base: '/lichess-puzzle-explorer/'`. It must match the GitHub repo name or the deployed asset paths break.
- The light/dark theme is stored in `localStorage` (`squarerb:theme`) and applied through the `data-theme` attribute on `<html>`. Styling is plain CSS in `src/index.css`, using CSS variables.
- The README describes the app as "no backend"; the optional Supabase sync was added later.
