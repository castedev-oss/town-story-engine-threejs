"""Shared settings: settings.json (your choices) and keys.env (your private keys).

settings.json and keys.env live next to this file. Both are optional: anything missing uses the defaults below.
keys.env is never uploaded anywhere by these tools and is listed in .gitignore.
"""
import json
import os

ROOT = os.path.dirname(os.path.abspath(__file__))
SETTINGS = os.path.join(ROOT, "settings.json")
KEYS = os.path.join(ROOT, "keys.env")

DEFAULTS = {
    "voice": {"narrator": "classic", "provider": "edge", "speed": 1.1,
              "edge_voice": "en-US-AndrewNeural", "kokoro_voice": "am_puck", "elevenlabs_voice": "TX3LPaxmHKxFdv7VOQHJ"},
    "browser": "",
    "render_jobs": 3,
}


def load():
    cfg = json.loads(json.dumps(DEFAULTS))
    if os.path.exists(SETTINGS):
        mine = json.load(open(SETTINGS, encoding="utf8"))
        if "provider" in mine.get("voice", {}):   # a settings file from before narrators: keep the voice they picked
            cfg["voice"]["narrator"] = ""
        for k, v in mine.items():
            if isinstance(v, dict) and isinstance(cfg.get(k), dict):
                cfg[k].update(v)
            else:
                cfg[k] = v
    return cfg


def key(name):
    """A key from the environment or from keys.env (lines like NAME=value). Never printed."""
    if os.environ.get(name):
        return os.environ[name].strip()
    if os.path.exists(KEYS):
        for line in open(KEYS, encoding="utf8"):
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                if k.strip() == name and v.strip().strip('"'):
                    return v.strip().strip('"')
    return None

