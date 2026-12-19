"""Finds hard Racing Kings puzzles: exactly one move wins, and a quick look picks another.
Run: find_puzzles.py engine out.json workers max_games games.pgn.zst..."""
import collections, io, itertools, json, multiprocessing as mp, os, re, sys, time
import chess, chess.engine, chess.pgn, chess.variant
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "king-of-the-hill"))
import find_puzzles as base  # the King of the Hill one
from find_puzzles import chance

N = chess.engine.Limit
GLANCE, LOOK, CHECK = N(nodes=1_600), N(nodes=60_000), N(nodes=1_500_000)
LADDER = [100, 400, 1_600, 6_400, 25_600, 102_400, 409_600]
MIN_ELO, MAX_MOVES = 1700, 6
engine = None

def init(path):
    global engine
    engine = chess.engine.SimpleEngine.popen_uci(path)
    engine.configure({"Hash": 32, "Threads": 1})

def wins_at_once(board):
    for move in board.legal_moves:
        if board.piece_type_at(move.from_square) == chess.KING and chess.square_rank(move.to_square) == 7:
            board.push(move)
            # White on the 8th hasn't won yet if Black can get there too.
            won = board.is_variant_loss()
            board.pop()
            if won:
                return True
    return False

def only_move(board):
    lines = engine.analyse(board, CHECK, multipv=2, game=object())
    if chance(lines[0]["score"].relative) < 0.8 or (len(lines) > 1 and chance(lines[1]["score"].relative) > 0.25):
        return None
    return lines[0]["pv"][0]

def solve(board):
    """Goes on for as long as there is one winning move. Returns the line and how it ends."""
    board, line = board.copy(), []
    while len(line) < 2 * MAX_MOVES:
        if wins_at_once(board):  # any king move to the 8th that wins will do
            best = engine.analyse(board, LOOK)["pv"][0]
            board.push(best)
            return (line + [best], "race") if board.is_variant_loss() else (line[:-1], "winning")
        move = only_move(board)
        if move is None:
            break
        line.append(move)
        board.push(move)
        if board.is_game_over():
            return (line, "race") if board.is_variant_loss() else ([], None)
        reply = engine.play(board, CHECK).move
        line.append(reply)
        board.push(reply)
        if board.is_game_over():
            return [], None
    return line[:-1], "winning"

def settled(board, move):
    """How long the engine needs before it stays with this move, 0 to 7."""
    at = len(LADDER)
    for i in reversed(range(len(LADDER))):
        if engine.play(board, N(nodes=LADDER[i]), game=object()).move != move:
            break
        at = i
    return at

def strong(text):
    return min(int(x) for x in re.findall(r'\[(?:White|Black)Elo "(\d+)', text)) >= MIN_ELO

def search(text):
    found = []
    try:
        game = chess.pgn.read_game(io.StringIO(text))
        h, board = game.headers, game.board()
        if not isinstance(board, chess.variant.RacingKingsBoard):
            return None
        moves, skip = list(game.mainline_moves()), 0
        for i, move in enumerate(moves):
            board.push(move)
            if board.is_game_over():
                break
            if board.ply() < 8 or board.ply() < skip or wins_at_once(board):
                continue
            look = engine.analyse(board, LOOK)
            if chance(look["score"].relative) < 0.8:
                continue
            best = look["pv"][0]
            if engine.play(board, GLANCE, game=object()).move == best:
                continue
            line, end = solve(board)
            if not line or line[0] != best:
                continue
            start = board.copy()
            setup = start.pop()
            white = board.turn == chess.WHITE
            found.append({"fen": start.fen(), "moves": [setup.uci()] + [m.uci() for m in line], "end": end,
                "settled": settled(board, best), "king": board.piece_type_at(best.from_square) == chess.KING,
                "capture": board.is_capture(best), "legal": board.legal_moves.count(),
                "played": moves[i + 1].uci() if i + 1 < len(moves) else None, "elo": int(h["WhiteElo" if white else "BlackElo"]), "tc": h["TimeControl"],
                "gameUrl": h["Site"] + ("" if white else "/black") + f"#{board.ply()}"})
            skip = board.ply() + len(line) + 1
    except (chess.engine.EngineError, ValueError, KeyError, AttributeError) as e:
        print("skipped a game:", repr(e), flush=True)
    return found

if __name__ == "__main__":
    engine_path, out, workers, limit = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
    state = json.load(open(out)) if os.path.exists(out) else {"n": 0, "found": []}
    found, n, t = state["found"], state["n"], time.time()
    every = itertools.chain.from_iterable(base.games(p, 10**9) for p in sys.argv[5:])
    todo = itertools.islice((g for g in every if strong(g)), n, limit)
    def save(done):
        json.dump({"n": n, "found": found, "done": done}, open(out + ".tmp", "w")); os.replace(out + ".tmp", out)
    with mp.Pool(workers, init, (engine_path,)) as pool:
        for r in pool.imap(search, todo):
            found += r or []; n += 1
            if n % 20 == 0:
                print(n, "games", len(found), "puzzles", sum(p["played"] == p["moves"][1] for p in found), "found by the player",
                    collections.Counter(p["end"] for p in found), collections.Counter(len(p["moves"]) // 2 for p in found), f"{time.time() - t:.0f}s", flush=True)
                save(False)
    save(True); print("done", n, len(found))
