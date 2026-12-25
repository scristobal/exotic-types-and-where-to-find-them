// Opens a version of the site in several shapes, saves screenshots and reports
// console errors, sideways scrolling, dead anchors and accessibility problems.
//   look <version> <out-dir> [script.mjs]   LOOK_URL overrides the base address
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT);
const [version, out, script] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };
const server = createServer((q, r) => {
  try {
    const path = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)).replace(/\/$/, "/index.html");
    const body = readFileSync(join(process.cwd(), path));
    r.writeHead(200, { "content-type": types[extname(path)] ?? "text/plain" }).end(body);
  } catch { r.writeHead(404).end(); }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = process.env.LOOK_URL ?? `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const extra = script && (await import(pathToFileURL(resolve(script)).href)).default;

export async function open(width, height, scheme, path = "") {
  const page = await browser.newPage({ viewport: { width, height }, colorScheme: scheme });
  page.problems = [];
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/api\/tools|404/.test(m.text() + m.location().url) && page.problems.push(m.text()));
  page.on("pageerror", (e) => page.problems.push("ERROR " + e.message));
  await page.goto(`${base}/${version}/${path}`);
  await page.waitForTimeout(700);
  return page;
}
export async function audit(page, name) {
  await page.evaluate(readFileSync(process.env.AXE, "utf8"));
  const found = await page.evaluate(async () => ({
    axe: (await axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] })).violations
      .map((v) => `${v.id} x${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target + " " + (n.any[0]?.message ?? "").slice(0, 120)).join(" | ")}`),
    wide: document.documentElement.scrollWidth - innerWidth,
    dead: [...document.querySelectorAll('a[href^="#"]')].filter((a) => a.hash.length > 1 && !a.hash.startsWith("#/") && !document.getElementById(a.hash.slice(1))).map((a) => a.hash),
  }));
  console.log(name, JSON.stringify({ ...found, problems: page.problems }));
}
const tools = { open, audit, out, shot: (page, name, o = {}) => page.screenshot({ path: join(out, name + ".png"), ...o }) };
await Promise.all([
  ...[[1440, 900, "light"], [1440, 900, "dark"], [390, 844, "light"], [768, 1000, "light"]].map(async ([w, h, scheme]) => {
    const page = await open(w, h, scheme), name = `${scheme}-${w}`;
    await tools.shot(page, name);
    await tools.shot(page, name + "-full", { fullPage: true });
    await audit(page, name);
  }),
  extra?.(tools),
]);
await browser.close();
server.close();
