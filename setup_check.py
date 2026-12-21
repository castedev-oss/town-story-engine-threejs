"""Checks that everything this project needs is on your computer, and fixes what it can.

    python setup_check.py           look only, change nothing
    python setup_check.py --fix     also install what is missing (Python packages, FFmpeg, Chrome)
    python setup_check.py --kokoro  also set up the free offline voice (Kokoro, ~340 MB download)

Every line says OK, or what is wrong and exactly what to do about it.
"""
import argparse
import importlib
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
WIN, MAC = sys.platform == "win32", sys.platform == "darwin"

PACKAGES = [  # (import name, pip name, what it is for)
    ("numpy", "numpy", "maths"),
    ("scipy", "scipy", "sound"),
    ("PIL", "pillow", "pictures"),
    ("cv2", "opencv-python-headless", "video frames"),
    ("soundfile", "soundfile", "sound files"),
    ("pocketsphinx", "pocketsphinx", "lines the captions up with the voice"),
    ("edge_tts", "edge-tts", "the free voice"),
    ("websockets", "websockets", "talks to Chrome, which draws the video"),
]

problems = []


def ok(msg):
    print("  [OK]        " + msg)


def bad(msg, fix):
    print("  [MISSING]   " + msg)
    print("              -> " + fix)
    problems.append(msg)


def note(msg):
    print("  [OPTIONAL]  " + msg)


def run(cmd, **kw):
    print("              running: " + " ".join(cmd))
    return subprocess.run(cmd, **kw).returncode == 0


def have_winget():
    return WIN and shutil.which("winget") is not None


def check_python():
    v = sys.version_info
    if v < (3, 10):
        bad("Python %d.%d is too old (need 3.10 or newer)" % v[:2],
            "Install Python 3.12 from https://www.python.org/downloads/ (tick 'Add python.exe to PATH').")
    else:
        ok("Python %d.%d" % v[:2])


def check_packages(fix):
    missing = []
    for mod, pip, why in PACKAGES:
        try:
            importlib.import_module(mod)
        except Exception:
            missing.append((mod, pip, why))
    if missing and fix:
        print("  installing Python packages: " + ", ".join(p for _, p, _ in missing))
        run([sys.executable, "-m", "pip", "install", "--upgrade", "pip"], capture_output=True)
        run([sys.executable, "-m", "pip", "install"] + [p for _, p, _ in missing])
        importlib.invalidate_caches()
        missing = [m for m in missing if not _importable(m[0])]
    for mod, pip, why in missing:
        bad("Python package '%s' (%s)" % (pip, why), "Run:  python setup_check.py --fix")
    if not missing:
        ok("Python packages (%d)" % len(PACKAGES))


def _importable(mod):
    try:
        importlib.import_module(mod)
        return True
    except Exception:
        return False


def check_ffmpeg(fix):
    if shutil.which("ffmpeg"):
        return ok("FFmpeg (puts the video and sound together)")
    if fix:
        if have_winget():
            run(["winget", "install", "-e", "--id", "Gyan.FFmpeg", "--accept-source-agreements",
                 "--accept-package-agreements"])
        elif MAC and shutil.which("brew"):
            run(["brew", "install", "ffmpeg"])
        if shutil.which("ffmpeg"):
            return ok("FFmpeg installed")
        if WIN:
            return bad("FFmpeg was installed but this window can't see it yet",
                       "Close this terminal (and Claude), open it again, and run the check again.")
    how = ("Run:  winget install Gyan.FFmpeg   (then close and reopen the terminal)" if WIN else
           "Run:  brew install ffmpeg" if MAC else "Run:  sudo apt-get install ffmpeg")
    bad("FFmpeg (puts the video and sound together)", how)


CHROME_URL = "https://www.google.com/chrome/"


def check_browser(fix):
    """Chrome (or Edge) draws the video. Returns True when one was found."""
    sys.path.insert(0, os.path.join(ROOT, "bounce", "render"))
    try:
        import browser
    except ImportError:  # the websockets package is missing; check_packages already said so
        return False
    exe = browser.find_browser()
    if not exe and fix:
        if have_winget():
            run(["winget", "install", "-e", "--id", "Google.Chrome", "--accept-source-agreements",
                 "--accept-package-agreements"])
        elif MAC and shutil.which("brew"):
            run(["brew", "install", "--cask", "google-chrome"])
        elif shutil.which("apt-get"):
            print("              Run this one command yourself (it asks for your password):  "
                  "sudo apt-get install -y chromium")
        else:
            print("              Download Google Chrome (free) from " + CHROME_URL + " and install it.")
        exe = browser.find_browser()
    if not exe:
        bad("Google Chrome (draws the video)",
            "Install Google Chrome (free) from %s , or run: python setup_check.py --fix" % CHROME_URL)
        return False
    gpu = ""
    try:  # starting Chrome takes a second or two; every wait inside is capped at about 30 seconds
        with browser.Browser(exe, 320, 240) as b:
            gpu = b.gpu()
    except Exception:  # noqa: BLE001
        gpu = None
    ok("Chrome/Edge: %s (GPU: %s)" % (exe, gpu if gpu is not None else "unknown"))
    if gpu == "":
        bad("Chrome cannot start WebGL 2 (the drawing system the video needs)",
            "Update Google Chrome and your graphics driver, then run this check again.")
    elif gpu is not None and browser.is_software_gl(gpu):
        note("Chrome cannot use your graphics card, so drawing is slow (it still works): a 10 second video "
             "(240 frames) takes about %d minutes."
             % round(browser.software_estimate(240, 1080, 1920) / 60.0))
    return True


def check_voice(kokoro):
    import settings
    cfg = settings.load()["voice"]
    p = cfg.get("provider", "edge")
    if cfg.get("narrator"):
        ok("Voice: the %s narrator (Kokoro, free)" % cfg["narrator"])
        kokoro = True
    elif p == "elevenlabs":
        if settings.key("ELEVENLABS_API_KEY"):
            ok("Voice: ElevenLabs (key found in keys.env)")
        else:
            bad("Voice is set to ElevenLabs but there is no key",
                "Put ELEVENLABS_API_KEY=... in keys.env, or set \"provider\": \"edge\" in settings.json (free).")
    elif p == "kokoro":
        kokoro = True
    else:
        ok("Voice: free Microsoft voice (%s)" % cfg.get("edge_voice"))
    if kokoro:
        sys.path.insert(0, os.path.join(ROOT, "audio_tools"))
        import make_voice
        side = os.path.exists(make_voice._side_python())
        if not _importable("kokoro_onnx") and not side:
            run([sys.executable, "-m", "pip", "install", "kokoro-onnx"])
            importlib.invalidate_caches()
            if not _importable("kokoro_onnx"):   # too new a Python: give Kokoro its own small one
                side = make_voice.kokoro_side_install()
        if side or _importable("kokoro_onnx"):
            make_voice.kokoro_download()
            ok("Offline voice (Kokoro) ready")
        else:
            bad("Offline voice (Kokoro) would not install on this Python",
                "Use the free Microsoft voice instead (the default), or install Python 3.12.")


def check_extras():
    import settings
    if settings.key("ROBLOX_API_KEY"):
        ok("Roblox API key found (you can use any Roblox clothing for new characters)")
    else:
        note("No Roblox API key: new characters can only mix the bundled clothes (that's fine). See CHARACTERS.md")
    roblox = os.path.join(os.environ.get("LOCALAPPDATA", ""), "Roblox", "Versions") if WIN else \
        "/Applications/Roblox.app" if MAC else ""
    if roblox and os.path.exists(roblox):
        ok("Roblox is installed (needed only to make new characters)")
    else:
        note("Roblox is not installed: you can still make videos; install it only to make new characters")


def make_personal_files():
    for src, dst in (("settings.example.json", "settings.json"), ("keys.example.env", "keys.env")):
        if not os.path.exists(os.path.join(ROOT, dst)) and os.path.exists(os.path.join(ROOT, src)):
            shutil.copy(os.path.join(ROOT, src), os.path.join(ROOT, dst))
            print("  made %s (your own settings; safe to edit)" % dst)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fix", action="store_true")
    ap.add_argument("--kokoro", action="store_true")
    a = ap.parse_args()
    print("\nChecking your computer for the Town Story Engine...\n")
    make_personal_files()
    check_python()
    check_packages(a.fix)
    check_ffmpeg(a.fix)
    check_browser(a.fix)
    if not any("package" in p for p in problems):
        check_voice(a.kokoro)
    check_extras()
    print()
    if problems:
        print("NOT READY YET: %d thing(s) to fix (see [MISSING] above)." % len(problems))
        if not a.fix:
            print("Tip: run  python setup_check.py --fix  to install them automatically.")
        sys.exit(1)
    print("ALL READY! Make the test video with:  python make_video.py demo")


if __name__ == "__main__":
    main()
