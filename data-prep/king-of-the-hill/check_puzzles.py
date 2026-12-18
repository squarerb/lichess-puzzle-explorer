"""Second look at every puzzle with much more thinking time, then pick the set.
Run: check_puzzles.py raw.json engine out.json 3000000"""
import json, multiprocessing as mp, random, sys
import chess, chess.engine, chess.variant
engine = None
def init(path):
    global engine
    engine = chess.engine.SimpleEngine.popen_uci(path); engine.configure({"Hash": 256, "Threads": 1})
def check(p):
    b = chess.variant.KingOfTheHillBoard(p["fen"]); b.push_uci(p["moves"][0])
    for i, uci in enumerate(p["moves"][1:]):
        if i % 2 == 0:
            r = engine.analyse(b, chess.engine.Limit(nodes=NODES), multipv=2)
            s = [x["score"].relative for x in r]
            if not (s[0].is_mate() and s[0].mate() > 0): return None, "not a forced win"
            if s[0].mate() != 1:
                if r[0]["pv"][0].uci() != uci: return None, "another move is best"
                if len(s) > 1 and s[1].score(mate_score=100000) > 150: return None, "another move also wins"
        b.push_uci(uci)
    if not (b.is_variant_win() or b.is_variant_loss() or b.is_checkmate()): return None, "does not end the game"
    return p, None
NODES = int(sys.argv[4])
if __name__ == "__main__":
    raw = json.load(open(sys.argv[1])); seen = set(); uniq = []
    for p in raw:
        k = " ".join(p["fen"].split()[:2]) + p["moves"][0]
        if k not in seen: seen.add(k); uniq.append(p)
    random.seed(7); one = [p for p in uniq if len(p["moves"]) == 2]; more = [p for p in uniq if len(p["moves"]) > 2]
    random.shuffle(one); one = one[:90]
    with mp.Pool(8, init, (sys.argv[2],)) as pool: res = pool.map(check, one + more, chunksize=1)
    import collections; print(len(uniq), "unique;", collections.Counter(w for _, w in res))
    ok = [p for p, w in res if p]
    ok = [p for p in ok if len(p["moves"]) == 2][:60] + [p for p in ok if len(p["moves"]) > 2]
    for i, p in enumerate(ok, 1): p["id"] = f"h{i:03}"
    out = [{k: p[k] for k in ("id", "fen", "moves", "gameUrl")} for p in ok]
    open(sys.argv[3], "w").write("[\n" + ",\n".join(json.dumps(p, separators=(",", ":")) for p in out) + "\n]\n")
    print(len(out), collections.Counter((p["end"], len(p["moves"]) // 2) for p in ok))
