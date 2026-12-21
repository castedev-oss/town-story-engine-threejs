"""When is each word spoken, in a language other than English (the English aligner is in narrate.py).

    python audio_tools/word_times.py <voice.wav> <script.txt> <lang> <out.json>

faster-whisper hears the words, then they are matched to the script's own words. It lives next to Kokoro in the small
separate Python (~/.cache/kokoro/venv); the listening model (about 460 MB) downloads itself the first time. Writes
[[start, end] or null, ...], one per script word (vo_prep.py fills the gaps).
"""
import difflib
import json
import re
import subprocess
import sys
import unicodedata


def norm(w):
    w = unicodedata.normalize("NFD", w.lower())
    return re.sub(r"[^a-z0-9]", "", "".join(c for c in w if not unicodedata.combining(c)))


def match(script, heard):
    """script [word], heard [(word, start, end)] -> [[start, end] or None] per script word."""
    a, b = [norm(w) for w in script], [norm(h[0]) for h in heard]
    out = [None] * len(script)
    for op, i0, i1, j0, j1 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op == "equal" or (op == "replace" and i1 - i0 == j1 - j0):
            for i, j in zip(range(i0, i1), range(j0, j1)):
                out[i] = [heard[j][1], heard[j][2]]
        elif op == "replace":                    # "6000" heard as "sei mila": share the stretch out by word length
            s, e = heard[j0][1], heard[j1 - 1][2]
            ws = [max(1, len(a[i])) for i in range(i0, i1)]
            per = (e - s) / sum(ws)
            for i, w in zip(range(i0, i1), ws):
                out[i] = [s, s + per * w]
                s = out[i][1]
    return out


def main():
    wav, script, lang, dst = sys.argv[1:5]
    from faster_whisper import WhisperModel
    toks = open(script, encoding="utf8").read().split()
    model = WhisperModel("small", device="cpu", compute_type="int8")
    import numpy as np
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", wav, "-ar", "16000", "-ac", "1", "-f", "s16le", "-"],
                         check=True, capture_output=True).stdout
    segs, _ = model.transcribe(np.frombuffer(pcm, np.int16).astype(np.float32) / 32768, language=lang, word_timestamps=True, beam_size=5,
                               initial_prompt=" ".join(toks)[:800])
    heard = [(w.word.strip(), float(w.start), float(w.end)) for s in segs for w in s.words if norm(w.word)]
    json.dump(match(toks, heard), open(dst, "w"))


if __name__ == "__main__":
    main()
