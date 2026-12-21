"""Warnings from segment renders: collected from every segment, shown once each after they finish."""

HEADER = "Some things could not be drawn yet:"
PREFIX = "warning: "
NOT_DRAWN = PREFIX + "not drawn yet:"


def _plain(line):
    """'Warning: x' or 'WARNING:  x' -> 'warning: x'; None when the line is not a warning."""
    head, sep, rest = line.strip().partition(":")
    if not sep or head.lower() != "warning":
        return None
    return PREFIX + rest.strip()


def collect(outputs):
    """outputs: the text each segment printed -> its warning lines (any case), in one plain form, deduped, in
    first-seen order."""
    seen = []
    for text in outputs:
        for line in (text or "").splitlines():
            line = _plain(line)
            if line and line not in seen:
                seen.append(line)
    return seen


def show(lines):
    """Things not drawn yet under HEADER, then every other warning (a slow graphics card, a leftover folder)."""
    not_drawn = [line for line in lines if line.startswith(NOT_DRAWN)]
    if not_drawn:
        print(HEADER)
        for line in not_drawn:
            print("  " + line, flush=True)
    for line in lines:
        if not line.startswith(NOT_DRAWN):
            print(line, flush=True)
