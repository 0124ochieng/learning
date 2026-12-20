import { freshDb, runOn, dump, TABLES } from "./data.mjs";

const clean = (sql) => String(sql ?? "").replace(/--.*$/gm, "").trim().replace(/;\s*$/, "");
const noText = (sql) => sql.replace(/'[^']*'/g, "''"); // ignore words inside quotes

/** Turns a database error into one plain sentence about where to look. */
function explain(msg, sql) {
  let m;
  if (sql.includes("____")) return "Fill in the blank first: replace ____ with your answer.";
  if ((m = msg.match(/near "([^"]+)": syntax error/))) {
    const word = m[1];
    if (new RegExp(`,\\s*${word.replace(/\W/g, "\\$&")}`, "i").test(sql)) return `There's a comma just before ${word}. The last item in a list never has a comma after it.`;
    return `The database got confused at "${word}". Look at what comes just before it: a missing word, a stray comma, or the parts in the wrong order (SELECT, FROM, JOIN, WHERE, GROUP BY, ORDER BY, LIMIT).`;
  }
  if ((m = msg.match(/no such column: (.+)/))) {
    const c = m[1].replace(/ - should this.*/, "");
    if (new RegExp(`(=|LIKE|,|\\()\\s*["]?${c.replace(/\W/g, "\\$&")}`, "i").test(sql.split(/where|values|set/i).slice(1).join(" "))) return `The database thinks ${c} is a column. If it's a word you're searching for, put it in single quotes: '${c}'.`;
    return `No open table has a column called ${c}. Check the tables on the right for the exact name.`;
  }
  if ((m = msg.match(/no such table: (.+)/))) return `There's no table called ${m[1]}. The tables are: ${TABLES.join(", ")}.`;
  if ((m = msg.match(/ambiguous column name: (.+)/))) return `More than one open table has a column called ${m[1]}. Say which one you mean, like bookings.${m[1].replace(/.*\./, "")}.`;
  if (/incomplete input/.test(msg)) return "The query stops too early. Something is missing at the end, or a bracket isn't closed.";
  if (/unrecognized token/.test(msg)) return "There's a quote that opens but never closes, or a symbol SQL doesn't know.";
  if (/misuse of aggregate/.test(msg)) return "COUNT, SUM and AVG can't go inside WHERE. To filter after adding up, use HAVING.";
  return "Read the message below: it usually names the word that caused the problem.";
}

/** Queries that run without an error but probably don't mean what was intended. */
function warnings(sql) {
  const s = noText(sql); const w = [];
  if (/\bdesc\b/i.test(s) && !/\border\s+by\b/i.test(s)) w.push("You used DESC without ORDER BY. The database needs to know what to sort by, so this result isn't sorted.");
  if (/\bjoin\b/i.test(s) && !/\b(on|using)\b/i.test(s)) w.push("You joined two tables without ON, so every row was paired with every other row. Tell it how they match.");
  if (/^\s*(update|delete)\b/i.test(s) && !/\bwhere\b/i.test(s)) w.push("No WHERE! On a real system, this would have changed every row in the table.");
  return w;
}

export function run(raw) {
  const sql = clean(raw);
  if (!sql) return { ok: false, help: "Type a query first.", error: "" };
  if (noText(sql).includes(";")) return { ok: false, help: "Run one query at a time. Remove everything after the first semicolon.", error: "" };
  if (!/^\s*(select|with|insert|update|delete)\b/i.test(sql)) return { ok: false, help: "Start with SELECT (or INSERT, UPDATE or DELETE in the last lesson).", error: "" };
  const db = freshDb();
  try {
    const r = runOn(db, sql);
    return { ok: true, ...r, rowCount: r.rows.length, rows: r.rows.slice(0, 200), all: r.rows, warnings: warnings(sql), after: r.changes === undefined ? undefined : dump(db) };
  } catch (e) { return { ok: false, error: e.message, help: explain(e.message, sql) }; }
  finally { db.close(); }
}

const cell = (v) => (typeof v === "number" ? String(Math.round(v * 100) / 100) : String(v));
const rowKey = (r) => r.map(cell).sort().join("\u0001"); // column order doesn't matter
export function check(ex, raw) {
  const got = run(raw);
  if (!got.ok) return { ...got, pass: false };
  const want = run(ex.solution);
  const { all, after, ...shown } = got;
  const fail = (feedback) => ({ ...shown, pass: false, feedback });
  if (want.after) {
    if (!after) return fail("This exercise changes data, so it needs INSERT, UPDATE or DELETE.");
    for (const t of TABLES) if (JSON.stringify(after[t].rows) !== JSON.stringify(want.after[t].rows)) return fail(`It ran and changed ${got.changes} row${got.changes === 1 ? "" : "s"}, but the ${t} table isn't how it should be yet. Check the values, and which rows you picked.`);
    return { ...shown, pass: true, after: ex.show ? after[ex.show] : undefined };
  }
  if (after) return fail("This one only asks a question. Use SELECT.");
  if (got.columns.length !== want.columns.length) return fail(`You're showing ${got.columns.length} column${got.columns.length === 1 ? "" : "s"}, but the question asks for ${want.columns.length}.`);
  if (all.length !== want.all.length) return fail(all.length > want.all.length ? `Too many rows: you got ${all.length}, and the answer has ${want.all.length}. What should be filtered out or matched better?` : `Too few rows: you got ${all.length}, and the answer has ${want.all.length}. Is a condition too strict, or is something missing?`);
  const a = all.map(rowKey), b = want.all.map(rowKey);
  if ([...a].sort().join("\n") !== [...b].sort().join("\n")) return fail("The right number of rows, but some values are different. Compare your columns and conditions with the question.");
  if (ex.ordered && a.join("\n") !== b.join("\n")) return fail("The right rows, but in the wrong order. Check ORDER BY, and whether you need DESC.");
  if (ex.must && !new RegExp(ex.must, "i").test(noText(clean(raw)))) return fail(ex.mustMsg);
  return { ...shown, pass: true };
}
