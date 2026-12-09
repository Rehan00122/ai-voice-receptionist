# Demo 01 · AI receptionist (Harbor & Pine Injury Law)

After-hours caller → AI assistant takes intake → books a consultation → lawyer gets an email summary → row appears on the "New enquiries" page.

```
Phone ─► Vapi assistant ──tool calls──► n8n  /webhook/hp-tools
                                          ├─ check_availability ─► Cal.com slots
                                          ├─ book_consultation  ─► Cal.com booking
                                          └─ save_intake        ─► Postgres (intakes)
         end of call ─────────────────► n8n  /webhook/hp-end-of-call
                                          ├─ add transcript + summary to the row
                                          └─ email the lawyer
Next.js page (web/) reads Postgres and refreshes every 3 s
```

## Folders
- `seed/` table schema + 3 fake older enquiries
- `web/` the enquiries page
- `vapi/` system prompt and tool definitions for the Vapi assistant

## Where Postgres lives
n8n runs on your server, so n8n has to reach the database. Run Postgres **in Docker on that same server** (copy the root `docker-compose.yml` there) and point `web/.env.local` at it. Local Docker Postgres on the Mac is only for working on the page.

## Run the page
```bash
cd web
npm install
echo 'DATABASE_URL=postgres://demo:demo@localhost:5432/demos' > .env.local
npm run reset   # recreate table + seed
npm run dev     # http://localhost:3000
```

## Reset between takes
```bash
npm --prefix web run reset   # recreates table + seed, cancels upcoming demo bookings in Cal.com
```

## n8n webhook contract
**`POST /webhook/hp-tools`**: Vapi sends `message.toolCalls[]` (each with `id`, `function.name`, `function.arguments`) and `message.call.id`. Reply with:
```json
{ "results": [{ "toolCallId": "<id>", "result": "<string the AI reads>" }] }
```
- `check_availability`: next two free Cal.com slots, e.g. `"2026-12-01T10:00:00-07:00 or 2026-12-01T14:00:00-07:00"`
- `book_consultation`: create the Cal.com booking, return `"Booked"` (or the error)
- `save_intake`: `INSERT INTO intakes (..., call_id)` with `call_id = message.call.id`, return `"Saved"`

**`POST /webhook/hp-end-of-call`**: Vapi sends `message.type = "end-of-call-report"` with `message.call.id`, `message.artifact.transcript`, `message.analysis.summary`. Run `UPDATE intakes SET transcript=…, summary=… WHERE call_id=…`, then email `LAWYER_EMAIL` the summary, the details and the transcript.

## Vapi setup
Built by `vapi/push.mjs` from `vapi/prompt.md` + `vapi/tools.json` (creates or updates by name):
```bash
node --env-file=.env vapi/push.mjs
```
- **Never click Publish in the Vapi dashboard.** Vapi's dashboard keeps its own draft; publishing it overwrote API changes. The live assistant is "Harbor & Pine Receptionist (API)", edited only via `push.mjs`. The older "Harbor & Pine Receptionist" is unused.
- Voice: Vapi "Savannah" (older voices like Kylie are rejected)
- Assistant: "Harbor & Pine Receptionist (API)", model `anthropic/claude-haiku-5-5` (newest Claude Vapi offers; fastest for voice)
- Phone: a free Vapi number (no 720/303 numbers were available), saved as `VAPI_PHONE_NUMBER` in `.env`
- Email is optional: if missing or garbled, the booking goes to `LAWYER_EMAIL` so the call never stalls (Cal.com rejects undeliverable domains like example.com)
- Speech-to-text: Deepgram nova-3 with keyterms (Harbor, Pine, Rehan, Kashif, Gmail, Denver...)

## n8n flows
Built by `n8n/push.mjs` (creates or updates by name, re-run any time):
```bash
node --env-file=.env n8n/push.mjs            # push, inactive
node --env-file=.env n8n/push.mjs --activate # push + activate
```
It expects 3 credentials in n8n with these exact names:

| Name | Type | Value |
|---|---|---|
| `HP Postgres (Supabase)` | Postgres | Supabase session pooler host, db `postgres`, user `postgres.<project-ref>`, password, SSL = require |
| `HP Cal.com` | Header Auth | Name `Authorization`, Value `Bearer cal_live_…` |
| `HP Resend` | Header Auth | Name `Authorization`, Value `Bearer re_…` |

And in `.env`: `CALCOM_EVENT_TYPE_ID`, `LAWYER_EMAIL`, `DATABASE_URL` (Supabase session pooler string, also used by the page).
