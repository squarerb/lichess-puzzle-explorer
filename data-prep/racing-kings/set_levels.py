"""Gives every puzzle a level, 0 (easy) to 3 (expert), and puts the easier ones first.
There are no ratings to go by, so it's an estimate: how long the engine needs before it stays with
a move that works, how natural the move looks, and how many moves there are to find.
Run: set_levels.py engine racing.json hardness.json [found.json]"""
import json, multiprocessing as mp, os, sys
import chess, chess.engine, chess.variant

LADDER = [25, 100, 400, 1_600, 6_400, 25_600, 102_400, 409_600]
SHARE = [0.3, 0.6, 0.83]            # where easy, medium and hard end
VALUE = {chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}

def init(path):
    global engine
    engine = chess.engine.SimpleEngine.popen_uci(path)
    engine.configure({"Hash": 32, "Threads": 1})

def look(p):
    b, steps = chess.variant.RacingKingsBoard(p["fen"]), []
    for i, uci in enumerate(p["moves"]):
        if uci is None:
            continue
        m = chess.Move.from_uci(uci)
        if i % 2:
            right = {uci, *p["also"][i // 2]}
            settled = len(LADDER)
            for k in reversed(range(len(LADDER))):
                if engine.play(b, chess.engine.Limit(nodes=LADDER[k]), game=object()).move.uci() not in right:
                    break
                settled = k
            taken = b.piece_at(m.to_square)
            gain = VALUE[taken.piece_type] if taken else 0
            risk = VALUE[b.piece_type_at(m.from_square)] if b.is_attacked_by(not b.turn, m.to_square) else 0
            steps.append({"settled": settled, "right": len(right) / b.legal_moves.count(), "sacrifice": risk > gain,
                          "capture": bool(taken), "forward": b.piece_type_at(m.from_square) == chess.KING and m.to_square // 8 > m.from_square // 8})
        b.push(m)
    return p["id"], steps

def step_score(s):
    v = s["settled"] + 1.5 * s["sacrifice"] - 1 * (s["capture"] and not s["sacrifice"]) - 0.5 * s["forward"]
    return max(v, 0) * max(0.0, 1 - 3 * s["right"] if s["right"] > 0.1 else 1)

def score(steps):
    scores = sorted(map(step_score, steps), reverse=True)
    return scores[0] + 0.25 * sum(scores[1:]) + 0.4 * (len(steps) - 1)

if __name__ == "__main__":
    path, data, cache = sys.argv[1:4]
    puzzles = json.load(open(data))
    if os.path.exists(cache):
        hard = json.load(open(cache))
    else:
        with mp.Pool(6, init, (path,)) as pool:
            hard = dict(pool.map(look, puzzles, chunksize=1))
        json.dump(hard, open(cache, "w"))
    puzzles.sort(key=lambda p: score(hard[p["id"]]))
    for i, p in enumerate(puzzles):
        p["level"] = sum(i >= s * len(puzzles) for s in SHARE)
    json.dump(puzzles, open(data, "w"), separators=(",", ":"))
    for l in range(4):
        some = [p for p in puzzles if p["level"] == l]
        print(l, len(some), {by: sum(p.get("by") == by for p in some) for by in ("RoyalManiac", "E101", None)},
              "score %.1f-%.1f" % (score(hard[some[0]["id"]]), score(hard[some[-1]["id"]])), "moves %.1f" % (sum(len(p["also"]) for p in some) / len(some)),
              "moves that work %.1f" % (1 + sum(len(p["also"][0]) for p in some) / len(some)))
    if len(sys.argv) > 4:           # did players miss the harder ones more often?
        played = {p["gameUrl"]: (p["played"], p["moves"][1]) for p in json.load(open(sys.argv[4]))["found"]}
        for l in range(4):
            r = [played[p["url"]][0] == played[p["url"]][1] for p in puzzles if p["level"] == l and p["url"] in played]
            print("level", l, "found by", sum(r), "of", len(r), "players")
