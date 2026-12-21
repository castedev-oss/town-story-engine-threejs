import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

import pytest

from conftest import ROOT

sys.path.insert(0, str(ROOT / "bounce" / "render"))
sys.path.insert(0, str(ROOT))
import browser  # noqa: E402
import settings  # noqa: E402


def _get(url):
    try:
        with urllib.request.urlopen(url, timeout=10) as r:
            return r.status, r.read(), r.headers.get("Content-Type", "")
    except urllib.error.HTTPError as e:
        with e:
            return e.code, e.read(), ""


@pytest.fixture
def no_browser_config(monkeypatch):
    monkeypatch.setattr(settings, "load", lambda: {"browser": ""})
    monkeypatch.delenv("TSE_BROWSER", raising=False)


# ---------- finding the browser ----------

def test_find_browser_prefers_settings(tmp_path, monkeypatch):
    exe = tmp_path / "my-chrome"
    exe.write_text("")
    monkeypatch.setattr(settings, "load", lambda: {"browser": str(exe)})
    monkeypatch.setenv("TSE_BROWSER", str(tmp_path / "other"))
    assert browser.find_browser() == str(exe)


def test_find_browser_env(tmp_path, monkeypatch, no_browser_config):
    exe = tmp_path / "env-chrome"
    exe.write_text("")
    monkeypatch.setenv("TSE_BROWSER", str(exe))
    monkeypatch.setattr(browser, "_install_candidates", lambda: [])
    assert browser.find_browser() == str(exe)


def test_find_browser_skips_missing_setting(tmp_path, monkeypatch):
    exe = tmp_path / "env-chrome"
    exe.write_text("")
    monkeypatch.setattr(settings, "load", lambda: {"browser": str(tmp_path / "gone")})
    monkeypatch.setenv("TSE_BROWSER", str(exe))
    assert browser.find_browser() == str(exe)


def test_find_browser_none(monkeypatch, no_browser_config):
    monkeypatch.setattr(browser, "_install_candidates", lambda: [])
    assert browser.find_browser() is None


def test_require_browser_says_one_sentence(monkeypatch, no_browser_config):
    monkeypatch.setattr(browser, "_install_candidates", lambda: [])
    with pytest.raises(SystemExit) as e:
        browser.require_browser()
    msg = str(e.value.code)
    assert "Chrome" in msg and "python setup_check.py --fix" in msg
    assert "\n" not in msg and "Traceback" not in msg


# ---------- software GL ----------

def test_is_software_gl():
    assert browser.is_software_gl("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)")
    assert not browser.is_software_gl("ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)")
    assert browser.is_software_gl("")
    assert browser.is_software_gl("llvmpipe (LLVM 15.0.7, 256 bits)")
    assert browser.is_software_gl("Microsoft Basic Render Driver")


def test_warn_if_software_gl(capsys):
    assert browser.warn_if_software_gl("SwiftShader") is True
    out = capsys.readouterr()
    assert "slow" in (out.out + out.err)
    assert browser.warn_if_software_gl("ANGLE Metal Renderer: Apple M1 Pro") is False
    out = capsys.readouterr()
    assert out.out + out.err == ""


# ---------- file server ----------

@pytest.fixture
def served(tmp_path):
    web = tmp_path / "web"
    (web / "sub").mkdir(parents=True)
    (web / "index.html").write_text("<p>hi</p>")
    (web / "app.js").write_text("export const a = 1;")
    (web / "sub" / "x.txt").write_text("sub file")
    assets = tmp_path / "assets"
    assets.mkdir()
    (assets / "a.txt").write_text("asset file")
    (tmp_path / "secret.txt").write_text("secret")
    srv = browser.FileServer({"/": str(web), "/assets/": str(assets)})
    port = srv.start()
    yield srv, "http://127.0.0.1:%d" % port, tmp_path
    srv.stop()


def test_file_server_routes_and_404(served):
    srv, base, tmp = served
    assert _get(base + "/")[:2] == (200, b"<p>hi</p>")
    assert _get(base + "/index.html")[1] == b"<p>hi</p>"
    status, body, ctype = _get(base + "/app.js")
    assert status == 200 and "javascript" in ctype
    assert _get(base + "/sub/x.txt")[1] == b"sub file"
    assert _get(base + "/assets/a.txt")[1] == b"asset file"
    assert _get(base + "/missing.html")[0] == 404
    assert _get(base + "/assets/missing.txt")[0] == 404
    assert _get(base + "/../secret.txt")[0] == 404
    assert _get(base + "/%2e%2e/secret.txt")[0] == 404


def test_file_server_model_route(served):
    srv, base, tmp = served
    status, body, ctype = _get(base + "/model/14355085874.json")
    assert status == 200 and "json" in ctype
    data = json.loads(body)
    assert data["id"] == "14355085874"
    assert len(data["parts"]) == 2
    assert _get(base + "/model/does_not_exist.json")[0] == 404
    assert _get(base + "/model/..%2f..%2fsecret.json")[0] == 404


def test_file_server_file_needs_allow(served):
    srv, base, tmp = served
    path = str(tmp / "secret.txt")
    url = base + "/file?path=" + urllib.parse.quote(path)
    assert _get(url)[0] in (403, 404)
    srv.allow(path)
    assert _get(url)[:2] == (200, b"secret")
    other = str(tmp / "web" / "index.html")
    assert _get(base + "/file?path=" + urllib.parse.quote(other))[0] in (403, 404)


def test_file_server_two_at_once(tmp_path):
    a = browser.FileServer({"/": str(tmp_path)})
    b = browser.FileServer({"/": str(tmp_path)})
    try:
        assert a.start() != b.start()
    finally:
        a.stop()
        b.stop()


# ---------- launch failure cleans up ----------

def test_launch_failure_cleans_up(monkeypatch, tmp_path):
    made = []
    real_mkdtemp = browser.tempfile.mkdtemp

    def mkdtemp(*a, **k):
        d = real_mkdtemp(*a, **k)
        made.append(d)
        return d

    monkeypatch.setattr(browser.tempfile, "mkdtemp", mkdtemp)
    b = browser.Browser(sys.executable, 320, 240)
    with pytest.raises(browser.BrowserError):
        with b:
            pass
    assert made and not os.path.exists(made[0])
    assert b.proc is None or b.proc.poll() is not None


# ---------- real browser ----------

def _gone(b):
    return b.proc.poll() is not None and not os.path.exists(b.profile)


def _no_leftover_processes(profile):
    if sys.platform == "win32":
        return True
    import subprocess
    out = subprocess.run(["pgrep", "-f", profile], capture_output=True, text=True).stdout.strip()
    return out == ""


@pytest.fixture(scope="module")
def page_server(tmp_path_factory):
    d = tmp_path_factory.mktemp("page")
    (d / "index.html").write_text("<html><body><script>window.x = 41;</script></body></html>")
    srv = browser.FileServer({"/": str(d)})
    port = srv.start()
    yield "http://127.0.0.1:%d/index.html" % port
    srv.stop()


@pytest.mark.browser
def test_eval_and_goto(page_server):
    with browser.Browser(browser.find_browser(), 320, 240) as b:
        b.goto(page_server)
        assert b.eval("window.x + 1") == 42
        assert b.eval("[innerWidth, innerHeight]") == [320, 240]


@pytest.mark.browser
def test_eval_promise():
    with browser.Browser(browser.find_browser(), 320, 240) as b:
        assert b.eval("Promise.resolve(5)") == 5


@pytest.mark.browser
def test_eval_error_raises():
    with browser.Browser(browser.find_browser(), 320, 240) as b:
        with pytest.raises(browser.BrowserError, match="boom"):
            b.eval("(() => { throw new Error('boom') })()")
        with pytest.raises(browser.BrowserError, match="later"):
            b.eval("Promise.reject(new Error('later'))")
        assert b.eval("1 + 1") == 2


@pytest.mark.browser
def test_gpu_string_not_empty():
    with browser.Browser(browser.find_browser(), 320, 240) as b:
        gpu = b.gpu()
    assert isinstance(gpu, str) and gpu


@pytest.mark.browser
def test_cleanup_after_exception():
    holder = {}
    with pytest.raises(RuntimeError):
        with browser.Browser(browser.find_browser(), 320, 240) as b:
            holder["b"] = b
            assert os.path.isdir(b.profile)
            raise RuntimeError("render crashed")
    b = holder["b"]
    assert _gone(b)
    time.sleep(0.5)
    assert _no_leftover_processes(b.profile)


@pytest.mark.browser
def test_cleanup_after_ctrl_c():
    holder = {}
    with pytest.raises(KeyboardInterrupt):
        with browser.Browser(browser.find_browser(), 320, 240) as b:
            holder["b"] = b
            raise KeyboardInterrupt
    assert _gone(holder["b"])
    time.sleep(0.5)
    assert _no_leftover_processes(holder["b"].profile)
    assert not os.path.exists(holder["b"].profile + ".pid")


@pytest.mark.browser
def test_two_browsers_at_once(page_server):
    exe = browser.find_browser()
    with browser.Browser(exe, 320, 240) as a:
        with browser.Browser(exe, 200, 100) as b:
            assert a.port != b.port and a.profile != b.profile
            a.goto(page_server)
            b.goto(page_server)
            assert a.eval("window.x + 1") == 42
            assert b.eval("window.x * 2") == 82
            assert b.eval("innerWidth") == 200
        assert _gone(b)
        assert a.eval("window.x") == 41
    assert _gone(a)


@pytest.mark.browser
def test_three_browsers_parallel_threads(page_server):
    import concurrent.futures
    exe = browser.find_browser()

    def run(i):
        with browser.Browser(exe, 160, 90) as b:
            b.goto(page_server)
            return b.eval("window.x + %d" % i), b

    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        results = list(pool.map(run, range(3)))
    assert [r[0] for r in results] == [41, 42, 43]
    assert len({r[1].profile for r in results}) == 3
    assert all(_gone(r[1]) for r in results)


# ---------- review fixes: profile location, graceful close, clear errors ----------

def test_profile_outside_system_temp_and_warns_if_left(monkeypatch, capsys):
    monkeypatch.setattr(browser.shutil, "rmtree", lambda *a, **k: None)
    monkeypatch.setattr(browser.time, "sleep", lambda s: None)
    b = browser.Browser(sys.executable, 320, 240)
    try:
        with pytest.raises(browser.BrowserError):
            with b:
                pass
        assert os.path.dirname(b.profile) == browser.PROFILES_DIR
        assert browser.PROFILES_DIR == os.path.join(str(ROOT), "tmp")
        assert "could not delete" in capsys.readouterr().err
    finally:
        monkeypatch.undo()
        import shutil
        shutil.rmtree(b.profile, ignore_errors=True)


@pytest.mark.browser
def test_browser_close_quits_without_signals(monkeypatch):
    sent = []
    monkeypatch.setattr(browser.Browser, "_killpg", lambda self, sig: sent.append(sig))
    monkeypatch.setattr(browser.Browser, "_kill_tree", lambda self: sent.append("tree"))
    with browser.Browser(browser.find_browser(), 320, 240) as b:
        assert b.eval("1") == 1
    assert b.proc.poll() is not None and not os.path.exists(b.profile)
    import signal
    assert "tree" not in sent and getattr(signal, "SIGTERM", None) not in sent


@pytest.mark.browser
def test_chrome_dying_raises_browser_error():
    with browser.Browser(browser.find_browser(), 320, 240) as b:
        b._killpg(9) if sys.platform != "win32" else b._kill_tree()
        b.proc.wait(timeout=10)
        with pytest.raises(browser.BrowserError, match="closed unexpectedly"):
            b.eval("1")
    assert not os.path.exists(b.profile)


def test_http_errors_are_one_sentence():
    import socket
    with socket.socket() as sock:                  # a port nothing listens on
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    b = browser.Browser(sys.executable, 320, 240)
    b.port = port
    with pytest.raises(browser.BrowserError) as e:
        b._http("/json/list")
    assert str(e.value) == "Chrome stopped answering while starting."


CHILD = """import sys, time
sys.path[:0] = [%r, %r]
import browser
with browser.Browser(browser.find_browser(), 160, 90) as b:
    print(b.profile, flush=True)
    time.sleep(600)
"""


@pytest.mark.browser
def test_kill_leftovers_after_python_is_killed():
    import signal
    import subprocess
    p = subprocess.Popen([sys.executable, "-c", CHILD % (str(ROOT), str(ROOT / "bounce" / "render"))],
                         stdout=subprocess.PIPE, text=True)
    try:
        profile = p.stdout.readline().strip()
        assert os.path.isdir(profile) and os.path.isfile(profile + ".pid")
        if sys.platform != "win32":
            p.send_signal(signal.SIGKILL)          # no cleanup can run: Chrome is orphaned
            p.wait(timeout=10)
            assert not _no_leftover_processes(profile)
        else:
            p.kill()
            p.wait(timeout=10)
        assert browser.kill_leftovers(p.pid) == 1
        time.sleep(0.5)
        assert _no_leftover_processes(profile)
        assert not os.path.exists(profile) and not os.path.exists(profile + ".pid")
    finally:
        if p.poll() is None:
            p.kill()


# ---------- the leftover sweep never touches anything that is not our Chrome ----------

def _dead_pid():
    import subprocess
    p = subprocess.Popen([sys.executable, "-c", "pass"])
    p.wait()
    return p.pid


def _fake_profile(base, name, owner, chrome, age=0):
    profile = os.path.join(str(base), "tse_chrome_" + name)
    os.makedirs(profile)
    with open(profile + ".pid", "w", encoding="utf-8") as fh:
        json.dump({"owner": owner, "chrome": chrome}, fh)
    if age:
        old = time.time() - age
        for p in (profile, profile + ".pid"):
            os.utime(p, (old, old))
    return profile


@pytest.mark.skipif(sys.platform == "win32", reason="uses sleep and sessions")
def test_kill_leftovers_spares_an_unrelated_process(tmp_path):
    import subprocess
    other = subprocess.Popen(["sleep", "30"], start_new_session=True)     # e.g. the pid was reused after a restart
    try:
        owner = _dead_pid()
        profile = _fake_profile(tmp_path, "reused", owner, other.pid)
        assert browser.kill_leftovers(owner, profiles_dir=str(tmp_path)) == 1
        time.sleep(0.3)
        assert other.poll() is None, "an unrelated process was killed"
        assert not os.path.exists(profile) and not os.path.exists(profile + ".pid")    # our stale files only
    finally:
        other.kill()
        other.wait()


def test_kill_leftovers_does_nothing_when_processes_cannot_be_read(tmp_path, monkeypatch):
    owner = _dead_pid()
    profile = _fake_profile(tmp_path, "unknown", owner, 1)
    monkeypatch.setattr(browser, "_process_table", lambda: None)
    monkeypatch.setattr(browser, "KILL_SECONDS", 0.5)
    killed = []
    monkeypatch.setattr(browser.os, "kill", lambda *a: killed.append(a))
    assert browser.kill_leftovers(owner, profiles_dir=str(tmp_path)) == 1
    assert killed == [] and os.path.isdir(profile)


@pytest.mark.skipif(sys.platform == "win32", reason="uses sleep")
def test_sweep_stale_removes_only_unused_old_folders(tmp_path):
    import subprocess
    stale = _fake_profile(tmp_path, "stale", _dead_pid(), 999999, age=600)
    young = _fake_profile(tmp_path, "young", _dead_pid(), 999999)                 # a Browser still starting
    owned = _fake_profile(tmp_path, "owned", os.getpid(), 999999, age=600)        # its Python is still running
    no_pid = os.path.join(str(tmp_path), "tse_chrome_nopid")
    os.makedirs(no_pid)
    old = time.time() - 600
    os.utime(no_pid, (old, old))
    in_use = _fake_profile(tmp_path, "in_use", _dead_pid(), 999999, age=600)
    user = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)",      # something still uses it
                             "--user-data-dir=" + in_use])
    try:
        assert browser.sweep_stale(str(tmp_path)) == 2
        assert not os.path.exists(stale) and not os.path.exists(stale + ".pid")
        assert not os.path.exists(no_pid)
        for kept in (young, owned, in_use):
            assert os.path.isdir(kept) and os.path.isfile(kept + ".pid")
        assert user.poll() is None                                                  # the sweep never kills
    finally:
        user.kill()
        user.wait()


def test_uses_profile_is_exact():
    p = "/x/tmp/tse_chrome_ab"
    assert browser._uses_profile("chrome --user-data-dir=/x/tmp/tse_chrome_ab --no-first-run", p)
    assert browser._uses_profile('chrome "--user-data-dir=/x/tmp/tse_chrome_ab"', p)
    assert browser._uses_profile('chrome --user-data-dir="/x/tmp/tse_chrome_ab" --x', p)
    assert not browser._uses_profile("chrome --user-data-dir=/x/tmp/tse_chrome_abc", p)
    assert not browser._uses_profile("vim /x/tmp/tse_chrome_ab", p)


def test_process_table_survives_bad_utf8(monkeypatch, tmp_path):
    import subprocess
    profile = str(tmp_path / "tse_chrome_bad")
    out = (b"  101 chrome --user-data-dir=" + profile.encode() + b" --x\n"
           b"  102 weird \xff name\n"
           b"  103 vim notes\n")
    real_run = subprocess.run
    monkeypatch.setattr(browser.subprocess, "run",
                        lambda cmd, **kw: subprocess.CompletedProcess(cmd, 0, stdout=out, stderr=b""))
    table = browser._process_table()
    assert isinstance(table, list) and (102, "weird � name") in table
    assert browser.chrome_pids(profile) == [101]
    monkeypatch.setattr(browser.subprocess, "run", real_run)


def test_process_table_unreadable_means_none(monkeypatch):
    def boom(cmd, **kw):
        raise ValueError("embedded null byte")
    monkeypatch.setattr(browser.subprocess, "run", boom)
    assert browser._process_table() is None


def test_kill_leftovers_with_bad_utf8_kills_only_verified(tmp_path, monkeypatch):
    owner = _dead_pid()
    profile = _fake_profile(tmp_path, "badtable", owner, 1)
    killed = []
    seq = iter([[(101, "weird �"), (202, "chrome --user-data-dir=" + profile)], []])
    monkeypatch.setattr(browser, "_process_table", lambda: next(seq))
    monkeypatch.setattr(browser.os, "kill", lambda pid, sig: killed.append(pid))
    assert browser.kill_leftovers(owner, profiles_dir=str(tmp_path)) == 1
    assert killed == [202]


@pytest.mark.skipif(sys.platform == "win32" or os.geteuid() == 0, reason="needs permissions to be enforced")
def test_undeletable_entry_is_skipped_quickly(tmp_path):
    entry = tmp_path / "tse_chrome_x"
    entry.write_text("x")
    old = time.time() - 600
    os.utime(entry, (old, old))
    os.chmod(tmp_path, 0o555)
    try:
        t0 = time.time()
        assert browser.sweep_stale(str(tmp_path)) == 0
        assert time.time() - t0 < 1
        assert entry.exists()
    finally:
        os.chmod(tmp_path, 0o755)


@pytest.mark.browser
def test_events_bounded():
    with browser.Browser(browser.find_browser(), 320, 240) as b:
        for _ in range(5000):
            b.eval("console.log(1)")
        assert 0 < len(b._events) <= 1000


def test_process_table_rows_split_on_newline_only(monkeypatch, tmp_path):
    import subprocess
    profile = str(tmp_path / "tse_chrome_forge")
    out = ("  101 vim a\x85123 --user-data-dir=" + profile + "\n  102 ls\n").encode()
    monkeypatch.setattr(browser.subprocess, "run",
                        lambda cmd, **kw: subprocess.CompletedProcess(cmd, 0, stdout=out, stderr=b""))
    assert [p for p, _ in browser._process_table()] == [101, 102]
    assert 123 not in (browser.chrome_pids(profile) or []) and browser.chrome_pids(profile) == [101]


@pytest.mark.skipif(sys.platform == "win32", reason="posix cleanup path")
def test_cleanup_keeps_profile_when_processes_cannot_be_read(monkeypatch, capsys, tmp_path):
    prof = tmp_path / "tse_chrome_keep"
    prof.mkdir()
    b = browser.Browser("x", 10, 10)
    b.profile = str(prof)
    b.proc = type("P", (), {"poll": lambda self: 0, "pid": 1})()
    monkeypatch.setattr(browser, "_process_table", lambda: None)
    t0 = time.time()
    b._cleanup()
    assert time.time() - t0 < 2
    assert prof.is_dir() and "could not check which programs" in capsys.readouterr().err


def test_crashpad_helper_without_user_data_dir_is_found():
    profile = "/tmp/tse_chrome_abc"
    table = [(1, "chrome_crashpad_handler --database=/tmp/tse_chrome_abc/Crashpad --monitor-self"),
             (2, "chrome_crashpad_handler --database=/tmp/tse_chrome_abcd/Crashpad"),
             (3, "chrome --user-data-dir=/tmp/tse_chrome_abc --headless")]
    assert browser.chrome_pids(profile, table) == [1, 3]


@pytest.mark.skipif(sys.platform == "win32", reason="posix cleanup path")
def test_cleanup_kills_a_helper_left_behind_and_deletes_the_profile(tmp_path):
    """Browser._cleanup: Chrome itself is gone but a helper with our profile lives on; it dies, and nothing else."""
    import subprocess
    prof = tmp_path / "tse_chrome_left"
    prof.mkdir()
    helper = subprocess.Popen(["sleep", "30", "--user-data-dir=" + str(prof)])
    other = subprocess.Popen(["sleep", "30"])
    try:
        b = browser.Browser("x", 10, 10)
        b.profile = str(prof)
        b.proc = type("P", (), {"poll": lambda self: 0, "pid": 1})()
        b._cleanup()
        assert helper.wait(timeout=10) is not None
        assert other.poll() is None and not prof.exists()
    finally:
        other.kill()
        other.wait()
        helper.kill()
        helper.wait()
