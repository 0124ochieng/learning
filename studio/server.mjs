// Studio server: serves the learning UI, the lab files, a real terminal,
// the step checks and the AI tutor. Starts on demand (start.cmd) and exits by
// itself a couple of minutes after the last browser tab closes.
import http from "node:http";
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, cpSync, rmSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, spawnSync } from "node:child_process";
import { WebSocketServer } from "ws";
import pty from "@lydell/node-pty";
import { runChecks } from "./checks.mjs";
import { tutorStream, generateLab, generatePractice } from "./tutor.mjs";
import { HERE, ROOT, COURSE, WS, readJSON, loadProgress, saveProgress, listLabs, getLab, saveLab, labDir, ensureWorkspace, safe, tree, termLog, stripAnsi, recentTerminal, terminalHistory, recomputeLevel } from "./store.mjs";

const PUB = path.join(HERE, "public");
const PORT = Number(process.env.PORT || 4600);
const BASH = process.env.STUDIO_SHELL || "C:/Program Files/Git/bin/bash.exe";
const IDLE_EXIT_MS = 3 * 60_000;

// ---------- http ----------
const EMPTY_PREVIEW = `<!doctype html><meta charset=utf-8><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0d0d0f;color:#5f5f5f;font:10.5px 'Segoe UI',sans-serif;letter-spacing:.18em;text-transform:uppercase;text-align:center"><div>nothing to preview yet<div style="font:11px 'Segoe UI',sans-serif;letter-spacing:0;text-transform:none;margin-top:8px;color:#444">an index.html in this lab will show here</div></div>`;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".ttf": "font/ttf", ".txt": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8", ".map": "application/json" };
const send = (res, code, body, type = "application/json") => { res.writeHead(code, { "content-type": type, "cache-control": "no-store" }); res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
const body = (req) => new Promise((ok) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => { try { ok(b ? JSON.parse(b) : {}); } catch { ok({}); } }); });
function serveFile(res, f) {
  if (!existsSync(f) || statSync(f).isDirectory()) { const idx = path.join(f, "index.html"); if (existsSync(idx)) f = idx; else return send(res, 404, "not found", "text/plain"); }
  res.writeHead(200, { "content-type": MIME[path.extname(f).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
  res.end(readFileSync(f));
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x"); const p = decodeURIComponent(u.pathname);
  try {
    // static UI + vendor bundles
    if (p === "/" || p.startsWith("/ui/")) return serveFile(res, safe(PUB, p === "/" ? "index.html" : p.slice(4)));
    if (p.startsWith("/vendor/monaco/")) return serveFile(res, safe(path.join(ROOT, "node_modules/monaco-editor/min"), p.slice(15)));
    if (p.startsWith("/vendor/xterm/")) return serveFile(res, safe(path.join(ROOT, "node_modules/@xterm"), p.slice(14)));
    if (p.startsWith("/vendor/fonts/")) return serveFile(res, safe(path.join(ROOT, "vendor/fonts"), p.slice(14)));
    // live preview of the learner's own files
    if (p.startsWith("/preview/")) {
      const [, , id, ...rest] = p.split("/"); const f = safe(labDir(id), rest.join("/") || "index.html");
      if (!existsSync(f) || (statSync(f).isDirectory() && !existsSync(path.join(f, "index.html")))) return send(res, 200, EMPTY_PREVIEW, "text/html; charset=utf-8");
      return serveFile(res, f);
    }

    // ---- API ----
    if (p === "/api/state") {
      const prog = loadProgress();
      return send(res, 200, { labs: listLabs(), progress: prog, roadmap: readJSON(path.join(COURSE, "roadmap.json"), {}) });
    }
    if (p === "/api/lab") {
      const lab = getLab(u.searchParams.get("id")); if (!lab) return send(res, 404, { error: "no such lab" });
      ensureWorkspace(lab);
      const prog = loadProgress(); prog.current = lab.id; prog.labs[lab.id] ??= { startedAt: new Date().toISOString(), steps: {} }; saveProgress(prog);
      return send(res, 200, { lab, state: prog.labs[lab.id] });
    }
    if (p === "/api/tree") return send(res, 200, tree(ensureWorkspace(getLab(u.searchParams.get("lab")))));
    if (p === "/api/file" && req.method === "GET") {
      const f = safe(labDir(u.searchParams.get("lab")), u.searchParams.get("path"));
      return send(res, 200, { path: u.searchParams.get("path"), content: readFileSync(f, "utf8") });
    }
    if (p === "/api/file" && req.method === "PUT") {
      const b = await body(req); const f = safe(labDir(b.lab), b.path);
      mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, b.content ?? ""); return send(res, 200, { ok: true });
    }
    if (p === "/api/file" && req.method === "DELETE") {
      const f = safe(labDir(u.searchParams.get("lab")), u.searchParams.get("path"));
      if (f === labDir(u.searchParams.get("lab"))) return send(res, 400, { error: "refusing to delete the lab folder" });
      rmSync(f, { recursive: true, force: true }); return send(res, 200, { ok: true });
    }
    if (p === "/api/mkdir") { const b = await body(req); mkdirSync(safe(labDir(b.lab), b.path), { recursive: true }); return send(res, 200, { ok: true }); }

    if (p === "/api/check") {
      const b = await body(req); const lab = getLab(b.lab); const step = lab.steps.find((s) => s.id === b.step);
      const result = await runChecks(step.checks || [], { dir: labDir(lab.id), history: terminalHistory(lab.id), terminal: recentTerminal(lab.id, 8000) });
      const prog = loadProgress(); const L = (prog.labs[lab.id] ??= { steps: {} }); const S = (L.steps[step.id] ??= { tries: 0, hints: 0, startedAt: new Date().toISOString() });
      S.tries++; S.lastCheck = new Date().toISOString();
      const newlyPassed = result.pass && !S.passedAt;
      if (newlyPassed) { S.passedAt = S.lastCheck; S.seconds = Math.round((Date.parse(S.passedAt) - Date.parse(S.startedAt)) / 1000); }
      if (lab.steps.every((s) => L.steps[s.id]?.passedAt) && !L.finishedAt) L.finishedAt = new Date().toISOString();
      if (newlyPassed) recomputeLevel(prog);
      saveProgress(prog);
      return send(res, 200, { ...result, state: L, level: prog.learner.level });
    }
    if (p === "/api/step-open") {
      const b = await body(req); const prog = loadProgress(); const L = (prog.labs[b.lab] ??= { steps: {} });
      L.steps[b.step] ??= { tries: 0, hints: 0, startedAt: new Date().toISOString() }; L.currentStep = b.step; saveProgress(prog); return send(res, 200, { ok: true });
    }
    if (p === "/api/hint") {
      const b = await body(req); const prog = loadProgress(); const S = ((prog.labs[b.lab] ??= { steps: {} }).steps[b.step] ??= { tries: 0, hints: 0, startedAt: new Date().toISOString() });
      S.hints = Math.max(S.hints || 0, b.n); if (b.reveal) S.revealed = true; saveProgress(prog); return send(res, 200, { ok: true });
    }
    if (p === "/api/notes" && req.method === "GET") { const f = path.join(ROOT, "notes", `lab-${u.searchParams.get("lab")}.md`); return send(res, 200, { content: existsSync(f) ? readFileSync(f, "utf8") : "" }); }
    if (p === "/api/notes" && req.method === "PUT") { const b = await body(req); mkdirSync(path.join(ROOT, "notes"), { recursive: true }); writeFileSync(path.join(ROOT, "notes", `lab-${b.lab}.md`), b.content || ""); return send(res, 200, { ok: true }); }

    // ---- tutor (streams Server-Sent Events) ----
    if (p === "/api/tutor") {
      const b = await body(req);
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
      const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
      const ctl = tutorStream(b, { ev, done: () => res.end() });
      req.on("close", () => ctl.stop());
      return;
    }
    if (p === "/api/tutor/reset") { const prog = loadProgress(); prog.tutor = {}; saveProgress(prog); return send(res, 200, { ok: true }); }
    if (p === "/api/tutor/log") { const f = path.join(ROOT, "tutor-log", "chat.jsonl"); return send(res, 200, existsSync(f) ? readFileSync(f, "utf8").trim().split("\n").filter(Boolean).slice(-80).map((l) => JSON.parse(l)) : []); }

    // ---- adaptive generation ----
    if (p === "/api/generate/lab") { const b = await body(req); const lab = await generateLab(b); return send(res, 200, { lab: { id: lab.id, title: lab.title } }); }
    if (p === "/api/lab/add-step") {
      const b = await body(req); const lab = getLab(b.lab); const s = b.step || {};
      const ok = typeof s.title === "string" && typeof s.task === "string" && Array.isArray(s.checks) && s.checks.length;
      if (!lab || !ok) return send(res, 400, { error: "that exercise is incomplete" });
      const id = `${lab.id}-p${lab.steps.filter((x) => x.practice).length + 1}`;
      lab.steps.push({ ...s, id, practice: true }); saveLab(lab); return send(res, 200, { id });
    }
    if (p === "/api/sql/start") {
      if (!sqlProc || sqlProc.exitCode != null) {
        sqlProc = spawn(process.execPath, [path.join(ROOT, "courses/sql/server.mjs")], { cwd: path.join(ROOT, "courses/sql"), stdio: "ignore", windowsHide: true });
      }
      return send(res, 200, { ok: true, url: "http://localhost:4500/" });
    }
    if (p === "/api/generate/practice") { const b = await body(req); const n = await generatePractice(b); return send(res, 200, n); }

    // ---- backup to GitHub (on demand) ----
    if (p === "/api/backup") {
      const run = (args) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8", timeout: 120_000 });
      run(["add", "-A"]);
      const c = run(["commit", "-m", `Learning progress ${new Date().toISOString().slice(0, 16).replace("T", " ")}`]);
      const pu = run(["push", "-q", "origin", "HEAD"]);
      const nothing = /nothing to commit/.test(c.stdout + c.stderr);
      return send(res, pu.status === 0 ? 200 : 500, { ok: pu.status === 0, committed: !nothing, message: (pu.stderr || pu.stdout || "").trim().slice(-300) });
    }
    return send(res, 404, { error: "not found" });
  } catch (e) {
    return send(res, 500, { error: String(e.message || e) });
  }
});

// ---------- terminal over WebSocket ----------
const wss = new WebSocketServer({ noServer: true });
let clients = 0, idleTimer = null;
const touch = (d) => { clients += d; clearTimeout(idleTimer); if (clients <= 0) idleTimer = setTimeout(() => { console.log("no studio tabs open: exiting"); process.exit(0); }, IDLE_EXIT_MS); };
const terms = new Set();

server.on("upgrade", (req, socket, head) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname !== "/pty" && u.pathname !== "/live") return socket.destroy();
  wss.handleUpgrade(req, socket, head, (ws) => {
    touch(+1); ws.on("close", () => touch(-1));
    if (u.pathname === "/live") return; // presence only: keeps the server alive while a tab is open
    const id = u.searchParams.get("lab"); const lab = getLab(id); if (!lab) return ws.close();
    const cwd = ensureWorkspace(lab);
    const histFile = path.join(WS, ".history", `lab-${id}`);
    const term = pty.spawn(BASH, ["--rcfile", path.join(HERE, "bashrc").replace(/\\/g, "/"), "-i"], {
      name: "xterm-256color", cols: 100, rows: 20, cwd,
      env: { ...process.env, CHERE_INVOKING: "1", STUDIO_HIST: histFile.replace(/\\/g, "/"), STUDIO_CWD: cwd.replace(/\\/g, "/"), TERM: "xterm-256color", STUDIO_LAB: id },
    });
    terms.add(term);
    term.onData((d) => { if (ws.readyState === 1) ws.send(d); termLog.set(id, ((termLog.get(id) || "") + stripAnsi(d)).slice(-20000)); });
    term.onExit(() => { terms.delete(term); try { ws.close(); } catch {} });
    ws.on("message", (m) => {
      const s = m.toString();
      if (s.startsWith("\u0000resize:")) { const [c, r] = s.slice(8).split("x").map(Number); if (c && r) term.resize(c, r); return; }
      term.write(s);
    });
    ws.on("close", () => { try { term.kill(); } catch {} });
  });
});
let sqlProc = null;
process.on("exit", () => { for (const t of terms) try { t.kill(); } catch {} try { sqlProc?.kill(); } catch {} });
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => process.exit(0));

server.listen(PORT, "127.0.0.1", () => { console.log(`studio ready on http://localhost:${PORT}`); touch(0); });
