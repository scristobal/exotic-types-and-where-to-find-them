"use strict";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ------------------------------------------------------------------
   Hides. Every picture is a 16×16 grid. outline() turns a grid of
   booleans into one SVG path, rounding outer corners and filling inner
   ones so that neighbouring cells melt together like real markings.
   ------------------------------------------------------------------ */
const N = 16;

// With bleed, markings run off the edge as if the hide had been cropped there.
function outline(on, bleed = false) {
  const clamp = (n) => Math.min(N - 1, Math.max(0, n));
  const at = bleed
    ? (x, y) => on(clamp(x), clamp(y))
    : (x, y) => x >= 0 && y >= 0 && x < N && y < N && on(x, y);
  const r = 0.5;
  let d = "";
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const L = at(x - 1, y), R = at(x + 1, y), U = at(x, y - 1), D = at(x, y + 1);
      const X = x + 1, Y = y + 1;
      if (at(x, y)) {
        const tl = !L && !U ? r : 0, tr = !R && !U ? r : 0, br = !R && !D ? r : 0, bl = !L && !D ? r : 0;
        d += `M${x + tl} ${y}H${X - tr}` + (tr ? `A${r} ${r} 0 0 1 ${X} ${y + r}` : "") +
          `V${Y - br}` + (br ? `A${r} ${r} 0 0 1 ${X - r} ${Y}` : "") +
          `H${x + bl}` + (bl ? `A${r} ${r} 0 0 1 ${x} ${Y - r}` : "") +
          `V${y + tl}` + (tl ? `A${r} ${r} 0 0 1 ${x + r} ${y}` : "") + "Z";
      } else {
        if (L && U && at(x - 1, y - 1)) d += `M${x} ${y}h${r}A${r} ${r} 0 0 0 ${x} ${y + r}Z`;
        if (R && U && at(x + 1, y - 1)) d += `M${X} ${y}v${r}A${r} ${r} 0 0 0 ${X - r} ${y}Z`;
        if (R && D && at(x + 1, y + 1)) d += `M${X} ${Y}h${-r}A${r} ${r} 0 0 0 ${X} ${Y - r}Z`;
        if (L && D && at(x - 1, y + 1)) d += `M${x} ${Y}v${-r}A${r} ${r} 0 0 0 ${x + r} ${Y}Z`;
      }
    }
  }
  return d;
}

const layer = (on, fill = "var(--k)", bleed) => `<path d="${outline(on, bleed)}" style="fill:${fill}"/>`;

// One use per variable: a permutation, so no two marks share a row or a column.
const ONCE = [3, 10, 6, 13, 0, 8, 15, 4, 11, 1, 14, 7, 2, 12, 5, 9];
const DROPPED = new Set([1, 4, 7, 10, 11, 14]);
const SENDS = [1, 1, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 0, 0, 1];

const HIDES = {
  refinement: () => layer((x, y) => (y * N + x + y * 3) % 8 < 3, undefined, true),
  pattern: () => layer((x, y) => y * N + x <= 100, undefined, true),
  literal: () => layer((x, y) => (y === 5 || y === 10) && x % 4 === (y === 5 ? 1 : 2)),
  never: () => "",
  quotient: () =>
    ["#1f5c3a", "#3f8f4f", "#78b356", "#f4f1c0", "#0f3440"]
      .map((c, i) => layer((x, y) => (y * N + x) % 5 === i, c)).join(""),
  linear: () => layer((x, y) => ONCE[y] === x),
  affine: () => layer((x, y) => ONCE[y] === x && !DROPPED.has(y)),
  uniqueness: () => layer((x, y) => (y < 8 ? ONCE[y] === x : (x * 5 + y * 3 + 1) % 7 < 3)),
  dependent: () => layer((x, y) => x < y),
  gadt: () => layer((x, y) => (y % 4 === 1 || y % 4 === 2) && x > 0 && x < 15 &&
    (y < 8 ? x < 7 : y < 12 ? x > 8 : true)),
  phantom: () => `<path d="M8 0h8v16H8z" style="fill:#ffd2a8"/>` +
    layer((x, y) => { const u = x % 8; return u > 0 && u < 7 && (u * u + y * 3) % 7 < 3; }),
  existential: () => {
    const coat = (x, y) => ((x ^ (y * 5)) + y) % 11 < 5;
    return layer((x, y) => y < 12 && coat(x, y), "color-mix(in srgb, var(--k) 13%, var(--g))") +
      layer((x, y) => y > 12 && y < 15 && x > 0 && x < 15 && x % 5 !== 0);
  },
  effect: () => layer((x, y) => x % 4 !== 3 && (y >> (3 - (x >> 2))) & 1),
  session: () => layer((x, y) => x > 0 && x < 15 && x !== 7 && x !== 8 && (x < 8) === !!SENDS[y]),
};

for (const svg of $$("svg[data-hide]")) svg.innerHTML = HIDES[svg.dataset.hide]();
for (const plate of $$("[data-toy]")) TOYS[plate.dataset.toy]($("svg", plate), $(".controls", plate), $(".readout", plate));

/* ------------------------------------------------------------------
   The condition editor. A tiny precedence parser, so nothing typed
   here is ever run as JavaScript. Precedence follows Rust.
   ------------------------------------------------------------------ */
const OPS = {
  "||": [1, (a, b) => a || b], "&&": [2, (a, b) => a && b],
  "==": [3, (a, b) => a === b], "!=": [3, (a, b) => a !== b],
  "<": [3, (a, b) => a < b], ">": [3, (a, b) => a > b],
  "<=": [3, (a, b) => a <= b], ">=": [3, (a, b) => a >= b],
  "|": [4, (a, b) => a | b], "^": [5, (a, b) => a ^ b], "&": [6, (a, b) => a & b],
  "<<": [7, (a, b) => a << b], ">>": [7, (a, b) => a >> b],
  "+": [8, (a, b) => a + b], "-": [8, (a, b) => a - b],
  "*": [9, (a, b) => a * b], "/": [9, (a, b) => Math.trunc(a / nonzero(b))], "%": [9, (a, b) => a % nonzero(b)],
};
function nonzero(n) {
  if (n === 0) throw new Error("That divides by zero for at least one value of v.");
  return n;
}
const BOOL_IN = new Set(["||", "&&"]);
const BOOL_OUT = new Set(["||", "&&", "==", "!=", "<", ">", "<=", ">="]);

function parse(src) {
  const tokens = src.match(/\d+|[a-z_]\w*|\|\||&&|[=!<>]=|<<|>>|\S/gi) ?? [];
  let i = 0;
  const fail = (msg) => { throw new Error(msg); };

  function atom() {
    const t = tokens[i++];
    if (t === undefined) fail("The condition stops too early.");
    if (/^\d+$/.test(t)) return { bool: false, run: () => Number(t) };
    if (t === "v") return { bool: false, run: (v) => v };
    if (t === "true" || t === "false") return { bool: true, run: () => t === "true" };
    if (t === "(") {
      const inner = expr(0);
      if (tokens[i++] !== ")") fail("There's a bracket left open.");
      return inner;
    }
    if (t === "!") {
      const a = atom();
      if (!a.bool) fail("! needs a condition after it, not a number.");
      return { bool: true, run: (v) => !a.run(v) };
    }
    return fail(/^[a-z_]/i.test(t) ? `The only variable is v, so “${t}” means nothing here.` : `“${t}” can't go there.`);
  }

  function expr(min) {
    let left = atom();
    while (i < tokens.length && Object.hasOwn(OPS, tokens[i]) && OPS[tokens[i]][0] > min) {
      const op = tokens[i++], [prec, fn] = OPS[op], a = left, b = expr(prec);
      const wantsBool = BOOL_IN.has(op);
      if (a.bool !== wantsBool || b.bool !== wantsBool) {
        fail(wantsBool ? `${op} joins two conditions, and one side here is a number.` : `${op} works on numbers, and one side here is a condition.`);
      }
      left = { bool: BOOL_OUT.has(op), run: (v) => fn(a.run(v), b.run(v)) };
    }
    return left;
  }

  const tree = expr(0);
  if (i < tokens.length) fail(`“${tokens[i]}” can't go there.`);
  if (!tree.bool) fail("That's a number. Compare it with something, as in v % 7 < 3.");
  return tree.run;
}

const PRESETS = [
  ["Tiger", "v % 7 < 3", "#ffb000"],
  ["Dart frog", "(v ^ v >> 4) % 2 == 0", "#5b97ff"],
  ["Tortoise", "(v / 16) * (v % 16) % 7 < 3", "#d2c14e"],
  ["Pangolin", "v / 16 & v % 16 == 0", "#e8b48a"],
  ["Percent", "v <= 100", "#f7b7c3"],
];

const hero = $(".hero"), heroHide = $("#hero-hide"), input = $("#expr"), verdict = $("#verdict"), probe = $("#probe");
const probeHint = probe.textContent;
let shown = new Array(256).fill(false), target = shown, frame = 0;

function paint() {
  heroHide.innerHTML = `<path d="${outline((x, y) => shown[y * N + x], true)}"/>`;
}

function show(next) {
  cancelAnimationFrame(frame);
  target = next;
  if (calm || document.hidden) { shown = next; return paint(); }
  const from = shown, start = performance.now();
  const step = (now) => {
    // The change sweeps across the hide from the top left corner.
    const edge = ((now - start) / 450) * (2 * N);
    shown = next.map((on, v) => ((v % N) + (v >> 4) <= edge ? on : from[v]));
    paint();
    if (edge < 2 * N) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

const code = (s) => `<code>${s.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</code>`;

function describe(set) {
  const inside = set.flatMap((on, v) => (on ? [v] : []));
  const runs = inside.filter((v) => !set[v - 1]).length;
  const count = `${inside.length} of 256 values pass`;
  if (inside.length === 256) return `Every value passes, so this is just ${code("u8")}.`;
  if (inside.length === 0) return `No value passes. You've made a <a href="#never">never type</a>.`;
  if (inside.length === 1) return `Only ${inside[0]} passes, which makes this a <a href="#literal">literal type</a>.`;
  if (runs === 1) {
    return `${count}, in one unbroken run. That's simple enough for a <a href="#pattern">pattern type</a>: ${code(`u8 is ${inside[0]}..=${inside.at(-1)}`)}.`;
  }
  return `${count}, in ${runs} separate runs. A <a href="#pattern">pattern type</a> on u8 can only describe one, so this needs a <a href="#refinement">refinement type</a>.`;
}

function update() {
  for (const b of $$("#presets button")) b.setAttribute("aria-pressed", String(b.dataset.expr === input.value.trim()));
  try {
    const run = parse(input.value);
    const set = Array.from({ length: 256 }, (_, v) => run(v));
    input.removeAttribute("aria-invalid");
    verdict.innerHTML = describe(set);
    show(set);
  } catch (e) {
    input.setAttribute("aria-invalid", "true");
    verdict.textContent = e.message;
  }
}

for (const [name, expr, ground] of PRESETS) {
  const run = parse(expr), b = document.createElement("button");
  b.type = "button";
  b.dataset.expr = expr;
  b.style.setProperty("--g", ground);
  b.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${outline((x, y) => run(y * N + x), true)}"/></svg>${name}`;
  b.addEventListener("click", () => {
    input.value = expr;
    hero.style.setProperty("--g", ground);
    update();
  });
  $("#presets").append(b);
}

input.addEventListener("input", update);
$("#predicate").addEventListener("submit", (e) => e.preventDefault());

heroHide.addEventListener("pointermove", (e) => {
  const box = heroHide.getBoundingClientRect();
  const x = Math.min(15, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * N)));
  const y = Math.min(15, Math.max(0, Math.floor(((e.clientY - box.top) / box.height) * N)));
  const v = y * N + x;
  $(".probe-cell", heroHide)?.remove();
  heroHide.insertAdjacentHTML("beforeend", `<circle class="probe-cell" cx="${x + 0.5}" cy="${y + 0.5}" r=".42"/>`);
  probe.textContent = `v = ${v} ${target[v] ? "passes" : "doesn't pass"}.`;
});
heroHide.addEventListener("pointerleave", () => {
  $(".probe-cell", heroHide)?.remove();
  probe.textContent = probeHint;
});
update();

/* ------------------------------------------------------------------
   Pattern types: where does rustc put None?
   Fitted to the output of rustc 1.103.0-nightly (2026-12-18) for
   Option<pattern_type!(u8 is lo..=hi)>; it agreed on all 900 ranges.
   ------------------------------------------------------------------ */
function noneByte(lo, hi) {
  if (lo === 0 && hi === 255) return null;
  if (lo === 0 && hi === 1) return 2; // same shape as bool
  return lo + hi <= 256 ? (lo + 255) % 256 : (hi + 1) % 256;
}

const lo = $("#lo"), hi = $("#hi");
function drawNiche(moved) {
  let a = +lo.value, b = +hi.value;
  if (a > b) { if (moved === lo) hi.value = b = a; else lo.value = a = b; }
  const none = noneByte(a, b), spare = 255 - (b - a);
  let dots = "";
  for (let v = 0; v < 256; v++) {
    if (v >= a && v <= b) continue;
    const at = `cx="${(v % N) + 0.5}" cy="${(v >> 4) + 0.5}"`;
    dots += v === none ? `<circle class="none" ${at} r=".36"/>` : `<circle class="spare" ${at} r=".11"/>`;
  }
  $("#niche-hide").innerHTML = `<path d="${outline((x, y) => y * N + x >= a && y * N + x <= b, true)}"/>${dots}`;
  $("#lo-out").textContent = a;
  $("#hi-out").textContent = b;
  const type = code(`Option<u8 is ${a}..=${b}>`);
  $("#niche-out").innerHTML = none === null
    ? `${type} takes 2 bytes. Every value is in use, so None needs a byte of its own.`
    : `${type} takes 1 byte. None is stored as ${none}${spare > 1 ? `, with ${spare - 1} more to spare` : ", the only value left"}.`;
}
for (const s of [lo, hi]) s.addEventListener("input", () => drawNiche(s));
drawNiche();

/* ------------------------------------------------------------------
   Samples. samples.js holds every program on the page together with what
   its compiler said, produced by `nix build .#samples`.
   ------------------------------------------------------------------ */
const KEYWORDS = {
  Rust: "as async await const else fn for if impl in is let match mod mut pub return self struct type unsafe use where",
  TypeScript: "case class const declare default extends from function import new readonly return switch type never number string void",
  Haskell: "case class data deriving do else forall if import in instance let module newtype of otherwise then type where",
  Lean: "by def else example fun if inductive intro rfl structure then where",
  Futhark: "def in let with",
  Koka: "fun match val",
  Scala: "case class def enum extends finally import match object sealed throw trait try type val",
  Swift: "consuming any else enum func guard let protocol return some struct var",
  OCaml: "end function if in let match module of rec sig struct then else type val with",
  "Idris 2": "case data else if import of then where",
  Agda: "data module open import where Set",
  "F*": "else if let match module open then type with",
  Dafny: "else function if then type",
  Ada: "begin end is procedure range null type",
  Python: "def from import return",
  Java: "class extends for import new return static throws void",
  Effekt: "def do effect else if try with",
};
const DASHES = new Set(["Haskell", "Lean", "Futhark", "Idris 2", "Agda", "Ada"]);
const COMMENTS = { Python: "#.*", OCaml: "\\(\\*.*?\\*\\)" };

function colour(text, lang) {
  const words = new Set(KEYWORDS[lang].split(" "));
  const comment = COMMENTS[lang] ?? (DASHES.has(lang) ? "--.*|\\{-.*?-\\}" : "\\/\\/.*|^#!?\\[.*\\]|\\{-@.*@-\\}");
  const re = new RegExp(`(?<c>${comment})|(?<s>"[^"\\n]*"|\`[^\`\\n]*\`|'[^'\\n]')|(?<w>[A-Za-z_][\\w']*)`, "gm");
  const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  let out = "", last = 0;
  for (const m of text.matchAll(re)) {
    const { c, s, w } = m.groups;
    const cls = c ? "c" : s ? "s" : words.has(w) ? "k" : /^[A-Z]/.test(w) ? "y" : "";
    if (!cls) continue;
    out += esc(text.slice(last, m.index)) + `<span class="${cls}">${esc(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  return out + esc(text.slice(last));
}

// Lines of `b` that aren't in `a`, by longest common subsequence.
function added(a, b) {
  const t = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const fresh = new Set(b.keys());
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) { fresh.delete(j); i++; j++; } else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
  }
  return fresh;
}

const escape = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const plain = (code) => code.replace(/[«»]/g, "");
function brokenHTML(s) {
  return s.broken.split(/(«[^»]*»)/).map((part) =>
    part.startsWith("«") ? `<mark>${colour(part.slice(1, -1), s.lang)}</mark>` : colour(part, s.lang)).join("");
}
function fixedHTML(s) {
  const lines = s.fixed.split("\n"), fresh = added(plain(s.broken).split("\n"), lines);
  return lines.map((l, i) => `<span class="line${fresh.has(i) ? " new" : ""}">${colour(l, s.lang) || " "}</span>`).join("");
}

const benches = new Map();
const CLIP = 11;

// Tabs are languages, unless the samples bring their own names for them.
const tabOf = (s) => s.tab ?? s.lang;

/* Where an example can be compiled, and by what. An example may name a stand-in
   for the page (`inPage`) if its own compiler can't run there. */
function compilerFor(s) {
  if (Compilers.where(s.tool, s.id)) return { tool: s.tool, label: s.label, prepare: (code) => code };
  return s.inPage && Compilers.where(s.inPage.tool) ? s.inPage : null;
}

function makeBench(el, list) {
  const id = el.dataset.bench;
  const state = { sample: list[0], view: "broken", all: false };
  const drafts = new Map();  // what the reader typed, for each sample
  const results = new Map(); // the last compilation of each sample
  const button = (attrs, on, text) => `<button type="button" ${attrs} aria-pressed="${on}">${text}</button>`;
  const text = () => ({ broken: () => plain(state.sample.broken), fixed: () => state.sample.fixed, yours: () => drafts.get(state.sample) })[state.view]();
  const html = () => ({ broken: brokenHTML, fixed: fixedHTML, yours: (s) => colour(drafts.get(s), s.lang) + "\n" })[state.view](state.sample);

  const says = (s, message, when, label = s.label) => {
    const lines = message.trimEnd().split("\n"), clipped = !state.all && lines.length > CLIP + 2;
    return `<div class="says"><p><b>${label} says</b> <span>${when ?? s.version}</span></p><pre tabindex="0" role="region" aria-label="Compiler message"><samp>${escape(lines.slice(0, clipped ? CLIP : undefined).join("\n"))}</samp></pre>${clipped ? `<button type="button" data-all>Show all ${lines.length} lines</button>` : ""}</div>`;
  };
  function verdict() {
    const s = state.sample, r = results.get(s);
    if (r && r.code === text()) {
      if (r.busy) return `<p class="waiting">${r.note}</p>`;
      if (r.error) return `<p class="failed">${escape(r.error)}</p>`;
      const when = `just now, in ${(r.ms / 1000).toFixed(1)} s`;
      return (r.ok ? `<p class="accepts"><b>${r.label}</b> accepts this. <span>Compiled ${when}.</span></p>` : "") + (!r.ok || r.says.trim() ? says(s, r.says, when, r.label) : "");
    }
    if (state.view === "broken") return says(s, s.says);
    if (state.view === "fixed") return `<p class="accepts"><b>${s.label}</b> accepts this. Changed lines are tinted.</p>`;
    return `<p class="waiting">You changed the code. Compile it to see what ${compilerFor(s).label} says.</p>`;
  }
  function drawVerdict() {
    $(".verdict-box", el).innerHTML = verdict();
    const run = $("[data-run]", el);
    if (run) run.setAttribute("aria-disabled", String(!!results.get(state.sample)?.busy));
  }
  function drawSwitch() {
    const views = ["broken", "fixed", ...(drafts.has(state.sample) ? ["yours"] : [])];
    $(".switch", el).innerHTML = views.map((v) => button(`data-view="${v}"`, v === state.view, v[0].toUpperCase() + v.slice(1))).join("") + `<span class="file">${state.sample.file}</span>`;
  }
  function draw(focus) {
    const s = state.sample, name = `${s.lang} code`, compiler = compilerFor(s), size = compiler && Compilers.toLoad(compiler.tool, s.id);
    const others = list.filter((x) => compilerFor(x));
    el.innerHTML =
      `<div class="tabs" role="group" aria-label="${s.tab ? "Bug" : "Language"}">${list.map((x) => button(`data-lang="${tabOf(x)}"`, x === s, tabOf(x))).join("")}</div>
      <div class="sheet">
        <div class="switch" role="group" aria-label="Version of the program"></div>
        ${compiler
          ? `<div class="editor"><pre aria-hidden="true"><code>${html()}</code></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" aria-label="${name}, editable"></textarea></div>
            <div class="run"><button type="button" data-run>Compile</button><span>or press Ctrl + Enter. ${compiler.note ?? "Click the code to edit it."}${size ? ` The first time, this loads a ${size} MB machine.` : ""}</span></div>`
          : `<pre tabindex="0" role="region" aria-label="${name}"><code>${html()}</code></pre>
            <details class="offline"><summary>Edit and compile this</summary>
              ${!Compilers.served
                ? `<p>The page can compile code by itself, but browsers don't allow that for a page opened straight from a file. Serve it from the project folder:</p>
                  <pre><code>nix run</code></pre>
                  <p>Then <a href="http://localhost:8080/v5/#${id}">open this example there</a>. <a href="#machine">How it works</a></p>`
                : `<p>${Compilers.blocked(s.tool) ? `${s.label} needs a 64-bit machine, and this web server or browser doesn't let the page start one.` : Compilers.where(s.tool) ? "This example needs a library that the machine in the page doesn't have." : `The machines in this page don't have ${s.label}.`} <a href="#machine">Which compilers can?</a></p>
                  ${others.length ? `<p>For this type you can edit ${others.map((x) => `<button type="button" data-lang="${tabOf(x)}">${tabOf(x)}</button>`).join(", ")}.</p>` : ""}`}</details>`}
        <div class="verdict-box"></div><p class="vh" role="status"></p>
      </div>`;
    if (compiler) $("textarea", el).value = text();
    drawSwitch();
    drawVerdict();
    const mark = $("mark, .line.new", el);
    if (mark) (mark.closest(".editor") ?? mark.closest("pre")).scrollTop = mark.offsetTop - 120;
    if (focus) $(focus, el)?.focus({ preventScroll: true });
  }
  async function compile() {
    const s = state.sample, code = text(), { tool, label, prepare } = compilerFor(s);
    if (results.get(s)?.busy) return;
    state.all = false;
    const note = (text) => {
      results.set(s, { code, busy: true, note: text });
      if (state.sample === s) drawVerdict();
    };
    note("Compiling…");
    const result = await Compilers.run(tool, s.id, s.file, prepare(code), note);
    results.set(s, { code, label, ...result });
    if (state.sample !== s) return;
    drawVerdict();
    $("[role=status]", el).textContent = result.error ?? `${label} ${result.ok ? "accepts" : "rejects"} this.`;
  }
  el.addEventListener("input", (e) => {
    if (!e.target.matches("textarea")) return;
    drafts.set(state.sample, e.target.value);
    if (state.view !== "yours") { state.view = "yours"; state.all = false; drawSwitch(); }
    $(".editor code", el).innerHTML = html();
    drawVerdict();
  });
  el.addEventListener("keydown", (e) => {
    if (e.target.matches("textarea") && e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); compile(); }
  });
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.run !== undefined) return compile();
    if (b.dataset.all !== undefined) { state.all = true; drawVerdict(); return $(".says pre", el).focus({ preventScroll: true }); }
    state.all = false;
    if (b.dataset.lang) { state.sample = list.find((x) => tabOf(x) === b.dataset.lang); if (state.view === "yours" && !drafts.has(state.sample)) state.view = "broken"; }
    if (b.dataset.view) state.view = b.dataset.view;
    draw(b.dataset.lang ? `[data-lang="${CSS.escape(b.dataset.lang)}"]` : `[data-view="${b.dataset.view}"]`);
  });
  const pick = (lang) => {
    const found = list.find((x) => x.lang === lang);
    if (found && found !== state.sample) { Object.assign(state, { sample: found, view: "broken", all: false }); draw(); }
    return !!found;
  };
  if (id !== "night") benches.set(id, { pick, langs: list.map((x) => x.lang) });
  draw();
  Compilers.ready.then(() => { if (Compilers.count()) draw(); });
  return draw;
}

/* The page about the compilers, and the light in the bar. */
Compilers.ready.then(() => {
  const tools = new Map();
  for (const s of SAMPLES) tools.set(s.tool, { ...s, uses: [...(tools.get(s.tool)?.uses ?? []), s] });
  const on = Compilers.count() > 0;
  const all = [...tools.values()].sort((a, b) => !!Compilers.where(b.tool) - !!Compilers.where(a.tool) || a.lang.localeCompare(b.lang));
  $("#tools").innerHTML = all.map((t) =>
    `<li><b>${t.lang}</b><span>${t.label} ${t.version}</span><span>${t.uses.map((s) => { const id = s.id.split(".")[0]; return `<a href="#${id}" data-show="${id}" data-lang="${s.lang}">${id === "gadt" ? "GADT" : id}</a>${Compilers.where(s.tool) && !Compilers.where(s.tool, s.id) ? " (read only)" : ""}`; }).join(", ")}</span>
    <span class="${Compilers.where(t.tool) ? "can" : ""}">${Compilers.where(t.tool) ? "Editable" : on ? "Read only" : ""}</span></li>`).join("");
  $("#light").classList.toggle("on", on);
  $("#light").textContent = on ? "Compilers on" : "Compilers off";
  $("#machine-off").hidden = on;
  $("#machine-on").hidden = !on;
  const count = all.filter((t) => Compilers.where(t.tool)).length, page = all.some((t) => Compilers.where(t.tool) === "page");
  $("#machine-count").textContent = count === all.length ? "All" : `${count} of the`;
  if (!page) $("#machine-place").textContent = "on the virtual machine that serves this page";
  $("#machine-how").hidden = !page;
  $("#machine-blocked").hidden = !all.some((t) => !Compilers.where(t.tool) && Compilers.blocked(t.tool));
});

// The language each type is easiest to understand in comes first.
const FIRST = {
  refinement: ["Rust", "Haskell", "Scala"], pattern: ["Rust"], literal: ["TypeScript"], never: ["Rust", "TypeScript"],
  quotient: ["Lean"], linear: ["Haskell"], affine: ["Rust"], uniqueness: ["Futhark"], dependent: ["Lean", "Idris 2"],
  gadt: ["Haskell", "OCaml"], phantom: ["Rust", "TypeScript"], existential: ["Haskell", "Rust"], effect: ["Koka"], session: ["Rust"],
};
for (const order of Object.values(FIRST)) order.push(...new Set(SAMPLES.map((s) => s.lang).filter((l) => !order.includes(l)).sort()));
for (const el of $$("[data-bench]")) {
  const id = el.dataset.bench;
  if (id === "night") continue; // see night.js
  makeBench(el, SAMPLES.filter((s) => s.id.startsWith(id + ".")).sort((a, b) => FIRST[id].indexOf(a.lang) - FIRST[id].indexOf(b.lang)));
}

/* "Where to find them": link each row to its sample, or say there is none. */
const entries = $$(".entry").map((el) => ({
  id: el.id, name: el.dataset.name,
  places: $$(".habitat li", el).map((li) => {
    const names = (li.dataset.n ?? li.dataset.l).split(", ");
    const tested = names.filter((n) => benches.get(el.id).langs.includes(n));
    li.insertAdjacentHTML("beforeend", ` <span class="status">(${li.dataset.s.toLowerCase()})</span>`);
    li.insertAdjacentHTML("beforeend", tested.length
      ? tested.map((n) => ` <button type="button" class="show" data-show="${el.id}" data-lang="${n}">${names.length > 1 ? n + " example" : "Example"}</button>`).join("")
      : ` <span class="untested">Not tested here.</span>`);
    return { lang: li.dataset.l, names, tested, status: li.dataset.s };
  }),
}));

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-show]");
  if (!b) return;
  benches.get(b.dataset.show).pick(b.dataset.lang);
  if (b.tagName === "A") return; // the link itself opens the type
  const bench = $(`[data-bench="${b.dataset.show}"]`);
  bench.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  $('[data-lang][aria-pressed="true"]', bench).focus({ preventScroll: true });
});

/* ------------------------------------------------------------------
   Range map, built from the "Where to find them" lists above it.
   ------------------------------------------------------------------ */
const LANGS = ["Rust", "Haskell", "OCaml", "Scala", "TypeScript", "Swift", "Lean", "Idris 2", "F*"];
const cell = (e, l) => {
  const p = e.places.find((p) => p.lang === l);
  if (!p) return "";
  const dot = `<i data-s="${p.status}" title="${p.status}"></i>`;
  return p.tested.length
    ? `<a href="#${e.id}" data-show="${e.id}" data-lang="${l}" aria-label="${p.status}: ${e.name} example in ${l}">${dot}</a>`
    : `<span class="faint">${dot}</span><span class="vh">${p.status}, not tested</span>`;
};
$("#map-table").innerHTML =
  `<thead><tr><th scope="col">Type</th>${LANGS.map((l) => `<th scope="col" data-col="${l}">${l}</th>`).join("")}<th scope="col">Elsewhere</th></tr></thead><tbody>` +
  entries.map((e) => `<tr data-row="${e.id}"><th scope="row"><a href="#${e.id}" data-type="${e.id}"><svg viewBox="0 0 16 16" aria-hidden="true">${HIDES[e.id]()}</svg>${e.name}</a></th>` +
    LANGS.map((l) => `<td data-col="${l}">${cell(e, l)}</td>`).join("") +
    `<td class="else">${e.places.filter((p) => p.lang === "*").flatMap((p) => p.names.map((n) => p.tested.includes(n) ? `<a href="#${e.id}" data-show="${e.id}" data-lang="${n}">${n}</a>` : n)).join(", ")}</td></tr>`).join("") + "</tbody>";

/* One language choice for the whole page. */
const picker = $("#lang"), everywhere = $("#everywhere");
for (const l of LANGS) picker.add(new Option(l, l));
for (const l of [...new Set(SAMPLES.map((s) => s.lang))].sort()) everywhere.add(new Option(l, l));
everywhere.addEventListener("change", () => {
  for (const [id, bench] of benches) bench.pick(everywhere.value) || bench.pick(FIRST[id].find((l) => bench.langs.includes(l)));
  picker.value = LANGS.includes(everywhere.value) ? everywhere.value : "";
  filterMap();
});
picker.addEventListener("change", () => {
  filterMap();
  $(`th[data-col="${CSS.escape(picker.value)}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: calm ? "auto" : "smooth" });
});
function filterMap() {
  const l = picker.value;
  for (const c of $$("[data-col]", $("#map-table"))) c.classList.toggle("dim", !!l && c.dataset.col !== l);
  for (const row of $$("tr[data-row]")) {
    row.firstElementChild.firstElementChild.classList.toggle("dim", !!l && !$(`td[data-col="${CSS.escape(l)}"] i`, row));
  }
  const found = (s) => entries.filter((e) => e.places.some((p) => p.lang === l && p.status === s))
    .map((e) => `<a href="#${e.id}">${e.name.replace(/^(?!GADT)./, (c) => c.toLowerCase())}</a>`).join(", ");
  $("#lang-out").innerHTML = l && ["Built in", "Opt-in", "Add-on"]
    .map((s) => [s, found(s)]).filter(([, list]) => list).map(([s, list]) => `<strong>${s}:</strong> ${list}.`).join(" ");
}

/* ------------------------------------------------------------------
   Relatives, on each type's page and on the family tree.
   ------------------------------------------------------------------ */
const nameOf = (id) => entries.find((e) => e.id === id).name;
const hide = (id) => `<svg viewBox="0 0 16 16" aria-hidden="true">${HIDES[id]()}</svg>`;
const relatives = (id) => `<ul>${kinOf(id).map(([other, how]) => `<li><a href="#${other}" data-type="${other}">${hide(other)}<b>${nameOf(other)}</b></a><p>${how}</p></li>`).join("")}</ul>`;
for (const box of $$("[data-kin]")) box.insertAdjacentHTML("beforeend", relatives(box.dataset.kin));

const tree = $(".tree"), folk = $(".kinfolk");
$("svg", tree).innerHTML = `<g>${KIN.map(([a, b]) => `<path data-a="${a}" data-b="${b}" d="M${SPOTS[a]}L${SPOTS[b]}"/>`).join("")}</g>`;
tree.insertAdjacentHTML("beforeend", Object.entries(SPOTS).map(([id, [x, y]]) =>
  `<button type="button" data-pick="${id}" data-type="${id}" style="--x:${x}%;--y:${y}%" aria-pressed="false">${hide(id)}<b>${nameOf(id)}</b></button>`).join(""));
function choose(id) {
  const near = new Set([id, ...kinOf(id).map(([o]) => o)]);
  for (const b of $$("button", tree)) { b.setAttribute("aria-pressed", String(b.dataset.pick === id)); b.classList.toggle("far", !near.has(b.dataset.pick)); }
  for (const p of $$("path", tree)) p.classList.toggle("on", p.dataset.a === id || p.dataset.b === id);
  folk.innerHTML = `<h3>${nameOf(id)} <a href="#${id}">Open its page</a></h3>${relatives(id)}`;
}
tree.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) choose(b.dataset.pick); });
choose("linear");

/* Previous and next, in the order of the index. */
const order = entries.map((e) => e.id);
const step = (id, by) => order[(order.indexOf(id) + by + order.length) % order.length];
for (const el of $$(".entry")) {
  $(".pager", el).innerHTML = [["Previous", -1], ["Next", 1]].map(([word, by]) => {
    const id = step(el.id, by);
    return `<a href="#${id}" data-type="${id}">${hide(id)}<span>${word}<b>${nameOf(id)}</b></span></a>`;
  }).join("");
}

/* ------------------------------------------------------------------
   Search. Every word has to match the start of a word in the type's
   name, its bug, its languages or its list of related words.
   ------------------------------------------------------------------ */
const find = $("#find"), found = $("#found");
const cards = $$(".index [data-find]").map((li) => {
  const id = $("a", li).dataset.type, e = entries.find((x) => x.id === id);
  return { li, text: " " + [e.name, li.textContent, li.dataset.find, ...e.places.flatMap((p) => p.names)].join(" ").toLowerCase().replace(/[^\p{L}\p{N}*#+]+/gu, " ") };
});
const SMALL = new Set("a an the of in on it was is i to my and or not with that got".split(" "));
find.addEventListener("input", () => {
  const words = find.value.toLowerCase().split(/[^\p{L}\p{N}*#+]+/u).filter((w) => w && !SMALL.has(w));
  let n = 0;
  for (const { li, text } of cards) { const hit = words.every((w) => text.includes(" " + w)); li.hidden = !hit; n += hit; }
  for (const t of $$(".index .tray")) t.hidden = !$("li:not([hidden])", t);
  found.innerHTML = !words.length ? "" : n ? `${n} ${n === 1 ? "type fits" : "types fit"}.` : `Nothing fits. Try fewer words, or browse the <a href="#family">family tree</a>.`;
});
find.addEventListener("keydown", (e) => {
  const hits = cards.filter((c) => !c.li.hidden);
  if (e.key === "Enter" && find.value && hits.length) location.hash = $("a", hits[0].li).hash;
});

/* ------------------------------------------------------------------
   Views. The address after # names either a view or a place inside one.
   ------------------------------------------------------------------ */
const views = $$(".view"), title = document.title;
let current = null;
function go(first) {
  const target = document.getElementById(decodeURIComponent(location.hash.slice(1))) ?? $("#top");
  const view = target.closest(".view") ?? $("#home");
  const swap = () => {
    for (const v of views) v.classList.toggle("on", v === view);
    current = view;
    const heading = $("h2", view);
    document.title = view.id === "home" ? title : `${heading.textContent} | Exotic types`;
    const section = view.id === "home" ? (target.id === "index" ? "index" : "top") : view.id;
    for (const a of $$(".bar a")) a.hash === "#" + section ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
    if (target === view || target.id === "top") scrollTo({ top: 0, behavior: "instant" });
    else target.scrollIntoView({ behavior: "instant" });
    // Move the reader's place to the new page, but not on the first load.
    if (!first && target.id !== "top") (target === view ? heading : $("h2", target) ?? heading).focus({ preventScroll: true });
  };
  if (first || calm || view === current || !document.startViewTransition) return swap();
  const from = current?.id, to = view.id;
  // The hide the reader pressed grows into the page they opened.
  const small = $(`#${from} a[data-type="${CSS.escape(to)}"] svg`);
  if (small && view.matches(".entry")) small.style.viewTransitionName = "hide";
  const t = document.startViewTransition(() => {
    if (small) small.style.viewTransitionName = "";
    swap();
    if (view.matches(".entry")) $(".plate svg", view).style.viewTransitionName = "hide";
  });
  t.finished.finally(() => { if (view.matches(".entry")) $(".plate svg", view).style.viewTransitionName = ""; });
}
addEventListener("hashchange", () => go(false));
go(true);

addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input, textarea, select, pre")) return;
  if (e.key === "/") { e.preventDefault(); if (current.id !== "home") location.hash = "#index"; setTimeout(() => { find.scrollIntoView({ block: "center", behavior: "instant" }); find.focus(); }, 60); }
  const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (by && current.matches(".entry")) location.hash = "#" + step(current.id, by);
});
