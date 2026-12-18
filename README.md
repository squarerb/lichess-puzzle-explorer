# squarerb — Lichess Puzzle Explorer

**[Live demo →](https://squarerb.github.io/lichess-puzzle-explorer/)**

An interactive chess tactics trainer built on the full [Lichess puzzle
database](https://database.lichess.org/#puzzles): browse and filter over
30,000 puzzles by theme and rating, solve them on a real interactive board,
and track your progress over time.

<!-- Add a screenshot or short GIF here once you have one, e.g.: -->
<!-- ![Screenshot of the puzzle explorer](./docs/screenshot.png) -->

## Features

- **Browse & filter** — search by theme (forks, pins, skewers, mating
  patterns, and more), rating range, or free text
- **Solve on a real board** — drag-and-drop interaction powered by `chess.js`
  and `react-chessboard`; validates every move against the actual puzzle
  solution, auto-plays the opponent's replies
- **Progress tracking** — solve streaks, accuracy, and a per-theme breakdown,
  with export/import so you can back up your stats
- **Optional accounts** — sign in to sync your stats across devices. Without
  an account, everything stays in your browser
- **Static site** — no app server. Hosted on GitHub Pages, with Supabase used
  only for accounts, stats sync and community totals

## Why I built this

I wanted a personal puzzle explorer, a way to browse and drill chess tactics
by theme and rating instead of just taking whatever puzzle Lichess serves up
next. The trickiest part was working within a static site: no app server
meant figuring out how to turn a multi-million-row database into something a
browser could filter instantly, and how to track solve history and streaks
in `localStorage`. Accounts and cross-device sync came later, as an optional
extra.

## Tech stack

`React` · `Vite` · `chess.js` · `react-chessboard` · `Python` (data pipeline)
· `Supabase` (optional accounts and sync) · `GitHub Actions` (CI/CD) · `GitHub Pages` (hosting)

## How the data pipeline works

The full Lichess puzzle database (~6M puzzles, updated regularly by Lichess)
is too large to ship directly to a static site. `data-prep/build_dataset.py`
downloads it, filters by rating and popularity, caps the count per theme, and
shards it into JSON files. The build bundles those into one file, which the
browser downloads separately from the app code and filters in memory.

## Running it locally

```bash
cd frontend
npm install
npm run dev
```

The puzzle dataset (about 31,000 puzzles) is included. See
`data-prep/README.md` to rebuild it from the latest Lichess data.

Run the tests with `npm test`.

## Deployment

Pushes to `main` run the tests, then auto-deploy to GitHub Pages via the workflow in
`.github/workflows/deploy.yml`.

## License

[MIT](LICENSE). The puzzles come from the Lichess puzzle database, which is
released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
