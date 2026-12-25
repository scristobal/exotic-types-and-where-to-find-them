"use strict";
/* One small Linux computer in WebAssembly, with one compiler on it. It starts
   from a saved state, so there's no waiting for it to boot.
   See nix/browser for how it's made. */
importScripts("../machine/libv86.js");

const AT = "../machine/";
let machine, line = "", answer = null;
const queue = [];

onmessage = ({ data }) => {
  if (data.start) return start(data.start);
  queue.push(data);
  next();
};

function start({ id, memory, cmdline, bytes }) {
  machine = new V86({
    wasm_path: AT + "v86.wasm",
    bios: { url: AT + "seabios.bin" },
    vga_bios: { url: AT + "vgabios.bin" },
    bzimage: { url: AT + "bzImage" },
    cmdline,
    memory_size: memory * 2 ** 20,
    vga_memory_size: 2 ** 21,
    filesystem: { basefs: `${AT}${id}/fs.json`, baseurl: AT + "files/" },
    initial_state: { url: `${AT}${id}/state.zst` },
    disable_keyboard: true, disable_mouse: true, disable_speaker: true,
    autostart: true,
  });
  machine.add_listener("download-progress", (e) => {
    if (e.file_name.endsWith("state.zst")) postMessage({ loaded: e.loaded, total: bytes });
  });
  machine.add_listener("download-error", (e) => postMessage({ broken: `Couldn't load ${e.file_name}.` }));
  machine.add_listener("serial0-output-byte", (b) => {
    if (b !== 10) { line += String.fromCharCode(b); return; }
    const words = line.trim().split(" ");
    line = "";
    if (words[0] !== "DONE" || !answer) return;
    postMessage({ job: answer.job, ok: words[1] === "0", ms: performance.now() - answer.at, says: decode(words[2] ?? "") });
    answer = null;
    next();
  });
  machine.add_listener("emulator-started", () => { machine.ready = true; postMessage({ ready: true }); next(); });
}

// The machine's shell reads one line at a time: a compiler, a file name and
// the code.
function next() {
  if (!machine?.ready || answer || !queue.length) return;
  const { job, tool, file, code } = queue.shift();
  answer = { job, at: performance.now() };
  machine.serial0_send(`${tool} ${file} ${encode(code)}\n`);
}

const encode = (text) => btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(""));
const decode = (text) => new TextDecoder().decode(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));
