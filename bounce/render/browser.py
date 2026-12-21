"""Drive the user's own Chrome (or Edge) from Python over the DevTools protocol, and serve files to it.

find_browser()   where Chrome or Edge is (settings.json "browser", env TSE_BROWSER, usual install paths)
FileServer       a tiny local web server: folders, /model/<id>.json and one-off allowed files
Browser          a headless Chrome we can point at a page and run JavaScript in
kill_leftovers() stop the Chrome a killed Python left behind and delete its temporary folder
sweep_stale()    delete temporary Chrome folders nothing uses any more (run at every Browser start)
"""
import http.server
import json
import mimetypes
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from websockets.exceptions import ConnectionClosed
from websockets.sync.client import connect

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
for _p in (ROOT, HERE):
    if _p not in sys.path:
        sys.path.insert(0, _p)

import models  # noqa: E402
import settings  # noqa: E402

MODELS_DIR = os.path.join(ROOT, "assets", "models")
# Chrome profiles live here, not in the system temp folder: snap Chromium on Linux has a private /tmp
PROFILES_DIR = os.path.join(ROOT, "tmp")


class BrowserNotFound(Exception):
    pass


class BrowserError(Exception):
    pass


# ---------- finding the browser ----------

def _install_candidates():
    """Usual Chrome then Edge install paths for this computer, in order."""
    if sys.platform == "win32":
        bases = [os.environ.get("ProgramFiles", r"C:\Program Files"),
                 os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)"),
                 os.environ.get("LOCALAPPDATA", "")]
        chrome = [os.path.join(b, "Google", "Chrome", "Application", "chrome.exe") for b in bases if b]
        edge = [os.path.join(b, "Microsoft", "Edge", "Application", "msedge.exe") for b in bases if b]
        return chrome + edge
    if sys.platform == "darwin":
        chrome = "Google Chrome.app/Contents/MacOS/Google Chrome"
        edge = "Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
        home = os.path.expanduser("~/Applications")
        return ["/Applications/" + chrome, os.path.join(home, chrome),
                "/Applications/" + edge, os.path.join(home, edge)]
    names = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge",
             "microsoft-edge-stable"]
    return [shutil.which(n) or "" for n in names]


def find_browser():
    """Path to Chrome or Edge, or None. The first candidate that is an existing file wins."""
    cands = [settings.load().get("browser") or "", os.environ.get("TSE_BROWSER", "")] + _install_candidates()
    for c in cands:
        if c and os.path.isfile(c):
            return c
    return None


def require_browser():
    """Path to Chrome or Edge, or exit with one plain sentence saying what to do."""
    exe = find_browser()
    if exe is None:
        sys.exit("Google Chrome was not found: install it free from https://www.google.com/chrome/ "
                 "or run python setup_check.py --fix, then try again.")
    return exe


_SOFTWARE_GL = re.compile(r"swiftshader|llvmpipe|software|basic render", re.IGNORECASE)


def is_software_gl(renderer):
    """True when WebGL is drawn by the CPU (no graphics card), which is much slower."""
    return not renderer or bool(_SOFTWARE_GL.search(renderer))


SOFTWARE_SECONDS = 8      # measured about 6 s per 1080x1920 frame on SwiftShader (school_hall), rounded up
SOFTWARE_START = 60       # Chrome and the scene take about a minute to start without a graphics card


def software_estimate(frames, width, height):
    """Rough seconds to draw this many frames at this size with no graphics card."""
    return SOFTWARE_START + frames * SOFTWARE_SECONDS * (width * height) / (1080 * 1920)


def _duration(seconds):
    minutes = int(round(seconds / 60.0))
    return "about %d minute%s" % (max(minutes, 1), "" if minutes <= 1 else "s")


def warn_if_software_gl(renderer, frames=None, width=None, height=None, reduced=False):
    """Print one warning when drawing will be slow (and, when the video size is known, how long it will take).
    Returns True if it warned."""
    if not is_software_gl(renderer):
        return False
    msg = "Warning: Chrome cannot use your graphics card, so drawing is slow (it still works)"
    if reduced:
        msg += " and the final look is simpler"
    if frames and width and height:
        msg += ". This video will take " + _duration(software_estimate(frames, width, height))
    print(msg + ".", file=sys.stderr)
    return True


# ---------- local file server ----------

_TYPES = {".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
          ".html": "text/html", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg",
          ".jpeg": "image/jpeg", ".wasm": "application/wasm", ".txt": "text/plain"}
_MODEL_ID = re.compile(r"^/model/([A-Za-z0-9_-]+)\.json$")


def _content_type(path):
    ext = os.path.splitext(path)[1].lower()
    return _TYPES.get(ext) or mimetypes.guess_type(path)[0] or "application/octet-stream"


def _inside(base, path):
    base = os.path.realpath(base)
    path = os.path.realpath(path)
    return path == base or path.startswith(base.rstrip(os.sep) + os.sep)


class FileServer:
    """Serve folders by URL prefix, e.g. {"/": web_dir, "/assets/": assets_dir}, on 127.0.0.1 at a random port.

    Also GET /model/<id>.json (a Roblox model as JSON) and GET /file?path=<abs> for paths given to allow().
    """

    def __init__(self, routes, models_dir=MODELS_DIR):
        self.routes = sorted(((p if p.endswith("/") else p + "/", d) for p, d in routes.items()),
                             key=lambda r: len(r[0]), reverse=True)
        self.models_dir = models_dir
        self.allowed = set()
        self._httpd = None
        self._thread = None

    def allow(self, path):
        self.allowed.add(os.path.realpath(os.path.abspath(path)))

    def start(self):
        server = self

        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                try:
                    server._answer(self)
                except (BrokenPipeError, ConnectionResetError):
                    pass

        self._httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self._httpd.daemon_threads = True
        self._thread = threading.Thread(target=self._httpd.serve_forever, daemon=True)
        self._thread.start()
        return self._httpd.server_address[1]

    def stop(self):
        if self._httpd is not None:
            self._httpd.shutdown()
            self._httpd.server_close()
            self._httpd = None

    def _answer(self, req):
        url = urllib.parse.urlsplit(req.path)
        path = urllib.parse.unquote(url.path)
        m = _MODEL_ID.match(path)
        if m:
            try:
                data = models.model_json(m.group(1), self.models_dir)
            except (FileNotFoundError, KeyError, ValueError):
                return self._send(req, 404)
            return self._send(req, 200, json.dumps(data).encode("utf-8"), "application/json")
        if path == "/file":
            want = urllib.parse.parse_qs(url.query).get("path", [""])[0]
            real = os.path.realpath(os.path.abspath(want)) if want else ""
            if real not in self.allowed:
                return self._send(req, 403)
            return self._send_file(req, real)
        for prefix, folder in self.routes:
            if path.startswith(prefix) or path + "/" == prefix:
                rest = path[len(prefix):]
                target = os.path.join(folder, *[p for p in rest.split("/") if p])
                if not _inside(folder, target):
                    return self._send(req, 404)
                if os.path.isdir(target):
                    target = os.path.join(target, "index.html")
                return self._send_file(req, target)
        return self._send(req, 404)

    def _send_file(self, req, path):
        if not os.path.isfile(path):
            return self._send(req, 404)
        with open(path, "rb") as fh:
            body = fh.read()
        self._send(req, 200, body, _content_type(path))

    @staticmethod
    def _send(req, status, body=b"", ctype="text/plain"):
        req.send_response(status)
        req.send_header("Content-Type", ctype)
        req.send_header("Content-Length", str(len(body)))
        req.send_header("Cache-Control", "no-store")
        req.send_header("Access-Control-Allow-Origin", "*")
        req.end_headers()
        req.wfile.write(body)


# ---------- the browser ----------

def _write_pid_file(profile, chrome_pid):
    """<profile>.pid next to the profile: who started this Chrome (owner) and Chrome's pid, so the parent can stop
    Chrome if this Python is killed before it can clean up (see kill_leftovers)."""
    try:
        with open(profile + ".pid", "w", encoding="utf-8") as fh:
            json.dump({"owner": os.getpid(), "chrome": chrome_pid}, fh)
    except OSError:
        pass


def _remove(path):
    try:
        os.remove(path)
    except OSError:
        pass


def _process_table():
    """[(pid, command line)] for every process, or None when it can't be read (then nothing may be killed)."""
    try:
        if sys.platform == "win32":
            cmd = ["powershell", "-NoProfile", "-Command",
                   "Get-CimInstance Win32_Process | ForEach-Object { \"$($_.ProcessId) $($_.CommandLine)\" }"]
        else:
            cmd = ["ps", "-A", "-ww", "-o", "pid=", "-o", "args="]
        r = subprocess.run(cmd, capture_output=True, timeout=60)
    except (OSError, ValueError, subprocess.SubprocessError):
        return None
    if r.returncode != 0:
        return None
    table = []
    for line in r.stdout.decode("utf-8", errors="replace").split("\n"):
        pid, _, args = line.strip(" \t\r").partition(" ")     # newline only: \x85 etc. inside an argv is no row break
        if pid.isdigit():
            table.append((int(pid), args))
    return table


def _uses_profile(args, profile):
    """True when a command line has --user-data-dir=<exactly this profile> (plain or quoted)."""
    for flag in ("--user-data-dir=" + profile, '--user-data-dir="' + profile):
        i = args.find(flag)
        while i >= 0:
            after = args[i + len(flag):i + len(flag) + 1]
            if after in ("", " ", "\t", '"'):
                return True
            i = args.find(flag, i + 1)
    return False


def _in_profile(args, profile):
    """True when a command line points inside this profile folder (Chrome's crash handler has --database=<profile>/
    Crashpad and no --user-data-dir). The trailing separator keeps a sibling folder with a longer name out."""
    return any(profile + sep in args for sep in ("/", "\\"))


def chrome_pids(profile, table=None):
    """Pids of the processes (Chrome and its helpers) whose command line uses this exact profile folder, or None
    when the process list can't be read. Every helper Chrome starts carries the same --user-data-dir."""
    table = _process_table() if table is None else table
    if table is None:
        return None
    me = os.getpid()
    return [pid for pid, args in table if pid != me and (_uses_profile(args, profile) or _in_profile(args, profile))]


KILL_SECONDS = 15            # how long kill_leftovers keeps trying before it gives up and keeps the folder


def _kill_verified(profile):
    """Kill only the processes just verified to run with this profile, again and again until none is left (Chrome
    may start a helper meanwhile). True when none are left; False when the process list could never be read or
    something survived, so the caller keeps the folder."""
    end = time.time() + KILL_SECONDS
    while True:
        pids = chrome_pids(profile)
        if pids is None:
            return False                        # cannot verify anything: kill nothing, do not spin
        if not pids:
            return True
        for pid in pids:
            try:
                if sys.platform == "win32":
                    subprocess.run(["taskkill", "/PID", str(pid), "/F"], stdout=subprocess.DEVNULL,
                                   stderr=subprocess.DEVNULL)
                else:
                    os.kill(pid, signal.SIGKILL)
            except OSError:
                pass
        if time.time() > end:
            return False
        time.sleep(0.2)


def _delete_profile(profile):
    for _ in range(20):
        shutil.rmtree(profile, ignore_errors=True)
        if not os.path.exists(profile):
            break
        time.sleep(0.25)
    _remove(profile + ".pid")


def _owner_of(profile):
    try:
        with open(profile + ".pid", encoding="utf-8") as fh:
            return json.load(fh).get("owner")
    except (OSError, ValueError, AttributeError):
        return None


def _alive(pid):
    if not isinstance(pid, int) or pid <= 0:
        return False
    if sys.platform == "win32":
        try:
            out = subprocess.run(["tasklist", "/FI", "PID eq %d" % pid, "/NH"], capture_output=True, text=True,
                                 timeout=30).stdout
        except (OSError, subprocess.SubprocessError):
            return True                         # unknown: treat as alive, so nothing is removed
        return str(pid) in out
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except OSError:                             # exists but belongs to someone else
        return True
    return True


def kill_leftovers(owner_pid, profiles_dir=None):
    """After the Python with pid owner_pid was killed (SIGKILL cannot be caught, so its own cleanup never ran):
    stop the Chrome it started and delete its temporary folders. Returns how many profiles it found.
    Safety: the pid stored in the .pid file is never trusted. Only processes whose command line has
    --user-data-dir=<that profile> are killed; if the process list can't be read, nothing is killed or deleted."""
    import glob
    found = 0
    for pid_file in glob.glob(os.path.join(profiles_dir or PROFILES_DIR, "tse_chrome_*.pid")):
        profile = pid_file[:-len(".pid")]
        if _owner_of(profile) != owner_pid:
            continue
        found += 1
        if _kill_verified(profile):
            _delete_profile(profile)
    return found


STALE_SECONDS = 120          # a profile younger than this may be a Browser that is still starting


def sweep_stale(profiles_dir=None):
    """Delete temporary Chrome folders (and .pid files) left by renders that were killed or by a restart: no
    process uses the folder (checked by command line) and the Python that made it is gone. Young folders and any
    folder whose state can't be checked are left alone. Returns how many it deleted."""
    import glob
    base = profiles_dir or PROFILES_DIR
    entries = set()
    for path in glob.glob(os.path.join(base, "tse_chrome_*")):
        entries.add(path[:-len(".pid")] if path.endswith(".pid") else path)
    if not entries:
        return 0
    table = _process_table()
    if table is None:
        return 0
    now, swept = time.time(), 0
    for profile in sorted(entries):
        try:
            newest = max(os.path.getmtime(p) for p in (profile, profile + ".pid") if os.path.exists(p))
        except (OSError, ValueError):
            continue
        if now - newest < STALE_SECONDS or _alive(_owner_of(profile)) or chrome_pids(profile, table):
            continue
        shutil.rmtree(profile, ignore_errors=True)      # one try: an entry we may not delete is skipped
        if os.path.lexists(profile):
            try:
                os.remove(profile)                      # a plain file, not a folder
            except OSError:
                continue
        _remove(profile + ".pid")
        swept += 1
    return swept


class Browser:
    """Headless Chrome with its own temporary profile. Use as `with Browser(exe, w, h) as b:`."""

    def __init__(self, exe, width, height):
        self.exe = exe
        self.width = int(width)
        self.height = int(height)
        self.proc = None
        self.profile = None
        self.port = None
        self._ws = None
        self._id = 0
        self._events = []

    # ----- start and stop -----

    def __enter__(self):
        try:
            self._launch()
        except BaseException:
            self._cleanup()
            raise
        return self

    def __exit__(self, *exc):
        self._cleanup()
        return False

    def _launch(self):
        os.makedirs(PROFILES_DIR, exist_ok=True)
        try:
            sweep_stale()                       # folders left by renders that were killed or by a restart
        except Exception:
            pass
        self.profile = tempfile.mkdtemp(prefix="tse_chrome_", dir=PROFILES_DIR)
        args = [self.exe, "--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + self.profile,
                "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--hide-scrollbars",
                "--enable-gpu", "--ignore-gpu-blocklist", "--window-size=%d,%d" % (self.width, self.height)]
        if sys.platform == "darwin":
            args.append("--use-angle=metal")
        kw = {}
        if sys.platform == "win32":
            kw["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
        else:
            kw["start_new_session"] = True
        self.proc = subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                     stderr=subprocess.DEVNULL, **kw)
        _write_pid_file(self.profile, self.proc.pid)
        self.port = self._read_port(timeout=30)
        ws_url = self._page_target()
        # __enter__ gives the open connection on every websockets version (>=12) without the legacy warning
        self._ws = connect(ws_url, max_size=None, open_timeout=30).__enter__()
        self._call("Page.enable")
        self._call("Runtime.enable")
        self._call("Emulation.setDeviceMetricsOverride",
                   {"width": self.width, "height": self.height, "deviceScaleFactor": 1, "mobile": False})

    def _read_port(self, timeout):
        port_file = os.path.join(self.profile, "DevToolsActivePort")
        end = time.time() + timeout
        while time.time() < end:
            if self.proc.poll() is not None:
                raise BrowserError("Chrome stopped while starting (exit code %s)." % self.proc.returncode)
            try:
                with open(port_file, encoding="utf-8") as fh:
                    first = fh.readline().strip()
                if first.isdigit():
                    return int(first)
            except OSError:
                pass
            time.sleep(0.05)
        raise BrowserError("Chrome did not start within %d seconds." % timeout)

    def _http(self, path, method="GET"):
        req = urllib.request.Request("http://127.0.0.1:%d%s" % (self.port, path), method=method)
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return json.loads(r.read().decode("utf-8"))
        except (urllib.error.URLError, OSError, ValueError):     # URLError, timeouts, a refused or broken answer
            raise BrowserError("Chrome stopped answering while starting.") from None

    def _page_target(self):
        end = time.time() + 10
        while True:
            pages = [t for t in self._http("/json/list") if t.get("type") == "page"]
            if pages:
                return pages[0]["webSocketDebuggerUrl"]
            if time.time() > end:
                return self._http("/json/new?about:blank", method="PUT")["webSocketDebuggerUrl"]
            time.sleep(0.1)

    def _cleanup(self):
        alive = self.proc is not None and self.proc.poll() is None
        if self._ws is not None:
            if alive:
                try:  # ask Chrome to quit itself and all its helper processes
                    self._ws.send(json.dumps({"id": self._id + 1, "method": "Browser.close", "params": {}}))
                except Exception:
                    pass
            try:
                self._ws.close()
            except Exception:
                pass
            self._ws = None
            if alive:
                self._wait(5)
        if self.proc is not None and self.proc.poll() is None:
            if sys.platform == "win32":
                self._kill_tree()
                self._wait(5)
            else:
                self.proc.terminate()                    # our own child: safe to signal
                if not self._wait(5):
                    self.proc.kill()
                    self._wait(5)
        safe = True
        if self.proc is not None and sys.platform != "win32" and self.profile:
            safe = _kill_verified(self.profile)  # helpers left behind: only processes verified to use our profile
        if self.profile and not safe:
            print("Warning: could not check which programs still use Chrome's temporary folder %s, so it was kept; "
                  "you can delete it by hand." % self.profile, file=sys.stderr)
        elif self.profile:
            for _ in range(20):
                shutil.rmtree(self.profile, ignore_errors=True)
                if not os.path.exists(self.profile):
                    break
                time.sleep(0.25)
            if os.path.exists(self.profile):
                print("Warning: could not delete Chrome's temporary folder %s; you can delete it by hand."
                      % self.profile, file=sys.stderr)
            _remove(self.profile + ".pid")

    def _wait(self, seconds):
        try:
            self.proc.wait(timeout=seconds)
            return True
        except subprocess.TimeoutExpired:
            return False

    def _kill_tree(self):
        """Windows: kill Chrome and every helper process it started (must run while the parent is alive)."""
        try:
            subprocess.run(["taskkill", "/PID", str(self.proc.pid), "/T", "/F"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except OSError:
            pass
        if self.proc.poll() is None:
            try:
                self.proc.kill()
            except OSError:
                pass

    def _killpg(self, sig):
        try:
            os.killpg(self.proc.pid, sig)
        except (ProcessLookupError, PermissionError, OSError):
            pass

    # ----- talking to the page -----

    def _call(self, method, params=None, timeout=30):
        self._id += 1
        my_id = self._id
        try:
            self._ws.send(json.dumps({"id": my_id, "method": method, "params": params or {}}))
        except ConnectionClosed:
            raise BrowserError("Chrome closed unexpectedly.") from None
        end = time.time() + timeout
        while True:
            left = end - time.time()
            if left <= 0:
                raise BrowserError("Chrome did not answer %s within %g seconds." % (method, timeout))
            msg = self._recv(left)
            if msg is None:
                continue
            if msg.get("id") == my_id:
                if "error" in msg:
                    raise BrowserError(msg["error"].get("message", str(msg["error"])))
                return msg.get("result", {})
            if "method" in msg:
                self._events.append(msg)
                del self._events[:-1000]

    def _recv(self, timeout):
        try:
            return json.loads(self._ws.recv(timeout=timeout))
        except TimeoutError:
            return None
        except ConnectionClosed:
            raise BrowserError("Chrome closed unexpectedly.") from None

    def _wait_event(self, name, timeout):
        end = time.time() + timeout
        while True:
            for i, ev in enumerate(self._events):
                if ev["method"] == name:
                    del self._events[: i + 1]
                    return ev.get("params", {})
            self._events.clear()
            left = end - time.time()
            if left <= 0:
                raise BrowserError("The page did not finish loading within %g seconds." % timeout)
            msg = self._recv(left)
            if msg is None:
                continue
            if "method" in msg:
                self._events.append(msg)
                del self._events[:-1000]

    def goto(self, url, timeout=60):
        """Open url and wait until it has loaded."""
        self._events.clear()
        res = self._call("Page.navigate", {"url": url}, timeout=timeout)
        if res.get("errorText"):
            raise BrowserError("Could not open %s: %s" % (url, res["errorText"]))
        self._wait_event("Page.loadEventFired", timeout)

    def eval(self, expr, timeout=120):
        """Run JavaScript in the page and return its value (promises are awaited)."""
        res = self._call("Runtime.evaluate", {"expression": expr, "awaitPromise": True, "returnByValue": True},
                         timeout=timeout)
        if "exceptionDetails" in res:
            det = res["exceptionDetails"]
            exc = det.get("exception") or {}
            text = exc.get("description") or exc.get("value") or det.get("text") or "JavaScript error"
            raise BrowserError(str(text))
        return res.get("result", {}).get("value")

    def gpu(self, timeout=30):
        """The WebGL renderer name, e.g. 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, ...)'; '' if none."""
        return self.eval("""(() => {
            const c = document.createElement('canvas');
            const gl = c.getContext('webgl2');   // the page needs WebGL 2
            if (!gl) return '';
            const ext = gl.getExtension('WEBGL_debug_renderer_info');
            return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
        })()""", timeout=timeout) or ""
