"use strict";
/* The night shift. story.js holds the two programs, what they printed and what
   the compilers said, all produced by `nix build .#story`. */
const CASES = [
  {
    type: "existential", time: "22:00", title: "The diabetic tapir ate last",
    what: `The list arrives in medical order: the tapir first, because it's about to get its insulin. Someone wanted the list to look tidy and sorted it by name.`,
    options: {
      dependent: `A dependent type could keep track of how long the list is. The length was never wrong.`,
      quotient: `A quotient would declare that the order doesn't matter. Tonight it's the only thing that matters.`,
      existential: `The caller could sort the list because it knew it had a <code>Vec</code>. Now it only knows it has some iterator, which hands out one animal at a time. You can still collect it and sort it on purpose, but not in passing.`,
    },
    was: `fn feeding_order() -> Vec<Animal>`, now: `fn feeding_order() -> impl Iterator<Item = Animal>`,
  },
  {
    type: "affine", time: "22:05", title: "The tapir got two injections",
    what: `Somebody pasted a line twice. Both calls are valid, so nothing complained.`,
    options: {
      refinement: `Each dose was 4 units, and 4 is a perfectly good number. The trouble is how often it was used.`,
      affine: `The old <code>Insulin</code> was <code>Copy</code>, so using it left another one behind. Delete that line, and the first call takes the dose with it. There's nothing left to inject.`,
      linear: `That would catch it, but it asks for more than you need. A linear dose must also be used, so cancelling an injection would be an error too. There's a weaker rule that's enough.`,
    },
    was: `#[derive(Clone, Copy)]\nstruct Insulin { units: u32 }`, now: `struct Insulin { units: u32 }`,
  },
  {
    type: "phantom", time: "22:10", title: "The keeper walked into a closed gate",
    what: `The gate knows whether it's open, but only while the program runs, and <code>walk_in</code> forgot to look.`,
    options: {
      phantom: `Put the state in the type, and <code>walk_in</code> can insist on an open gate. A closed one is now a different type. The label takes up no memory, because it's gone before the program starts.`,
      never: `Never is for code that can't be reached. The keeper reached this line at full speed.`,
      uniqueness: `Nobody else was holding this gate. The keeper had the only reference and still walked into it.`,
    },
    was: `struct Gate { open: bool }\nfn walk_in(gate: &Gate)`, now: `struct Gate<State> { state: PhantomData<State> }\nfn walk_in(_: &Gate<Open>)`,
  },
  {
    type: "refinement", time: "23:00", title: "Four thousand tonnes of leftovers",
    what: `The two arguments were swapped. 200 minus 250 doesn't fit in a <code>u32</code>, so in a release build it wraps around to a very large number.`,
    options: {
      literal: `A literal type allows a few exact values. A bucket of food could weigh anything.`,
      pattern: `A pattern type could limit each number separately, but 200 and 250 are both fine alone. What's wrong is one compared with the other.`,
      refinement: `The condition <code>eaten &lt;= served</code> ties the two arguments together. At every call, a solver has to prove it, and nobody can prove that 250 is at most 200.`,
    },
    was: `fn leftovers(served: u32, eaten: u32) -> u32`, now: `#[flux::sig(fn(served: u32, eaten: u32{eaten <= served}) -> u32)]\nfn leftovers(served: u32, eaten: u32) -> u32`,
  },
  {
    type: "never", time: "23:30", title: "Everybody out, except the keeper",
    what: `The smoke alarm went off and <code>evacuate</code> printed a message. Then it returned, and the program carried on to the coffee break.`,
    options: {
      effect: `An effect type would say that this function prints. That's about what it may do on the way, not about whether it comes back.`,
      never: `<code>-> !</code> promises that the function never returns. The old body prints a message and returns, so it doesn't compile any more. The new one has to end the program.`,
      session: `A session describes a conversation between two sides. This is one function that came back when it shouldn't have.`,
    },
    was: `fn evacuate()`, now: `fn evacuate() -> !`,
  },
  {
    type: "linear", time: "06:00", title: "The gate was open all night",
    what: `The keeper opened the gate and went home. No line of the program is wrong. One is missing.`,
    options: {
      affine: `Affine types stop you using the gate twice, but you may always forget it. This bug gets past them: delete <code>close(gate)</code> from the typed Rust program and Flux still accepts it.`,
      phantom: `The label knows that the gate is open. It doesn't make anybody close it.`,
      linear: `This is the one that Rust can't catch. Its types are affine, and Flux accepts the program with <code>close(gate)</code> missing. So here is the same gate in Haskell, where <code>%1</code> means that it has to be used exactly once.`,
    },
    was: `fn close(_: Gate<Open>) -> Gate<Closed>`, now: `close :: Gate 'Open %1 -> Gate 'Closed`, nowLang: "Haskell",
  },
];

const bugOf = (type) => STORY.bugs.find((b) => b.type === type);
const saysOf = (type) => type === "linear" ? STORY.linear : { ...STORY, says: bugOf(type).says };
const logFor = (time) => STORY.beforeLog.trimEnd().split("\n").filter((l) => l.startsWith(time) || (time === "23:30" && l.startsWith("23:31"))).join("\n");
for (const el of $$("[data-log]")) el.textContent = STORY[el.dataset.log].trimEnd();

/* The program, with the lines behind each incident marked. */
const listing = $("#listing");
{
  let html = "", at = 0;
  const spots = CASES.map((c, i) => ({ i, from: STORY.before.indexOf(bugOf(c.type).spot), length: bugOf(c.type).spot.length })).sort((a, b) => a.from - b.from);
  for (const { i, from, length } of spots) {
    html += colour(STORY.before.slice(at, from), "Rust") + STORY.before.slice(from, from + length).split("\n").map((line) => {
      const pad = line.match(/^ */)[0];
      return pad + `<span class="spot" data-case="${i}">${colour(line.slice(pad.length), "Rust")}</span>`;
    }).join("\n");
    at = from + length;
  }
  $("code", listing).innerHTML = html + colour(STORY.before.slice(at).trimEnd(), "Rust");
}

const progress = CASES.map(() => ({ tried: [], solved: false }));
const hours = $("#hours"), file = $("#case"), finale = $("#finale");
let now = 0;

function drawHours() {
  hours.innerHTML = CASES.map((c, i) =>
    `<button type="button" data-case="${i}" aria-pressed="${i === now}" aria-label="${c.time}${progress[i].solved ? ", solved: " + nameOf(c.type) : ""}">${progress[i].solved ? `<span data-type="${c.type}">${hide(c.type)}</span>` : "<span></span>"}${c.time}</button>`).join("");
  for (const s of $$(".spot", listing)) {
    s.classList.toggle("now", +s.dataset.case === now);
    s.classList.toggle("done", progress[s.dataset.case].solved);
  }
  const pre = $("pre", listing), spot = $(".spot.now", listing);
  pre.scrollTo({ top: spot.offsetTop - pre.clientHeight / 2 + spot.offsetHeight / 2, behavior: calm ? "auto" : "smooth" });
}

function drawCase() {
  const c = CASES[now];
  file.innerHTML = `<h3 tabindex="-1">${c.title}</h3>
    <pre class="print" tabindex="0" role="region" aria-label="What the program printed"><samp>${escape(logFor(c.time))}</samp></pre>
    <p>${c.what}</p>
    <p class="ask" id="ask">Which type would have stopped it?</p>
    <div class="choices" role="group" aria-labelledby="ask"></div>
    <div class="feedback" aria-live="polite"></div>
    <div class="proof"></div>`;
  drawAnswer();
}

function drawAnswer() {
  const c = CASES[now], p = progress[now], last = p.tried.at(-1);
  const box = $(".choices", file), had = box.contains(document.activeElement) && document.activeElement.dataset.choice;
  box.innerHTML = Object.keys(c.options).map((id) => {
    const verdict = p.solved && id === c.type ? "right" : p.tried.includes(id) ? "wrong" : "";
    return `<button type="button" data-choice="${id}" data-type="${id}" class="${verdict}">${hide(id).replace("<svg", '<svg preserveAspectRatio="xMidYMid slice"')}<b>${nameOf(id)}</b><span>${{ right: "Yes", wrong: "No" }[verdict] ?? "&nbsp;"}</span></button>`;
  }).join("");
  if (had) $(`[data-choice="${had}"]`, box).focus();
  $(".feedback", file).innerHTML = last ? `<p><b>${nameOf(last)}.</b> ${c.options[last]} <a href="#${last}">Read more</a></p>` : "";
  const s = saysOf(c.type), left = progress.findIndex((x) => !x.solved);
  $(".proof", file).innerHTML = !p.solved ? "" : `
    <div class="sheet"><pre class="change" tabindex="0" role="region" aria-label="What changed in the program"><code><del>${colour(c.was, "Rust")}</del><ins>${colour(c.now, c.nowLang ?? "Rust")}</ins></code></pre>
    <div class="says"><p><b>With the bug put back, ${s.label} says</b> <span>${s.version}</span></p><pre tabindex="0" role="region" aria-label="Compiler message"><samp>${escape(s.says.trimEnd())}</samp></pre></div></div>
    <button type="button" class="go" data-next="${left}">${left < 0 ? "See the whole program with types" : `Go to ${CASES[left].time}`}</button>`;
}

function openCase(i, focus) {
  now = i;
  drawHours();
  drawCase();
  if (focus) $("h3", file).focus({ preventScroll: true });
}

function finish(focus) {
  finale.hidden = false;
  drawFinale(); // it can only scroll to the bug once it is visible
  $("#skip").hidden = true;
  const first = progress.filter((p, i) => p.solved && p.tried[0] === CASES[i].type).length;
  $("#score").textContent = progress.every((p) => p.solved) ? `You picked ${first === 6 ? "all six" : first + " of the 6"} on the first try.` : "";
  if (focus) { $("h3", finale).focus({ preventScroll: true }); finale.scrollIntoView({ behavior: calm ? "auto" : "smooth" }); }
}

$("#night").addEventListener("click", (e) => {
  const b = e.target.closest("button, .spot");
  if (!b) return;
  if (b.id === "skip") return finish(true);
  if (b.dataset.next) {
    if (b.dataset.next < 0) return finish(true);
    openCase(+b.dataset.next, true);
    if (file.getBoundingClientRect().top < 60) $("#watch").scrollIntoView({ behavior: "instant" });
  } else if (b.dataset.case) {
    openCase(+b.dataset.case);
    $(`#hours [data-case="${now}"]`).focus({ preventScroll: true });
  } else if (b.dataset.choice) {
    const p = progress[now], id = b.dataset.choice;
    p.tried = [...p.tried.filter((x) => x !== id || x === p.tried[0]), id];
    if (id === CASES[now].type) p.solved = true;
    drawAnswer();
    drawHours();
    if (progress.every((x) => x.solved)) finish(false);
  }
});

/* At the end: the typed program, with a tab for each bug you can put back.
   Where the page can't start the 64-bit machine that has Flux, plain rustc has to
   do, with Flux's own line blanked out. */
const plainRust = { tool: "rustc", label: "rustc", prepare: (code) => code.replace(/^#\[flux::.*$/gm, "") };
const drawFinale = makeBench($('[data-bench="night"]'), CASES.map((c) => {
  if (c.type === "linear") return { ...STORY.linear, tab: `${c.time} ${nameOf(c.type)}` };
  const b = bugOf(c.type);
  let broken = STORY.after.replace(b.find, () => b.plant);
  if (b.mark) broken = broken.replace(b.mark, () => `«${b.mark}»`);
  return { id: "night", tab: `${c.time} ${nameOf(c.type)}`, lang: "Rust", tool: "flux", file: "night.rs", inPage: { ...plainRust, note: c.type === "refinement" ? "The page has rustc but not Flux, so here the condition on <code>eaten</code> isn't checked." : "Click the code to edit it. The page uses plain rustc, without Flux." }, broken: broken.trimEnd(), fixed: STORY.after.trimEnd(), says: b.says, label: STORY.label, version: STORY.version };
}));

/* The six types that work tonight say so on their own page. */
CASES.forEach((c, i) => $(`#${c.type} .bench`).insertAdjacentHTML("afterend",
  `<p class="cameo">On duty in <a href="#night" data-case="${i}">the night shift at ${c.time}</a>.</p>`));
document.addEventListener("click", (e) => { const a = e.target.closest(".cameo a"); if (a) openCase(+a.dataset.case); });

openCase(0);
