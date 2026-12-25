// Boots a machine in wasm, compiles every sample for one compiler in it, checks
// the answers, and saves the machine with that compiler still warm in memory.
// usage: node snapshot.mjs <config.json> <out-file>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [config, out] = process.argv.slice(2);
const c = JSON.parse(readFileSync(config, "utf8"));
const { V86 } = await import(join(c.v86, "libv86.mjs"));
const load = (p) => { const b = readFileSync(p); return { buffer: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };

const machine = new V86({
  wasm_path: join(c.v86, "v86.wasm"), bios: load(join(c.v86, "seabios.bin")), vga_bios: load(join(c.v86, "vgabios.bin")),
  bzimage: load(c.kernel), cmdline: c.cmdline, memory_size: c.memory * 2 ** 20, vga_memory_size: 2 ** 21,
  filesystem: { basefs: join(c.root, "fs.json"), baseurl: join(c.root, "files/") },
  disable_keyboard: true, disable_mouse: true, disable_speaker: true, autostart: true,
});
let line = "", heard = () => {};
const recent = [];
machine.add_listener("serial0-output-byte", (b) => {
  if (b !== 10) { line += String.fromCharCode(b); return; }
  recent.push(line.slice(0, 300)); if (recent.length > 40) recent.shift();
  heard(line.trim()); line = "";
});
const wait = (word, seconds) => new Promise((ok, no) => {
  const t = setTimeout(() => no(new Error(`no ${word} after ${seconds} s. Last lines:\n${recent.join("\n")}`)), seconds * 1000);
  heard = (l) => { if (l.startsWith(word)) { clearTimeout(t); ok(l); } };
});
const compile = async (tool, file, code) => {
  const answer = wait("DONE", 90);
  machine.serial0_send(`${tool} ${file} ${Buffer.from(code).toString("base64")}\n`);
  const [, exit, log = ""] = (await answer).split(" ");
  return { ok: exit === "0", says: Buffer.from(log, "base64").toString() };
};

const seconds = (t) => ((performance.now() - t) / 1000).toFixed(1);
let t = performance.now(), wrong = 0;
await wait("READY", 60);
console.log(`booted in ${seconds(t)} s`);
for (const s of c.samples) {
  for (const [half, expected] of [["broken", false], ["fixed", true]]) {
    t = performance.now();
    const r = await compile(s.tool, s.file, s[half].replace(/[«»]/g, "") + "\n");
    const bad = r.ok !== expected; wrong += bad;
    console.log(`${s.id} ${half}: ${r.ok ? "accepted" : "rejected"} in ${seconds(t)} s${half === "broken" && !r.ok ? (r.says.trim() === s.says.trim() ? ", same message" : ", different message") : ""}${bad ? "  WRONG\n" + r.says.slice(0, 1500) : ""}`);
  }
}
if (wrong) process.exit(1);
await new Promise((r) => setTimeout(r, 500));
const state = Buffer.from(await machine.save_state());
writeFileSync(out, state);
console.log(`state: ${(state.length / 1e6).toFixed(0)} MB`);
process.exit(0);
