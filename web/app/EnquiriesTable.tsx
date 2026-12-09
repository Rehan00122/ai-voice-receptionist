import { connection } from "next/server";
import { db } from "@/lib/db";

type Intake = {
  id: number;
  created_at: Date;
  name: string;
  matter_type: string;
  city: string | null;
  booked_slot: Date | null;
  status: string;
  summary: string | null;
};

const fmt = (d: Date) =>
  d.toLocaleString("en-US", { timeZone: "America/Denver", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

// StatusBadge table from the design system: status colours never follow the theme
const tone: Record<string, string> = { new: "amber", "consult booked": "blue", contacted: "cyan" };

async function load() {
  await connection();
  const { rows } = await db.query<Intake>(
    "SELECT id, created_at, name, matter_type, city, booked_slot, status, summary FROM intakes ORDER BY created_at DESC"
  );
  return rows;
}

export async function NewCount() {
  const rows = await load();
  return (
    <div className="stat">
      <div className="stat-label">New tonight</div>
      <div className="stat-value">{rows.filter((r) => r.status === "New").length}</div>
    </div>
  );
}

export default async function EnquiriesTable({ compact = false }: { compact?: boolean }) {
  const rows = await load();
  return (
    <div className="card">
      <table>
        <thead>
          <tr>
            <th>Received</th><th>Name</th><th>Matter</th>{!compact && <th>City</th>}<th>Consultation</th><th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.status === "New" ? "fresh" : ""}>
              <td>{fmt(r.created_at)}</td>
              <td><strong>{r.name}</strong>{r.summary && <div className="sum">{r.summary}</div>}</td>
              <td>{r.matter_type}</td>
              {!compact && <td>{r.city ?? "—"}</td>}
              <td>{r.booked_slot ? fmt(r.booked_slot) : "—"}</td>
              <td><span className={`pill tone-${tone[r.status.toLowerCase()] ?? "muted"}`}>{r.status}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
