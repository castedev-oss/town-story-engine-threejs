"""Which sets three.js can draw: the one Python answer, read from the JavaScript so it cannot drift.

    import available_sets
    available_sets.names()               ['school_front', 'school_hall', ...]  built-in (web/sets/index.js SETS) + saved
                                         (setlib/<name>.js)
    available_sets.can_draw("cafeteria_night")   False; a "_night" set is drawable when its day set is
    available_sets.problems(["cafeteria", "school_hall"])   one plain sentence per set that can't be drawn

The same "_night" rule as main.js builderName: "<set>_night" draws "<set>" with the night look, except
baseplate_night, which is a set of its own.
"""
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
INDEX_JS = os.path.join(HERE, "web", "sets", "index.js")
SETLIB = os.environ.get("TSE_SETLIB") or os.path.join(HERE, "setlib")   # TSE_SETLIB: tests use a temporary set folder

_SETS_OBJECT = re.compile(r"export\s+const\s+SETS\s*=\s*\{([^}]*)\}")
_NAME = re.compile(r"^[A-Za-z0-9_-]+$")


def builtin(index_js=INDEX_JS):
    """The keys of `export const SETS = { ... }` in web/sets/index.js (shorthand `a, b` or `a: fn`)."""
    with open(index_js, encoding="utf-8") as fh:
        m = _SETS_OBJECT.search(fh.read())
    if not m:
        return []
    keys = []
    for part in m.group(1).split(","):
        key = part.split(":")[0].strip().strip("'\"")
        if _NAME.match(key):
            keys.append(key)
    return keys


def saved(setlib=SETLIB):
    """Sets written later as setlib/<name>.js (a <name>.json alone is staging info, not something to draw)."""
    if not os.path.isdir(setlib):
        return []
    return [f[:-3] for f in os.listdir(setlib) if f.endswith(".js") and _NAME.match(f[:-3])]


def names(index_js=INDEX_JS, setlib=SETLIB):
    return sorted(set(builtin(index_js)) | set(saved(setlib)))


def builder_name(set_name):
    """main.js builderName: the set whose build() draws set_name."""
    set_name = str(set_name)
    if set_name.endswith("_spooky"):
        return builder_name(set_name[:-len("_spooky")])
    if set_name.endswith("_night") and set_name != "baseplate_night":
        return set_name[:-len("_night")]
    return set_name


def can_draw(set_name, index_js=INDEX_JS, setlib=SETLIB):
    return builder_name(set_name) in names(index_js, setlib)


def _choices(sets):
    if len(sets) == 1:
        return sets[0]
    return ", ".join(sets[:-1]) + " or " + sets[-1]


def message(set_name, index_js=INDEX_JS, setlib=SETLIB):
    """One plain sentence for a set three.js can't draw yet."""
    return ("The set '%s' can't be drawn yet; use %s, or ask Claude to build a new set."
            % (set_name, _choices(names(index_js, setlib))))


def problems(set_names, index_js=INDEX_JS, setlib=SETLIB):
    """One sentence per set in set_names (in first-seen order, each once) that three.js can't draw yet."""
    out, seen = [], set()
    for s in set_names:
        if s in seen:
            continue
        seen.add(s)
        if not can_draw(s, index_js, setlib):
            out.append(message(s, index_js, setlib))
    return out
