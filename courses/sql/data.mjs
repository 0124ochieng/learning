// The practice database: a mini Bolt's, small enough to check answers by eye.
// Every query runs on a fresh in-memory copy, so nothing can be broken.
import { DatabaseSync } from "node:sqlite";

const SCHEMA = `
CREATE TABLE clients  (id INTEGER PRIMARY KEY, name TEXT, phone TEXT, town TEXT);
CREATE TABLE vehicles (id INTEGER PRIMARY KEY, plate TEXT, name TEXT, seats INTEGER, fuel TEXT);
CREATE TABLE drivers  (id INTEGER PRIMARY KEY, name TEXT, phone TEXT, daily_rate INTEGER);
CREATE TABLE bookings (id INTEGER PRIMARY KEY, client_id INTEGER, vehicle_id INTEGER, driver_id INTEGER, destination TEXT, trip_date TEXT, passengers INTEGER, total INTEGER, status TEXT);
CREATE TABLE payments (id INTEGER PRIMARY KEY, booking_id INTEGER, amount INTEGER, method TEXT, paid_on TEXT);`;

const ROWS = {
  clients: [
    [1, "Amina Yusuf", "0700 000 101", "Eldoret"], [2, "Brian Kiptoo", "0700 000 102", "Eldoret"],
    [3, "Chebet Tours Ltd", "0700 000 103", "Iten"], [4, "Daniel Mwangi", "0700 000 104", "Nakuru"],
    [5, "Esther Wafula", "0700 000 105", "Kitale"], [6, "Farah Omar", "0700 000 106", "Eldoret"],
    [7, "Grace Achieng", "0700 000 107", "Kisumu"], [8, "Hassan Noor", "0700 000 108", "Eldoret"],
  ],
  vehicles: [
    [1, "KDA 101A", "Nissan Note", 4, "Petrol"], [2, "KDB 202B", "Toyota Wish", 6, "Petrol"],
    [3, "KDC 303C", "Toyota Noah", 7, "Petrol"], [4, "KDD 404D", "Toyota Prado", 6, "Diesel"],
    [5, "KDE 505E", "Nissan Van", 13, "Diesel"],
  ],
  drivers: [
    [1, "John Kiprotich", "0700 000 201", 2500], [2, "Peter Otieno", "0700 000 202", 2000],
    [3, "Mary Njeri", "0700 000 203", 2200], [4, "Samuel Barasa", "0700 000 204", 2000],
  ],
  bookings: [
    [1, 1, 5, 1, "Nairobi", "2026-11-02", 8, 18500, "completed"],
    [2, 2, 1, 2, "Kisumu", "2026-11-03", 2, 6200, "completed"],
    [3, 3, 3, 3, "Nakuru", "2026-11-05", 4, 8900, "completed"],
    [4, 1, 1, 2, "Kitale", "2026-11-07", 1, 4100, "cancelled"],
    [5, 4, 5, 1, "Mombasa", "2026-11-09", 10, 42000, "completed"],
    [6, 5, 2, 4, "Nairobi", "2026-11-12", 3, 10400, "completed"],
    [7, 2, 3, 3, "Nairobi", "2026-11-14", 5, 12800, "completed"],
    [8, 6, 1, 2, "Nakuru", "2026-11-15", 2, 7300, "cancelled"],
    [9, 3, 5, 1, "Nairobi", "2026-11-18", 9, 19200, "completed"],
    [10, 7, 2, 4, "Kisumu", "2026-11-20", 4, 6800, "completed"],
    [11, 4, 3, 3, "Kisumu", "2026-11-23", 4, 7500, "completed"],
    [12, 1, 5, 1, "Naivasha", "2026-11-27", 7, 16700, "completed"],
    [13, 5, 1, 2, "Kitale", "2026-12-01", 2, 4300, "completed"],
    [14, 6, 2, 4, "Nairobi", "2026-12-04", 3, 10900, "completed"],
    [15, 2, 5, 1, "Nairobi", "2026-12-08", 8, 18900, "completed"],
    [16, 7, 3, 3, "Nakuru", "2026-12-11", 6, 9100, "cancelled"],
    [17, 1, 1, 2, "Nairobi", "2026-12-23", 2, 10100, "booked"],
    [18, 3, 5, 1, "Mombasa", "2026-12-20", 10, 43500, "booked"],
    [19, 4, 2, 4, "Kitale", "2026-12-18", 2, 4600, "booked"],
    [20, 5, 3, 3, "Nairobi", "2026-12-22", 5, 13200, "booked"],
  ],
  payments: [
    [1, 1, 18500, "M-Pesa", "2026-11-02"], [2, 2, 6200, "Cash", "2026-11-03"], [3, 3, 8900, "M-Pesa", "2026-11-05"],
    [4, 5, 20000, "Bank", "2026-11-06"], [5, 5, 22000, "M-Pesa", "2026-11-09"], [6, 6, 10400, "M-Pesa", "2026-11-12"],
    [7, 7, 8000, "Cash", "2026-11-14"], [8, 9, 19200, "Bank", "2026-11-18"], [9, 10, 6800, "M-Pesa", "2026-11-20"],
    [10, 12, 8000, "M-Pesa", "2026-11-25"], [11, 12, 8700, "M-Pesa", "2026-11-27"], [12, 13, 4300, "Cash", "2026-12-01"],
    [13, 14, 10900, "M-Pesa", "2026-12-04"], [14, 15, 10000, "Bank", "2026-12-08"], [15, 17, 5000, "M-Pesa", "2026-12-16"],
    [16, 18, 20000, "Bank", "2026-12-15"], [17, 20, 6600, "M-Pesa", "2026-12-14"],
  ],
};
export const TABLES = Object.keys(ROWS);

export function freshDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(SCHEMA);
  for (const [t, rows] of Object.entries(ROWS)) {
    const ins = db.prepare(`INSERT INTO ${t} VALUES (${rows[0].map(() => "?").join(",")})`);
    for (const r of rows) ins.run(...r);
  }
  return db;
}
export function runOn(db, sql) {
  const st = db.prepare(sql);
  const columns = st.columns().map((c) => c.name);
  if (!columns.length) return { columns, rows: [], changes: Number(st.run().changes) };
  st.setReturnArrays(true);
  return { columns, rows: st.all() };
}
export const dump = (db) => Object.fromEntries(TABLES.map((t) => [t, runOn(db, `SELECT * FROM ${t} ORDER BY id`)]));
