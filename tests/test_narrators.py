"""The ready-made narrators: pitch, pace, and falling back when Kokoro is missing."""
import os
import re
import sys

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "audio_tools"))
import make_voice as MV  # noqa: E402


def test_filter_lands_on_the_asked_pace():
    f = MV.narrator_filter(seconds=72.0, words=223, pitch=1.2, wpm=240, sr=24000)
    rate = float(re.search(r"asetrate=(\d+)", f).group(1)) / 24000
    tempo = float(re.search(r"atempo=([\d.]+)", f).group(1))
    assert rate == pytest.approx(1.2)
    assert 223 / (72.0 / rate / tempo) * 60 == pytest.approx(240, abs=0.5)


def test_narrator_leaves_a_note_and_a_failure_falls_back(tmp_path, monkeypatch):
    (tmp_path / "script.txt").write_text("in this town")
    monkeypatch.setattr(MV.settings, "load", lambda: {"voice": {"provider": "edge", "narrator": "classic"}})
    monkeypatch.setattr(MV, "narrate", lambda text, name, out: os.path.join(out, "vo_raw.wav"))
    MV.make(str(tmp_path))
    assert (tmp_path / "audio" / "narrator.txt").read_text() == "classic"

    def broken(*a):
        raise RuntimeError("no kokoro")
    monkeypatch.setattr(MV, "narrate", broken)
    monkeypatch.setitem(MV.PROVIDERS, "edge", lambda text, v, speed, out: "edge.mp3")
    assert MV.make(str(tmp_path)) == "edge.mp3"
    assert not (tmp_path / "audio" / "narrator.txt").exists()


def test_unknown_narrator_is_named_clearly(tmp_path):
    with pytest.raises(SystemExit, match="Pick one of"):
        MV.make(str(tmp_path), narrator="nobody")


def test_classic_is_the_default_but_an_older_choice_is_kept(tmp_path, monkeypatch):
    f = tmp_path / "settings.json"
    monkeypatch.setattr(MV.settings, "SETTINGS", str(f))
    assert MV.settings.load()["voice"]["narrator"] == "classic"
    f.write_text('{"voice": {"provider": "elevenlabs"}}')
    assert not MV.settings.load()["voice"]["narrator"]
