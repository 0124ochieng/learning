// The course. Each exercise has a solution that test.mjs runs through the checker.
// Choice exercises: options, answer (index) and a reason for every option.
export const LESSONS = [
  {
    id: "1", title: "Looking inside a table", goal: "Choose a table and the columns you want to see.",
    teach: `<p>A database is a filing cabinet. Each drawer is a <b>table</b>. Inside, each <b>row</b> is one record (one client), and each <b>column</b> is one detail about it (the phone number).</p>
<p>You ask for things with two words:</p>
<ul><li><b>SELECT</b>: which columns do I want?</li><li><b>FROM</b>: which table are they in?</li></ul>
<p>Put a comma <b>between</b> columns, but never after the last one. A star <code>*</code> means "every column".</p>`,
    example: "SELECT name, town FROM clients",
    exercises: [
      { id: "1a", ask: "Show <b>everything</b> in the <code>vehicles</code> table.", solution: "SELECT * FROM vehicles", hints: ["The star means every column.", "SELECT * FROM ..."], note: "You now know how to open any drawer. On a system you've never seen, this is always the first thing to do." },
      { id: "1b", ask: "Show the <b>name</b> and <b>phone</b> of every client.", solution: "SELECT name, phone FROM clients", hints: ["Two columns, with a comma between them.", "SELECT name, ... FROM clients"], note: "Asking only for what you need is faster, and it avoids showing private details to people who don't need them." },
      { id: "1c", ask: "Show the <b>plate</b> and number of <b>seats</b> for every vehicle.", solution: "SELECT plate, seats FROM vehicles", hints: ["Look at the vehicles table on the right for the column names."] },
      { id: "1d", ask: "This query gives an error. <b>Fix it.</b>", starter: "SELECT id, destination, FROM bookings", solution: "SELECT id, destination FROM bookings", hints: ["Press Run and read the error. It says near \"FROM\", so look just before FROM.", "The last column must not have a comma after it."], note: "The most common typo in SQL. \"Near X\" means look just before X." },
    ],
  },
  {
    id: "2", title: "Only the rows you want", goal: "Filter with WHERE.",
    teach: `<p><b>WHERE</b> keeps only the rows that match. It goes after the table name.</p>
<table class="mini"><tr><td><code>=</code></td><td>is equal to</td></tr><tr><td><code>!=</code></td><td>is not</td></tr><tr><td><code>&gt;</code> <code>&lt;</code></td><td>more than, less than</td></tr><tr><td><code>&gt;=</code> <code>&lt;=</code></td><td>at least, at most</td></tr></table>
<p><b>Text goes in single quotes, numbers don't.</b> Without quotes, the database thinks your word is the name of a column.</p>`,
    example: "SELECT id, destination, total FROM bookings WHERE destination = 'Kisumu'",
    exercises: [
      { id: "2a", ask: "Show the <b>id</b> and <b>destination</b> of every booking for <b>vehicle 5</b>.", solution: "SELECT id, destination FROM bookings WHERE vehicle_id = 5", hints: ["Which column in bookings holds the vehicle's number?", "... WHERE vehicle_id = 5"] },
      { id: "2b", ask: "Show the <b>id</b> and <b>total</b> of every <b>cancelled</b> booking.", solution: "SELECT id, total FROM bookings WHERE status = 'cancelled'", hints: ["cancelled is a word, so it needs single quotes.", "... WHERE status = 'cancelled'"], note: "cancelled isn't a table or a column. It's a value written in the status column." },
      { id: "2c", ask: "Show the <b>id</b> and <b>total</b> of bookings worth <b>more than 15,000</b>.", solution: "SELECT id, total FROM bookings WHERE total > 15000", hints: ["Write numbers without commas: 15000."] },
      { id: "2d", ask: "Show the <b>id</b> and <b>status</b> of every booking that is <b>not</b> cancelled.", solution: "SELECT id, status FROM bookings WHERE status != 'cancelled'", hints: ["!= means \"is not\"."], note: "You'll use this filter all the time. Forgetting it is why reports say \"36\" when the truth is \"34\"." },
    ],
  },
  {
    id: "3", title: "Two conditions at once", goal: "Combine conditions with AND and OR.",
    teach: `<ul><li><b>AND</b>: both must be true, so you get <b>fewer</b> rows.</li><li><b>OR</b>: either one is enough, so you get <b>more</b> rows.</li></ul>
<p>With OR, repeat the column: <code>status = 'booked' OR status = 'completed'</code>.</p>
<p>Dates are stored as <code>'2026-12-01'</code>, year first. That's on purpose: in this order, <code>&gt;</code> and <code>&lt;</code> work on dates too.</p>`,
    example: "SELECT id, destination, status FROM bookings WHERE destination = 'Kitale' AND status = 'completed'",
    exercises: [
      { id: "3a", ask: "Show the <b>id</b> and <b>total</b> of <b>completed</b> trips to <b>Nairobi</b>.", solution: "SELECT id, total FROM bookings WHERE destination = 'Nairobi' AND status = 'completed'", hints: ["Two conditions joined by AND.", "WHERE destination = 'Nairobi' AND ..."] },
      { id: "3b", ask: "Show the <b>id</b> and <b>destination</b> of trips to <b>Nakuru or Kisumu</b>.", solution: "SELECT id, destination FROM bookings WHERE destination = 'Nakuru' OR destination = 'Kisumu'", hints: ["Write the column name on both sides of OR."] },
      { id: "3c", ask: "Show the <b>id</b> and <b>trip_date</b> of every trip from <b>1 December 2026</b> onwards.", solution: "SELECT id, trip_date FROM bookings WHERE trip_date >= '2026-12-01'", hints: ["\"Onwards\" includes the day itself, so use >=.", "Dates go in quotes, year first."] },
      { id: "3d", kind: "choice", starter: "SELECT id, destination FROM bookings\nWHERE destination = 'Nakuru' AND destination = 'Kisumu'", ask: "You want trips that went to Nakuru and trips that went to Kisumu. You write <code>WHERE destination = 'Nakuru' AND destination = 'Kisumu'</code>. What do you get?", options: ["All the trips to both towns", "Nothing at all", "An error"], answer: 1, why: ["No. AND is checked one row at a time, and one trip can't have two destinations.", "Right. AND checks each row by itself, and no single trip has two destinations. In speech we say \"and\", but here you need OR.", "No. It's valid SQL, so it runs happily. It just finds nothing."] },
    ],
  },
  {
    id: "4", title: "Sorting and the top few", goal: "Sort with ORDER BY and cut with LIMIT.",
    teach: `<ul><li><b>ORDER BY total</b>: smallest first</li><li><b>ORDER BY total DESC</b>: biggest first</li><li><b>LIMIT 5</b>: only the first 5 rows</li></ul>
<p>DESC only means "biggest first". On its own, it means nothing: it must follow <code>ORDER BY</code> and a column.</p>
<p>The order never changes: <code>SELECT</code>, <code>FROM</code>, <code>WHERE</code>, <code>ORDER BY</code>, <code>LIMIT</code>.</p>`,
    example: "SELECT id, total FROM bookings ORDER BY total LIMIT 3",
    exercises: [
      { id: "4a", ask: "Show the <b>id</b> and <b>total</b> of the <b>3 most expensive</b> bookings, biggest first.", solution: "SELECT id, total FROM bookings ORDER BY total DESC LIMIT 3", ordered: true, hints: ["Sort by total, biggest first, then keep 3.", "... ORDER BY total DESC LIMIT 3"] },
      { id: "4b", ask: "Show the <b>id</b>, <b>trip_date</b> and <b>destination</b> of all trips still <b>booked</b>, the soonest first.", solution: "SELECT id, trip_date, destination FROM bookings WHERE status = 'booked' ORDER BY trip_date", ordered: true, hints: ["Filter first with WHERE, then sort.", "The soonest date is the smallest, so you don't need DESC."], note: "That's the office's to-do list for the week, in one line." },
      { id: "4c", ask: "Show the <b>id</b> and <b>total</b> of the single <b>cheapest completed</b> trip.", solution: "SELECT id, total FROM bookings WHERE status = 'completed' ORDER BY total LIMIT 1", ordered: true, hints: ["LIMIT 1 keeps only the first row."] },
      { id: "4d", kind: "choice", starter: "SELECT id, total FROM bookings DESC LIMIT 5", ask: "You run <code>SELECT id, total FROM bookings DESC LIMIT 5</code>. It shows 5 rows and <b>no error</b>. What's wrong?", options: ["Nothing, those are the 5 biggest", "It isn't sorted at all", "It should say LIMIT 1"], answer: 1, why: ["No. Run it and look at the totals: they aren't in order.", "Right. Without ORDER BY, the database ignores what you meant. No error doesn't mean the right answer.", "No. LIMIT works fine. The sorting is what's missing."] },
    ],
  },
  {
    id: "5", title: "Counting and adding up", goal: "Let the database do the maths.",
    teach: `<table class="mini"><tr><td><code>COUNT(*)</code></td><td>how many rows</td></tr><tr><td><code>SUM(total)</code></td><td>add them up</td></tr><tr><td><code>AVG(total)</code></td><td>the average</td></tr><tr><td><code>MIN(total)</code> <code>MAX(total)</code></td><td>the smallest and biggest</td></tr></table>
<p>These squash many rows into <b>one</b> answer. WHERE still works, and it filters <b>before</b> the counting.</p>`,
    example: "SELECT COUNT(*), SUM(amount) FROM payments",
    exercises: [
      { id: "5a", ask: "<b>How many</b> clients are there?", solution: "SELECT COUNT(*) FROM clients", must: "count", mustMsg: "That's the right number, but let the database count: use COUNT(*).", hints: ["SELECT COUNT(*) FROM ..."] },
      { id: "5b", ask: "<b>How many</b> bookings are completed, and what are they worth <b>in total</b>? Show both in one query.", solution: "SELECT COUNT(*), SUM(total) FROM bookings WHERE status = 'completed'", hints: ["You can ask for two things, with a comma between them.", "SELECT COUNT(*), SUM(total) FROM bookings WHERE ..."], note: "You were asked exactly this about the real Bolt's, and now you can answer it." },
      { id: "5c", ask: "How much money has come in by <b>M-Pesa</b>? Use the <code>payments</code> table.", solution: "SELECT SUM(amount) FROM payments WHERE method = 'M-Pesa'", hints: ["Add up the amount column, only where the method is M-Pesa."] },
      { id: "5d", kind: "choice", starter: "SELECT COUNT(*) FROM bookings", ask: "The owner asks: \"How many trips did we actually do?\" You run <code>SELECT COUNT(*) FROM bookings</code> and say <b>20</b>. Is that right?", options: ["Yes, there are 20 bookings", "No, it counts cancelled and future trips too", "No, COUNT only works on payments"], answer: 1, why: ["There are 20 bookings, but that isn't what the owner asked.", "Right. Only 13 are completed. The query was correct, but it answered a different question.", "No. COUNT works on any table."] },
    ],
  },
  {
    id: "6", title: "Totals for each group", goal: "Break a total down with GROUP BY.",
    teach: `<p>SUM gives one total for everything. <b>GROUP BY</b> gives one total <b>for each</b> thing.</p>
<p>Listen for the word <b>"each"</b> or <b>"per"</b>. "Money per car" means <code>GROUP BY vehicle_id</code>.</p>
<p>Picture sorting receipts into piles, one pile per car, then adding up each pile. Show the column you grouped by, or you won't know which pile is which.</p>
<p>It goes after WHERE and before ORDER BY.</p>`,
    example: "SELECT method, SUM(amount) FROM payments GROUP BY method",
    exercises: [
      { id: "6a", ask: "How many bookings are there for <b>each status</b>? Show the <b>status</b> and the <b>count</b>.", solution: "SELECT status, COUNT(*) FROM bookings GROUP BY status", hints: ["\"Each status\" means GROUP BY status.", "SELECT status, COUNT(*) FROM bookings GROUP BY ..."] },
      { id: "6b", ask: "How many bookings went to <b>each destination</b>? Show the <b>destination</b> and the <b>count</b>.", solution: "SELECT destination, COUNT(*) FROM bookings GROUP BY destination", hints: ["The same shape as the last one, with a different column."] },
      { id: "6c", ask: "How much is <b>each vehicle</b> worth in bookings? Show <b>vehicle_id</b> and the <b>sum</b>, <b>without cancelled</b> bookings, the highest first.", solution: "SELECT vehicle_id, SUM(total) FROM bookings WHERE status != 'cancelled' GROUP BY vehicle_id ORDER BY SUM(total) DESC", ordered: true, hints: ["The order is: WHERE, GROUP BY, ORDER BY.", "You can sort by SUM(total) DESC."], note: "This tells an owner which car to service first. But \"vehicle 5\" means nothing to them. You'll fix that in the next two lessons." },
    ],
  },
  {
    id: "7", title: "Following the number", goal: "Understand what JOIN does by doing it by hand first.",
    teach: `<p>Booking 9 doesn't say "Chebet Tours". It says <code>client_id: 3</code>. It's a note that means <b>"see client number 3"</b>.</p>
<p>Why not write the name in the booking? Because when a client changes phone number, you'd have to fix it in every booking. Store it once, and point to it.</p>
<p>First, you'll follow the numbers <b>by hand</b>. Then <b>JOIN</b> will do exactly the same for every row at once.</p>
<p class="rule"><code>JOIN vehicles ON vehicles.id = bookings.vehicle_id</code><br>Open the vehicles drawer too, and pair each booking with the car whose <b>id</b> matches the booking's <b>vehicle_id</b>.</p>`,
    example: "SELECT client_id, vehicle_id FROM bookings WHERE id = 1",
    exercises: [
      { id: "7a", ask: "<b>By hand, step 1.</b> Show the <b>client_id</b> and <b>vehicle_id</b> of booking <b>9</b>.", solution: "SELECT client_id, vehicle_id FROM bookings WHERE id = 9", hints: ["It's the same as the example, with a different booking."] },
      { id: "7b", ask: "<b>By hand, step 2.</b> You now have two numbers. Use the first one to show that client's <b>name</b>.", solution: "SELECT name FROM clients WHERE id = 3", hints: ["Look at the client_id you just got. Find that id in the clients table."] },
      { id: "7c", ask: "<b>By hand, step 3.</b> Use the second number to show that vehicle's <b>plate</b>.", solution: "SELECT plate FROM vehicles WHERE id = 5", hints: ["Find the vehicle_id from step 1 in the vehicles table."], note: "Three queries for one booking. With 250 bookings, that's 500 lookups. JOIN does them all in one go." },
      { id: "7d", ask: "<b>Now with JOIN.</b> Fill in the blank to show every booking with its car's plate.", starter: "SELECT bookings.id, vehicles.plate\nFROM bookings\nJOIN vehicles ON vehicles.id = bookings.____", solution: "SELECT bookings.id, vehicles.plate FROM bookings JOIN vehicles ON vehicles.id = bookings.vehicle_id", hints: ["Which column of a booking holds the car's number? You used it in step 1."], note: "You write table.column because both tables have an id, and the database needs to know which one you mean." },
      { id: "7e", ask: "Show each booking's <b>id</b> with its <b>client's name</b>. Change the car query above to use clients.", starter: "SELECT bookings.id, vehicles.plate\nFROM bookings\nJOIN vehicles ON vehicles.id = bookings.vehicle_id", solution: "SELECT bookings.id, clients.name FROM bookings JOIN clients ON clients.id = bookings.client_id", hints: ["Every \"vehicle\" becomes \"client\": the table, the ON line and the column you show.", "JOIN clients ON clients.id = bookings.client_id"], note: "Everyone does this: copy a JOIN that works, then change the names." },
    ],
  },
  {
    id: "8", title: "JOIN in real questions", goal: "Combine JOIN with everything you know, and spot a bad JOIN.",
    teach: `<p>After a JOIN, everything else works as before: WHERE, GROUP BY, ORDER BY and LIMIT, in the same order.</p>
<p>Need a third table? Add another JOIN line. One line for each table.</p>
<p class="rule"><b>Always check a JOIN.</b> There are 20 bookings. If you see 100 rows, or the same booking next to five different cars, the <code>ON</code> is missing or wrong.</p>`,
    example: "SELECT bookings.id, drivers.name\nFROM bookings\nJOIN drivers ON drivers.id = bookings.driver_id\nWHERE bookings.status = 'booked'",
    exercises: [
      { id: "8a", kind: "choice", starter: "SELECT bookings.id, plate\nFROM bookings\nJOIN vehicles", ask: "There are 20 bookings and 5 vehicles. You run <code>SELECT bookings.id, plate FROM bookings JOIN vehicles</code>, without ON. How many rows do you get?", options: ["20", "25", "100"], answer: 2, why: ["20 is what you'd get with the right ON. Without it, nothing says which car belongs to which booking.", "No. It doesn't add them together, it pairs them up.", "Right. Every booking is paired with every car: 20 × 5 = 100. No error, and completely wrong."] },
      { id: "8b", ask: "For trips still <b>booked</b>, show the <b>trip_date</b>, the client's <b>name</b> and the client's <b>phone</b>, the soonest first.", solution: "SELECT bookings.trip_date, clients.name, clients.phone FROM bookings JOIN clients ON clients.id = bookings.client_id WHERE bookings.status = 'booked' ORDER BY bookings.trip_date", ordered: true, hints: ["Start from the example and swap drivers for clients.", "SELECT bookings.trip_date, clients.name, clients.phone\nFROM bookings\nJOIN clients ON ...\nWHERE ...\nORDER BY ..."], note: "That's a reminder call list, ready to use." },
      { id: "8c", ask: "For trips still <b>booked</b>, show the booking's <b>id</b>, the client's <b>name</b> and the car's <b>plate</b>. You need <b>three tables</b>.", starter: "SELECT bookings.id, clients.name, vehicles.plate\nFROM bookings\nJOIN clients ON ____\nJOIN vehicles ON ____\nWHERE ____", solution: "SELECT bookings.id, clients.name, vehicles.plate FROM bookings JOIN clients ON clients.id = bookings.client_id JOIN vehicles ON vehicles.id = bookings.vehicle_id WHERE bookings.status = 'booked'", hints: ["You've written both ON lines already, in lesson 7."] },
      { id: "8d", ask: "How much is <b>each car</b> worth in bookings? Show the <b>plate</b> and the <b>sum</b>, <b>without cancelled</b> bookings, the highest first.", solution: "SELECT vehicles.plate, SUM(bookings.total) FROM bookings JOIN vehicles ON vehicles.id = bookings.vehicle_id WHERE bookings.status != 'cancelled' GROUP BY vehicles.id ORDER BY SUM(bookings.total) DESC", ordered: true, hints: ["It's lesson 6's last exercise, with a JOIN added to get the plate.", "SELECT vehicles.plate, SUM(bookings.total)\nFROM bookings\nJOIN vehicles ON ...\nWHERE ...\nGROUP BY vehicles.plate\nORDER BY SUM(bookings.total) DESC"], note: "Now the owner can read it. This is the kind of report clients pay for." },
    ],
  },
  {
    id: "9", title: "Who still owes money?", goal: "Find what's missing with LEFT JOIN.",
    teach: `<p>A normal JOIN drops rows with no match. A booking with <b>no payments</b> would vanish, and that's exactly the client who owes you the most!</p>
<p><b>LEFT JOIN</b> keeps every row of the first table, even with nothing to pair it with. The empty side shows <code>null</code>, which means "nothing here".</p>
<ul><li><code>IS NULL</code> finds the empty ones. (<code>= NULL</code> doesn't work.)</li><li><code>COALESCE(x, 0)</code> means "use x, or 0 if it's empty".</li><li><b>HAVING</b> is like WHERE, but it filters <b>after</b> the adding up.</li></ul>`,
    example: "SELECT bookings.id, payments.amount\nFROM bookings\nLEFT JOIN payments ON payments.booking_id = bookings.id",
    exercises: [
      { id: "9a", ask: "How much has been paid for <b>each booking</b>? Using only <code>payments</code>, show the <b>booking_id</b> and the <b>sum</b>.", solution: "SELECT booking_id, SUM(amount) FROM payments GROUP BY booking_id", hints: ["\"Each booking\" means GROUP BY booking_id."], note: "Some bookings were paid in two parts. And look: booking 11 isn't in this list at all." },
      { id: "9b", ask: "Which clients have <b>never booked</b>? Show their <b>name</b>.", starter: "SELECT clients.name\nFROM clients\nLEFT JOIN bookings ON bookings.client_id = clients.id\nWHERE ____", solution: "SELECT clients.name FROM clients LEFT JOIN bookings ON bookings.client_id = clients.id WHERE bookings.id IS NULL", hints: ["For a client with no booking, the whole booking side is null.", "WHERE bookings.id IS NULL"], note: "A marketing list: people who asked, but never travelled." },
      { id: "9c", ask: "How many bookings has <b>each vehicle</b> had, including cars with <b>none</b>? Show the <b>plate</b> and the <b>count</b>.", solution: "SELECT vehicles.plate, COUNT(bookings.id) FROM vehicles LEFT JOIN bookings ON bookings.vehicle_id = vehicles.id GROUP BY vehicles.id", hints: ["Start FROM vehicles, because you want to keep every vehicle.", "Use COUNT(bookings.id), not COUNT(*). COUNT(*) would count the empty row as 1."], note: "The Prado has 0 trips. A normal JOIN would have hidden an expensive car that earns nothing." },
      { id: "9d", ask: "<b>The big one.</b> Show the <b>id</b> and <b>balance</b> (the total minus what's been paid) of every booking that <b>isn't cancelled</b> and still owes money.", starter: "SELECT bookings.id,\n  bookings.total - COALESCE(SUM(payments.amount), 0) AS balance\nFROM bookings\n____ payments ON payments.booking_id = bookings.id\nWHERE ____\nGROUP BY bookings.id\nHAVING balance > 0", solution: "SELECT bookings.id, bookings.total - COALESCE(SUM(payments.amount), 0) AS balance FROM bookings LEFT JOIN payments ON payments.booking_id = bookings.id WHERE bookings.status != 'cancelled' GROUP BY bookings.id HAVING balance > 0", hints: ["Bookings with no payments must stay in the list. Which kind of JOIN keeps them?", "LEFT JOIN, then WHERE bookings.status != 'cancelled'"], note: "This is the idea behind the Pending Balances card on your Bolt's dashboard. AS balance just gives the result a name." },
    ],
  },
  {
    id: "10", title: "Changing data safely", goal: "Add, change and cancel records without a disaster.",
    teach: `<ul><li><b>INSERT</b> adds a row: <code>INSERT INTO table (columns) VALUES (values)</code></li><li><b>UPDATE</b> changes rows: <code>UPDATE table SET column = value WHERE ...</code></li><li><b>DELETE</b> removes rows: <code>DELETE FROM table WHERE ...</code></li></ul>
<p class="danger"><b>UPDATE and DELETE without WHERE change every row in the table.</b> There's no undo button. Before you run one on real data, run a SELECT with the same WHERE first, to see exactly which rows you'll hit.</p>
<p>Here, every query runs on a fresh copy, so break whatever you like.</p>`,
    example: "UPDATE vehicles SET seats = 5 WHERE id = 1",
    exercises: [
      { id: "10a", ask: "Add a client: name <b>Joy Chepkoech</b>, phone <b>0700 000 109</b>, town <b>Iten</b>.", solution: "INSERT INTO clients (name, phone, town) VALUES ('Joy Chepkoech', '0700 000 109', 'Iten')", show: "clients", hints: ["Leave out the id: the database gives the next number by itself.", "INSERT INTO clients (name, phone, town) VALUES ('...', '...', '...')"], note: "The database gave them id 9. Phone numbers are stored as text, because a number would lose the 0 at the front." },
      { id: "10b", ask: "<b>Amina Yusuf</b> (client <b>1</b>) has a new phone number: <b>0711 222 333</b>. Update it.", solution: "UPDATE clients SET phone = '0711 222 333' WHERE id = 1", show: "clients", hints: ["UPDATE clients SET phone = '...' WHERE ..."], note: "One change, and all of Amina's bookings show the new number, because they only point to client 1." },
      { id: "10c", kind: "choice", starter: "UPDATE clients SET phone = '0711 222 333'", ask: "Someone in the office runs <code>UPDATE clients SET phone = '0711 222 333'</code>. What happens?", options: ["An error, because WHERE is missing", "Only the first client changes", "Every client now has the same phone number"], answer: 2, why: ["Sadly not. The database assumes you meant it.", "No. It changes every row it finds, and there's nothing to stop it.", "Right. Every real number is gone, and only a backup can bring them back. This is why backups matter, and why staff use your app, not the database."] },
      { id: "10d", ask: "The client of booking <b>19</b> called to cancel. <b>Don't delete it:</b> change its <b>status</b> to <b>cancelled</b>.", solution: "UPDATE bookings SET status = 'cancelled' WHERE id = 19", show: "bookings", hints: ["UPDATE bookings SET status = '...' WHERE ..."], note: "Good systems rarely delete business records. They mark them, so you can still see what happened and who did it." },
    ],
  },
];

export const FINAL = [
  "How many bookings are <b>completed</b>, and what are they worth in total?",
  "Show the last 5 bookings with the <b>client's name</b>.",
  "How much has <b>each car</b> earned, without cancelled bookings? Highest first, with the plate.",
];
