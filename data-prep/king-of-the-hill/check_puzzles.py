"""Checks every puzzle again with much more thinking time, and notes what makes each move hard to find.
Run: check_puzzles.py raw.json engine checked.json [nodes]"""
import collections, json, multiprocessing as mp, os, sys
import chess, chess.engine, chess.variant

NODES = int(sys.argv[4]) if len(sys.argv) > 4 else 3_000_000
LADDER = [100, 400, 1_600, 6_400, 25_600, 102_400, 409_600]
CENTRE = [chess.D4, chess.E4, chess.D5, chess.E5]
VALUE = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}
engine = None

def init(path):
    global engine
    engine = chess.engine.SimpleEngine.popen_uci(path)
    engine.configure({"Hash": 256, "Threads": 1})

def to_centre(square):
    return min(chess.square_distance(square, c) for c in CENTRE)

def features(b, move):
    """How hard this move looks: how long the engine needs to settle on it, and what kind of move it is."""
    settled = len(LADDER)
    for i in reversed(range(len(LADDER))):
        if engine.play(b, chess.engine.Limit(nodes=LADDER[i]), game=object()).move != move:
            break
        settled = i
    king = b.piece_type_at(move.from_square) == chess.KING
    taken = b.piece_at(move.to_square)
    gain = VALUE[taken.piece_type] if taken else 0
    risk = VALUE[b.piece_type_at(move.from_square)] if b.is_attacked_by(not b.turn, move.to_square) else 0
    return {"settled": settled, "check": b.gives_check(move), "capture": b.is_capture(move),
            "climb": king and to_centre(move.to_square) < to_centre(move.from_square),
            "king": king, "sacrifice": risk > gain, "legal": b.legal_moves.count(), "in_check": b.is_check()}

def check(p):
    b = chess.variant.KingOfTheHillBoard(p["fen"])
    b.push_uci(p["moves"][0])
    steps = []
    for i, uci in enumerate(p["moves"][1:]):
        if i % 2 == 0:
            lines = engine.analyse(b, chess.engine.Limit(nodes=NODES), multipv=2, game=object())
            s = [x["score"].relative for x in lines]
            if not (s[0].is_mate() and s[0].mate() > 0):
                return None, "not a forced win"
            if s[0].mate() != 1:
                if lines[0]["pv"][0].uci() != uci:
                    return None, "another move is best"
                if len(s) > 1 and s[1].score(mate_score=100000) > 150:
                    return None, "another move also wins"
            steps.append(features(b, chess.Move.from_uci(uci)))
        b.push_uci(uci)
    if not (b.is_variant_win() or b.is_variant_loss() or b.is_checkmate()):
        return None, "does not end the game"
    return {**p, "steps": steps}, None

if __name__ == "__main__":
    seen, unique = set(), []
    for p in json.load(open(sys.argv[1])):
        key = " ".join(p["fen"].split()[:2]) + p["moves"][0]
        if key not in seen:
            seen.add(key)
            unique.append(p)
    with mp.Pool(os.cpu_count(), init, (sys.argv[2],)) as pool:
        results = pool.map(check, unique, chunksize=1)
    good = [p for p, _ in results if p]
    json.dump(good, open(sys.argv[3], "w"))
    print(len(unique), "unique,", len(good), "good;", collections.Counter(why for _, why in results if why))
