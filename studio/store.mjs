// Shared data: paths, labs, progress, the learner's level, terminal memory.
// Used by the server and the tutor (kept separate so the tutor never starts a server).
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, "..");
export const COURSE = path.join(ROOT, "course");
export const LABS = path.join(COURSE, "labs");
export const WS = path.join(ROOT, "workspace");
const PROGRESS = path.join(ROOT, "progress.json");

mkdirSync(WS, { recursive: true });
mkdirSync(path.join(WS, ".history"), { recursive: true });

// ---------- data helpers ----------
export const readJSON = (f, d) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return d; } };
export const writeJSON = (f, v) => { const t = f + ".tmp"; writeFileSync(t, JSON.stringify(v, null, 2)); renameSync(t, f); };
export const loadProgress = () => readJSON(PROGRESS, { learner: { level: 2, notes: [] }, labs: {}, current: null, tutor: {} });
export const saveProgress = (p) => writeJSON(PROGRESS, p);

export function listLabs() {
  mkdirSync(LABS, { recursive: true });
  return readdirSync(LABS).filter((f) => f.endsWith(".json")).sort().map((f) => {
    const l = readJSON(path.join(LABS, f), null); if (!l) return null;
    return { id: l.id, title: l.title, track: l.track, level: l.level, minutes: l.minutes, summary: l.summary, generated: !!l.generated, file: f, steps: l.steps.length };
  }).filter(Boolean);
}
export function getLab(id) {
  const f = readdirSync(LABS).find((x) => x.startsWith(id + "-") && x.endsWith(".json"));
  return f ? readJSON(path.join(LABS, f), null) : null;
}
export function saveLab(lab) {
  const existing = readdirSync(LABS).find((x) => x.startsWith(lab.id + "-") && x.endsWith(".json"));
  if (existing) return writeJSON(path.join(LABS, existing), lab);
  const slug = (lab.slug || lab.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  writeJSON(path.join(LABS, `${lab.id}-${slug}.json`), lab);
}
export const labDir = (id) => path.join(WS, `lab-${id}`);

export function ensureWorkspace(lab) {
  const dir = labDir(lab.id);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    for (const [rel, body] of Object.entries(lab.starter || {})) {
      const f = safe(dir, rel); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, body);
    }
  }
  return dir;
}
export function safe(base, rel) {
  const f = path.resolve(base, rel || ".");
  if (f !== base && !f.startsWith(base + path.sep)) throw new Error("path outside workspace");
  return f;
}
export function tree(dir, base = dir, depth = 0) {
  if (depth > 6) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => !["node_modules", ".git"].includes(e.name))
    .sort((a, b) => (b.isDirectory() - a.isDirectory()) || a.name.localeCompare(b.name))
    .map((e) => {
      const full = path.join(dir, e.name), rel = path.relative(base, full).replace(/\\/g, "/");
      return e.isDirectory() ? { name: e.name, path: rel, dir: true, children: tree(full, base, depth + 1) } : { name: e.name, path: rel, size: statSync(full).size };
    });
}

// ---------- terminal output memory (for the tutor) ----------
export const termLog = new Map(); // lab -> recent plain text
export const stripAnsi = (s) => s.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07|\r/g, "");
export function recentTerminal(id, n = 3000) { return (termLog.get(id) || "").slice(-n); }
export function terminalHistory(id) {
  try { return readFileSync(path.join(WS, ".history", `lab-${id}`), "utf8"); } catch { return ""; }
}

// ---------- performance + level ----------
export function stepScore(s) {
  if (!s?.passedAt) return null;
  let v = s.tries <= 1 ? 1 : s.tries <= 3 ? 0.75 : s.tries <= 6 ? 0.5 : 0.3;
  v -= 0.1 * (s.hints || 0); if (s.revealed) v -= 0.2;
  return Math.max(0.05, Math.min(1, v));
}
export function recomputeLevel(p) {
  const scores = [];
  for (const lab of Object.values(p.labs)) for (const s of Object.values(lab.steps || {})) { const v = stepScore(s); if (v != null) scores.push(v); }
  const recent = scores.slice(-12);
  if (recent.length < 4) return p.learner.level; // wait for a few steps before judging
  const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
  // nudge level by at most half a point per update so it moves smoothly
  const target = avg > 0.8 ? p.learner.level + 0.5 : avg < 0.45 ? p.learner.level - 0.5 : p.learner.level;
  p.learner.level = Math.max(1, Math.min(10, Math.round(target * 2) / 2));
  p.learner.recentScore = Math.round(avg * 100) / 100;
  return p.learner.level;
}
