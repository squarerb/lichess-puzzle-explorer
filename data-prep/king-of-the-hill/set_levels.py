"""Sets the levels and writes the puzzles for the site.
For puzzles of two moves or more we know whether the player in the game found
the first move. A small model learns from that what makes a move hard to find,
and gives every puzzle a chance of being solved.
Run: set_levels.py checked.json hill.json   (hill.json keeps the ids it has)"""
import collections, json, math, os, sys
import numpy as np

def row(step, elo):
    return [1, step["settled"] >= 1, step["settled"] >= 5, step["sacrifice"], step["climb"], step["check"], step["capture"],
            math.log(step["legal"]), (elo - 1700) / 200]

def fit(X, y, ridge=1.0):
    w = np.zeros(X.shape[1])
    R = ridge * np.eye(len(w)); R[0, 0] = 0
    for _ in range(50):
        p = 1 / (1 + np.exp(-X @ w))
        w += np.linalg.solve((X * (p * (1 - p))[:, None]).T @ X + R, X.T @ (y - p) - R @ w)
    return w

def chance(p, w):
    """The chance that a 1700 player finds every move. The last one wins on the spot."""
    out = 0.95
    for step in p["steps"][:-1]:
        out *= 1 / (1 + math.exp(-np.dot(row(step, 1700), w)))
    return out

if __name__ == "__main__":
    puzzles = json.load(open(sys.argv[1]))
    known = [p for p in puzzles if p.get("played") and len(p["steps"]) > 1]
    X = np.array([row(p["steps"][0], p["elo"]) for p in known], float)
    y = np.array([p["played"] == p["moves"][1] for p in known], float)
    w = fit(X, y)
    print("weights", dict(zip("base settled1 settled5 sacrifice climb check capture legal elo".split(), w.round(2))))

    longer = sorted((p for p in puzzles if len(p["steps"]) > 1), key=lambda p: -chance(p, w))
    cuts = [chance(longer[int(len(longer) * q)], w) for q in (0.4, 0.75)]
    level = lambda p, w=w: 0 if len(p["steps"]) == 1 else 1 + sum(chance(p, w) <= c for c in cuts)

    # How it does on games it hasn't learned from.
    fold = np.random.default_rng(1).permutation(len(known)) % 10
    found, score = collections.defaultdict(list), np.zeros(len(known))
    for k in range(10):
        wk = fit(X[fold != k], y[fold != k])
        for i in np.where(fold == k)[0]:
            found[level(known[i], wk)].append(y[i]); score[i] = X[i] @ wk
    auc = np.mean([(a > b) + (a == b) / 2 for a in score[y == 1] for b in score[y == 0]])
    print("AUC %.2f;" % auc, "first move found in the game:", {k: f"{np.mean(v):.0%} of {len(v)}" for k, v in sorted(found.items())})

    key = lambda p: " ".join(p["fen"].split()[:2]) + p["moves"][0]
    old = {key(p): p["id"] for p in json.load(open(sys.argv[2]))} if os.path.exists(sys.argv[2]) else {}
    number = max([int(i[1:]) for i in old.values()], default=0)
    out = []
    for p in sorted(puzzles, key=lambda p: (level(p), -chance(p, w))):
        id = old.get(key(p))
        if not id:
            number += 1
            id = f"h{number:03}"
        out.append({"id": id, "level": level(p), "fen": p["fen"], "moves": p["moves"], "gameUrl": p["gameUrl"]})
    print(len(old), "old,", len(set(old.values()) - {p["id"] for p in out}), "of them gone;", len(out), "in all;",
          {l: collections.Counter(len(p["moves"]) // 2 for p in out if p["level"] == l) for l in range(4)})
    open(sys.argv[2], "w").write("[\n" + ",\n".join(json.dumps(p, separators=(",", ":")) for p in out) + "\n]\n")
