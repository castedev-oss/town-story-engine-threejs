import sys

from conftest import ROOT

sys.path.insert(0, str(ROOT / "bounce" / "tools"))
import post  # noqa: E402


def _times(n):
    return [[i * 0.3, i * 0.3 + 0.25] for i in range(n)]


def test_numbers_and_money_are_key_automatically():
    words = ["I", "made", "$3", "in", "500", "days."]
    caps = post.word_captions(words, _times(6), 2.0)
    keys = set().union(*[c[4] for c in caps])
    assert keys == {"$3", "500"}


def test_beat_key_list_marks_words():
    beats = [{"text": "The cow owns the bank.", "key": ["cow", "bank"]}]
    words = "The cow owns the bank.".split()
    caps = post.word_captions(words, _times(5), 2.0, beats)
    assert [(c[2], c[4]) for c in caps] == [("the cow", {"cow"}), ("owns the", set()), ("bank", {"bank"})]


def test_key_follows_the_right_beat_not_every_repeat():
    beats = [{"text": "Run home.", "key": []}, {"text": "Run fast.", "key": ["run"]}]
    words = "Run home. Run fast.".split()
    caps = post.word_captions(words, _times(4), 2.0, beats)
    assert [c[4] for c in caps] == [set(), {"run"}]


def test_two_short_words_share_one_caption():
    words = ["I", "am", "in", "this", "town,", "so", "big"]
    caps = post.word_captions(words, _times(7), 3.0)
    assert [c[2] for c in caps] == ["i am", "in this", "town", "so big"]
    assert caps[0][0] == 0.0 and caps[0][1] == 0.6      # runs until the next caption starts


def test_long_words_and_sentence_breaks_stay_single():
    words = ["Stop.", "Now", "please", "go"]
    caps = post.word_captions(words, _times(4), 2.0)
    assert [c[2] for c in caps] == ["stop", "now", "please", "go"]


def test_key_words_are_drawn_yellow(tmp_path):
    from PIL import Image
    Image.new("RGB", (540, 960), (0, 0, 0)).save(tmp_path / "0001.png")
    post.captions(str(tmp_path), dict(fps=24, captions=[[-1, 1, "hi", "word", {"hi"}]]))
    px = Image.open(tmp_path / "0001.png").convert("RGB").getdata()
    assert any(p == post.KEY_COLOR for p in px)
    Image.new("RGB", (540, 960), (0, 0, 0)).save(tmp_path / "0001.png")
    post.captions(str(tmp_path), dict(fps=24, captions=[[-1, 1, "hi", "word"]]))
    px = Image.open(tmp_path / "0001.png").convert("RGB").getdata()
    assert not any(p == post.KEY_COLOR for p in px)


def test_formatted_numbers_and_hyphen_words_turn_yellow():
    words = ["It", "cost", "2,000", "or", "$9.50", "so-called", "dollars."]
    beats = [{"text": " ".join(words), "key": ["so-called"]}]
    caps = post.word_captions(words, _times(7), 3.0, beats)
    keys = set().union(*[c[4] for c in caps])
    for c in caps:
        for w in c[2].split(" "):
            cols = post._char_colors(w, (255, 255, 255), c[4])
            assert (cols[0] == post.KEY_COLOR) == (w in ("2,000", "$9.50", "so-called")), (w, cols[0])
    assert {"2000", "$950", "socalled"} <= keys
