# Data prep

`build_dataset.py` downloads the full Lichess puzzle database (~5M puzzles,
~250MB compressed) and filters it down into sharded JSON files the frontend
can serve statically.

## Run it

```bash
cd data-prep
python3 -m venv venv
source venv/bin/activate
pip install requests zstandard
python build_dataset.py
```

This will:
1. Download `lichess_db_puzzle.csv.zst` from database.lichess.org (cached locally after the first run — delete the file to re-download)
2. Stream-decompress and filter rows by rating range and minimum play count
3. Cap the number of puzzles kept per primary theme (`MAX_PER_THEME`, default 800) so the final site stays a reasonable size
4. Write one JSON shard per theme to `frontend/src/data/puzzles/`, replacing the sample fixtures
5. Write `frontend/src/data/meta.json` with the full theme list and rating range

## Tuning

Open the constants at the top of the script to adjust:
- `MAX_PER_THEME` — raise for more variety, lower to keep the repo smaller
- `MIN_RATING` / `MAX_RATING` — puzzle difficulty range to include
- `MIN_NB_PLAYS` — filters out obscure/rarely-solved puzzles

With defaults you'll end up with roughly a few hundred shards and tens of
thousands of puzzles — check the printed summary at the end of the run for
exact counts.

After running, just `cd ../frontend && npm run dev` to see the real data.

## King of the Hill puzzles

Lichess doesn't share puzzles for variants, so these are made from its [King of the Hill games](https://database.lichess.org/#variant_games).

- `find_puzzles.py` looks for mistakes where exactly one move wins by force. A month of games takes about three hours. It skips wins in one move, because an earlier version already found plenty.
- `check_puzzles.py` checks every puzzle again with more thinking time.
- `set_levels.py` sets the levels. It learns what makes a move hard to find from whether the player found it in the real game.

You need a month of games, the [Fairy-Stockfish](https://github.com/fairy-stockfish/Fairy-Stockfish) engine and `pip install chess zstandard numpy`.

```bash
cd king-of-the-hill
python find_puzzles.py games.pgn.zst ./fairy-stockfish raw.json
python check_puzzles.py raw.json ./fairy-stockfish checked.json
python set_levels.py checked.json ../../frontend/src/data/hill.json
```
