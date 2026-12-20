// Step checks. Each lab step lists declarative checks; the AI tutor writes new
// labs in the same format, so no lab ever ships code that runs on its own.
//
//   { type: "exists",      path, dir?: true }                 a file / folder exists
//   { type: "missing",     path }                             it does NOT exist
//   { type: "file",        path, match: "regex", flags? }     file content matches
//   { type: "fileNot",     path, match: "regex", flags? }     file content does NOT match
//   { type: "run",         cmd, match?: "regex", exit?: 0 }    run a command in the lab folder
//   { type: "history",     match: "regex" }                   learner typed a matching command
//   { type: "terminal",    match: "regex" }                   recent terminal output contains it
//   { type: "git",         minCommits?: n, clean?: bool, branch?: "name" }
//   { type: "http",        url, match?: "regex", status?: 200 } a server answers (lab 6+)
// Every check may carry `msg`: what to tell the learner when it fails.
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const BASH = process.env.STUDIO_SHELL || "C:/Program Files/Git/bin/bash.exe";
const rx = (c) => new RegExp(c.match, c.flags ?? "m");

function within(dir, rel) {
  const f = path.resolve(dir, rel || ".");
  if (f !== dir && !f.startsWith(dir + path.sep)) throw new Error("check path outside the lab folder");
  return f;
}

async function one(c, ctx) {
  const { dir } = ctx;
  switch (c.type) {
    case "exists": {
      const f = within(dir, c.path);
      if (!existsSync(f)) return [false, `${c.path} doesn't exist yet.`];
      if (c.dir && !statSync(f).isDirectory()) return [false, `${c.path} exists, but it's a file, not a folder.`];
      if (c.dir === false && statSync(f).isDirectory()) return [false, `${c.path} is a folder; it should be a file.`];
      return [true];
    }
    case "missing": return existsSync(within(dir, c.path)) ? [false, `${c.path} is still there.`] : [true];
    case "file":
    case "fileNot": {
      const f = within(dir, c.path);
      if (!existsSync(f)) return [false, `${c.path} doesn't exist yet.`];
      const hit = rx(c).test(readFileSync(f, "utf8"));
      return (c.type === "file" ? hit : !hit) ? [true] : [false, c.type === "file" ? `${c.path} doesn't contain what this step needs yet.` : `${c.path} still contains something it shouldn't.`];
    }
    case "run": {
      const r = spawnSync(BASH, ["-lc", c.cmd], { cwd: dir, encoding: "utf8", timeout: c.timeout || 15000, env: { ...process.env, CHERE_INVOKING: "1" } });
      const out = (r.stdout || "") + (r.stderr || "");
      if (r.error?.code === "ETIMEDOUT" || r.signal) return [false, `\`${c.cmd}\` took too long (it may be waiting forever).`, out];
      if (c.exit != null && r.status !== c.exit) return [false, `\`${c.cmd}\` exited with code ${r.status}, expected ${c.exit}.`, out];
      if (c.match && !rx(c).test(out)) return [false, `\`${c.cmd}\` ran, but its output isn't right yet.`, out];
      return [true, null, out];
    }
    case "history": return rx(c).test(ctx.history || "") ? [true] : [false, "I haven't seen you type that command in the terminal yet."];
    case "terminal": return rx(c).test(ctx.terminal || "") ? [true] : [false, "The terminal hasn't shown that output yet."];
    case "git": {
      const g = (a) => spawnSync("git", a, { cwd: dir, encoding: "utf8" });
      if (!existsSync(path.join(dir, ".git"))) return [false, "This folder isn't a git repository yet (git init)."];
      if (c.minCommits) { const n = Number(g(["rev-list", "--count", "HEAD"]).stdout.trim() || 0); if (n < c.minCommits) return [false, `Found ${n} commit(s); this step needs at least ${c.minCommits}.`]; }
      if (c.clean && g(["status", "--porcelain"]).stdout.trim()) return [false, "There are unsaved (uncommitted) changes."];
      if (c.branch && !g(["branch", "--list", c.branch]).stdout.trim()) return [false, `There's no branch called ${c.branch}.`];
      return [true];
    }
    case "http": {
      try {
        const r = await fetch(c.url, { signal: AbortSignal.timeout(5000), method: c.method || "GET", headers: c.body ? { "content-type": "application/json" } : undefined, body: c.body ? JSON.stringify(c.body) : undefined });
        const t = await r.text();
        if (c.status && r.status !== c.status) return [false, `${c.url} answered ${r.status}, expected ${c.status}.`, t.slice(0, 400)];
        if (c.match && !rx(c).test(t)) return [false, `${c.url} answered, but not with the right content.`, t.slice(0, 400)];
        return [true, null, t.slice(0, 400)];
      } catch { return [false, `Nothing is answering at ${c.url}. Is your server running?`]; }
    }
    default: return [false, `Unknown check type "${c.type}".`];
  }
}

export async function runChecks(checks, ctx) {
  const results = [];
  for (const c of checks) {
    let r; try { r = await one(c, ctx); } catch (e) { r = [false, String(e.message || e)]; }
    results.push({ label: c.label || c.type, pass: r[0], msg: r[0] ? null : (c.msg || r[1]), output: r[2] ? r[2].slice(-1200) : undefined });
  }
  return { pass: results.length > 0 && results.every((r) => r.pass), results };
}
