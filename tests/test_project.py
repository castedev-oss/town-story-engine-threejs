from conftest import ROOT


def test_cast_lists_characters_without_the_picture_tool():
    import subprocess
    import sys
    r = subprocess.run([sys.executable, str(ROOT / "make_video.py"), "cast"], capture_output=True, text=True,
                       cwd=str(ROOT), timeout=60)
    assert r.returncode == 0, r.stderr
    assert "characters" in r.stdout
    assert "assets/cast_lineup.jpg" in r.stdout
    assert "cast_picture.py" not in r.stdout


def test_hints_do_not_send_users_to_cast_picture():
    for rel in ("new_character.py", "CHARACTERS.md", ".claude/skills/new-character/SKILL.md", "make_video.py"):
        assert "cast_picture.py" not in (ROOT / rel).read_text(encoding="utf8"), rel
