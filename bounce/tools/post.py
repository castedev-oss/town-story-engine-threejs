"""After the Blender render: burn flashes + captions, contact sheets, MP4.

Caption look measured on the references (groceries f150, shower f60, at 540x960):
  title  white semibold (Builder Sans-like; we use Segoe UI Variable Semibold Display, tracked -3.5 %), black
         stroke 3 px, faint soft shadow; cap height 22.5 px (4.17 % of width), first baseline at 20 % of height,
         line pitch 39 px, wrapped at 72 % of width. Never animates.
  sub    speaker line "Name: two words": same style at 0.7x cap height, baseline 33.5 px under the title's last
         baseline (or at the single-line position when there is no title). Hard cuts.
  voice  spoken-word caption (slap video): bold grotesk (Arial Bold), white, pop-in 0.78 -> 1.0 in 3 frames
  scream same, red #e8303a
  big    large centre-low text (legacy)
Flash effects (S.effect(t, "flash", color="#ffffff", half=3, peak=1.0)): one full frame at t, then an exponential
fade with a half-life of `half` 30-fps frames (slap f278: 170 -> 157 -> 147 -> 131 ...).
"""
import glob
import math
import os
import re
import subprocess

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WINF = os.environ.get("WINDIR", r"C:\Windows") + r"\Fonts"
TITLE_FONTS = [(os.path.join(WINF, "SegUIVar.ttf"), "Semibold Display"), (os.path.join(WINF, "seguisb.ttf"), None),
               (os.path.join(ROOT, "assets", "fonts", "Montserrat-800.ttf"), None)]
VOICE_FONTS = [(os.path.join(WINF, "arialbd.ttf"), None)] + TITLE_FONTS
# sizes relative to frame width (W) / height (H), from the 540x960 measurements
STYLES = {
    "title": dict(fonts=TITLE_FONTS, cap=22.5 / 540, base=192.5 / 960, pitch=39 / 960, stroke=3 / 540,
                  track=-0.035, wrap=0.72, color=(255, 255, 255)),
    "sub": dict(fonts=TITLE_FONTS, cap=16.0 / 540, base=226.0 / 960, below=33.5 / 960, pitch=30 / 960,
                stroke=2.6 / 540, track=-0.03, wrap=0.8, color=(255, 255, 255)),
    "voice": dict(fonts=VOICE_FONTS, cap=30.0 / 540, base=228 / 960, pitch=50 / 960, stroke=2.5 / 540, track=0.0,
                  wrap=0.8, color=(255, 255, 255), pop=True),
    "scream": dict(fonts=VOICE_FONTS, cap=34.0 / 540, base=230 / 960, pitch=54 / 960, stroke=2.5 / 540,
                   track=0.0, wrap=0.8, color=(232, 48, 58), pop=True),
    "big": dict(fonts=TITLE_FONTS, cap=30.0 / 540, base=0.64, pitch=56 / 960, stroke=4 / 540, track=-0.02,
                wrap=0.85, color=(255, 255, 255)),
}
# "word": one spoken word at a time, lowercase, rounded heavy (user reference "nobody", 2026-11-18):
# Fredoka Bold, white, thick black stroke, soft drop shadow, pops in.
WORD_FONTS = [(os.path.join(ROOT, "assets", "fonts", "Fredoka-var.ttf"), (700, 100))] + TITLE_FONTS
# 1.4x bigger (34 -> 47.6, stroke 5 -> 7); key words are yellow (#facc15) with the same dark outline.
STYLES["word"] = dict(fonts=WORD_FONTS, cap=47.6 / 540, base=0.61, pitch=78 / 960, stroke=7.0 / 540, track=0.0,
                      wrap=0.9, color=(255, 255, 255), pop=True)
KEY_COLOR = (250, 204, 21)                      # #facc15
_font_cache = {}


def _setvar(f, var):
    if isinstance(var, (list, tuple)):
        f.set_variation_by_axes(list(var))
    elif var:
        f.set_variation_by_name(var)


def _font(style, cap_px):
    """Font whose capital H is cap_px tall."""
    key = (style, cap_px)
    if key in _font_cache:
        return _font_cache[key]
    for path, var in STYLES[style]["fonts"]:
        if not os.path.exists(path):
            continue
        try:
            f = ImageFont.truetype(path, 100)
            _setvar(f, var)
            b = f.getbbox("H")
            size = max(6, int(round(100 * cap_px / (b[3] - b[1]))))
            f = ImageFont.truetype(path, size)
            _setvar(f, var)
            _font_cache[key] = f
            return f
        except Exception:
            continue
    raise RuntimeError("no caption font found")


def _advances(font, text, track_px):
    """x offset of every character (kerning from prefix lengths) plus tracking."""
    xs = []
    for i in range(len(text)):
        xs.append(font.getlength(text[:i]) + i * track_px)
    width = font.getlength(text) + max(0, len(text) - 1) * track_px
    return xs, width


def _wrap(font, text, track_px, max_w):
    lines = []
    for para in text.split("\n"):
        words, cur = para.split(" "), ""
        for w in words:
            t = (cur + " " + w).strip()
            if cur and _advances(font, t, track_px)[1] > max_w:
                lines.append(cur)
                cur = w
            else:
                cur = t
        lines.append(cur)
    return lines


def _layout(img, text, style, baseline_px=None, scale=1.0):
    """-> list of (line, x, baseline_y, font, track_px, stroke) and the last baseline."""
    W, H = img.size
    st = STYLES[style]
    cap = st["cap"] * W * scale
    font = _font(style, round(cap * 4) / 4)
    track = st["track"] * font.size
    sw = max(1, int(round(st["stroke"] * W * scale)))
    lines = _wrap(font, text, track, st["wrap"] * W)
    y = baseline_px if baseline_px is not None else st["base"] * H
    out = []
    for i, ln in enumerate(lines):
        w = _advances(font, ln, track)[1]
        out.append((ln, (W - w) / 2, y + i * st["pitch"] * H, font, track, sw))
    return out, out[-1][2] if out else y


def _char_colors(line, color, keys):
    """One colour per character: key words (by normalised text) yellow, the rest `color`."""
    if not keys:
        return [color] * len(line)
    out, pos = [], 0
    for w in line.split(" "):
        out += [KEY_COLOR if norm_word(w) in keys else color] * len(w)
        out.append(color)                       # the space
        pos += len(w) + 1
    return out[:len(line)]


def _render(img, items, color, shadow=True, keys=None):
    W, H = img.size
    if shadow:
        sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(sh)
        for ln, x, y, font, track, sw in items:
            xs, _ = _advances(font, ln, track)
            for ch, cx in zip(ln, xs):
                d.text((x + cx + sw * 0.5, y + sw * 1.2), ch, font=font, anchor="ls", fill=(0, 0, 0, 110),
                       stroke_width=sw, stroke_fill=(0, 0, 0, 110))
        img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(max(1.0, sw * 1.1))))
    d = ImageDraw.Draw(img)
    for pass_ in ("stroke", "fill"):           # all strokes first so neighbouring letters' strokes never cover fills
        for ln, x, y, font, track, sw in items:
            xs, _ = _advances(font, ln, track)
            cols = _char_colors(ln, color, keys)
            for ch, cx, col in zip(ln, xs, cols):
                if pass_ == "stroke":
                    d.text((x + cx, y), ch, font=font, anchor="ls", fill=(0, 0, 0, 255), stroke_width=sw,
                           stroke_fill=(0, 0, 0, 255))
                else:
                    d.text((x + cx, y), ch, font=font, anchor="ls", fill=col + (255,))


def _draw_caps(img, live, t, fps):
    """live: [(t0, t1, text, style)] -> draws title(s) first, then subs under the last title line."""
    last_title_base = None
    order = {"title": 0, "big": 1, "voice": 2, "scream": 2, "sub": 3}
    for cap in sorted(live, key=lambda c: order.get(c[3], 9)):
        t0, t1, text, style = cap[:4]
        keys = cap[4] if len(cap) > 4 else None
        style = style if style in STYLES else "title"
        st = STYLES[style]
        scale = 1.0
        if st.get("pop"):
            k = (t - t0) * 30.0                    # 30-fps frames since the caption appeared
            if k < 3:
                u = min(1.0, max(0.0, k / 3.0))
                scale = 0.78 + 0.22 * (1 - (1 - u) ** 2)
        base = None
        if style == "sub" and last_title_base is not None:
            base = last_title_base + st["below"] * img.size[1]
        items, lb = _layout(img, text, style, base, scale)
        if style == "title":
            last_title_base = lb
        _render(img, items, st["color"], keys=keys)


def norm_word(w):
    return re.sub(r"[^a-z0-9$']", "", w.lower())


def is_number_word(w):
    """Numbers and money ("$3", "500", "2,000", "$9.50") are always key words."""
    return bool(re.fullmatch(r"\$?\d[\d,.]*\$?", norm_word(w).replace("'", "")))


def _short(w):
    return len(re.sub(r"[^a-z]", "", w.lower())) <= 4


def word_captions(words, times, duration, beats=None):
    """Spoken words -> caption list [t0, t1, text, "word", key_words]. One word at a time, or two when both are
    short (4 letters or less, no sentence break between them). Key words (yellow): numbers and money, plus the
    words listed in a beat's optional "key" list. `beats` = plan.json beats; words are matched to beats in order,
    the same way plan_story times them."""
    keyed = set()                               # indices into `words` that a beat marked as key
    if beats:
        k = 0
        for b in beats:
            bw = [w for w in b["text"].split() if w.strip()]
            want = {norm_word(x) for x in (b.get("key") or [])}
            for w in bw:
                j = k
                while j < min(len(words), k + 4) and norm_word(words[j]) != norm_word(w):
                    j += 1
                if j >= len(words) or norm_word(words[j]) != norm_word(w):
                    j = min(k, len(words) - 1)
                if norm_word(w) in want:
                    keyed.add(j)
                k = j + 1
    items = []                                  # (index, cleaned text)
    for i, w in enumerate(words):
        t = w.strip('".,!?;:\u00bf\u00a1').lower()
        if t:
            items.append((i, t))
    caps, n = [], 0
    while n < len(items):
        i, t = items[n]
        group = [(i, t)]
        if (n + 1 < len(items) and _short(t) and _short(items[n + 1][1]) and not re.search(r"[.,!?;:]$", words[i])
                and not is_number_word(t) and not is_number_word(items[n + 1][1])):
            group.append(items[n + 1])
        n += len(group)
        j = group[-1][0]
        t0 = times[i][0]
        t1 = times[j + 1][0] if j + 1 < len(words) else duration
        keys = {norm_word(t) for gi, t in group if gi in keyed or is_number_word(t)}
        caps.append([t0, t1, " ".join(t for _, t in group), "word", keys])
    return caps


# ------------------------------------------------------------------ counters (plan.json "counter")
COUNTER_Y = {"top": 0.135, "center": 0.5, "bottom": 0.8}    # baseline of the number, as a share of the frame height
COUNTER_BAND = 0.2       # "top" means the top band: the top 20 % of the frame (shot_check keeps heads out of it)
COUNTER_MARGIN = 0.07    # the text always stays this share of the frame width away from each side
COUNTER_CAP = 80.0 / 540                                     # digit height relative to the frame width


def counter_span(c):
    """Seconds the count takes: `dur`, or 85 % of the time it is up (so the last number is held a moment)."""
    return c.get("dur") or max(0.2, 0.85 * (c["until"] - c["t"]))


def counter_value(c, t):
    """The number shown at time t (None = hidden). A counter {t, until, start, to, dur?}: it counts from `start` to
    `to` in whole steps, spread over the time it is up (or `dur` seconds), and holds the last number."""
    if t < c["t"] - 1e-6 or t >= c["until"] - 1e-6:
        return None
    span = counter_span(c)
    u = min(1.0, max(0.0, (t - c["t"]) / span))
    v = c["start"] + (c["to"] - c["start"]) * u
    return int(math.floor(v + 1e-9)) if c["to"] >= c["start"] else int(math.ceil(v - 1e-9))


def counter_text(c, v):
    return "%s%d%s" % (c.get("text", ""), v, c.get("suffix", ""))


def _draw_counters(img, counters, t):
    """A big number burned into the frame like a caption: heavy rounded font, thick dark outline, a little pop each
    time it changes."""
    W, H = img.size
    for c in counters:
        v = counter_value(c, t)
        if v is None:
            continue
        # age of the current number (seconds since it last changed), for the pop
        span = counter_span(c)
        steps = abs(int(c["to"]) - int(c["start"]))
        t_rel = t - c["t"]
        if t_rel < span and steps > 0:
            age = t_rel - math.floor(t_rel * steps / span + 1e-9) * span / steps     # each whole step is span/steps long
        else:
            age = t_rel if t_rel < span else 9.0
        pop = 1.0 + 0.25 * max(0.0, 1 - age * 30.0 / 5.0) if age < 0.2 else 1.0
        cap = COUNTER_CAP * W * pop
        font = _font("word", round(cap * 4) / 4)
        sw = max(2, int(round(cap * 0.14)))
        txt = counter_text(c, v)
        xs, total = _advances(font, txt, 0.0)
        room = W * (1 - 2 * COUNTER_MARGIN) - 2 * sw
        for _ in range(4):                                  # long text shrinks until it fits inside the margins
            if total <= room:
                break
            cap *= room / total * 0.98
            font = _font("word", max(8.0, round(cap * 4) / 4))
            sw = max(2, int(round(cap * 0.14)))
            room = W * (1 - 2 * COUNTER_MARGIN) - 2 * sw
            xs, total = _advances(font, txt, 0.0)
        x, y = (W - total) / 2, COUNTER_Y.get(c.get("pos", "top"), 0.17) * H
        col = tuple(int(c.get("color", "#facc15").lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))
        d = ImageDraw.Draw(img)
        for pass_ in ("stroke", "fill"):
            for ch, cx in zip(txt, xs):
                if pass_ == "stroke":
                    d.text((x + cx, y), ch, font=font, anchor="ls", fill=(0, 0, 0, 255), stroke_width=sw,
                           stroke_fill=(0, 0, 0, 255))
                else:
                    d.text((x + cx, y), ch, font=font, anchor="ls", fill=col + (255,))


def _flash_alpha(effects, t):
    a, col = 0.0, (255, 255, 255)
    for e in effects:
        if e.get("kind") != "flash":
            continue
        dt = (t - e["t"]) * 30.0
        if dt < -1e-6:
            continue
        v = e.get("peak", 1.0) * 0.5 ** (dt / max(0.1, e.get("half", 3.0)))
        if dt > e.get("frames", 30):
            v = 0.0
        if v > a:
            a, c = v, e.get("color", "#ffffff").lstrip("#")
            col = tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))
    return (a if a >= 0.02 else 0.0), col


def captions(fdir, data):
    """Burn flash effects and captions into the rendered frames (in place)."""
    caps = data.get("captions") or []
    flashes = [e for e in (data.get("effects") or []) if e.get("kind") == "flash"]
    counters = [e for e in (data.get("effects") or []) if e.get("kind") == "counter"]
    if not caps and not flashes and not counters:
        return
    fps = data["fps"]
    for f in sorted(glob.glob(os.path.join(fdir, "*.png"))):
        t = (int(os.path.basename(f)[:-4]) - 1) / fps
        live = [c for c in caps if c[0] <= t + 1e-6 < c[1]]
        fa, fcol = _flash_alpha(flashes, t)
        cnt = [c for c in counters if counter_value(c, t) is not None]
        if not live and fa <= 0 and not cnt:
            continue
        img = Image.open(f).convert("RGBA")
        if fa > 0:
            img = Image.blend(img, Image.new("RGBA", img.size, fcol + (255,)), min(1.0, fa))
        if cnt:
            _draw_counters(img, cnt, t)
        if live:
            _draw_caps(img, live, t, fps)
        img.convert("RGB").save(f)


def sheet(fdir, out, fps, per=None, cols=6, w=180):
    files = sorted(glob.glob(os.path.join(fdir, "*.png")))
    per = per or fps
    for s in range(0, len(files), per):
        chunk = files[s:s + per]
        tiles = []
        for f in chunk:
            im = cv2.imread(f)
            h = int(im.shape[0] * w / im.shape[1])
            im = cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
            n = int(os.path.basename(f)[:-4])
            bar = np.zeros((14, w, 3), np.uint8)
            cv2.putText(bar, "%d %.2fs" % (n, (n - 1) / fps), (2, 11), cv2.FONT_HERSHEY_PLAIN, 0.8, (80, 255, 255), 1)
            tiles.append(np.vstack([bar, im]))
        while len(tiles) % cols:
            tiles.append(np.zeros_like(tiles[0]))
        rows = [np.hstack(tiles[i:i + cols]) for i in range(0, len(tiles), cols)]
        cv2.imwrite(os.path.join(out, "sheet_%02d.jpg" % (s // per + 1)), np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 85])


def encode(fdir, mp4, fps):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(fps), "-i", os.path.join(fdir, "%04d.png"),
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "medium", mp4], check=True)
