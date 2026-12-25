"""snapshot.py <config.json> <file>: saves a machine that has one compiler ready.

Boots the disk in the normal QEMU, without help from the processor so that it is
the same computer as the one in the page. Compiles every sample of the compiler
both ways, stops if an answer or a message is not the one the site shows, and
saves the memory with the compiler still warm in it.
"""
import base64, json, os, re, socket, subprocess, sys, threading, time

config, out = sys.argv[1:]
c = json.load(open(config))
tool = c["tool"]
control = os.path.join(os.environ.get("TMPDIR", "/tmp"), "qmp")
machine = subprocess.Popen(
    [c["qemu"], "-accel", "tcg,thread=single", *c["machine"], "-serial", "stdio", "-qmp", f"unix:{control},server=on,wait=off",
     "-kernel", c["kernel"], "-append", c["cmdline"],
     "-drive", f"id=d,file={c['disk']},format=raw,if=none,read-only=on", "-device", "virtio-blk-device,drive=d"],
    stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)


def late():
    print(f"{tool}: no answer in time")
    machine.kill()


def ask(text, word, seconds):
    if text:
        machine.stdin.write((text + "\n").encode())
        machine.stdin.flush()
    timer = threading.Timer(seconds, late)
    timer.start()
    for line in machine.stdout:
        line = line.decode(errors="replace").strip()
        if line.startswith(word):
            timer.cancel()
            return line
        print("   ", line[:300])
    sys.exit(f"{tool}: the machine stopped")


ask(None, "READY", 120)
ask(f"load {tool}", "LOADED", 60)
compiled = wrong = 0
# At least twice, and often enough for a compiler that gets faster as it runs.
while compiled < max(12, 4 * len(c["samples"])) and not wrong:
    for s in c["samples"]:
        for half, expected in (("broken", False), ("fixed", True)):
            code = base64.b64encode((re.sub("[«»]", "", s[half]) + "\n").encode()).decode()
            start = time.time()
            _, code, *log = ask(f"{tool} {s['file']} {code}", "DONE", 400).split(" ")
            says = base64.b64decode(log[0]).decode() if log else ""
            good = (code == "0") == expected and (expected or says.strip() == s["says"].strip())
            wrong += not good
            compiled += 1
            print(f"{s['id']} {half}: {'as shown' if good else 'WRONG, exit code ' + code + chr(10) + says[:1500]} in {time.time() - start:.1f} s", flush=True)
if wrong:
    machine.kill()
    sys.exit(f"{tool}: {wrong} wrong")

qmp = socket.socket(socket.AF_UNIX)
qmp.connect(control)
stream = qmp.makefile("rw")


def do(command, **arguments):
    stream.write(json.dumps({"execute": command, "arguments": arguments}) + "\n")
    stream.flush()
    while True:
        answer = json.loads(stream.readline())
        if "error" in answer:
            sys.exit(f"{tool}: {answer['error']}")
        if "return" in answer:
            return answer["return"]


stream.readline()
do("qmp_capabilities")
do("migrate", uri="file:" + out)
while (status := do("query-migrate").get("status")) != "completed":
    if status == "failed":
        sys.exit(f"{tool}: could not save the machine")
    time.sleep(0.1)
do("quit")
machine.wait()
print(f"{tool}: saved, {os.path.getsize(out) / 1e6:.0f} MB")
