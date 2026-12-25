"use strict";
/* Small working models, one per type. Each gets the hide's <svg>, a box for its
   controls and a line of text that explains the current state. */

const c = (s) => `<code>${s.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</code>`;
const CLICK = Symbol();

// Draws buttons from [label, key, options] and calls act(key) when one is used.
function buttons(box, list, act) {
  const had = box.contains(document.activeElement) && document.activeElement.dataset.key;
  box.innerHTML = list.map(([label, key, { on, off } = {}]) =>
    `<button type="button" data-key="${key}" ${on === undefined ? "" : `aria-pressed="${on}"`} ${off ? "disabled" : ""}>${label}</button>`).join("");
  box[CLICK] ??= box.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) box.act(b.dataset.key); }) ?? true;
  box.act = act;
  if (had) (box.querySelector(`[data-key="${CSS.escape(had)}"]:not(:disabled)`) ?? box.querySelector("button:not(:disabled)"))?.focus();
}
const cellAt = (svg, e) => {
  const b = svg.getBoundingClientRect(), at = (p, a, s) => Math.min(15, Math.max(0, Math.floor(((p - a) / s) * 16)));
  return [at(e.clientX, b.left, b.width), at(e.clientY, b.top, b.height)];
};
const list = (xs, word = "and") => xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + ` ${word} ` + xs.at(-1);
const BAD = "#fff";

const TOYS = {
  refinement(svg, box, out) {
    box.innerHTML = `<p>What do we know about ${c("typed")}?</p>
      <label>At least <output></output><input type="range" min="0" max="255" value="0"></label>
      <label>At most <output></output><input type="range" min="0" max="255" value="142"></label>`;
    const [lo, hi] = box.querySelectorAll("input"), [lo2, hi2] = box.querySelectorAll("output");
    const draw = (moved) => {
      let a = +lo.value, b = +hi.value;
      if (a > b) { if (moved === lo) hi.value = b = a; else lo.value = a = b; }
      lo2.textContent = a; hi2.textContent = b;
      const v = (x, y) => y * 16 + x;
      svg.innerHTML = layer((x, y) => v(x, y) >= a && v(x, y) <= Math.min(b, 100), "var(--k)", true) +
        Array.from({ length: 256 }, (_, n) => n > 100 && n >= a && n <= b ? `<circle cx="${n % 16 + .5}" cy="${(n >> 4) + .5}" r=".36" fill="${BAD}" stroke="var(--k)" stroke-width=".14"/>` : "").join("");
      out.innerHTML = b <= 100
        ? `${c("discount(price, typed)")} is accepted. All ${b - a + 1} possible values are 100 or less, and that's the whole proof.`
        : `${c("discount(price, typed)")} is rejected. ${c("typed")} could be ${b}. The white values are the ones that break the promise.`;
    };
    for (const s of [lo, hi]) s.addEventListener("input", () => draw(s));
    draw();
  },

  literal(svg, box, out) {
    const props = { margin: true, padding: true, border: false }, sides = { top: true, right: true, bottom: true, left: true };
    const draw = () => {
      const P = Object.keys(props).filter((k) => props[k]), S = Object.keys(sides).filter((k) => sides[k]);
      buttons(box, [...Object.entries(props), ...Object.entries(sides)].map(([k, on]) => [k, k, { on }]), (k) => { const o = k in props ? props : sides; o[k] = !o[k]; draw(); });
      const names = Object.keys(props), cols = Object.keys(sides);
      svg.innerHTML = names.flatMap((p, y) => cols.map((s, x) => `<circle cx="${x * 4 + 2}" cy="${y * 5 + 3}" r="${props[p] && sides[s] ? 1.25 : .22}" fill="var(--k)"/>`)).join("");
      const n = P.length * S.length;
      out.innerHTML = n ? `${P.length} × ${S.length} makes ${n} ${n === 1 ? "string" : "strings"}, such as ${c(`"${P[0]}-${S.at(-1)}"`)}. No other string is allowed.` : `With nothing to multiply, no string is left. That's <a href="#never">never</a>.`;
    };
    draw();
  },

  never(svg, box, out) {
    const coats = [["okapi", (x, y) => y % 2 === 0 && x > 0 && x < 15], ["axolotl", (x, y) => (x * 3 + y * 5) % 7 === 0], ["penguin", (x, y) => x < 4 || x > 11]];
    const done = new Set();
    const draw = () => {
      const left = coats.filter(([n]) => !done.has(n));
      buttons(box, coats.map(([n]) => [`case "${n}"`, n, { on: done.has(n) }]), (n) => { done.has(n) ? done.delete(n) : done.add(n); draw(); });
      svg.innerHTML = layer((x, y) => { const i = Math.min(2, y / 5.34 | 0); return y % 5.34 >= 1 && !done.has(coats[i][0]) && coats[i][1](x, y); });
      out.innerHTML = left.length ? `Below your cases, ${c("a")} has the type ${c(left.map(([n]) => `"${n}"`).join(" | "))}, so assigning it to ${c("never")} is an error.`
        : `Every case is handled. ${c("a")} is ${c("never")}, the picture is empty, and the program compiles.`;
    };
    draw();
  },

  quotient(svg, box, out) {
    let mod = 5, chosen = 17;
    const inks = ["#1f5c3a", "#78b356", "#0f3440", "#f4f1c0", "#3f8f4f", "#a9582a", "#ffffff", "#5b7d8c"];
    box.innerHTML = `<label>Equal if the remainder is the same after dividing by <output></output><input type="range" min="1" max="8" value="5"></label>`;
    const input = box.querySelector("input"), o = box.querySelector("output");
    const draw = () => {
      o.textContent = mod;
      svg.innerHTML = inks.slice(0, mod).map((ink, i) => layer((x, y) => (y * 16 + x) % mod === i, ink)).join("") +
        Array.from({ length: 256 }, (_, n) => n % mod === chosen % mod ? `<circle cx="${n % 16 + .5}" cy="${(n >> 4) + .5}" r=".17" fill="#d7e36a" stroke="#14110c" stroke-width=".1"/>` : "").join("");
      const same = [0, 1, 2, 3].map((k) => chosen % mod + k * mod).filter((n) => n !== chosen).slice(0, 3);
      out.innerHTML = mod === 1 ? "Everything is equal to everything. The type has one value left." : `All 256 numbers are still there, but the type has ${mod} values. ${chosen} counts as equal to ${list(same)} and every other dotted cell. Select a cell to try another.`;
    };
    input.addEventListener("input", () => { mod = +input.value; draw(); });
    svg.addEventListener("click", (e) => { const [x, y] = cellAt(svg, e); chosen = y * 16 + x; draw(); });
    svg.style.cursor = "pointer";
    draw();
  },

  linear: (svg, box, out) => uses(svg, box, out, { start: () => ONCE.map((x) => [x]), min: 1, max: 1, name: "variable" }),
  affine: (svg, box, out) => uses(svg, box, out, { start: () => ONCE.map((x, y) => DROPPED.has(y) ? [] : [x]), min: 0, max: 1, name: "variable" }),

  uniqueness(svg, box, out) {
    const start = () => ONCE.map((x) => [x]);
    let refs = start(), last = null;
    const draw = () => {
      buttons(box, [["Share one", "share"], ["Drop a copy", "drop", { off: refs.every((r) => r.length === 1) }], ["Start over", "reset"]], (k) => {
        if (k === "reset") { refs = start(); last = null; }
        else if (k === "share") { last = refs.findIndex((r) => r.length === 1); if (last < 0) last = 0; add(last); }
        else { last = refs.findLastIndex((r) => r.length > 1); refs[last].pop(); }
        draw();
      });
      svg.innerHTML = layer((x, y) => refs[y].includes(x));
      const shared = refs.filter((r) => r.length > 1).length;
      out.innerHTML = last === null ? "Rows are objects and marks are references to them. Each has one reference, so all sixteen can be overwritten in place."
        : refs[last].length > 1 ? `Row ${last + 1} now has ${refs[last].length} references. Changing it in place would surprise the others, so it has to be copied first. ${16 - shared} rows are still unique.`
        : `Row ${last + 1} is down to one reference, but a type checker won't notice. Once a value is shared, its type stays shared.`;
    };
    const add = (y) => { const x = (refs[y].at(-1) + 5) % 16; if (!refs[y].includes(x)) refs[y].push(x); };
    svg.addEventListener("click", (e) => { last = cellAt(svg, e)[1]; add(last); draw(); });
    svg.style.cursor = "pointer";
    draw();
  },

  dependent(svg, box, out) {
    const names = ["okapi", "axolotl", "penguin", "pangolin", "tapir", "quokka"];
    let n = 0, taken = "";
    const draw = () => {
      buttons(box, [["Push", "push", { off: n === 15 }], ["Pop", "pop", { off: n === 0 }], ["Take the head", "head"]], (k) => {
        if (k === "head") taken = n ? `It's ${c(`"${names[(n - 1) % 6]}"`)}, and there was no empty case to check. ` : `Rejected. ${c("head")} wants a ${c("Vec String (k + 1)")}, and 0 is never ${c("k + 1")}. `;
        else { n += k === "push" ? 1 : -1; taken = ""; }
        draw();
      });
      svg.innerHTML = layer((x, y) => x < y && y !== n) + layer((x, y) => y === n && x < n, BAD) +
        `<path d="M0 ${n + .5}H16" stroke="${BAD}" stroke-width=".12" stroke-dasharray=".3 .4"/>`;
      out.innerHTML = `${taken}The stack has the type ${c(`Vec String ${n}`)}. Every push and pop changes its type. Each row of the picture is one of those types.`;
    };
    draw();
  },

  gadt(svg, box, out) {
    const rows = [["Num", 0, 1], ["Add", 0, 1], ["Bool", 1, 0], ["If", 1, 1]].map(([n, b, i]) => ({ n, Bool: !!b, Int: !!i, a: true }));
    let at = "a";
    const draw = () => {
      buttons(box, ["a", "Int", "Bool"].map((t) => [`Expr ${t}`, t, { on: t === at }]), (t) => { at = t; draw(); });
      const shape = (r, y, on) => r.n === "If" && on && at !== "a" ? [at === "Int" ? [1, 6] : [9, 6]] : r.n === "If" ? [[1, 14]] : r.Int ? [[1, 6]] : [[9, 6]];
      svg.innerHTML = rows.map((r, y) => shape(r, y, r[at]).map(([x, w]) => `<rect x="${x}" y="${y * 4 + .75}" width="${w}" height="2.5" rx=".6" fill="var(--k)" opacity="${r[at] ? 1 : .16}"/>`).join("")).join("");
      const can = rows.filter((r) => r[at]).map((r) => c(r.n)), not = rows.filter((r) => !r[at]).map((r) => c(r.n));
      out.innerHTML = at === "a" ? `Rows are ${list(rows.map((r) => c(r.n)))}. The left half is ${c("Int")}, the right half ${c("Bool")}. For an unknown ${c("a")} you handle all four, and each one tells you what ${c("a")} is.`
        : `If you match on an ${c("Expr " + at)}, only ${list(can)} can turn up. The compiler won't ask you to handle ${list(not, "or")}.`;
    };
    draw();
  },

  phantom(svg, box, out) {
    let open = false, note = "";
    const face = (x, y) => { const u = x % 8; return u > 0 && u < 7 && (u * u + y * 3) % 7 < 3; };
    const draw = () => {
      buttons(box, [["door.open()", "open"], ["door.close()", "close"]], (k) => {
        const ok = (k === "open") !== open;
        note = ok ? "" : `Rejected: there's no method ${c(k)} on ${c(open ? "Door<Open>" : "Door<Closed>")}. `;
        if (ok) open = !open;
        draw();
      });
      svg.innerHTML = `<path d="M8 0h8v16H8z" fill="#ffd2a8"/>` + layer(face) + `<path d="M${open ? 0 : 8} 0h8v16h-8z" fill="var(--g)" opacity=".82"/>`;
      out.innerHTML = `${note}The door is a ${c(open ? "Door<Open>" : "Door<Closed>")}. The markings on both sides are the same, because the label isn't stored anywhere at run time.`;
    };
    draw();
  },

  existential(svg, box, out) {
    const things = [["7", 5], ["seven", 3], ["Just 'v'", 9]];
    let i = 0, note = "";
    const draw = () => {
      buttons(box, [["show x", "show"], ["x + 1", "plus"], ["Next one", "next"]], (k) => {
        if (k === "next") { i = (i + 1) % 3; note = "A different type is under there now, and from the outside you can't tell. "; }
        else note = k === "show" ? `You get the text ${c(things[i][0])}. ` : `Rejected. ${c("x")} might be a number, but all you were promised is ${c("Show")}. `;
        draw();
      });
      const m = things[i][1];
      svg.innerHTML = layer((x, y) => y < 12 && ((x ^ (y * m)) + y) % 11 < 5, "color-mix(in srgb, var(--k) 13%, var(--g))") + layer((x, y) => y > 12 && y < 15 && x > 0 && x < 15 && x % 5 !== 0);
      out.innerHTML = note || "Some type is hidden here, faintly. All you can use is the strip at the bottom: the operations it promised.";
    };
    draw();
  },

  effect(svg, box, out) {
    const names = ["exn", "div", "console", "ndet"], words = ["throw", "loop", "print", "random"];
    let row = 0;
    const draw = () => {
      buttons(box, words.map((w, i) => [w, i, { on: !!(row >> (3 - i) & 1) }]), (i) => { row ^= 8 >> i; draw(); });
      svg.innerHTML = layer((x, y) => x % 4 !== 3 && y !== row && (y >> (3 - (x >> 2))) & 1) + layer((x, y) => x % 4 !== 3 && y === row && (y >> (3 - (x >> 2))) & 1, BAD) +
        `<path d="M0 ${row + .5}H16" stroke="${BAD}" stroke-width=".12" stroke-dasharray=".3 .4"/>`;
      const e = names.filter((_, i) => row >> (3 - i) & 1), type = e.length === 0 ? "total" : e.length === 1 ? e[0] : `<${e.join(",")}>`;
      out.innerHTML = `If ${c("f")} may do that, then ${c("xs.map(f)")} has the effect ${c(type)}. ${e.length ? "You didn't have to write it down." : "Nothing can happen except returning a result."} The sixteen rows are the sixteen combinations.`;
    };
    svg.addEventListener("click", (e) => { row = cellAt(svg, e)[1]; draw(); });
    svg.style.cursor = "pointer";
    draw();
  },

  session(svg, box, out) {
    const steps = [["C", "order", "String"], ["K", "price", "u32"], ["C", "payment", "Coins"], ["K", "pancakes", "Food"]];
    let at = 0, note = "";
    const type = (side) => [...steps.slice(at).map(([who, , t]) => (who === side ? "!" : "?") + t), "end"].join(". ");
    const draw = () => {
      buttons(box, [["Customer sends", "C"], ["Kitchen sends", "K"], ["New order", "reset"]], (k) => {
        const who = k === "C" ? "customer" : "kitchen";
        if (k === "reset") { at = 0; note = ""; }
        else if (at === 4) note = "Rejected: the conversation is over. ";
        else if (steps[at][0] === k) { note = `The ${who} sends the ${steps[at][1]}. `; at++; }
        else note = `Rejected: it's the ${who}'s turn to listen. `;
        draw();
      });
      svg.innerHTML = steps.map(([who], i) => `<rect x="${who === "C" ? 1 : 9}" y="${i * 4 + .75}" width="6" height="2.5" rx=".6" fill="var(--k)" opacity="${i < at ? 1 : .14}"/>`).join("");
      out.innerHTML = `${note}Customer: ${c(type("C"))}<br>Kitchen: ${c(type("K"))}<br>${c("!")} is send and ${c("?")} is receive. The two types are always mirror images.`;
    };
    draw();
  },
};

function uses(svg, box, out, { start, min, max, name }) {
  let rows = start(), last = null;
  const ok = (r) => r.length >= min && r.length <= max;
  const draw = () => {
    buttons(box, [["Use one again", "more"], ["Forget one", "less", { off: rows.every((r) => !r.length) }], ["Start over", "reset"]], (k) => {
      if (k === "reset") { rows = start(); last = null; }
      else if (k === "more") { last = rows.findIndex((r) => r.length === 1); if (last < 0) last = 0; toggle(last, (rows[last][0] + 6) % 16); }
      else { last = rows.findLastIndex((r) => r.length); rows[last].pop(); }
      draw();
    });
    svg.innerHTML = rows.map((r, y) => ok(r) ? "" : `<path d="M0 ${y}h16v1H0z" fill="#d5303c"/>`).join("") + layer((x, y) => rows[y].includes(x));
    const bad = rows.map((r, y) => [r.length, y]).filter(([, y]) => !ok(rows[y]));
    const say = ([n, y]) => `row ${y + 1} is ${n ? `used ${n === 2 ? "twice" : n + " times"}` : "never used"}`;
    const text = list(bad.slice(0, 3).map(say)) + (bad.length > 3 ? `, and ${bad.length - 3} more` : "");
    const free = rows.filter((r) => !r.length).length;
    out.innerHTML = bad.length ? `Rejected: ${text}.`
      : (min ? "Accepted: every variable is used exactly once." : `Accepted: nothing is used twice${free ? `, and the ${free} unused ${free === 1 ? "row is" : "rows are"} fine` : ""}.`) + ` Rows are ${name}s and columns are moments in the program. Select a cell to add or remove a use.`;
  };
  const toggle = (y, x) => { rows[y] = rows[y].includes(x) ? rows[y].filter((n) => n !== x) : [...rows[y], x]; };
  svg.addEventListener("click", (e) => { const [x, y] = cellAt(svg, e); toggle(y, x); draw(); });
  svg.style.cursor = "pointer";
  draw();
}
