// Creates/updates the Harbor & Pine Vapi assistant + its 3 tools from prompt.md and tools.json.
// Usage (repo root): node --env-file=.env vapi/push.mjs
import { readFileSync } from "node:fs";

const KEY = process.env.VAPI_API_KEY;
const N8N = (process.env.N8N_BASE_URL || "").replace(/\/$/, "");
if (!KEY || !N8N) throw new Error("Set VAPI_API_KEY (private key) and N8N_BASE_URL in .env");
// shortcut: never Publish this assistant in the Vapi dashboard; its stale draft overwrites API changes. API-only edits.
const NAME = "Harbor & Pine Receptionist (API)";
const MODEL = { provider: process.env.VAPI_MODEL_PROVIDER || "anthropic", model: process.env.VAPI_MODEL || "claude-haiku-5-5" };

const api = async (method, path, body) => {
  const r = await fetch(`https://api.vapi.ai${path}`, { method, headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${t.slice(0, 600)}`);
  return t ? JSON.parse(t) : {};
};

// prompt.md: first message is the "> " quote, system prompt is everything after the "---"
const md = readFileSync(new URL("./prompt.md", import.meta.url), "utf8");
const firstMessage = md.match(/^> (.+)$/m)[1].trim();
const systemPrompt = md.split(/^---$/m)[1].trim();

const filler = { check_availability: "One moment while I check the calendar.", book_consultation: "Great, let me book that for you.", save_intake: null };
const { tools: toolDefs } = JSON.parse(readFileSync(new URL("./tools.json", import.meta.url), "utf8"));
const existingTools = await api("GET", "/tool?limit=100");
const toolIds = [];
for (const def of toolDefs) {
  const body = {
    function: def.function,
    server: { url: def.server.url.replace("N8N_BASE", N8N) },
    messages: filler[def.function.name] ? [{ type: "request-start", content: filler[def.function.name] }] : [],
  };
  const found = existingTools.find((t) => t.function?.name === def.function.name);
  const saved = found ? await api("PATCH", `/tool/${found.id}`, body) : await api("POST", "/tool", { type: "function", ...body });
  toolIds.push(saved.id);
  console.log(`${found ? "updated" : "created"} tool ${def.function.name}`);
}

const assistant = {
  name: NAME,
  firstMessage,
  // keyterms boost recognition of names/words the default model mishears
  transcriber: { provider: "deepgram", model: "nova-3", language: "en", keyterm: ["Harbor", "Pine", "Harbor and Pine", "Rehan", "Kashif", "Gmail", "Denver", "Lakewood", "Aurora"] },
  voice: { provider: "vapi", voiceId: process.env.VAPI_VOICE || "Savannah" },
  model: { ...MODEL, temperature: 0.3, messages: [{ role: "system", content: systemPrompt }], toolIds },
  server: { url: `${N8N}/webhook/hp-end-of-call` },
  serverMessages: ["end-of-call-report"],
  // the /call screen shows live captions and tool progress from these
  clientMessages: ["transcript", "tool-calls", "tool-calls-result", "status-update", "speech-update"],
  endCallFunctionEnabled: true,
  endCallMessage: "Thank you for calling Harbor & Pine. Take care, and we'll speak soon.",
  maxDurationSeconds: 600,
  silenceTimeoutSeconds: 30,
};
const found = (await api("GET", "/assistant?limit=100")).find((a) => a.name === NAME);
const saved = found ? await api("PATCH", `/assistant/${found.id}`, assistant) : await api("POST", "/assistant", assistant);
console.log(`${found ? "updated" : "created"} assistant ${saved.id} (${MODEL.provider}/${MODEL.model})`);

// Attach to any phone number named for this demo, if one exists
for (const n of await api("GET", "/phone-number?limit=100")) {
  if ((n.name || "").startsWith("Harbor & Pine")) { await api("PATCH", `/phone-number/${n.id}`, { assistantId: saved.id }); console.log(`attached to ${n.number || n.sipUri}`); }
}
