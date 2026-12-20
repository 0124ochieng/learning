// studio front end. Plain modules, no build step: easy to read and to change.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { "content-type": "application/json" }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || j.message || r.statusText);
  return j;
}
let toastT; function toast(t, ms = 2600) { const el = $("#toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("on"), ms); }

const S = { labs: [], progress: null, roadmap: {}, lab: null, ls: null, step: 0, lastCheck: null, shownHints: {}, open: [], cur: null, models: {}, editor: null };
const step = () => S.lab?.steps[S.step];
const stepState = (id = step()?.id) => S.ls?.steps?.[id] || {};

// ---------- presence: the server exits a few minutes after the last tab closes ----------
(function live() { const ws = new WebSocket(`ws://${location.host}/live`); ws.onclose = () => setTimeout(live, 3000); })();

// ---------- layout: resizable splits, remembered ----------
const saved = JSON.parse(localStorage.getItem("studio.layout") || "{}");
for (const [k, v] of Object.entries(saved)) document.documentElement.style.setProperty(k, v);
$$(".split").forEach((sp) => {
  sp.addEventListener("pointerdown", (e) => {
    const v = sp.dataset.var, horiz = sp.classList.contains("h"), inv = !!sp.dataset.invert;
    const prev = horiz ? null : sp.previousElementSibling, next = sp.nextElementSibling;
    const target = inv ? next : prev || sp.previousElementSibling;
    const start = horiz ? e.clientY : e.clientX;
    const startSize = horiz ? $("#lower").getBoundingClientRect().height : target.getBoundingClientRect().width;
    sp.classList.add("drag"); sp.setPointerCapture(e.pointerId);
    const move = (ev) => {
      let d = (horiz ? ev.clientY : ev.clientX) - start; if (inv) d = -d;
      const size = Math.max(+sp.dataset.min, Math.min(+sp.dataset.max, startSize + d));
      document.documentElement.style.setProperty(v, size + "px"); fitAll();
    };
    const up = () => { sp.classList.remove("drag"); sp.removeEventListener("pointermove", move); const cur = {}; for (const s of $$(".split")) cur[s.dataset.var] = getComputedStyle(document.documentElement).getPropertyValue(s.dataset.var).trim(); localStorage.setItem("studio.layout", JSON.stringify(cur)); };
    sp.addEventListener("pointermove", move); sp.addEventListener("pointerup", up, { once: true });
  });
});
const prefs = JSON.parse(localStorage.getItem("studio.prefs") || '{"tutor":true,"preview":true}');
const savePrefs = () => localStorage.setItem("studio.prefs", JSON.stringify(prefs));
function applyPrefs() { $("#shell").classList.toggle("no-tutor", !prefs.tutor); $("#upper").classList.toggle("no-preview", !prefs.preview); $("#btn-tutor").classList.toggle("on", prefs.tutor); setTimeout(fitAll, 30); }
const toggleTutor = () => { prefs.tutor = !prefs.tutor; savePrefs(); applyPrefs(); };
const togglePreview = () => { prefs.preview = !prefs.preview; savePrefs(); applyPrefs(); };

// ---------- guide tabs ----------
$$("[data-gtab]").forEach((b) => b.onclick = () => { $$("[data-gtab]").forEach((x) => x.classList.toggle("on", x === b)); $$(".gpane").forEach((p) => p.classList.toggle("on", p.id === "g-" + b.dataset.gtab)); if (b.dataset.gtab === "labs") renderLabs(); });
$$("[data-ptab]").forEach((b) => b.onclick = () => { $$("[data-ptab]").forEach((x) => x.classList.toggle("on", x === b)); $("#pframe").classList.toggle("hidden", b.dataset.ptab !== "view"); $("#pout").classList.toggle("hidden", b.dataset.ptab !== "out"); });

// ---------- state & labs ----------
async function loadState() {
  const st = await api("/api/state"); S.labs = st.labs; S.progress = st.progress; S.roadmap = st.roadmap;
  $("#level").textContent = "level " + (S.progress.learner?.level ?? "–");
}
async function openLab(id, stepId) {
  const { lab, state } = await api("/api/lab?id=" + id);
  S.lab = lab; S.ls = state; S.open = []; S.cur = null; S.lastCheck = null;
  for (const m of Object.values(S.models)) m.dispose(); S.models = {};
  const firstOpen = lab.steps.findIndex((s) => !state.steps?.[s.id]?.passedAt);
  const want = stepId ? lab.steps.findIndex((s) => s.id === stepId) : lab.steps.findIndex((s) => s.id === state.currentStep);
  S.step = want >= 0 ? want : firstOpen >= 0 ? firstOpen : 0;
  $("#crumb").textContent = `lab ${lab.id} · ${lab.title}`;
  document.title = `${lab.title} · studio`;
  renderStep(); renderEtabs(); await loadTree(); connectTerm(); loadNotes(); setPreview("/");
  const first = Object.keys(lab.starter || {}).find((f) => /\.(js|html|md|txt|css|sql|json)$/.test(f) && !/test\.js$/.test(f));
  showEmptyEditor();
  if (first) openFile(first).catch(() => { S.open = S.open.filter((x) => x !== first); renderEtabs(); showEmptyEditor(); });
}
function gotoStep(i) {
  if (!S.lab || i < 0 || i >= S.lab.steps.length) return;
  S.step = i; S.lastCheck = null; renderStep();
  api("/api/step-open", { method: "POST", body: { lab: S.lab.id, step: step().id } }).catch(() => {});
}

function renderDots() {
  $("#stepdots").innerHTML = S.lab.steps.map((s, i) => `<b title="${esc(s.title)}" data-i="${i}" class="${stepState(s.id).passedAt ? "done" : ""} ${i === S.step ? "cur" : ""} ${s.practice ? "prac" : ""}"></b>`).join("");
  $$("#stepdots b").forEach((b) => b.onclick = () => gotoStep(+b.dataset.i));
}
function renderStep() {
  const L = S.lab, s = step(), st = stepState(), n = L.steps.length;
  renderDots();
  const shown = Math.max(S.shownHints[s.id] || 0, st.hints || 0);
  const canReveal = s.solution && (st.tries >= 3 || shown >= (s.hints || []).length);
  const allDone = L.steps.every((x) => stepState(x.id).passedAt);
  $("#g-step").innerHTML = `
    <div class="eyebrow">${esc(L.track)} · lab ${esc(L.id)}${L.generated ? " · written for you" : ""}</div>
    <h1 class="labtitle serif">${esc(L.title)}</h1>
    <p class="summary">${esc(L.summary || "")}</p>
    ${S.step === 0 && L.intro ? `<div class="intro prose">${L.intro}</div>` : ""}
    <div class="stepno"><span class="eyebrow">${s.practice ? "practice" : "step"} ${S.step + 1} of ${n}</span>${st.passedAt ? '<span class="eyebrow" style="color:#fff">✓ done</span>' : st.tries ? `<span class="eyebrow">${st.tries} ${st.tries === 1 ? "try" : "tries"}</span>` : ""}</div>
    <h2 class="steptitle serif">${esc(s.title)}</h2>
    <div class="prose">${s.guide || ""}</div>
    <div class="task prose"><span class="eyebrow">your task</span>${s.task || ""}</div>
    <div class="actions">
      <button class="btn primary" id="do-check">check<span class="k">ctrl ↵</span></button>
      ${(s.hints || []).length > shown ? `<button class="btn" id="do-hint">hint ${shown + 1}/${s.hints.length}</button>` : ""}
      ${canReveal ? `<button class="btn" id="do-reveal">show answer</button>` : ""}
      <button class="btn" data-ask="explain">explain</button>
    </div>
    <div id="hints">${(s.hints || []).slice(0, shown).map((h, i) => `<div class="hint"><span class="eyebrow">hint ${i + 1}</span><br>${esc(h)}</div>`).join("")}</div>
    <div id="reveal"></div>
    <div id="results" class="results"></div>
    ${allDone ? finishCard() : ""}
    <div class="nav"><button class="btn" id="prev" ${S.step === 0 ? "disabled" : ""}>← back</button><button class="btn" id="next" ${S.step === n - 1 ? "disabled" : ""}>next →</button></div>`;
  $("#do-check").onclick = check;
  $("#do-hint") && ($("#do-hint").onclick = () => { S.shownHints[s.id] = shown + 1; api("/api/hint", { method: "POST", body: { lab: L.id, step: s.id, n: shown + 1 } }).then(refreshLS); renderStep(); });
  $("#do-reveal") && ($("#do-reveal").onclick = () => { api("/api/hint", { method: "POST", body: { lab: L.id, step: s.id, n: shown, reveal: true } }).then(refreshLS); $("#reveal").innerHTML = `<div class="hint"><span class="eyebrow">one answer</span><pre>${esc(s.solution)}</pre>Type it yourself rather than pasting. Your fingers learn too.</div>`; });
  $("#prev").onclick = () => gotoStep(S.step - 1); $("#next").onclick = () => gotoStep(S.step + 1);
  bindAsk($("#g-step"));
  bindFinish();
  $("#g-step").scrollTop = 0;
}
function finishCard() {
  const st = Object.values(S.ls.steps || {}).filter((x) => x.passedAt);
  const tries = st.reduce((a, x) => a + x.tries, 0), hints = st.reduce((a, x) => a + (x.hints || 0), 0), mins = Math.round(st.reduce((a, x) => a + (x.seconds || 0), 0) / 60);
  return `<div class="passed"><div class="serif">Lab complete.</div><div class="stats"><div><b>${tries}</b>checks</div><div><b>${hints}</b>hints</div><div><b>${mins}</b>minutes</div></div>
  <div class="actions"><button class="btn primary" id="fin-next">write my next lab</button><button class="btn" id="fin-prac">more practice here</button><button class="btn" data-ask="quiz">quiz me</button></div></div>`;
}
function bindFinish() { $("#fin-next") && ($("#fin-next").onclick = () => generateLab()); $("#fin-prac") && ($("#fin-prac").onclick = () => morePractice()); }
async function refreshLS() { const { state } = await api("/api/lab?id=" + S.lab.id); S.ls = state; }

async function check() {
  const s = step(); await saveAll();
  $("#results").innerHTML = '<div class="res"><span class="m">·</span>checking…</div>';
  try {
    const r = await api("/api/check", { method: "POST", body: { lab: S.lab.id, step: s.id } });
    S.ls = r.state; S.lastCheck = r; $("#level").textContent = "level " + r.level;
    renderStep();
    $("#results").innerHTML = r.results.map((x) => `<div class="res ${x.pass ? "ok" : "no"}"><span class="m">${x.pass ? "✓" : "×"}</span><span>${esc(x.label)}${x.msg ? `<span class="why">${esc(x.msg)}</span>` : ""}</span></div>`).join("");
    $("#pout").textContent = r.results.map((x) => `${x.pass ? "✓" : "×"} ${x.label}${x.msg ? "\n  " + x.msg : ""}${x.output ? "\n" + x.output.replace(/^/gm, "  │ ") : ""}`).join("\n\n");
    if (r.pass) {
      $("#results").insertAdjacentHTML("afterend", `<div class="passed"><div class="serif">Well done.</div>${S.step < S.lab.steps.length - 1 ? '<div class="actions"><button class="btn primary" id="go-next">next step →</button></div>' : ""}</div>`);
      $("#go-next") && ($("#go-next").onclick = () => gotoStep(S.step + 1));
      refreshTree();
    }
  } catch (e) { $("#results").innerHTML = `<div class="res no"><span class="m">×</span>${esc(e.message)}</div>`; }
}

function renderLabs() {
  const have = new Set(S.labs.map((l) => l.id));
  const planned = (S.roadmap.labs || []).filter((l) => !have.has(l.id));
  const done = (id) => S.progress?.labs?.[id]?.finishedAt;
  $("#g-labs").innerHTML = `<div class="eyebrow">your course</div><h1 class="labtitle serif">${esc(S.roadmap.title || "Labs")}</h1><p class="summary">${esc(S.roadmap.goal || "")}</p>
    ${S.labs.map((l) => `<button class="labcard ${l.id === S.lab?.id ? "cur" : ""}" data-lab="${l.id}"><div class="eyebrow">lab ${l.id} · ${esc(l.track)}${done(l.id) ? " · ✓" : ""}</div><div class="t">${esc(l.title)}</div><div class="s">${esc(l.summary || "")}</div></button>`).join("")}
    <div class="actions"><button class="btn primary" id="gen-lab">write my next lab</button><button class="btn" id="gen-custom">ask for a lab on…</button><button class="btn" id="open-sql">sql course</button></div>
    <div class="eyebrow" style="margin:14px 0 6px">planned · written for you when you get there</div>
    ${planned.map((l) => `<div class="labcard planned"><div class="eyebrow">lab ${l.id} · layer ${l.layer}</div><div class="t">${esc(l.title)}</div><div class="s">${esc(l.done_when)}</div></div>`).join("")}
    <p class="summary" style="margin-top:12px">${esc(S.roadmap.after || "")}</p>`;
  $$("[data-lab]").forEach((b) => b.onclick = async () => { await openLab(b.dataset.lab); $("[data-gtab=step]").click(); });
  $("#gen-lab").onclick = () => generateLab();
  $("#gen-custom").onclick = () => promptModal("A lab on what?", "Describe what you want to learn next. Your tutor will write a lab for it, pitched at your level.", "e.g. how M-Pesa payment callbacks work", (goal) => generateLab(goal));
  $("#open-sql").onclick = openSql;
}

// ---------- adaptive generation ----------
function busy(title, text) { $("#modal-body").innerHTML = `<h2>${esc(title)}</h2><div class="orbit"></div><p>${esc(text)}</p>`; $("#modal").classList.remove("hidden"); }
const closeModal = () => $("#modal").classList.add("hidden");
async function generateLab(goal) {
  busy("Writing your next lab", "Your tutor is reading your record and your code, then writing a lab pitched at your level. This takes a few minutes (up to about six).");
  try { const r = await api("/api/generate/lab", { method: "POST", body: { goal } }); closeModal(); await loadState(); await openLab(r.lab.id); toast(`Lab ${r.lab.id} is ready: ${r.lab.title}`); }
  catch (e) { $("#modal-body").innerHTML = `<h2>That didn't work</h2><p>${esc(e.message)}</p><div class="actions"><button class="btn" onclick="document.getElementById('modal').classList.add('hidden')">close</button></div>`; }
}
async function morePractice(focus) {
  busy("Making practice steps", "Three more steps on this lab, aimed at what you found hardest.");
  try { const r = await api("/api/generate/practice", { method: "POST", body: { lab: S.lab.id, focus } }); closeModal(); const n = S.lab.steps.length; await openLab(S.lab.id); gotoStep(n); toast(`${r.added} practice steps added`); }
  catch (e) { $("#modal-body").innerHTML = `<h2>That didn't work</h2><p>${esc(e.message)}</p><div class="actions"><button class="btn" onclick="document.getElementById('modal').classList.add('hidden')">close</button></div>`; }
}
function promptModal(title, text, placeholder, then) {
  $("#modal-body").innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p><input id="m-in" placeholder="${esc(placeholder)}"><div class="actions"><button class="btn primary" id="m-ok">go</button><button class="btn" id="m-x">cancel</button></div>`;
  $("#modal").classList.remove("hidden"); const i = $("#m-in"); i.focus();
  const ok = () => { const v = i.value.trim(); closeModal(); if (v) then(v); };
  $("#m-ok").onclick = ok; $("#m-x").onclick = closeModal; i.onkeydown = (e) => { if (e.key === "Enter") ok(); if (e.key === "Escape") closeModal(); };
}
async function openSql() { try { await api("/api/sql/start", { method: "POST" }); setTimeout(() => window.open("http://localhost:4500/", "_blank"), 700); } catch (e) { toast(e.message); } }

// ---------- files ----------
async function loadTree() { const t = await api("/api/tree?lab=" + S.lab.id); $("#tree").innerHTML = renderTree(t); bindTree(); }
let treeT; function refreshTree(ms = 600) { clearTimeout(treeT); treeT = setTimeout(() => S.lab && loadTree().catch(() => {}), ms); }
const icon = (n) => /\.js$/.test(n) ? "js" : /\.html?$/.test(n) ? "<>" : /\.css$/.test(n) ? "#" : /\.json$/.test(n) ? "{}" : /\.md$/.test(n) ? "¶" : /\.sql$/.test(n) ? "≡" : "·";
function renderTree(nodes) {
  return nodes.map((n) => n.dir
    ? `<div class="node" data-dir="${esc(n.path)}"><span class="ic">▾</span>${esc(n.name)}<span class="del" data-del="${esc(n.path)}" title="Delete folder">×</span></div><div class="kids">${renderTree(n.children)}</div>`
    : `<div class="node ${S.cur === n.path ? "on" : ""}" data-file="${esc(n.path)}"><span class="ic">${icon(n.name)}</span>${esc(n.name)}<span class="del" data-del="${esc(n.path)}" title="Delete file">×</span></div>`).join("");
}
function bindTree() {
  $$("[data-file]").forEach((el) => el.onclick = (e) => { if (!e.target.dataset.del) openFile(el.dataset.file); });
  $$("[data-dir]").forEach((el) => el.onclick = (e) => { if (e.target.dataset.del) return; const k = el.nextElementSibling; k.classList.toggle("hidden"); el.querySelector(".ic").textContent = k.classList.contains("hidden") ? "▸" : "▾"; });
  $$("[data-del]").forEach((el) => el.onclick = (e) => {
    e.stopPropagation(); const p = el.dataset.del;
    $("#modal-body").innerHTML = `<h2>Delete ${esc(p)}?</h2><p>Like <code>rm</code> in the terminal, this can't be undone.</p><div class="actions"><button class="btn primary" id="d-ok">delete</button><button class="btn" id="d-x">keep it</button></div>`;
    $("#modal").classList.remove("hidden"); $("#d-x").onclick = closeModal;
    $("#d-ok").onclick = async () => { closeModal(); await api(`/api/file?lab=${S.lab.id}&path=${encodeURIComponent(p)}`, { method: "DELETE" }); closeTab(p, true); refreshTree(0); };
  });
}
$("#refresh-tree").onclick = () => refreshTree(0);
$("#new-file").onclick = () => promptModal("New file", "Path inside this lab, e.g. bolts/notes.txt", "file name", async (p) => { await api("/api/file", { method: "PUT", body: { lab: S.lab.id, path: p, content: "" } }); await loadTree(); openFile(p); });
$("#new-dir").onclick = () => promptModal("New folder", "Path inside this lab, e.g. bolts/archive", "folder name", async (p) => { await api("/api/mkdir", { method: "POST", body: { lab: S.lab.id, path: p } }); refreshTree(0); });

// ---------- editor (Monaco) ----------
const monacoReady = new Promise((ok) => {
  require.config({ paths: { vs: "/vendor/monaco/vs" } });
  require(["vs/editor/editor.main"], () => {
    monaco.editor.defineTheme("studio", { base: "vs-dark", inherit: true,
      rules: [
        { token: "", foreground: "d8d8d8" }, { token: "comment", foreground: "6e6e6e", fontStyle: "italic" },
        { token: "keyword", foreground: "ffffff", fontStyle: "bold" }, { token: "string", foreground: "b4b4b4" },
        { token: "number", foreground: "e6e6e6" }, { token: "type", foreground: "f0f0f0" }, { token: "delimiter", foreground: "8a8a8a" },
        { token: "tag", foreground: "ffffff" }, { token: "attribute.name", foreground: "a8a8a8" }, { token: "attribute.value", foreground: "c8c8c8" },
      ],
      colors: { "editor.background": "#00000000", "editor.foreground": "#d8d8d8", "editorLineNumber.foreground": "#3c3c3c", "editorLineNumber.activeForeground": "#bdbdbd", "editor.lineHighlightBackground": "#ffffff08", "editor.selectionBackground": "#ffffff26", "editorCursor.foreground": "#ffffff", "editorIndentGuide.background1": "#ffffff0c", "editorWidget.background": "#141416", "editorSuggestWidget.background": "#141416", "editorSuggestWidget.selectedBackground": "#ffffff14", "scrollbarSlider.background": "#ffffff12", "minimap.background": "#00000000" } });
    ok();
  });
});
const langOf = (p) => ({ js: "javascript", mjs: "javascript", cjs: "javascript", ts: "typescript", html: "html", htm: "html", css: "css", json: "json", md: "markdown", sql: "sql", sh: "shell", py: "python", txt: "plaintext" }[p.split(".").pop()] || "plaintext");
async function ensureEditor() {
  await monacoReady; if (S.editor) return S.editor;
  $("#editor").innerHTML = "";
  S.editor = monaco.editor.create($("#editor"), { theme: "studio", fontFamily: "JetBrains Mono", fontSize: 13, lineHeight: 21, fontLigatures: true, minimap: { enabled: false }, scrollBeyondLastLine: false, smoothScrolling: true, cursorBlinking: "smooth", cursorSmoothCaretAnimation: "on", padding: { top: 12 }, renderLineHighlight: "line", bracketPairColorization: { enabled: false }, automaticLayout: true, tabSize: 2, wordWrap: "on", stickyScroll: { enabled: false } });
  S.editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, check);
  S.editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveAll().then(() => toast("saved")));
  S.editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyK, openPalette);
  S.editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyL, () => $("#q").focus());
  return S.editor;
}
function showEmptyEditor() { if (S.editor) { S.editor.dispose(); S.editor = null; } $("#editor").innerHTML = '<div class="empty-ed serif">open a file, or create one with the terminal</div>'; }
const saveTimers = {};
async function openFile(p) {
  if (!S.models[p]) await api(`/api/file?lab=${S.lab.id}&path=${encodeURIComponent(p)}`); // throws if it's gone
  const ed = await ensureEditor();
  if (!S.models[p]) {
    const { content } = await api(`/api/file?lab=${S.lab.id}&path=${encodeURIComponent(p)}`);
    const m = monaco.editor.createModel(content, langOf(p), monaco.Uri.parse("file:///lab/" + p));
    m.studio = { path: p, saved: content };
    m.onDidChangeContent(() => { renderEtabs(); clearTimeout(saveTimers[p]); saveTimers[p] = setTimeout(() => saveModel(m), 700); });
    S.models[p] = m;
  }
  if (!S.open.includes(p)) S.open.push(p);
  S.cur = p; ed.setModel(S.models[p]); ed.focus(); renderEtabs();
  $$(".node[data-file]").forEach((n) => n.classList.toggle("on", n.dataset.file === p));
}
async function saveModel(m) {
  const v = m.getValue(); if (v === m.studio.saved) return;
  await api("/api/file", { method: "PUT", body: { lab: S.lab.id, path: m.studio.path, content: v } });
  m.studio.saved = v; renderEtabs();
  if (/\.(html|css|js)$/.test(m.studio.path)) reloadPreview();
}
const saveAll = () => Promise.all(Object.values(S.models).map(saveModel));
function closeTab(p, gone) {
  S.open = S.open.filter((x) => x !== p);
  if (S.models[p]) { if (!gone) saveModel(S.models[p]); S.models[p].dispose(); delete S.models[p]; }
  if (S.cur === p) { S.cur = S.open.at(-1) || null; if (S.cur) openFile(S.cur); else showEmptyEditor(); }
  renderEtabs();
}
function renderEtabs() {
  $("#etabs").innerHTML = S.open.map((p) => { const m = S.models[p]; const dirty = m && m.getValue() !== m.studio.saved; return `<div class="etab ${p === S.cur ? "on" : ""}" data-tab="${esc(p)}">${esc(p.split("/").pop())}${dirty ? '<span class="dirty"></span>' : ""}<span class="x" data-close="${esc(p)}">×</span></div>`; }).join("");
  $$("[data-tab]").forEach((t) => t.onclick = (e) => e.target.dataset.close ? closeTab(e.target.dataset.close) : openFile(t.dataset.tab));
}
// pick up changes made from the terminal (e.g. echo > file) when you come back to a tab
async function syncFromDisk() {
  for (const m of Object.values(S.models)) {
    if (m.getValue() !== m.studio.saved) continue;
    try { const { content } = await api(`/api/file?lab=${S.lab.id}&path=${encodeURIComponent(m.studio.path)}`); if (content !== m.studio.saved) { m.studio.saved = content; m.setValue(content); } } catch {}
  }
}

// ---------- preview ----------
function setPreview(p) { $("#purl").value = p; $("#pframe").src = `/preview/${S.lab.id}${p.startsWith("/") ? p : "/" + p}`; }
function reloadPreview() { if (prefs.preview) setPreview($("#purl").value || "/"); }
$("#preload").onclick = reloadPreview;
$("#purl").onkeydown = (e) => { if (e.key === "Enter") setPreview(e.target.value); };
$("#popen").onclick = () => window.open($("#pframe").src, "_blank");

// ---------- terminal (real bash) ----------
const GREY = { black: "#1a1a1a", red: "#9a9a9a", green: "#d6d6d6", yellow: "#bdbdbd", blue: "#a8a8a8", magenta: "#b0b0b0", cyan: "#c4c4c4", white: "#e0e0e0" };
const term = new Terminal({ fontFamily: "JetBrains Mono, Consolas, monospace", fontSize: 12.5, lineHeight: 1.25, cursorBlink: true, cursorStyle: "bar", allowTransparency: true, scrollback: 5000,
  theme: { background: "#00000000", foreground: "#dcdcdc", cursor: "#ffffff", selectionBackground: "#ffffff30", ...GREY, brightBlack: "#5c5c5c", brightRed: "#b8b8b8", brightGreen: "#efefef", brightYellow: "#d4d4d4", brightBlue: "#c2c2c2", brightMagenta: "#c8c8c8", brightCyan: "#dadada", brightWhite: "#ffffff" } });
const fit = new FitAddon.FitAddon(); term.loadAddon(fit); term.open($("#term"));
let sock;
function fitAll() { try { fit.fit(); if (sock?.readyState === 1) sock.send(`\u0000resize:${term.cols}x${term.rows}`); } catch {} }
new ResizeObserver(() => fitAll()).observe($("#term"));
function connectTerm() {
  if (sock) { sock.onclose = null; sock.close(); }
  term.reset(); $("#term-state").textContent = "connecting…";
  sock = new WebSocket(`ws://${location.host}/pty?lab=${S.lab.id}`);
  let got = false;
  sock.onopen = () => { $("#term-state").textContent = ""; fitAll(); setTimeout(() => { if (!got && sock.readyState === 1) sock.send("\r"); }, 1500); };
  sock.onmessage = (e) => { got = true; term.write(e.data); };
  sock.onclose = () => { $("#term-state").textContent = "terminal closed · ↻ to restart"; };
}
term.onData((d) => { if (sock?.readyState === 1) sock.send(d); if (d.includes("\r")) { refreshTree(900); setTimeout(syncFromDisk, 900); } });
term.attachCustomKeyEventHandler((e) => {
  if (e.type !== "keydown") return true;
  if (e.ctrlKey && e.key === "Enter") { check(); return false; }
  if (e.ctrlKey && (e.key === "k" || e.key === "K") && !e.shiftKey) { openPalette(); return false; }
  if (e.ctrlKey && e.key === "c" && term.hasSelection()) { navigator.clipboard.writeText(term.getSelection()); return false; }
  if (e.ctrlKey && e.key === "v") { navigator.clipboard.readText().then((t) => sock?.send(t)); return false; }
  return true;
});
$("#term-clear").onclick = () => term.clear();
$("#term-restart").onclick = connectTerm;

// ---------- notes ----------
let notesT;
async function loadNotes() { const { content } = await api("/api/notes?lab=" + S.lab.id); $("#notes").value = content; }
$("#notes").oninput = () => { clearTimeout(notesT); notesT = setTimeout(() => api("/api/notes", { method: "PUT", body: { lab: S.lab.id, content: $("#notes").value } }), 600); };

// ---------- tutor ----------
function md(src) {
  const blocks = []; let s = String(src).replace(/<note>[\s\S]*?(<\/note>|$)/g, "");
  s = s.replace(/```exercise\s*([\s\S]*?)(```|$)/g, (_, j, end) => { blocks.push({ ex: j, complete: !!end }); return `\u0001${blocks.length - 1}\u0001`; });
  s = s.replace(/```(\w*)\n?([\s\S]*?)(```|$)/g, (_, l, c) => { blocks.push({ code: c }); return `\u0001${blocks.length - 1}\u0001`; });
  s = esc(s)
    .replace(/^### (.*)$/gm, "<h3>$1</h3>").replace(/^## (.*)$/gm, "<h2>$1</h2>").replace(/^# (.*)$/gm, "<h1>$1</h1>")
    .replace(/`([^`\n]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<i>$2</i>")
    .replace(/(?:^|\n)((?:\s*[-*] .*(?:\n|$))+)/g, (m, list) => `\n<ul>${list.trim().split(/\n/).map((li) => `<li>${li.replace(/^\s*[-*] /, "")}</li>`).join("")}</ul>\n`)
    .replace(/(?:^|\n)((?:\s*\d+\. .*(?:\n|$))+)/g, (m, list) => `\n<ol>${list.trim().split(/\n/).map((li) => `<li>${li.replace(/^\s*\d+\. /, "")}</li>`).join("")}</ol>\n`)
    .split(/\n{2,}/).map((p) => /^\s*<(h\d|ul|ol)/.test(p) || /^\u0001\d+\u0001$/.test(p.trim()) ? p : `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
  return s.replace(/\u0001(\d+)\u0001/g, (_, i) => {
    const b = blocks[+i];
    if (b.code != null) return `<pre><button class="copy">copy</button><code>${esc(b.code.replace(/\n$/, ""))}</code></pre>`;
    if (!b.complete) return `<div class="exercise"><span class="eyebrow">writing an exercise…</span></div>`;
    try { const e = JSON.parse(b.ex); return `<div class="exercise" data-ex="${esc(JSON.stringify(e))}"><span class="eyebrow">exercise</span><div class="serif">${esc(e.title)}</div><div class="prose">${e.task}</div><div class="actions"><button class="btn primary add-ex">add to this lab</button></div></div>`; }
    catch { return `<div class="exercise"><span class="eyebrow">that exercise didn't come through cleanly. Ask again.</span></div>`; }
  });
}
function bindMsg(el) {
  $$(".copy", el).forEach((b) => b.onclick = () => { navigator.clipboard.writeText(b.nextElementSibling.textContent); b.textContent = "copied"; });
  $$(".add-ex", el).forEach((b) => b.onclick = async () => {
    const ex = JSON.parse(b.closest(".exercise").dataset.ex);
    try { const r = await api("/api/lab/add-step", { method: "POST", body: { lab: S.lab.id, step: ex } }); b.textContent = "added"; b.disabled = true; await openLab(S.lab.id, r.id); toast("exercise added as a practice step"); } catch (e) { toast(e.message); }
  });
}
function addMsg(role, html) { const d = document.createElement("div"); d.className = "msg " + role; d.innerHTML = html; $("#msgs").append(d); $("#msgs").scrollTop = 1e9; return d; }
const ASKS = {
  explain: "Explain the idea behind this step to me, simply.",
  deeper: "Go one level deeper on this step's idea: what's really happening underneath?",
  stuck: "I'm stuck on this step. Help me find what's wrong without giving the whole answer.",
  review: "Review the file I have open like a senior developer.",
  quiz: "Quiz me on this lab: three short questions, one at a time.",
  exercise: "Give me one practice exercise on what I'm learning right now, as an exercise block I can add to the lab.",
};
function bindAsk(root) { $$("[data-ask]", root).forEach((b) => b.onclick = () => ask(ASKS[b.dataset.ask], b.dataset.ask)); }
bindAsk($(".chips"));
let tutorCtl = null;
async function ask(message, mode = "chat") {
  if (!message?.trim()) return;
  if (tutorCtl) return toast("the tutor is still answering");
  if (!prefs.tutor) toggleTutor();
  await saveAll();
  addMsg("you", esc(message));
  const out = addMsg("tutor typing", ""); let text = "", tool = "";
  const m = S.cur && S.models[S.cur];
  const body = { message, mode, lab: S.lab?.id, step: step()?.id, lastCheck: S.lastCheck ? { pass: S.lastCheck.pass, results: S.lastCheck.results } : null, file: m ? { path: S.cur, content: m.getValue() } : null, selection: S.editor?.getModel() ? S.editor.getModel().getValueInRange(S.editor.getSelection()) : "" };
  const ac = new AbortController(); tutorCtl = ac;
  $("#send").textContent = "stop"; $("#send").classList.add("stop"); $("#t-state").textContent = "thinking…";
  try {
    const r = await fetch("/api/tutor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ac.signal });
    const rd = r.body.getReader(); const dec = new TextDecoder(); let buf = "";
    for (;;) {
      const { value, done } = await rd.read(); if (done) break;
      buf += dec.decode(value, { stream: true }); let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        const ev = /^event: (.*)$/m.exec(chunk)?.[1]; const data = JSON.parse(/^data: (.*)$/m.exec(chunk)?.[1] || "{}");
        if (ev === "text") { text += data.t; tool = ""; $("#t-state").textContent = ""; }
        if (ev === "tool") { tool = data.name === "Read" ? "reading your files…" : "looking around…"; $("#t-state").textContent = tool; }
        if (ev === "error") { out.className = "msg err"; out.textContent = "The tutor couldn't answer: " + data.message; }
        if (ev === "done") { out.classList.remove("typing"); }
        if (ev !== "error") { out.innerHTML = md(text) + (tool ? `<div class="tool">${tool}</div>` : ""); bindMsg(out); }
        $("#msgs").scrollTop = 1e9;
      }
    }
  } catch (e) { if (e.name !== "AbortError") { out.className = "msg err"; out.textContent = "The tutor couldn't answer: " + e.message; } }
  out.classList.remove("typing"); tutorCtl = null; $("#send").textContent = "send"; $("#send").classList.remove("stop"); $("#t-state").textContent = "";
}
$("#ask").onsubmit = (e) => { e.preventDefault(); if (tutorCtl) { tutorCtl.abort(); return; } const v = $("#q").value; $("#q").value = ""; ask(v); };
$("#q").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#ask").requestSubmit(); } };
$("#t-new").onclick = async () => { await api("/api/tutor/reset", { method: "POST" }); $("#msgs").innerHTML = ""; addMsg("tutor", "<p>Fresh conversation. I still have your record, so I know where you are.</p>"); };
async function loadChat() {
  const log = await api("/api/tutor/log").catch(() => []);
  if (!log.length) addMsg("tutor", md("Karibu. I'm your tutor. I can see the step you're on, your files and your terminal.\n\nAsk me anything, or use the buttons below: **explain**, **go deeper**, **i'm stuck**, **review my file**, **quiz me**, or ask for an **exercise**. When you finish a lab I'll write the next one around how you did."));
  for (const m of log.slice(-30)) { const el = addMsg(m.role === "you" ? "you" : "tutor", m.role === "you" ? esc(m.text) : md(m.text)); bindMsg(el); }
}

// ---------- backup ----------
$("#btn-backup").onclick = async () => {
  const b = $("#btn-backup"); b.textContent = "saving…"; await saveAll();
  try { const r = await api("/api/backup", { method: "POST" }); toast(r.committed ? "saved and pushed to GitHub" : "nothing new to save"); }
  catch (e) { toast("backup failed: " + e.message, 5000); }
  b.textContent = "save to github";
};

// ---------- command palette ----------
const CMDS = [
  ["Check this step", "Ctrl+Enter", check],
  ["Next step", "Alt+→", () => gotoStep(S.step + 1)],
  ["Previous step", "Alt+←", () => gotoStep(S.step - 1)],
  ["Show a hint", "", () => $("#do-hint")?.click()],
  ["Ask the tutor", "Ctrl+L", () => $("#q").focus()],
  ["Tutor: explain this step", "", () => ask(ASKS.explain, "explain")],
  ["Tutor: go deeper", "", () => ask(ASKS.deeper, "deeper")],
  ["Tutor: I'm stuck", "", () => ask(ASKS.stuck, "stuck")],
  ["Tutor: review my open file", "", () => ask(ASKS.review, "review")],
  ["Tutor: quiz me", "", () => ask(ASKS.quiz, "quiz")],
  ["Tutor: give me an exercise", "", () => ask(ASKS.exercise, "chat")],
  ["Write my next lab", "", () => generateLab()],
  ["Ask for a lab on…", "", () => $("#gen-custom") ? $("#gen-custom").click() : (renderLabs(), $("#gen-custom").click())],
  ["More practice on this lab", "", () => morePractice()],
  ["Open a lab…", "", () => $("[data-gtab=labs]").click()],
  ["Toggle tutor panel", "Ctrl+.", toggleTutor],
  ["Toggle preview panel", "Ctrl+Shift+P", togglePreview],
  ["Focus terminal", "Ctrl+`", () => term.focus()],
  ["Restart terminal", "", connectTerm],
  ["New file", "", () => $("#new-file").click()],
  ["New folder", "", () => $("#new-dir").click()],
  ["Save all files", "Ctrl+S", () => saveAll().then(() => toast("saved"))],
  ["Notes for this lab", "", () => $("[data-gtab=notes]").click()],
  ["Save my learning to GitHub", "", () => $("#btn-backup").click()],
  ["Open the SQL course", "", openSql],
  ["New tutor conversation", "", () => $("#t-new").click()],
  ["Reset panel sizes", "", () => { localStorage.removeItem("studio.layout"); location.reload(); }],
];
let palSel = 0;
function openPalette() { $("#palette").classList.remove("hidden"); $("#pal-q").value = ""; palSel = 0; drawPal(); $("#pal-q").focus(); }
const closePalette = () => $("#palette").classList.add("hidden");
function palItems() { const q = $("#pal-q").value.toLowerCase().split(/\s+/).filter(Boolean); return CMDS.filter(([n]) => q.every((w) => n.toLowerCase().includes(w))); }
function drawPal() { const it = palItems(); palSel = Math.min(palSel, Math.max(0, it.length - 1)); $("#pal-list").innerHTML = it.map(([n, k], i) => `<li class="${i === palSel ? "on" : ""}" data-i="${i}">${esc(n)}<kbd>${esc(k)}</kbd></li>`).join(""); $$("#pal-list li").forEach((li) => li.onclick = () => { closePalette(); it[+li.dataset.i][2](); }); }
$("#pal-q").oninput = () => { palSel = 0; drawPal(); };
$("#pal-q").onkeydown = (e) => { const it = palItems(); if (e.key === "ArrowDown") { palSel = (palSel + 1) % it.length; drawPal(); e.preventDefault(); } if (e.key === "ArrowUp") { palSel = (palSel - 1 + it.length) % it.length; drawPal(); e.preventDefault(); } if (e.key === "Enter" && it[palSel]) { closePalette(); it[palSel][2](); } if (e.key === "Escape") closePalette(); };
$("#palette").onclick = (e) => { if (e.target.id === "palette") closePalette(); };
$("#modal").onclick = (e) => { if (e.target.id === "modal" && !$(".orbit")) closeModal(); };
$("#btn-palette").onclick = openPalette;
$("#btn-tutor").onclick = toggleTutor;
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); }
  else if (e.ctrlKey && e.key === "Enter") { e.preventDefault(); check(); }
  else if (e.ctrlKey && e.key === ".") { e.preventDefault(); toggleTutor(); }
  else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "p") { e.preventDefault(); togglePreview(); }
  else if (e.ctrlKey && e.key.toLowerCase() === "l") { e.preventDefault(); $("#q").focus(); }
  else if (e.ctrlKey && e.key === "`") { e.preventDefault(); term.focus(); }
  else if (e.ctrlKey && e.key.toLowerCase() === "s") { e.preventDefault(); saveAll().then(() => toast("saved")); }
  else if (e.altKey && e.key === "ArrowRight") { e.preventDefault(); gotoStep(S.step + 1); }
  else if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); gotoStep(S.step - 1); }
});
window.addEventListener("focus", () => { if (S.lab) { refreshTree(0); syncFromDisk(); } });
window.addEventListener("beforeunload", () => { saveAll(); });

// ---------- start ----------
applyPrefs();
await loadState();
await loadChat();
await openLab(S.progress.current || S.labs[0]?.id || "01");
