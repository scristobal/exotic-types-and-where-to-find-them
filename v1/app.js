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
   Range map, built from the "Where to find them" lists above it.
   ------------------------------------------------------------------ */
const LANGS = ["Rust", "Haskell", "OCaml", "Scala", "TypeScript", "Swift", "Lean", "Idris 2", "F*"];
const entries = $$(".entry").map((el) => ({
  id: el.id, name: el.dataset.name,
  places: $$(".habitat li", el).map((li) => ({ lang: li.dataset.l, names: li.dataset.n, status: li.dataset.s })),
}));

$("#map-table").innerHTML =
  `<thead><tr><th scope="col">Type</th>${LANGS.map((l) => `<th scope="col" data-col="${l}">${l}</th>`).join("")}<th scope="col">Elsewhere</th></tr></thead><tbody>` +
  entries.map((e) => `<tr data-row="${e.id}"><th scope="row"><a href="#${e.id}" data-type="${e.id}"><svg viewBox="0 0 16 16" aria-hidden="true">${HIDES[e.id]()}</svg>${e.name}</a></th>` +
    LANGS.map((l) => {
      const p = e.places.find((p) => p.lang === l);
      return `<td data-col="${l}">${p ? `<i data-s="${p.status}" title="${p.status}"></i><span class="vh">${p.status}</span>` : ""}</td>`;
    }).join("") +
    `<td class="else">${e.places.filter((p) => p.lang === "*").map((p) => p.names).join(", ")}</td></tr>`).join("") + "</tbody>";

const picker = $("#lang");
for (const l of LANGS) picker.add(new Option(l, l));
picker.addEventListener("change", () => {
  const l = picker.value;
  for (const cell of $$("[data-col]", $("#map-table"))) cell.classList.toggle("dim", !!l && cell.dataset.col !== l);
  for (const row of $$("tr[data-row]")) {
    row.firstElementChild.firstElementChild.classList.toggle("dim", !!l && !$(`td[data-col="${CSS.escape(l)}"] i`, row));
  }
  const found = (s) => entries.filter((e) => e.places.some((p) => p.lang === l && p.status === s))
    .map((e) => `<a href="#${e.id}">${e.name.replace(/^(?!GADT)./, (c) => c.toLowerCase())}</a>`).join(", ");
  $("#lang-out").innerHTML = l && ["Built in", "Opt-in", "Add-on"]
    .map((s) => [s, found(s)]).filter(([, list]) => list).map(([s, list]) => `<strong>${s}:</strong> ${list}.`).join(" ");
  $(`th[data-col="${CSS.escape(l)}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: calm ? "auto" : "smooth" });
});

/* ------------------------------------------------------------------
   Syntax colouring. Works on text nodes, so <mark> survives.
   ------------------------------------------------------------------ */
const KEYWORDS = {
  rust: "as async await const else fn for if impl in is let match mod mut pub return self struct type use where",
  ts: "case const default function return switch type never number string",
  haskell: "case class data deriving do else forall if in instance let module of then type where",
  lean: "by def example fun inductive intro rfl where",
  futhark: "def in let with",
  koka: "fun match val",
};
for (const pre of $$("pre[data-lang]")) {
  const words = new Set(KEYWORDS[pre.dataset.lang].split(" "));
  const dashes = /haskell|lean|futhark/.test(pre.dataset.lang);
  const re = new RegExp(
    `(?<c>${dashes ? "--.*|\\{-#.*?#-\\}" : "\\/\\/.*|^#!?\\[.*\\]"})|(?<s>"[^"\\n]*"|\`[^\`\\n]*\`|'[^'\\n]')|(?<w>[A-Za-z_][\\w']*)`, "gm");
  const walker = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT), nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const out = document.createDocumentFragment();
    let last = 0;
    for (const m of node.data.matchAll(re)) {
      const { c, s, w } = m.groups;
      const cls = c ? "c" : s ? "s" : words.has(w) ? "k" : /^[A-Z]/.test(w) ? "y" : "";
      if (!cls) continue;
      out.append(node.data.slice(last, m.index));
      const span = document.createElement("span");
      span.className = cls;
      span.textContent = m[0];
      out.append(span);
      last = m.index + m[0].length;
    }
    out.append(node.data.slice(last));
    node.replaceWith(out);
  }
}

/* Highlight the current section in the bar, and keep it in view on small screens. */
const links = new Map($$(".bar a").map((a) => [a.hash.slice(1), a]));
const marks = [...links.keys()].map((id) => document.getElementById(id));
const bar = $(".bar");
let queued = false, current;
function locate() {
  queued = false;
  const here = marks.filter((el) => el.getBoundingClientRect().top < 140).at(-1);
  if (here?.id === current) return;
  current = here?.id;
  const link = links.get(current);
  if (link) bar.scrollTo({ left: link.offsetLeft - 24, behavior: calm ? "auto" : "smooth" });
  for (const [id, a] of links) {
    if (id === here?.id) a.setAttribute("aria-current", "true");
    else a.removeAttribute("aria-current");
  }
}
addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(locate); } }, { passive: true });
locate();

/* Code blocks that scroll sideways need to be reachable by keyboard. */
const watch = new ResizeObserver((list) => {
  for (const { target: pre } of list) {
    if (pre.scrollWidth > pre.clientWidth) pre.tabIndex = 0;
    else pre.removeAttribute("tabindex");
  }
});
for (const pre of $$("pre")) watch.observe(pre);
