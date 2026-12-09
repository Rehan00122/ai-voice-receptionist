// Reset demo data between takes: recreate table + seed, and cancel upcoming demo bookings in Cal.com.
// Usage: npm run reset   (reads web/.env.local and the repo-root .env)
import { readFileSync } from "node:fs";
import pg from "pg";

const seed = new URL("../../seed/", import.meta.url);
const sql = ["schema.sql", "intakes.sql"].map((f) => readFileSync(new URL(f, seed), "utf8")).join("\n");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query(sql);
const { rows } = await client.query("SELECT count(*)::int AS n FROM intakes");
console.log(`Database reset: ${rows[0].n} seed enquiries`);
await client.end();

const { CALCOM_API_KEY: key, CALCOM_EVENT_TYPE_ID: eventTypeId } = process.env;
if (key && eventTypeId) {
  const h = { Authorization: `Bearer ${key}`, "cal-api-version": "2024-08-13", "Content-Type": "application/json" };
  const list = await (await fetch("https://api.cal.com/v2/bookings?status=upcoming&take=100", { headers: h })).json();
  const mine = (list.data || []).filter((b) => String(b.eventTypeId) === String(eventTypeId));
  for (const b of mine) await fetch(`https://api.cal.com/v2/bookings/${b.uid}/cancel`, { method: "POST", headers: h, body: JSON.stringify({ cancellationReason: "Demo reset" }) });
  console.log(`Cal.com: cancelled ${mine.length} demo booking(s)`);
} else console.log("Cal.com: skipped (CALCOM_API_KEY / CALCOM_EVENT_TYPE_ID not set)");
