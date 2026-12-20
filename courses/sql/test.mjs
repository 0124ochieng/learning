// Proves every answer in the course is accepted, and that common mistakes aren't.
import assert from "node:assert/strict";
import { LESSONS } from "./lessons.mjs";
import { run, check } from "./check.mjs";
const ids = new Set();
for (const l of LESSONS) {
  assert(run(l.example).ok, `example ${l.id}`);
  for (const e of l.exercises) {
    assert(!ids.has(e.id)); ids.add(e.id);
    if (e.kind === "choice") { assert(e.why.length === e.options.length && e.options[e.answer]); continue; }
    const r = check(e, e.solution);
    assert(r.pass, `${e.id}: ${r.feedback ?? r.error}`);
    if (e.starter) assert(!check(e, e.starter).pass, `${e.id}: starter must not pass`);
    if (e.ordered && r.rows.length > 1) assert(new Set(r.rows.map((x) => JSON.stringify(x))).size === r.rows.length);
    if (process.argv[2]) console.log(e.id, JSON.stringify(r.rows.length ? r.rows : r.changes + " changed"));
  }
}
const ex = (id) => LESSONS.flatMap((l) => l.exercises).find((e) => e.id === id);
const help = (sql) => run(sql).help;
assert.match(help("SELECT id, ref, FROM bookings"), /comma just before FROM/);
assert.match(help("SELECT id FROM bookings WHERE status = cancelled"), /single quotes/);
assert.match(help("SELECT plate FROM bookings"), /No open table has a column called plate/);
assert.match(help("SELECT id FROM cancelled"), /no table called cancelled/);
assert.match(help("SELECT id FROM bookings JOIN vehicles"), /More than one open table/);
assert.match(run("SELECT id FROM bookings DESC LIMIT 5").warnings[0], /DESC without ORDER BY/);
assert.match(run("SELECT plate FROM bookings JOIN vehicles").warnings[0], /without ON/);
assert.equal(run("SELECT bookings.id, plate FROM bookings JOIN vehicles").rowCount, 100);
assert.match(run("UPDATE clients SET phone = '1'").warnings[0], /No WHERE/);
assert(!run("ATTACH 'x.db' AS x").ok); assert(!run("SELECT 1; DELETE FROM clients").ok); assert(!run("").ok);
assert(!check(ex("4a"), "SELECT id, total FROM bookings ORDER BY total LIMIT 3").pass);
assert(!check(ex("10b"), "UPDATE clients SET phone = '0711 222 333'").pass);
assert(check(ex("1b"), "select phone, name from clients;").pass, "column order and capitals don't matter");
assert(check(ex("8d"), "SELECT plate, SUM(total) FROM bookings b JOIN vehicles v ON b.vehicle_id = v.id WHERE status <> 'cancelled' GROUP BY plate ORDER BY 2 DESC").pass, "other correct ways pass");
console.log(`${ids.size} exercises in ${LESSONS.length} lessons: all good`);
