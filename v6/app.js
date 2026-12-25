"use strict";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* The samples: every program on the page, with what its compiler says about it. */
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

function makeBench(el) {
  const id = el.dataset.bench;
  const list = SAMPLES.filter((s) => s.id.startsWith(id + ".")).sort((a, b) => FIRST[id].indexOf(a.lang) - FIRST[id].indexOf(b.lang));
  const state = { sample: list[0], fixed: false, all: false };
  const button = (attrs, on, text) => `<button type="button" ${attrs} aria-pressed="${on}">${text}</button>`;
  function draw() {
    const { sample: s, fixed, all } = state;
    const says = s.says.trimEnd().split("\n"), clipped = !all && says.length > CLIP + 2;
    el.innerHTML =
      `<div class="tabs" role="group" aria-label="Language">${list.map((x) => button(`data-lang="${x.lang}"`, x === s, x.lang)).join("")}</div>
      <div class="sheet">
        <div class="switch" role="group" aria-label="Version of the program">${button("data-fixed=''", !fixed, "Broken")}${button("data-fixed='1'", fixed, "Fixed")}<span class="file">${s.file}</span></div>
        <pre tabindex="0" role="region" aria-label="${s.lang} code"><code>${fixed ? fixedHTML(s) : brokenHTML(s)}</code></pre>
        ${fixed
          ? `<p class="accepts"><b>${s.label}</b> accepts this. Changed lines are tinted.</p>`
          : `<div class="says"><p><b>${s.label} says</b></p><pre tabindex="0" role="region" aria-label="Compiler message"><samp></samp></pre>${clipped ? `<button type="button" data-all>Show all ${says.length} lines</button>` : ""}</div>`}
      </div>`;
    if (!fixed) $("samp", el).textContent = (clipped ? says.slice(0, CLIP) : says).join("\n");
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.lang) { state.sample = list.find((x) => x.lang === b.dataset.lang); state.all = false; }
    else if (b.dataset.fixed !== undefined) state.fixed = !!b.dataset.fixed;
    else state.all = true;
    const key = b.dataset.lang ? `[data-lang="${CSS.escape(b.dataset.lang)}"]` : b.dataset.fixed !== undefined ? `[data-fixed="${b.dataset.fixed}"]` : ".says pre";
    draw();
    $(key, el)?.focus({ preventScroll: true });
  });
  const pick = (lang) => {
    const found = list.find((x) => x.lang === lang);
    if (found) { state.sample = found; state.all = false; draw(); }
    return !!found;
  };
  benches.set(id, { pick, langs: list.map((x) => x.lang) });
  draw();
}

// The language each type is easiest to understand in comes first.
const FIRST = {
  refinement: ["Rust", "Haskell", "Scala"], pattern: ["Rust"], literal: ["TypeScript"], never: ["Rust", "TypeScript"],
  quotient: ["Lean"], linear: ["Haskell"], affine: ["Rust"], uniqueness: ["Futhark"], dependent: ["Lean", "Idris 2"],
  gadt: ["Haskell", "OCaml"], phantom: ["Rust", "TypeScript"], existential: ["Haskell", "Rust"], effect: ["Koka"], session: ["Rust"],
};
for (const order of Object.values(FIRST)) order.push(...new Set(SAMPLES.map((s) => s.lang).filter((l) => !order.includes(l)).sort()));
for (const el of $$("[data-bench]")) makeBench(el);

/* "Example" in a list and the marks in the map open that sample. */
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-show]");
  if (!b) return;
  e.preventDefault();
  benches.get(b.dataset.show).pick(b.dataset.lang);
  const bench = $(`[data-bench="${b.dataset.show}"]`);
  bench.scrollIntoView({ block: b.closest("table") ? "start" : "nearest", behavior: calm ? "auto" : "smooth" });
  $('[data-lang][aria-pressed="true"]', bench).focus({ preventScroll: true });
});

/* One language choice for the whole page. */
const everywhere = $("#everywhere");
for (const l of [...new Set(SAMPLES.map((s) => s.lang))].sort()) everywhere.add(new Option(l, l));
everywhere.addEventListener("change", () => {
  for (const [id, bench] of benches) bench.pick(everywhere.value) || bench.pick(FIRST[id].find((l) => bench.langs.includes(l)));
});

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
