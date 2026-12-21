"""Stopping cleanly. Any stop (Ctrl-C, a closed window, a kill from a timeout or a cancelled task) becomes one
KeyboardInterrupt, so the code's normal cleanup runs: Chrome closes and its temporary folder is deleted.

    restore = stopping.install()        # in main(), in the main thread
    try: ... finally: restore()
    out, err = stopping.stop_child(p, grace=15)   # ask a child Python of ours to stop and wait for it
"""
import signal
import subprocess
import sys

# SIGINT: Ctrl-C. SIGTERM: kill, timeouts, cancelled tasks. SIGHUP: the window closed. SIGBREAK: Windows Ctrl-Break.
STOP_SIGNALS = [getattr(signal, n) for n in ("SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK") if hasattr(signal, n)]


def install():
    """The first stop signal raises KeyboardInterrupt; later ones are ignored so they cannot cut the cleanup short
    (a Ctrl-C reaches every program in the window, then the parent forwards a SIGTERM too). Returns a function that
    puts the old handlers back. A Python no-op handler is used rather than SIG_IGN, because SIG_IGN would be
    inherited by any child started later."""
    old = {}
    state = {"stopping": False}

    def on_stop(signum, frame):
        if state["stopping"]:
            return
        state["stopping"] = True
        raise KeyboardInterrupt

    for s in STOP_SIGNALS:
        try:
            old[s] = signal.signal(s, on_stop)
        except (ValueError, OSError):           # not the main thread, or the platform will not allow it
            pass

    def restore():
        for s, h in old.items():
            try:
                signal.signal(s, h)
            except (ValueError, OSError, TypeError):
                pass
    return restore


def say(text):
    """Print one line, unless the window is gone (a closed terminal makes printing fail)."""
    try:
        print(text, flush=True)
    except OSError:
        pass


def ask_to_stop(p):
    """Send a child Python of ours (it called install()) the signal that makes it clean up and exit. On Windows the
    child already got the console's Ctrl-C itself, and terminate() there would be a hard kill, so nothing is sent."""
    if sys.platform == "win32" or p.poll() is not None:
        return
    try:
        p.send_signal(signal.SIGTERM)
    except OSError:
        pass


def stop_child(p, grace):
    """Ask p to stop, then wait up to `grace` seconds while reading its pipes (so it never blocks on a full pipe).
    If it is still running then, kill it. Returns what communicate() returns."""
    ask_to_stop(p)
    try:
        return p.communicate(timeout=grace)
    except subprocess.TimeoutExpired:
        p.kill()
        return p.communicate()
