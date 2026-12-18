"""Finds King of the Hill puzzles in Lichess games: positions, right after a
mistake, where exactly one move wins. Run: find_puzzles.py games.pgn.zst engine out.json [max_games]"""
import io, json, math, multiprocessing as mp, re, sys
import chess, chess.engine, chess.pgn, chess.variant, zstandard

SCAN = chess.engine.Limit(nodes=25_000)      # quick look at every position
CHECK = chess.engine.Limit(nodes=1_200_000)  # careful look at the promising ones
REPLY = chess.engine.Limit(nodes=500_000)
CENTRE = {chess.D4, chess.E4, chess.D5, chess.E5}
MAX_SOLVER_MOVES = 5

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

def search(text):
    try:
        game = chess.pgn.read_game(io.StringIO(text))
        if game is None or not isinstance(game.board(), chess.variant.KingOfTheHillBoard):
            return []
        board, before = game.board(), 0.0
        for move in game.mainline_moves():
            board.push(move)
            if board.is_game_over():
                break
            score = engine.analyse(board, SCAN)["score"].relative
            now = chance(score)
            # `before` was the mover's view of the last position.
            if board.ply() >= 10 and score.is_mate() and score.mate() > 0 and -before < 0.35:
                found = solve(board)
                if found:
                    line, end = found
                    start = board.copy()
                    setup = start.pop()
                    h = game.headers
                    return [{"id": "", "fen": start.fen(), "moves": [setup.uci()] + [m.uci() for m in line], "end": end,
                             "elo": (int(h["WhiteElo"]) + int(h["BlackElo"])) // 2, "gameUrl": h["Site"] + ("/black" if board.turn == chess.BLACK else "") + f"#{board.ply()}"}]
            before = now
    except (chess.engine.EngineError, ValueError, KeyError):
        pass
    return []

if __name__ == "__main__":
    path, engine_path, out, limit = sys.argv[1:4] + [int(sys.argv[4]) if len(sys.argv) > 4 else 10**9]
    found = []
    with mp.Pool(8, init, (engine_path,)) as pool:
        for i, r in enumerate(pool.imap_unordered(search, games(path, limit), chunksize=2), 1):
            found += r
            if sum(len(f["moves"]) > 2 for f in found) >= 220:
                pool.terminate()
                break
            if i % 200 == 0:
                print(i, "games", len(found), "puzzles", sum(len(f["moves"]) > 2 for f in found), "longer", flush=True)
                json.dump(found, open(out, "w"))
    json.dump(found, open(out, "w"))
    print("done", len(found))
