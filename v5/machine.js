"use strict";
/* Finds out where this page can compile, and compiles there.
   1. In the page itself, on a small Linux computer in WebAssembly for each
      compiler: a quick 32-bit one if the compiler has a 32-bit version, and
      otherwise a 64-bit one. Needs the page to come from a web server, and for
      64 bits one that sends the two headers in nix/serve.py.
   2. In the bigger virtual machine (nix run .#vm), if that's what serves the page. */
const Compilers = (() => {
  const LIMIT = 300_000;
  const ROOM = 3; // a 32-bit machine takes up to 768 MB of memory and counts as 1, a 64-bit one as 2
  const running = new Map();
  let here = {}, server = {}, jobs = 0;

  const get = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const ready = (async () => {
    if (!location.protocol.startsWith("http")) return;
    const index = await get("../machine/index.json");
    if (index?.api) server = (await get("/api/tools")) ?? {};
    else here = index ?? {};
  })();

  // The 32-bit machine may lack a library that one of its samples needs.
  function choose(tool, sample) {
    const t = here[tool];
    if (t?.machine && !t.except.includes(sample)) return { ...t, size: 1, worker: ["machine-worker.js"] };
    if (t?.pc && crossOriginIsolated) return { ...t.pc, machine: "pc-" + t.pc.machine, id: t.pc.machine, size: 2, worker: ["pc-worker.js", { type: "module" }] };
    return null;
  }

  function stop(id) {
    const m = running.get(id);
    if (!m) return;
    running.delete(id);
    m.worker.terminate();
    for (const w of m.waiting.values()) w.done({ error: "The machine was stopped." });
  }

  function machine(settings) {
    const id = settings.machine;
    const old = running.get(id);
    if (old) { running.delete(id); running.set(id, old); return old; }
    while ([...running.values()].reduce((n, m) => n + m.size, settings.size) > ROOM) {
      const idle = [...running].find(([, m]) => !m.waiting.size);
      if (!idle) break;
      stop(idle[0]);
    }
    const { worker, ...start } = settings;
    const m = { worker: new Worker(...worker), size: settings.size, waiting: new Map(), ready: false, note: "Starting the machine…" };
    running.set(id, m);
    const tell = () => { for (const w of m.waiting.values()) w.note(m.note); };
    m.worker.onmessage = ({ data }) => {
      if (data.total) { m.note = `Loading the machine: ${Math.min(100, Math.round((100 * data.loaded) / data.total))}% of ${Math.round(data.total / 1e6)} MB`; tell(); }
      if (data.ready) { m.ready = true; m.note = "Compiling…"; tell(); for (const w of m.waiting.values()) w.hurry(); }
      if (data.broken) { const all = [...m.waiting.values()]; m.waiting.clear(); stop(id); for (const w of all) w.done({ error: data.broken }); }
      if (data.job) { m.waiting.get(data.job)?.done(data); m.waiting.delete(data.job); }
    };
    m.worker.onerror = (e) => { const all = [...m.waiting.values()]; m.waiting.clear(); stop(id); for (const w of all) w.done({ error: `The machine crashed: ${e.message}` }); };
    m.worker.postMessage({ start: { id, ...start } });
    return m;
  }

  const runHere = (settings, tool, file, code, note) => new Promise((resolve) => {
    const id = settings.machine, m = machine(settings), job = ++jobs;
    let timer, patience;
    const done = (r) => { clearTimeout(timer); clearTimeout(patience); resolve(r); };
    // The clock starts once the machine is loaded.
    const hurry = () => {
      patience = setTimeout(() => note(settings.size > 1 ? "Still compiling. This one can take a minute." : "Still compiling. Some examples take half a minute."), 10_000);
      timer = setTimeout(() => { m.waiting.delete(job); stop(id); done({ error: "Stopped after five minutes." }); }, LIMIT);
    };
    m.waiting.set(job, { done, note, hurry });
    note(m.note);
    if (m.ready) hurry();
    m.worker.postMessage({ job, tool, file, code });
  });

  const runThere = (tool, file, code) =>
    fetch("/api/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tool, file, code }) })
      .then((r) => r.json()).catch(() => ({ error: "The virtual machine didn't answer. Is it still running?" }));

  return {
    ready,
    served: location.protocol.startsWith("http"),
    where: (tool, sample) => (choose(tool, sample) ? "page" : tool in server ? "server" : null),
    count: () => Object.keys(here).filter((t) => choose(t)).length || Object.keys(server).length,
    // The page has a machine for it, but the web server doesn't let it run.
    blocked: (tool) => !!here[tool]?.pc && !crossOriginIsolated,
    // Megabytes still to download before the first compilation.
    toLoad(tool, sample) {
      const m = choose(tool, sample);
      return m && !running.has(m.machine) ? Math.round(m.bytes / 1e6) : 0;
    },
    run(tool, sample, file, code, note) {
      code = code.trimEnd() + "\n"; // some messages show the line after the last one
      const m = choose(tool, sample);
      if (m) return runHere(m, tool, file, code, note);
      note("Compiling…");
      return runThere(tool, file, code);
    },
  };
})();
