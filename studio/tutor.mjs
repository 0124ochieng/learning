// The tutor: a bridge to the Claude Code CLI (`claude -p`), which runs on the
// learner's own Claude subscription. One long-running conversation (session)
// per learner, so the tutor remembers what was discussed. The tutor can read
// the learner's files but cannot change anything on the computer.
import { spawn } from "node:child_process";
import { readFileSync, existsSync, mkdirSync, appendFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { ROOT, loadProgress, saveProgress, getLab, saveLab, listLabs, recentTerminal, terminalHistory, stepScore } from "./store.mjs";

const COURSE = path.join(ROOT, "course");
const LOG = path.join(ROOT, "tutor-log");
const read = (f, d = "") => { try { return readFileSync(f, "utf8"); } catch { return d; } };
const CHECK_TYPES = ["exists", "missing", "file", "fileNot", "run", "history", "terminal", "git", "http"];

function claude(args, prompt, { onText, onDone, onError }) {
  const p = spawn("claude", ["-p", ...args], { cwd: ROOT, windowsHide: true, env: { ...process.env } });
  let buf = "", final = null, err = "";
  p.stdout.on("data", (d) => {
    buf += d; let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      if (!line.trim()) continue;
      let j; try { j = JSON.parse(line); } catch { continue; }
      if (j.type === "stream_event" && j.event?.delta?.type === "text_delta") onText?.(j.event.delta.text);
      if (j.type === "stream_event" && j.event?.type === "content_block_start" && j.event.content_block?.type === "tool_use") onText?.(`\u0000tool:${j.event.content_block.name}`);
      if (j.type === "result") final = j;
    }
  });
  p.stderr.on("data", (d) => (err += d));
  p.on("close", (code) => (final && !final.is_error ? onDone?.(final) : onError?.(final ? `${final.subtype || "error"}: ${final.result || ""}` : err.trim() || `tutor exited with code ${code}`)));
  p.stdin.end(prompt);
  return p;
}

// ---- what the tutor knows about the learner ----
export function performanceSummary(prog = loadProgress()) {
  const lines = [`Level estimate: ${prog.learner.level}/10 (recent score ${prog.learner.recentScore ?? "n/a"}).`];
  for (const l of listLabs()) {
    const st = prog.labs[l.id]; if (!st) continue;
    const lab = getLab(l.id);
    const steps = lab.steps.map((s) => { const x = st.steps?.[s.id]; if (!x) return `${s.id} not opened`; const sc = stepScore(x); return `${s.id} "${s.title}": ${x.passedAt ? "passed" : "not passed"}, tries ${x.tries}, hints ${x.hints || 0}${x.revealed ? ", revealed answer" : ""}${x.seconds ? `, ${Math.round(x.seconds / 60)} min` : ""}${sc != null ? `, score ${sc}` : ""}`; });
    lines.push(`Lab ${l.id} "${l.title}"${st.finishedAt ? " (finished)" : ""}:\n  ` + steps.join("\n  "));
  }
  const sql = (() => { try { return JSON.parse(readFileSync(path.join(ROOT, "courses/sql/progress.json"), "utf8")); } catch { return null; } })();
  if (sql) {
    const done = Object.entries(sql).filter(([, v]) => v.done);
    const hard = done.filter(([, v]) => v.tries >= 6 || v.revealed).map(([k, v]) => `${k}(${v.tries} tries${v.revealed ? ", revealed" : ""})`);
    lines.push(`SQL course: ${done.length}/40 exercises done; hardest: ${hard.join(", ") || "none"}.`);
  }
  if (prog.learner.notes?.length) lines.push("Tutor notes so far:\n  " + prog.learner.notes.slice(-12).join("\n  "));
  return lines.join("\n");
}

function workspaceContext(b) {
  const parts = [];
  const lab = b.lab && getLab(b.lab);
  if (lab) {
    const step = lab.steps.find((s) => s.id === b.step);
    parts.push(`CURRENT LAB ${lab.id}: ${lab.title} (track: ${lab.track}, level ${lab.level})`);
    if (step) parts.push(`CURRENT STEP ${step.id}: ${step.title}\nGuide (html): ${step.guide}\nTask (html): ${step.task}\nHints: ${JSON.stringify(step.hints || [])}`);
    if (b.lastCheck) parts.push(`LAST CHECK RESULT: ${JSON.stringify(b.lastCheck).slice(0, 1500)}`);
    parts.push(`The learner's files are in workspace/lab-${lab.id}/ (you may Read them).`);
    const hist = terminalHistory(lab.id).trim().split("\n").slice(-15).join("\n");
    if (hist) parts.push(`LAST COMMANDS TYPED:\n${hist}`);
    const term = recentTerminal(lab.id, 1500).trim();
    if (term) parts.push(`RECENT TERMINAL OUTPUT:\n${term}`);
  }
  if (b.file) parts.push(`OPEN FILE ${b.file.path}:\n\`\`\`\n${String(b.file.content || "").slice(0, 6000)}\n\`\`\``);
  if (b.selection) parts.push(`SELECTED TEXT:\n${b.selection.slice(0, 2000)}`);
  return parts.join("\n\n");
}

export function tutorStream(b, { ev, done }) {
  const prog = loadProgress();
  const fresh = !prog.tutor?.sessionId;
  const sessionId = prog.tutor?.sessionId || randomUUID();
  const sys = read(path.join(COURSE, "teacher.md")) + "\n\n## Lab format (for exercises you create)\n" + read(path.join(COURSE, "lab-format.md"));
  const prompt = [
    `<studio-context>\n${workspaceContext(b)}\n\nLEARNER RECORD:\n${performanceSummary(prog)}\n</studio-context>`,
    b.mode && b.mode !== "chat" ? `<request-type>${b.mode}</request-type>` : "",
    b.message,
  ].filter(Boolean).join("\n\n");
  const args = ["--output-format", "stream-json", "--verbose", "--include-partial-messages", "--allowedTools", "Read", "Glob", "Grep", "--append-system-prompt", sys, ...(fresh ? ["--session-id", sessionId] : ["--resume", sessionId])];
  if (process.env.TUTOR_MODEL) args.push("--model", process.env.TUTOR_MODEL);
  mkdirSync(LOG, { recursive: true });
  appendFileSync(path.join(LOG, "chat.jsonl"), JSON.stringify({ at: new Date().toISOString(), role: "you", lab: b.lab, step: b.step, text: b.message }) + "\n");
  let text = "";
  const proc = claude(args, prompt, {
    onText: (t) => { if (t.startsWith("\u0000tool:")) return ev("tool", { name: t.slice(6) }); text += t; ev("text", { t }); },
    onDone: (r) => {
      const p2 = loadProgress(); p2.tutor = { sessionId, updatedAt: new Date().toISOString() };
      // the tutor may leave itself a note about the learner: <note>...</note>
      for (const m of text.matchAll(/<note>([\s\S]*?)<\/note>/g)) (p2.learner.notes ??= []).push(`${new Date().toISOString().slice(0, 10)} ${m[1].trim()}`);
      saveProgress(p2);
      // and may hand out a ready-made exercise: ```exercise {json}```
      const ex = [...text.matchAll(/```exercise\s*([\s\S]*?)```/g)].map((m) => { try { return JSON.parse(m[1]); } catch { return null; } }).filter(validStep);
      appendFileSync(path.join(LOG, "chat.jsonl"), JSON.stringify({ at: new Date().toISOString(), role: "tutor", lab: b.lab, step: b.step, text }) + "\n");
      ev("done", { exercises: ex, cost: r.total_cost_usd });
      done();
    },
    onError: (e) => {
      if (!fresh && /session|conversation|resume/i.test(String(e))) { const p2 = loadProgress(); p2.tutor = {}; saveProgress(p2); }
      ev("error", { message: String(e).slice(0, 600) }); done();
    },
  });
  return { stop: () => { try { proc.kill(); } catch {} } };
}

// ---- validation for anything the tutor writes ----
function validStep(s) {
  return s && typeof s.title === "string" && typeof s.task === "string" && Array.isArray(s.checks) && s.checks.length > 0 && s.checks.every((c) => CHECK_TYPES.includes(c.type));
}
function extractJSON(t) {
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/); if (fence) t = fence[1];
  const a = t.indexOf("{"), z = t.lastIndexOf("}"); return JSON.parse(t.slice(a, z + 1));
}
function oneShot(prompt) {
  return new Promise((ok, bad) => {
    const args = ["--output-format", "stream-json", "--verbose", "--allowedTools", "Read", "Glob", "Grep"];
    if (process.env.TUTOR_MODEL) args.push("--model", process.env.TUTOR_MODEL);
    claude(args, prompt, { onDone: (r) => ok(r.result), onError: (e) => bad(new Error(String(e).slice(0, 800))) });
  });
}

// ---- a brand-new lab, shaped by how the learner has performed ----
export async function generateLab({ goal } = {}) {
  const prog = loadProgress();
  const labs = listLabs();
  const roadmap = JSON.parse(read(path.join(COURSE, "roadmap.json"), "{}"));
  const nextNum = String(Math.max(0, ...labs.map((l) => Number(l.id) || 0)) + 1).padStart(2, "0");
  const planned = (roadmap.labs || []).find((l) => l.id === nextNum);
  const prompt = `You are writing the next lab for a personal software-engineering course.

${read(path.join(COURSE, "teacher.md"))}

## Lab format
${read(path.join(COURSE, "lab-format.md"))}

## The roadmap
${JSON.stringify(roadmap, null, 1).slice(0, 7000)}

## Labs already in the course
${labs.map((l) => `${l.id} ${l.title} [${l.track}, level ${l.level}]`).join("\n")}

## How the learner has done
${performanceSummary(prog)}

## Write lab ${nextNum}
${goal ? `The learner asked for: ${goal}` : planned ? `Planned topic: ${JSON.stringify(planned)}` : "Choose the next most useful topic from the roadmap."}
Adapt the difficulty to the record above: where they needed many tries or hints, go slower with smaller steps; where they flew through, stretch them.
You may Read workspace/ to see their past code. Output ONLY the lab JSON (id "${nextNum}"), no commentary.`;
  const out = await oneShot(prompt);
  const lab = extractJSON(out);
  lab.id = nextNum; lab.generated = true; lab.createdAt = new Date().toISOString();
  if (!lab.title || !Array.isArray(lab.steps) || !lab.steps.length) throw new Error("the tutor returned an incomplete lab");
  lab.steps = lab.steps.filter(validStep).map((s, i) => ({ ...s, id: `${nextNum}-${i + 1}` }));
  if (!lab.steps.length) throw new Error("the tutor's lab had no valid steps");
  saveLab(lab);
  return lab;
}

// ---- extra practice on the current lab ----
export async function generatePractice({ lab: id, focus } = {}) {
  const lab = getLab(id); const prog = loadProgress();
  const prompt = `${read(path.join(COURSE, "teacher.md"))}

## Lab format
${read(path.join(COURSE, "lab-format.md"))}

## Current lab
${JSON.stringify(lab).slice(0, 9000)}

## How the learner has done
${performanceSummary(prog)}

Write 3 extra practice steps for this lab${focus ? ` focusing on: ${focus}` : " on whatever they found hardest"}. Each step must be small, use the lab's existing folder, and be checkable with the check types available. Adjust difficulty to the record.
Output ONLY JSON: {"steps":[...]}`;
  const out = await oneShot(prompt);
  const steps = (extractJSON(out).steps || []).filter(validStep);
  if (!steps.length) throw new Error("no valid practice steps came back");
  const base = lab.steps.filter((s) => s.practice).length;
  lab.steps.push(...steps.map((s, i) => ({ ...s, practice: true, id: `${lab.id}-p${base + i + 1}` })));
  saveLab(lab);
  return { added: steps.length };
}
