"""Finds King of the Hill puzzles in Lichess games: positions, right after a
mistake, where exactly one move wins. Run: find_puzzles.py games.pgn.zst engine out.json [max_games]"""
import collections, io, json, math, multiprocessing as mp, os, re, sys
import chess, chess.engine, chess.pgn, chess.variant, zstandard

SCAN = chess.engine.Limit(nodes=25_000)      # quick look at every position
PROBE = chess.engine.Limit(nodes=300_000)    # is there a forced win after this mistake?
CHECK = chess.engine.Limit(nodes=1_200_000)  # careful look at the promising ones
REPLY = chess.engine.Limit(nodes=500_000)
CENTRE = {chess.D4, chess.E4, chess.D5, chess.E5}
MAX_SOLVER_MOVES = 8

def chance(score):
    """Winning chances from -1 to 1."""
    if score.is_mate():
        return 1.0 if score.mate() > 0 else -1.0
    return 2 / (1 + math.exp(-0.00368208 * score.score())) - 1

def games(path, limit):
    n = 0
    with open(path, "rb") as f:
        text = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(f), encoding="utf-8")
        block, tags = [], {}
        for line in text:
            block.append(line)
            m = re.match(r'\[(\w+) "(.*)"\]', line)
            if m:
                tags[m[1]] = m[2]
            elif line.startswith("1."):
                if good(tags):
                    yield "".join(block)
                    n += 1
                    if n >= limit:
                        return
                block, tags = [], {}

def good(t):
    try:
        base, inc = map(int, t["TimeControl"].split("+"))
        return min(int(t["WhiteElo"]), int(t["BlackElo"])) >= 1500 and base + 40 * inc >= 180 and "BOT" not in (t.get("WhiteTitle"), t.get("BlackTitle"))
    except (KeyError, ValueError):
        return False

engine = None
def init(path):
    global engine
    engine = chess.engine.SimpleEngine.popen_uci(path)
    engine.configure({"Hash": 64, "Threads": 1})

def only_move(board):
    """The single winning move here, or None."""
    lines = engine.analyse(board, CHECK, multipv=2)
    best = lines[0]["score"].relative
    if best.is_mate() and best.mate() == 1:
        return lines[0]["pv"][0]  # the site accepts any move that wins on the spot
    if chance(best) < 0.55:
        return None
    if len(lines) > 1 and chance(best) - chance(lines[1]["score"].relative) < 0.7:
        return None
    return lines[0]["pv"][0]

def solve(board):
    """The forced line from here to the end of the game, or None."""
    board, line = board.copy(), []
    while len(line) < 2 * MAX_SOLVER_MOVES:
        move = only_move(board)
        if move is None:
            return None
        line.append(move)
        board.push(move)
        if board.is_game_over():
            return line, "mate" if board.is_checkmate() else "hill"
        reply = engine.play(board, REPLY).move
        line.append(reply)
        board.push(reply)
        if board.is_game_over():
            return None
    return None

def wins_at_once(board):
    for move in board.legal_moves:
        if board.piece_type_at(move.from_square) == chess.KING and move.to_square in CENTRE:
            return True
        if board.gives_check(move):
            board.push(move)
            mate = board.is_checkmate()
            board.pop()
            if mate:
                return True
    return False

def search(text):
    found = []
    try:
        game = chess.pgn.read_game(io.StringIO(text))
        if game is None or not isinstance(game.board(), chess.variant.KingOfTheHillBoard):
            return []
        board, before, h = game.board(), 0.0, game.headers
        moves = list(game.mainline_moves())
        for i, move in enumerate(moves):
            board.push(move)
            if board.is_game_over():
                break
            if wins_at_once(board):  # a one-move puzzle, and there are plenty of those
                before = 1.0
                continue
            score = engine.analyse(board, SCAN)["score"].relative
            now, mistake = chance(score), -before < 0.35  # `before` was the mover's view
            before = now
            if board.ply() < 10 or not mistake or now < 0.75:
                continue
            if not score.is_mate():
                score = engine.analyse(board, PROBE)["score"].relative
            if not (score.is_mate() and score.mate() > 0):
                continue
            solved = solve(board)
            if solved:
                line, end = solved
                start = board.copy()
                setup = start.pop()
                white = board.turn == chess.WHITE
                found.append({"fen": start.fen(), "moves": [setup.uci()] + [m.uci() for m in line], "end": end,
                    # What the player did in the game, to judge the difficulty by.
                    "played": moves[i + 1].uci() if i + 1 < len(moves) else None, "elo": int(h["WhiteElo" if white else "BlackElo"]), "tc": h["TimeControl"],
                    "gameUrl": h["Site"] + ("" if white else "/black") + f"#{board.ply()}"})
    except (chess.engine.EngineError, ValueError, KeyError):
        pass
    return found

if __name__ == "__main__":
    path, engine_path, out = sys.argv[1:4]
    limit = int(sys.argv[4]) if len(sys.argv) > 4 else 10**9
    found = []
    with mp.Pool(os.cpu_count(), init, (engine_path,)) as pool:
        for i, r in enumerate(pool.imap_unordered(search, games(path, limit), chunksize=2), 1):
            found += r
            if i % 200 == 0:
                print(i, "games", len(found), "puzzles", collections.Counter(len(f["moves"]) // 2 for f in found), flush=True)
                json.dump(found, open(out + ".tmp", "w"))
                os.replace(out + ".tmp", out)
    json.dump(found, open(out, "w"))
    print("done", len(found))
