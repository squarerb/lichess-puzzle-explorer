# squarerb

A chess puzzle trainer with over 30,000 puzzles from the [Lichess puzzle database](https://database.lichess.org/#puzzles). You can pick puzzles by theme, rating or opening, solve them on a real board and see how you improve over time.

**[Try it here](https://squarerb.github.io/lichess-puzzle-explorer/)**

## What you can do

- Pick an idea to practise, like forks or pins, or search all the puzzles by rating and opening
- Solve them by dragging or clicking the pieces, or with just the keyboard, with hints if you get stuck
- Share a link to any puzzle
- See why a wrong move is wrong, with the reply that beats it played on the board
- Step through the solution move by move when you miss one
- Play the daily puzzle, which is the same for everyone
- Review the puzzles you missed a few days later
- See how many you can solve in Puzzle Rush
- Send your Rush run to a friend, who gets the same puzzles and races you whenever they like
- Try King of the Hill puzzles, where getting your king to the centre also wins
- Try Racing Kings puzzles, where the first king to the far side wins and checks aren't allowed
- Track your rating, streaks and weakest themes
- Sign in to keep your progress on all your devices

You don't need an account to play. Without one, your progress just stays in your browser.

## Why I built this

I wanted to practice chess tactics by theme and rating instead of taking whatever puzzle Lichess gave me next. The hardest part was getting a database with millions of puzzles small enough to filter instantly in a browser, without running my own server.

## How it works

A Python script downloads the Lichess database, keeps a good mix of puzzles for each theme and saves them as JSON files. The site loads those puzzles once and does all the filtering in your browser. Supabase handles accounts, syncing and the community totals. When you get a move wrong, the Stockfish chess engine runs in your browser to find the best reply.

It's built with React, Vite, chess.js and react-chessboard, and hosted on GitHub Pages.

## Running it yourself

```bash
cd frontend
npm install
npm run dev
```

The puzzles are already included. If you want to build a fresh set, have a look at the [data-prep](data-prep/README.md) folder. The database setup is in [supabase/schema.sql](supabase/schema.sql).

You can run the tests with `npm test`. Anything pushed to `main` is tested and then goes live on its own.

## License

The code is under the [MIT license](LICENSE). [Stockfish](https://stockfishchess.org) is included unchanged under its own [GPL license](frontend/public/engine/Copying.txt). The move sounds are public domain recordings of real chess pieces from [Freesound](https://freesound.org/s/366065/). The puzzles come from Lichess, who share them for free under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
