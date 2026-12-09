// Booking falls back to LAWYER_EMAIL when the caller's email is missing, garbled or a demo address (example.com, *.test), so a call never fails on email.
// Builds the two Demo 01 n8n workflows and creates/updates them on your n8n by name.
// Usage (from repo root): node --env-file=.env n8n/push.mjs [--activate]
// Credentials are looked up by these exact names in n8n; create them in the n8n UI first.
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";

const CRED = { postgres: "HP Postgres (Supabase)", cal: "HP Cal.com", resend: "HP Resend" };
const env = process.env;
const BASE = (env.N8N_BASE_URL || "").replace(/\/$/, "");
if (!BASE || !env.N8N_API_KEY) throw new Error("Set N8N_BASE_URL and N8N_API_KEY in .env");

const api = async (method, path, body) => {
  const r = await fetch(`${BASE}/api/v1${path}`, {
    method,
    headers: { "X-N8N-API-KEY": env.N8N_API_KEY, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
};

const creds = (await api("GET", "/credentials?limit=100")).data;
const cred = (name, type) => {
  const c = creds.find((c) => c.name === name);
  if (!c) console.warn(`! credential "${name}" not found: node left unconfigured`);
  return c ? { [type]: { id: c.id, name: c.name } } : undefined;
};

const node = (name, type, typeVersion, position, parameters, extra = {}) => ({ id: randomUUID(), name, type, typeVersion, position, parameters, ...extra });
const code = (name, position, jsCode) => node(name, "n8n-nodes-base.code", 2, position, { jsCode });
const calHeaders = (version) => ({ sendHeaders: true, headerParameters: { parameters: [{ name: "cal-api-version", value: version }] } });
const link = (pairs) => {
  const c = {};
  for (const [from, to, outIndex = 0] of pairs) {
    c[from] ??= { main: [] };
    while (c[from].main.length <= outIndex) c[from].main.push([]);
    c[from].main[outIndex].push({ node: to, type: "main", index: 0 });
  }
  return c;
};

const EVENT_TYPE_ID = Number(env.CALCOM_EVENT_TYPE_ID) || 0;
const TZ = "America/Denver";

// ---------- Workflow 1: tool calls from Vapi ----------
const tools = {
  name: "Demo01 · Harbor & Pine · Vapi tools",
  nodes: [
    node("Vapi tool call", "n8n-nodes-base.webhook", 2, [0, 300], { httpMethod: "POST", path: "hp-tools", responseMode: "responseNode", options: {} }, { webhookId: randomUUID() }),
    code("Parse tool call", [220, 300], `
const m = $json.body.message ?? {};
const tc = (m.toolCallList ?? m.toolCalls ?? [])[0];
if (!tc) throw new Error('No tool call in payload');
let args = tc.function?.arguments ?? {};
if (typeof args === 'string') args = JSON.parse(args || '{}');
return [{ json: { name: tc.function.name, toolCallId: tc.id, callId: m.call?.id ?? null, args } }];`),
    node("Which tool", "n8n-nodes-base.switch", 3.2, [440, 300], {
      mode: "expression", numberOutputs: 3,
      output: "={{ ['check_availability','book_consultation','save_intake'].indexOf($json.name) }}",
    }),
    // check_availability
    node("Cal.com slots", "n8n-nodes-base.httpRequest", 4.2, [680, 100], {
      method: "GET", url: "https://api.cal.com/v2/slots",
      authentication: "genericCredentialType", genericAuthType: "httpHeaderAuth",
      sendQuery: true,
      queryParameters: { parameters: [
        { name: "eventTypeId", value: String(EVENT_TYPE_ID) },
        { name: "start", value: "={{ $now.plus({days: 1}).toISODate() }}" },
        { name: "end", value: "={{ $now.plus({days: 8}).toISODate() }}" },
        { name: "timeZone", value: TZ },
      ] },
      ...calHeaders("2024-09-04"), options: {},
    }, { credentials: cred(CRED.cal, "httpHeaderAuth") }),
    code("Pick two slots", [900, 100], `
// First slot from 10 AM on each of the next two days that have slots, so the AI can say "Tuesday or Wednesday".
const days = $json.data ?? {};
const picks = [];
for (const day of Object.keys(days).sort()) {
  const s = days[day].map(x => x.start).find(t => new Date(t).toLocaleString('en-US', { timeZone: '${TZ}', hour: 'numeric', hour12: false }) >= 10) ?? days[day][0]?.start;
  if (s) picks.push(s);
  if (picks.length === 2) break;
}
const say = t => new Date(t).toLocaleString('en-US', { timeZone: '${TZ}', weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const result = picks.length
  ? picks.map((t, i) => 'Option ' + (i + 1) + ': ' + say(t) + ' Mountain Time (slot ' + t + ')').join('. ')
  : 'No free slots found this week. Tell the caller an attorney will call them tomorrow to arrange a time.';
return [{ json: { toolCallId: $('Parse tool call').first().json.toolCallId, result } }];`),
    // book_consultation
    node("Cal.com booking", "n8n-nodes-base.httpRequest", 4.2, [680, 300], {
      method: "POST", url: "https://api.cal.com/v2/bookings",
      authentication: "genericCredentialType", genericAuthType: "httpHeaderAuth",
      ...calHeaders("2024-08-13"),
      sendBody: true, specifyBody: "json",
      jsonBody: `={{ JSON.stringify({ start: new Date($json.args.slot).toISOString(), eventTypeId: ${EVENT_TYPE_ID}, attendee: { name: $json.args.name, email: (/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test($json.args.email || '') && !/@(example\\.(com|org|net)|[^@]*\\.test)$/i.test($json.args.email) ? $json.args.email : ${JSON.stringify(env.LAWYER_EMAIL || '')}), timeZone: '${TZ}', language: 'en' }, bookingFieldsResponses: { notes: 'Booked by AI assistant after hours. Phone: ' + ($json.args.phone || 'n/a') } }) }}`,
      options: {},
    }, { credentials: cred(CRED.cal, "httpHeaderAuth"), onError: "continueRegularOutput" }),
    code("Booking result", [900, 300], `
const ok = $json.status === 'success';
const t = $('Parse tool call').first().json.args.slot;
const say = new Date(t).toLocaleString('en-US', { timeZone: '${TZ}', weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
return [{ json: { toolCallId: $('Parse tool call').first().json.toolCallId,
  result: ok ? 'Booked for ' + say + ' Mountain Time. A confirmation email is on its way.' : 'Booking failed, that slot may be gone. Call check_availability again and offer the new options.' } }];`),
    // save_intake
    node("Save intake", "n8n-nodes-base.postgres", 2.5, [680, 500], {
      operation: "executeQuery",
      query: `INSERT INTO intakes (name, phone, email, matter_type, accident_date, city, injured, represented, booked_slot, summary, call_id)
VALUES ($1, $2, $3, COALESCE(NULLIF($4, ''), 'Car accident'), NULLIF($5, '')::date, $6, $7::boolean, $8::boolean, NULLIF($9, '')::timestamptz, $10, $11)
ON CONFLICT (call_id) DO UPDATE SET name = EXCLUDED.name, phone = EXCLUDED.phone, email = EXCLUDED.email, matter_type = EXCLUDED.matter_type,
  accident_date = EXCLUDED.accident_date, city = EXCLUDED.city, injured = EXCLUDED.injured, represented = EXCLUDED.represented,
  booked_slot = EXCLUDED.booked_slot, summary = EXCLUDED.summary
RETURNING id`,
      options: { queryReplacement: "={{ [ $json.args.name, $json.args.phone ?? null, $json.args.email ?? null, $json.args.matter_type ?? '', $json.args.accident_date ?? '', $json.args.city ?? null, $json.args.injured ?? null, $json.args.represented ?? null, $json.args.booked_slot ?? '', $json.args.summary ?? null, $json.callId ?? ('manual-' + Date.now()) ] }}" },
    }, { credentials: cred(CRED.postgres, "postgres") }),
    code("Save result", [900, 500], `return [{ json: { toolCallId: $('Parse tool call').first().json.toolCallId, result: 'Saved' } }];`),
    node("Reply to Vapi", "n8n-nodes-base.respondToWebhook", 1.1, [1140, 300], {
      respondWith: "json", responseBody: "={{ JSON.stringify({ results: [{ toolCallId: $json.toolCallId, result: $json.result }] }) }}", options: {},
    }),
  ],
  connections: link([
    ["Vapi tool call", "Parse tool call"], ["Parse tool call", "Which tool"],
    ["Which tool", "Cal.com slots", 0], ["Which tool", "Cal.com booking", 1], ["Which tool", "Save intake", 2],
    ["Cal.com slots", "Pick two slots"], ["Cal.com booking", "Booking result"], ["Save intake", "Save result"],
    ["Pick two slots", "Reply to Vapi"], ["Booking result", "Reply to Vapi"], ["Save result", "Reply to Vapi"],
  ]),
  settings: { executionOrder: "v1" },
};

// ---------- Workflow 2: end-of-call report -> transcript + email ----------
const eoc = {
  name: "Demo01 · Harbor & Pine · End of call summary",
  nodes: [
    node("Vapi end of call", "n8n-nodes-base.webhook", 2, [0, 300], { httpMethod: "POST", path: "hp-end-of-call", responseMode: "onReceived", options: {} }, { webhookId: randomUUID() }),
    code("Parse report", [220, 300], `
const m = $json.body.message ?? {};
if (m.type !== 'end-of-call-report') return [];
return [{ json: { callId: m.call?.id, transcript: m.artifact?.transcript ?? m.transcript ?? '', summary: m.analysis?.summary ?? m.summary ?? null } }];`),
    node("Attach transcript", "n8n-nodes-base.postgres", 2.5, [440, 300], {
      operation: "executeQuery",
      // NULLIF: Vapi sometimes sends an empty summary, which must not wipe the one the AI saved during the call
      query: "UPDATE intakes SET transcript = $1, summary = COALESCE(NULLIF($2, ''), summary) WHERE call_id = $3 RETURNING *, to_char(accident_date, 'YYYY-MM-DD') AS accident_day",
      options: { queryReplacement: "={{ [ $json.transcript, $json.summary, $json.callId ] }}" },
    }, { credentials: cred(CRED.postgres, "postgres") }),
    code("Build email", [660, 300], `
// Runs once per updated row; no row (caller hung up before saving) means no email.
const r = $json;
const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const yn = v => v === true ? 'Yes' : v === false ? 'No' : 'Not stated';
const when = r.booked_slot ? new Date(r.booked_slot).toLocaleString('en-US', { timeZone: '${TZ}', weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' MT' : 'Not booked';
const row = (k, v) => '<tr><td style="padding:6px 16px 6px 0;color:#6b766f">' + k + '</td><td style="padding:6px 0"><b>' + esc(v) + '</b></td></tr>';
const html = '<div style="font-family:Arial,sans-serif;font-size:16px;color:#1d2a24;max-width:640px">'
  + '<p style="color:#1f5e46;font-weight:bold;margin:0">Harbor &amp; Pine Injury Law</p>'
  + '<h2 style="margin:4px 0 16px">New after-hours enquiry: ' + esc(r.name) + '</h2>'
  + '<p style="background:#e8f3ec;padding:12px 16px;border-radius:8px">' + esc(r.summary) + '</p>'
  + '<table>' + row('Matter', r.matter_type) + row('Consultation', when) + row('Phone', r.phone) + row('Email', r.email)
  + row('Accident date', r.accident_day || '') + row('City', r.city)
  + row('Injured', yn(r.injured)) + row('Already represented', yn(r.represented)) + '</table>'
  + '<p style="margin-top:20px;color:#6b766f">Captured by the firm\\'s AI assistant. No legal advice was given. Please review before the consultation.</p>'
  + '<h3>Call transcript</h3><pre style="white-space:pre-wrap;font-family:Arial,sans-serif;font-size:14px;background:#f6f5f1;padding:12px;border-radius:8px">' + esc(r.transcript) + '</pre></div>';
return [{ json: { from: ${JSON.stringify(env.NOTIFY_FROM || "Harbor & Pine AI Assistant <onboarding@resend.dev>")}, to: [${JSON.stringify(env.LAWYER_EMAIL || "")}],
  subject: 'New enquiry: ' + r.name + ' · ' + r.matter_type + ' · consult ' + when, html } }];`),
    node("Email lawyer (Resend)", "n8n-nodes-base.httpRequest", 4.2, [880, 300], {
      method: "POST", url: "https://api.resend.com/emails",
      authentication: "genericCredentialType", genericAuthType: "httpHeaderAuth",
      sendBody: true, specifyBody: "json", jsonBody: "={{ JSON.stringify($json) }}", options: {},
    }, { credentials: cred(CRED.resend, "httpHeaderAuth") }),
  ],
  connections: link([["Vapi end of call", "Parse report"], ["Parse report", "Attach transcript"], ["Attach transcript", "Build email"], ["Build email", "Email lawyer (Resend)"]]),
  settings: { executionOrder: "v1" },
};

// Strip undefined credentials so n8n accepts the payload
for (const wf of [tools, eoc]) for (const n of wf.nodes) if (!n.credentials) delete n.credentials;

const existing = (await api("GET", "/workflows?limit=250")).data;
for (const wf of [tools, eoc]) {
  writeFileSync(new URL(`./${wf === tools ? "vapi-tools" : "end-of-call"}.json`, import.meta.url), JSON.stringify(wf, null, 2));
  const found = existing.find((w) => w.name === wf.name);
  const saved = found ? await api("PUT", `/workflows/${found.id}`, wf) : await api("POST", "/workflows", wf);
  console.log(`${found ? "updated" : "created"}: ${wf.name} (${saved.id})`);
  if (process.argv.includes("--activate")) { await api("POST", `/workflows/${saved.id}/activate`); console.log("  activated"); }
}
console.log(`Webhooks: ${BASE}/webhook/hp-tools  and  ${BASE}/webhook/hp-end-of-call`);
