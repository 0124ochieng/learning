// SQL practice for Bolt's. Start it with:  node server.mjs   then open http://localhost:4500
import { createServer } from "node:http";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { freshDb, dump } from "./data.mjs";
import { run, check } from "./check.mjs";
import { LESSONS, FINAL } from "./lessons.mjs";

const PORT = Number(process.env.PORT ?? 4500), HERE = import.meta.dirname, PROGRESS = process.env.PROGRESS ?? `${HERE}/progress.json`;
const load = () => (existsSync(PROGRESS) ? JSON.parse(readFileSync(PROGRESS, "utf8")) : {});
const find = (id) => LESSONS.flatMap((l) => l.exercises).find((e) => e.id === id);
// solutions and hints stay on the server until they are asked for
const publicLessons = LESSONS.map((l) => ({ ...l, exercises: l.exercises.map(({ solution, hints, answer, why, note, must, mustMsg, ...e }) => ({ ...e, hintCount: hints?.length ?? 0 })) }));

function record(id, change) {
  const p = load(); const e = (p[id] ??= { tries: 0, hints: 0, revealed: false, done: false });
  change(e); e.at = new Date().toISOString();
  writeFileSync(PROGRESS, JSON.stringify(p, null, 2));
  return e;
}
const routes = {
  "GET /api/start": () => { const db = freshDb(); const tables = dump(db); db.close(); return { lessons: publicLessons, final: FINAL, tables, progress: load() }; },
  "POST /api/run": ({ sql }) => { const { all, after, ...r } = run(sql); return r; },
  "POST /api/check": ({ id, sql }) => {
    const ex = find(id); const r = check(ex, sql);
    const progress = record(id, (e) => { if (!e.done) e.tries++; e.last = String(sql).slice(0, 2000); if (r.pass) e.done = true; });
    return { ...r, note: r.pass ? ex.note : undefined, progress };
  },
  "POST /api/choose": ({ id, choice }) => {
    const ex = find(id); const pass = choice === ex.answer;
    return { pass, why: ex.why[choice], progress: record(id, (e) => { if (!e.done) e.tries++; if (pass) e.done = true; }) };
  },
  "POST /api/hint": ({ id, n }) => ({ hint: find(id).hints[n], progress: record(id, (e) => { e.hints = Math.max(e.hints, n + 1); }) }),
  "POST /api/reveal": ({ id }) => ({ solution: find(id).solution, progress: record(id, (e) => { if (!e.done) e.revealed = true; }) }),
};
createServer((req, res) => {
  const send = (code, type, body) => { res.writeHead(code, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
  const origin = req.headers.origin;
  if (origin && origin !== `http://localhost:${PORT}` && origin !== `http://127.0.0.1:${PORT}`) return send(403, "text/plain", "Not allowed");
  if (req.method === "GET" && req.url === "/") return send(200, "text/html; charset=utf-8", readFileSync(`${HERE}/index.html`));
  const font = req.method === "GET" && req.url.match(/^\/fonts\/(jetbrains-mono|space-grotesk)\.woff2$/);
  if (font) return send(200, "font/woff2", readFileSync(`${HERE}/fonts/${font[1]}.woff2`));
  const route = routes[`${req.method} ${req.url}`];
  if (!route) return send(404, "text/plain", "Not found");
  let body = "";
  req.on("data", (d) => { body += d; if (body.length > 50_000) req.destroy(); });
  req.on("end", () => {
    try { send(200, "application/json", JSON.stringify(route(body ? JSON.parse(body) : {}))); }
    catch (e) { console.error(e); send(500, "application/json", JSON.stringify({ error: e.message })); }
  });
}).listen(PORT, "127.0.0.1", () => console.log(`\n  SQL practice is running: http://localhost:${PORT}\n  Press Ctrl+C to stop it.\n`));
