"""Makes the Racing Kings puzzles for the site: the Lichess studies (without their
introductions) and the puzzles found in games. For every move the player has to find, it looks at
all legal moves, to know which others work too and how each wrong one is answered.
Run: build_racing.py engine studies_folder found.json work.json racing.json [workers]
The studies come from https://lichess.org/api/study/<id>.pgn. Safe to stop and start again."""
import json, multiprocessing as mp, os, re, sys
import chess, chess.engine, chess.pgn, chess.variant

STUDIES = [("oWzlQqEs", "RoyalManiac", "rm"), ("nEVtmo0J", "E101", "e"), ("8ZNDbJox", "hanbai", "hb"),
           ("UarW4OS0", "RoyalManiac", "ra"), ("tdcwBHtz", "RoyalManiac", "rb"), ("4aME6RmL", "RoyalManiac", "rc"),
           ("UGt0ox7u", "RoyalManiac", "rd"), ("fe8QkQoh", "Yehonatan-Chess", "yo"), ("WoBWK7wA", "Yehonatan-Chess", "ym"),
           ("vlAb1Df6", "sriramprasad", "sp")]
SKIP = {"e9", "e17", "rd10"}        # a joke, a boxed-in king and one its author calls incorrect
OPPONENT_FIRST = {"e8", "e27"}      # these start with the other side's move
PLAYER_FIRST = {"rb16"}             # and this one doesn't, though its board is turned round
FIRST, DEEP, REPLY, QUICK = 6_000_000, 2_000_000, 1_000_000, 100_000
WIN, LEVEL = 400, 60                # in centipawns
engine = None

def init(path):
    global engine
    engine = chess.engine.SimpleEngine.popen_uci(path)
    engine.configure({"Hash": 64, "Threads": 1})

def analyse(b, nodes, moves=None):
    r = engine.analyse(b, chess.engine.Limit(nodes=nodes), root_moves=moves, game=object())
    return r["score"].relative.score(mate_score=100_000), r["pv"]

def works(v, best, goal):
    if goal == "win":
        return v >= min(WIN, best)
    return v >= min(-LEVEL, best) if goal == "draw" else v >= best - LEVEL

def options(b, best, goal, main):
    """Every other move that works, and the answer to each one that doesn't."""
    also, bad = [], {}
    for m in list(b.legal_moves):
        if m == main:
            continue
        b.push(m)
        over = b.is_game_over()
        result = b.result() if over else None
        b.pop()
        if over:
            v, pv = (0 if result == "1/2-1/2" else 100_000), [m]
        else:
            v, pv = analyse(b, QUICK, [m])
            if v > best - 400 or works(v, best, goal) or v > -LEVEL - 200 and goal == "draw":
                v, pv = analyse(b, DEEP, [m])
        if works(v, best, goal):
            also.append(m.uci())
        else:
            bad[m.uci()] = (pv[1].uci() if len(pv) > 1 else "") + ("L" if v <= -WIN else "D")
    return also, bad

def build(p):
    b = chess.variant.RacingKingsBoard(p["fen"])
    given = [chess.Move.from_uci(u) for u in p.pop("line")]
    moves = [None]                  # the opponent's first move, if the puzzle has one
    if p.pop("setup"):
        moves = [given[0].uci()]
        b.push(given.pop(0))
    if len(given) % 2 == 0:
        given = given[:-1]          # end on the player's move
    best, pv = analyse(b, FIRST)
    goal = p["goal"] = "win" if best >= WIN else "draw" if abs(best) <= 20 or p["says_draw"] and abs(best) <= LEVEL else "best"
    most = (len(given) + 1) // 2 or (6 if goal == "win" else 3)
    steps, reply = [], None
    while True:
        if steps:
            best, pv = analyse(b, DEEP)
        main = given[2 * len(steps)] if given else pv[0]
        also, bad = options(b, best, goal, main)
        if main != pv[0] and pv[0].uci() in bad:    # the longest look liked another move better
            del bad[pv[0].uci()]
            also.append(pv[0].uci())
        if steps and len(also) > (3 if given else 1):
            b.pop()                 # nothing left to find
            break
        if reply:
            moves.append(reply.uci())
        moves.append(main.uci())
        value = best if main == pv[0] else analyse(b, DEEP, [main])[0]
        steps.append({"also": also, "bad": bad, "best": best, "value": value, "engine": pv[0].uci()})
        b.push(main)
        if b.is_game_over() or len(steps) >= most:
            break
        reply = given[2 * len(steps) - 1] if given else analyse(b, REPLY)[1][0]
        b.push(reply)
        if b.is_game_over():
            b.pop()
            break
    rest = [m.uci() for m in given[2 * len(steps) - 1:]]    # how it goes on, to look through afterwards
    for uci in rest:
        b.push_uci(uci)
    while not b.is_game_over() and len(rest) < 16:
        rest.append(analyse(b, REPLY)[1][0].uci())
        b.push_uci(rest[-1])
    return {**p, "moves": moves, "steps": steps, "rest": rest, "result": b.result()}

def load(folder, found):
    for study, by, short in STUDIES:
        n = 0
        with open(os.path.join(folder, study + ".pgn")) as f:
            while game := chess.pgn.read_game(f):
                h = game.headers
                if h["ChapterName"].lower() == "introduction":
                    continue
                n += 1
                key, line, text = f"{short}{n}", [m.uci() for m in game.mainline_moves()], " ".join(game.comments)
                # In a Lichess lesson the board faces the player, so the other side moves first if it isn't their turn.
                lesson = h.get("ChapterMode") == "gamebook" and h["Orientation"][0] != h["FEN"].split()[1] and key not in PLAYER_FIRST
                composer = re.search(r"Credits to @(\w+) for composing", " ".join(" ".join(x.comments) for x in [game, *game.mainline()]))
                if key not in SKIP:
                    yield {"id": key, "by": by, "n": n, "fen": h["FEN"], "url": h["ChapterURL"], "line": line, "setup": lesson or key in OPPONENT_FIRST,
                           "says_draw": "draw" in (text + (h["ChapterName"] if by != "RoyalManiac" else "")).lower(),
                           "ours": len(line) < 2 and (not line or key in OPPONENT_FIRST), "composer": composer and composer[1]}
    for i, p in enumerate(sorted(json.load(open(found))["found"], key=lambda p: (p["settled"], len(p["moves"]))), 1):
        yield {"id": f"g{i}", "by": None, "n": i, "fen": p["fen"], "url": p["gameUrl"], "line": p["moves"], "setup": True, "says_draw": False}

if __name__ == "__main__":
    path, folder, found, work, out = sys.argv[1:6]
    done = json.load(open(work)) if os.path.exists(work) else {}
    puzzles = list(load(folder, found))
    with mp.Pool(int(sys.argv[6]) if len(sys.argv) > 6 else 4, init, (path,)) as pool:
        for p in pool.imap_unordered(build, [p for p in puzzles if p["id"] not in done]):
            done[p["id"]] = p
            json.dump(done, open(work + ".tmp", "w")); os.replace(work + ".tmp", work)
            print(len(done), "of", len(puzzles), p["id"], p["goal"], len(p["steps"]), "moves,", [len(s["also"]) for s in p["steps"]], "also work", flush=True)
    good, seen = [], set()
    for q in puzzles:
        p = done[q["id"]]
        b = chess.variant.RacingKingsBoard(p["fen"])
        if p["moves"][0]:
            b.push_uci(p["moves"][0])
        # Stop before a move of the study's that the engine disagrees with.
        good_for = next((i for i, x in enumerate(p["steps"]) if x["value"] < x["best"] - 160 and x["value"] < WIN), len(p["steps"]))
        if 0 < good_for < len(p["steps"]):
            p = {**p, "steps": p["steps"][:good_for], "moves": p["moves"][:2 * good_for], "rest": p["moves"][2 * good_for:] + p["rest"]}
        key, first, s = (b.board_fen(), b.turn), p["steps"][0], p["steps"]
        if key in seen:
            why = "already have it"
        elif p["by"] is None and (p["goal"] != "win" or any(x["also"] and x["best"] < 99_999 or x["value"] < WIN for x in s)):
            why = "didn't hold up"
        elif good_for == 0 and q["id"] != "rm45":
            why = "the engine finds a much better move"
        elif first["best"] <= -WIN:
            why = "lost anyway"
        elif 2 * len(first["also"]) >= b.legal_moves.count():
            why = "most moves work"
        else:
            why = None
        if why:
            print("dropped", p["id"], why, p["goal"], [(x["best"], x["value"], len(x["also"])) for x in s])
            continue
        seen.add(key)
        good.append({"id": p["id"], **({"by": p["by"]} if p["by"] else {}), **({"composer": q["composer"]} if q.get("composer") else {}),
                     **({"ours": 1} if q.get("ours") else {}), "fen": p["fen"], "url": p["url"], "goal": p["goal"],
                     "moves": p["moves"], "also": [x["also"] for x in s], "bad": [x["bad"] for x in s], "rest": p["rest"]})
    n = 0
    for p in good:                  # number the ones from games again, without gaps
        if "by" not in p:
            n += 1; p["id"] = f"g{n}"
    json.dump(good, open(out, "w"), separators=(",", ":"))
    print("done", len(good))
