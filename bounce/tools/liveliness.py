"""Keep-it-lively check: the main character must not just stand there for several beats in a row.

The main character is the one with the most entries in the plan's "do" lists. A beat gives them a body action when
they have a verb other than face / look / hold in it. Two or more such beats in a row with none is a problem.

    msgs = check_plan(plan_dict)      # -> ["beats 3-4: leo just stands there; give him an action (...)"]
"""
from collections import Counter

NOT_BODY = {"face", "look", "hold"}
MIN_RUN = 2


def main_character(plan):
    """The role that appears most in "do" lists (ties: the first one in the cast)."""
    n = Counter(d["who"] for b in plan.get("beats", []) for d in b.get("do", []) if "who" in d)
    if not n:
        return None
    cast = list(plan.get("cast", {}))
    best = max(n.values())
    tops = [w for w in n if n[w] == best]
    return min(tops, key=lambda w: cast.index(w) if w in cast else 999)


def check_plan(plan):
    who = main_character(plan)
    if who is None:
        return []
    flat, run = [], []                         # flat: (first, last) beat numbers of each still run
    for i, b in enumerate(plan.get("beats", [])):
        moves = any(d.get("who") == who and d.get("do") not in NOT_BODY for d in b.get("do", []))
        if moves:
            if len(run) >= MIN_RUN:
                flat.append((run[0], run[-1]))
            run = []
        else:
            run.append(i)
    if len(run) >= MIN_RUN:
        flat.append((run[0], run[-1]))
    return ["beats %d-%d: %s just stands there; give them an action (nod, point, jump, hop, shock...)"
            % (a, z, who) for a, z in flat]
