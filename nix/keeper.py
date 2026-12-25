"""Serves the site and compiles what visitors send. Runs only inside the VM.

GET  /...        the site
GET  /api/tools  {"id": {"label": ..., "version": ...}}
POST /api/run    {"tool": "lean", "file": "Vec.lean", "code": "..."}
                 -> {"ok": bool, "says": "...", "ms": 123}
"""
import json
import os
import re
import resource
import signal
import subprocess
import sys
import tempfile
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

SITE, TOOLS, TOOLBOX, PORT = sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3], int(sys.argv[4])
MAX_BODY, MAX_SAYS, TIMEOUT = 64_000, 40_000, 90
MAX_PRINTS, LONGEST = 100_000, 20  # for a program that runs
slots = threading.BoundedSemaphore(4)


def limits():
    resource.setrlimit(resource.RLIMIT_FSIZE, (256_000_000,) * 2)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))


def run_one(tool, name, code):
    """Builds a program and runs it. The answer looks like the one from the machines in the page."""
    with tempfile.TemporaryDirectory() as home:
        work = os.path.join(home, "work")
        os.mkdir(work)
        with open(os.path.join(work, name), "w") as f:
            f.write(code.rstrip("\n") + "\n")
        env = {"HOME": home, "TMPDIR": home, "PATH": "/run/current-system/sw/bin"}

        def step(what, limit):
            start = time.monotonic()
            p = subprocess.Popen([f"{TOOLBOX}/bin/exotic-go-{tool}", what, name], cwd=work, env=env, stdin=subprocess.DEVNULL,
                                 stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True, preexec_fn=limits)
            why = "exit"

            def end():
                try:
                    os.killpg(p.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass

            def late():
                nonlocal why
                why = "stopped"
                end()

            timer = threading.Timer(limit, late)
            timer.start()
            out = p.stdout.read(MAX_PRINTS)
            if len(out) == MAX_PRINTS:
                why = "output"
                end()
            p.wait()
            timer.cancel()
            end()  # whatever the program started
            says = out.decode(errors="replace").replace(work + "/", "")
            return p.returncode if p.returncode >= 0 else 128 - p.returncode, why, says, round((time.monotonic() - start) * 1000)

        failed, _, says, ms = step("build", TIMEOUT)
        if failed:
            return {"code": 1, "why": "build", "says": says[:MAX_SAYS], "ms": ms}
        status, why, prints, ms = step("go", LONGEST)
        return {"code": status, "why": why, "says": "", "prints": prints, "ms": ms}


def compile_one(tool, name, code):
    with tempfile.TemporaryDirectory() as home:
        work = os.path.join(home, "work")
        os.mkdir(work)
        with open(os.path.join(work, name), "w") as f:
            f.write(code.rstrip("\n") + "\n")
        env = {"HOME": home, "TMPDIR": home, "PATH": "/run/current-system/sw/bin"}
        start = time.monotonic()
        # A new session, so that a timeout takes the compiler's children with it.
        p = subprocess.Popen([f"{TOOLBOX}/bin/exotic-{tool}", name], cwd=work, env=env, stdin=subprocess.DEVNULL,
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True, preexec_fn=limits)
        try:
            out, _ = p.communicate(timeout=TIMEOUT)
            says = out.decode(errors="replace")
        except subprocess.TimeoutExpired:
            says = f"Stopped after {TIMEOUT} seconds."
        finally:
            try:
                os.killpg(p.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            p.wait()
        return {"ok": p.returncode == 0, "says": says[:MAX_SAYS], "ms": round((time.monotonic() - start) * 1000)}


class Server(ThreadingHTTPServer):
    # With the default of 5, loading a page can lose a connection for good.
    request_queue_size = 128


class Keeper(SimpleHTTPRequestHandler):
    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/tools":
            return self.reply(200, TOOLS)
        # Tells the page to compile here and not in a machine of its own.
        if self.path == "/machine/index.json":
            return self.reply(200, {"api": True})
        return super().do_GET()

    def do_POST(self):
        # Other websites open in the same browser must not be able to use this.
        origin = self.headers.get("Origin")
        if self.headers.get_content_type() != "application/json" or (origin and origin != f"http://{self.headers.get('Host')}"):
            return self.reply(403, {"error": "Only the site itself can run code here."})
        length = int(self.headers.get("Content-Length") or 0)
        if self.path != "/api/run" or not 0 < length <= MAX_BODY:
            return self.reply(400, {"error": "Send at most 64 kB to /api/run."})
        try:
            job = json.loads(self.rfile.read(length))
            tool, name, code = job["tool"], job["file"], job["code"]
        except (ValueError, KeyError, TypeError):
            return self.reply(400, {"error": "Expected tool, file and code."})
        if tool not in TOOLS or not isinstance(code, str) or not re.fullmatch(r"[A-Za-z0-9_]+\.[a-z]+", str(name)):
            return self.reply(400, {"error": "Unknown tool or odd file name."})
        with slots:
            result = (run_one if job.get("go") is True else compile_one)(tool, name, code)
        self.reply(200, result)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


Server(("", PORT), partial(Keeper, directory=SITE)).serve_forever()
