"""Make the narration for a video: <clip>/audio/vo_raw.(mp3|wav), from the clip's script.txt.

    python audio_tools/make_voice.py <clip_dir>                 the narrator (or voice) picked in settings.json
    python audio_tools/make_voice.py <clip_dir> --provider kokoro --voice am_puck
    python audio_tools/make_voice.py <clip_dir> --narrator emma    a ready-made narrator (see NARRATORS below)
    python audio_tools/make_voice.py --list [provider]          show some voices you can pick

The default is the "classic" narrator. To use another voice, set "narrator": "" in settings.json and pick a
"provider" there:

    edge        FREE. Microsoft's online voices (no account, no key). Needs internet.
    kokoro      FREE. Runs on your own computer, works offline. Downloads ~340 MB the first time.
    elevenlabs  The best voices. Needs an ElevenLabs key in keys.env (free plan: about 10 minutes a month).

If the picked one fails, the free ones are tried next, so you always get a voice.
"""
import argparse
import asyncio
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import settings  # noqa: E402

DEFAULT_VOICE = {"edge": "en-US-AndrewNeural", "kokoro": "am_puck", "elevenlabs": "TX3LPaxmHKxFdv7VOQHJ"}
SOME_VOICES = {
    "edge": ["en-US-AndrewNeural (young man, default)", "en-US-BrianNeural (relaxed man)",
             "en-US-ChristopherNeural (deep man)", "en-US-EricNeural (bright man)", "en-US-AvaNeural (young woman)",
             "en-US-JennyNeural (friendly woman)", "en-US-AnaNeural (kid girl)", "en-GB-RyanNeural (British man)",
             "...all of them: python -m edge_tts --list-voices"],
    "kokoro": ["am_puck (young man, default)", "am_michael (man)", "am_adam (deep man)", "am_echo (man)",
               "af_heart (woman)", "af_bella (woman)", "af_nicole (soft woman)", "bm_george (British man)"],
    "elevenlabs": ["TX3LPaxmHKxFdv7VOQHJ (Liam, default)", "pNInz6obpgDQGcFmaJgB (Adam)",
                   "ErXwobaYiN019PkySvjV (Antoni)", "...or paste any voice id from elevenlabs.io/app/voice-library"],
}
# Ready-made narrators, all free Kokoro voices. pitch: played this much faster like a tape, so it also sounds
# higher (1.0 = natural). wpm: the final pace in words a minute, reached without changing the pitch again.
NARRATORS = {
    "classic": dict(voice="am_adam", pitch=1.2, wpm=240, about="deep man, fast (the viral sound)"),
    "classic_slow": dict(voice="am_adam", pitch=1.2, wpm=225, about="the same man, a little calmer"),
    "mia": dict(voice="af_heart", pitch=1.12, wpm=235, about="American woman"),
    "emma": dict(voice="bf_emma", pitch=1.12, wpm=235, about="British woman"),
    "kid": dict(voice="af_sky", pitch=1.3, wpm=235, about="young and high, for stories told by a kid"),
    "grandpa": dict(voice="am_onyx", pitch=0.95, wpm=195, about="deep and old, for creepy stories"),
    "italiano": dict(voice="im_nicola", pitch=1.2, wpm=205, lang="it", about="Italian man, fast"),
    "italiana": dict(voice="if_sara", pitch=1.1, wpm=205, lang="it", about="Italian woman, fast"),
}
# Kokoro reads a voice's language from the first letter of its name.
KOKORO_LANG = {"a": "en-us", "b": "en-gb", "i": "it", "e": "es", "f": "fr-fr", "p": "pt-br"}
KOKORO_DIR = os.path.join(os.path.expanduser("~"), ".cache", "kokoro")
KOKORO_FILES = {
    "kokoro-v1.0.onnx": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx",
    "voices-v1.0.bin": "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin",
}


def edge(text, voice, speed, out_dir):
    import edge_tts
    rate = "%+d%%" % round((speed - 1.0) * 100)
    path = os.path.join(out_dir, "vo_raw.mp3")
    asyncio.run(edge_tts.Communicate(text, voice, rate=rate).save(path))
    if os.path.getsize(path) < 2000:
        raise RuntimeError("Microsoft sent back an empty voice file")
    return path


def kokoro_ready():
    return all(os.path.exists(os.path.join(KOKORO_DIR, f)) for f in KOKORO_FILES)


def kokoro_download():
    os.makedirs(KOKORO_DIR, exist_ok=True)
    for name, url in KOKORO_FILES.items():
        dst = os.path.join(KOKORO_DIR, name)
        if not os.path.exists(dst):
            print("downloading the free Kokoro voice model (%s, one time only)..." % name)
            urllib.request.urlretrieve(url, dst + ".part")
            os.replace(dst + ".part", dst)


def _side_python():
    """Kokoro does not install on the newest Pythons, so it may live in its own small Python here."""
    return os.path.join(KOKORO_DIR, "venv", *(("Scripts", "python.exe") if os.name == "nt" else ("bin", "python")))


def kokoro_importable():
    try:
        import kokoro_onnx  # noqa: F401
        return True
    except ImportError:
        return False


def kokoro_side_install():
    """Make that small separate Python (3.12) with uv. True when it works."""
    uv, env = shutil.which("uv"), os.path.join(KOKORO_DIR, "venv")
    if not uv:
        return False
    os.makedirs(KOKORO_DIR, exist_ok=True)
    for cmd in ([uv, "venv", "-q", "--clear", "--python", "3.12", env],
                [uv, "pip", "install", "-q", "--python", _side_python(), "kokoro-onnx", "soundfile",
                 "faster-whisper"]):
        if subprocess.run(cmd).returncode:
            return False
    return True


def kokoro(text, voice, speed, out_dir):
    if not kokoro_importable() and os.path.exists(_side_python()):
        with tempfile.TemporaryDirectory() as tmp:
            txt = os.path.join(tmp, "text.txt")
            with open(txt, "w", encoding="utf8") as f:
                f.write(text)
            subprocess.run([_side_python(), os.path.abspath(__file__), "--kokoro-worker", txt, voice, str(speed),
                            os.path.abspath(out_dir)], check=True)
        return os.path.join(out_dir, "vo_raw.wav")
    import numpy as np
    import soundfile as sf
    from kokoro_onnx import Kokoro
    kokoro_download()
    tts = Kokoro(os.path.join(KOKORO_DIR, "kokoro-v1.0.onnx"), os.path.join(KOKORO_DIR, "voices-v1.0.bin"))
    samples, sr = tts.create(text, voice=voice, speed=float(speed),
                             lang=KOKORO_LANG.get(voice[:1], "en-us"))
    path = os.path.join(out_dir, "vo_raw.wav")
    sf.write(path, np.asarray(samples, dtype=np.float32), sr)
    return path


def elevenlabs(text, voice, speed, out_dir):
    key = settings.key("ELEVENLABS_API_KEY")
    if not key:
        raise RuntimeError("no ELEVENLABS_API_KEY in keys.env")
    req = urllib.request.Request(
        "https://api.elevenlabs.io/v1/text-to-speech/%s" % voice,
        data=json.dumps(dict(text=text, model_id="eleven_multilingual_v2",
                             voice_settings=dict(stability=0.45, similarity_boost=0.8,
                                                 speed=max(0.7, min(1.2, speed))))).encode(),
        headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg"})
    path = os.path.join(out_dir, "vo_raw.mp3")
    try:
        data = urllib.request.urlopen(req, timeout=300).read()
    except urllib.error.HTTPError as e:
        raise RuntimeError("ElevenLabs said no (HTTP %d): %s" % (e.code, e.read()[:300].decode("utf8", "replace")))
    open(path, "wb").write(data)
    return path


def narrator_filter(seconds, words, pitch, wpm, sr):
    """The ffmpeg filter that takes a plain reading to the narrator's pitch and pace."""
    tempo = (seconds / pitch) / (words * 60.0 / wpm)
    return "asetrate=%d,aresample=%d,atempo=%.4f" % (round(sr * pitch), sr, max(0.5, min(2.0, tempo)))


def narrate(text, name, out_dir):
    import wave
    n = NARRATORS[name]
    with tempfile.TemporaryDirectory() as tmp:
        raw, wav = kokoro(text, n["voice"], 0.83, tmp), os.path.join(tmp, "pcm.wav")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", raw, "-c:a", "pcm_s16le", wav], check=True)
        with wave.open(wav) as w:
            sr, seconds = w.getframerate(), w.getnframes() / float(w.getframerate())
        path = os.path.join(out_dir, "vo_raw.wav")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-af",
                        narrator_filter(seconds, len(text.split()), n["pitch"], n["wpm"], sr), path], check=True)
    return path


PROVIDERS = dict(edge=edge, kokoro=kokoro, elevenlabs=elevenlabs)


def make(clip, provider=None, voice=None, speed=None, narrator=None):
    cfg = settings.load()["voice"]
    if narrator is None and not (provider or voice):
        narrator = cfg.get("narrator")
    if narrator and narrator not in NARRATORS:
        sys.exit("no narrator called %r. Pick one of: %s" % (narrator, ", ".join(NARRATORS)))
    provider = provider or cfg.get("provider", "edge")
    speed = float(speed or cfg.get("speed", 1.1))
    text = open(os.path.join(clip, "script.txt"), encoding="utf8").read().strip()
    out_dir = os.path.join(clip, "audio")
    os.makedirs(out_dir, exist_ok=True)
    for old in ("vo_raw.mp3", "vo_raw.wav", "narrator.txt"):
        if os.path.exists(os.path.join(out_dir, old)):
            os.remove(os.path.join(out_dir, old))
    if narrator:
        try:
            path = narrate(text, narrator, out_dir)
            # vo_prep reads this note and leaves the narrator's own pace and pauses alone
            with open(os.path.join(out_dir, "narrator.txt"), "w", encoding="utf8") as f:
                f.write(narrator)
            print("voice made with the %s narrator -> %s" % (narrator, path))
            return path
        except Exception as e:  # noqa: BLE001  (fall back to the usual voices)
            print("the %s narrator did not work: %s\n(set it up with: python setup_check.py --kokoro)" % (narrator, e))
    order = [provider] + [p for p in ("edge", "kokoro") if p != provider]
    for i, p in enumerate(order):
        v = (voice or cfg.get(p + "_voice")) if i == 0 else cfg.get(p + "_voice")
        v = (v or DEFAULT_VOICE[p]).split(" ")[0]
        try:
            path = PROVIDERS[p](text, v, speed, out_dir)
            print("voice made with %s (%s) -> %s" % (p, v, path))
            return path
        except Exception as e:  # noqa: BLE001  (try the next free one)
            print("the %s voice did not work: %s" % (p, e))
    sys.exit("No voice could be made. Check your internet, or record yourself and save it as "
             + os.path.join(out_dir, "vo_raw.mp3"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("clip", nargs="?")
    ap.add_argument("--provider", choices=list(PROVIDERS))
    ap.add_argument("--voice")
    ap.add_argument("--narrator", choices=list(NARRATORS))
    ap.add_argument("--kokoro-worker", nargs=4, help=argparse.SUPPRESS)
    ap.add_argument("--speed", type=float)
    ap.add_argument("--list", nargs="?", const="all")
    a = ap.parse_args()
    if a.kokoro_worker:
        txt, voice, speed, out = a.kokoro_worker
        kokoro(open(txt, encoding="utf8").read(), voice, float(speed), out)
        return
    if a.list:
        if a.list == "all":
            print("narrators:")
            for k, n in NARRATORS.items():
                print("   %s (%s)" % (k, n["about"]))
        for p, vs in SOME_VOICES.items():
            if a.list in ("all", p):
                print(p + ":")
                for v in vs:
                    print("   " + v)
        return
    if not a.clip:
        ap.error("give the clip folder, e.g. bounce/clips/my_video")
    make(a.clip, a.provider, a.voice, a.speed, a.narrator)


if __name__ == "__main__":
    main()
