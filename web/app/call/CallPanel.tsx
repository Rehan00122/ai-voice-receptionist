"use client";
import Vapi from "@vapi-ai/web";
import { useEffect, useRef, useState } from "react";

type Line = { kind: "ai" | "user" | "event" | "done"; text: string; partial?: boolean };
type VapiMessage = {
  type: string;
  role?: string;
  transcriptType?: "partial" | "final";
  transcript?: string;
  toolCallList?: { function?: { name?: string } }[];
};

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY ?? "";
const ASSISTANT_ID = process.env.NEXT_PUBLIC_VAPI_ASSISTANT_ID ?? "";
const TOOL_LABEL: Record<string, [string, string]> = {
  check_availability: ["Checking the calendar…", "Calendar checked"],
  book_consultation: ["Booking consultation…", "Consultation booked"],
  save_intake: ["Saving intake…", "Intake saved for the attorney"],
};

export default function CallPanel() {
  const vapi = useRef<Vapi | null>(null);
  const [state, setState] = useState<"idle" | "connecting" | "live" | "ended">("idle");
  const [lines, setLines] = useState<Line[]>([]);
  const [now, setNow] = useState<Date | null>(null);
  const [started, setStarted] = useState<number | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [lines]);

  useEffect(() => {
    if (!PUBLIC_KEY) return;
    const v = new Vapi(PUBLIC_KEY);
    vapi.current = v;
    v.on("call-start", () => { setState("live"); setStarted(Date.now()); });
    v.on("call-end", () => setState("ended"));
    v.on("error", () => setState((s) => (s === "connecting" ? "idle" : s)));
    v.on("message", (m: VapiMessage) => {
      if (m.type === "transcript" && m.transcript) {
        const kind = m.role === "assistant" ? "ai" : "user";
        const partial = m.transcriptType === "partial";
        // Partials replace the previous partial from the same speaker; a final locks it in.
        setLines((ls) => {
          const last = ls[ls.length - 1];
          const base = last && last.kind === kind && last.partial ? ls.slice(0, -1) : ls;
          return [...base, { kind, text: m.transcript!, partial }];
        });
      }
      if (m.type === "tool-calls") {
        for (const c of m.toolCallList ?? []) {
          const label = TOOL_LABEL[c.function?.name ?? ""];
          if (label) setLines((ls) => [...ls, { kind: "event", text: label[0] }]);
        }
      }
      if (m.type === "tool-calls-result" || m.type === "tool-call-result") {
        // Turn the most recent pending event into its "done" version.
        setLines((ls) => {
          const i = ls.findLastIndex((l) => l.kind === "event");
          if (i < 0) return ls;
          const done = Object.values(TOOL_LABEL).find(([pending]) => pending === ls[i].text)?.[1] ?? ls[i].text;
          return ls.map((l, j) => (j === i ? { kind: "done", text: done } : l));
        });
      }
    });
    return () => { v.stop(); v.removeAllListeners(); };
  }, []);

  const start = async () => {
    setLines([]);
    setState("connecting");
    try { await vapi.current?.start(ASSISTANT_ID); } catch { setState("idle"); }
  };

  const secs = started && state === "live" && now ? Math.max(0, Math.floor((now.getTime() - started) / 1000)) : 0;
  const timer = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  const statusText = { idle: "Office closed · AI assistant answering", connecting: "Connecting…", live: `On call · ${timer}`, ended: "Call ended" }[state];

  if (!PUBLIC_KEY || !ASSISTANT_ID) {
    return <div className="card call"><p className="empty">Set NEXT_PUBLIC_VAPI_PUBLIC_KEY and NEXT_PUBLIC_VAPI_ASSISTANT_ID in .env.local</p></div>;
  }

  return (
    <section className="card call" aria-label="After-hours call">
      <div className="call-top">
        <span className={`status ${state === "live" ? "live" : ""}`}><span className="dot" />{statusText}</span>
        <span className="clock">{now?.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>
      </div>
      <div className="caller">
        <div className="avatar" aria-hidden>HP</div>
        <div>
          <div className="caller-name">Harbor &amp; Pine Injury Law</div>
          <div className="caller-sub">After-hours line · Denver, CO</div>
        </div>
      </div>

      <div className="transcript" ref={scroller} aria-live="polite">
        {lines.length === 0 && <p className="empty">Press call to ring the firm. The AI assistant answers, takes the details and books a consultation.</p>}
        {lines.map((l, i) =>
          l.kind === "event" || l.kind === "done" ? (
            <span key={i} className={`event ${l.kind === "done" ? "done" : ""}`}>{l.kind === "done" ? "✓ " : ""}{l.text}</span>
          ) : (
            <p key={i} className={`bubble ${l.kind} ${l.partial ? "partial" : ""}`}>
              <span className="who">{l.kind === "ai" ? "AI assistant" : "Caller"}</span>{l.text}
            </p>
          )
        )}
      </div>

      {state === "live" || state === "connecting" ? (
        <button className="btn btn-end" onClick={() => vapi.current?.stop()} disabled={state === "connecting"}>End call</button>
      ) : (
        <button className="btn btn-primary" onClick={start}>{state === "ended" ? "Call again" : "Call the firm"}</button>
      )}
      <p className="disclaimer">AI assistant for Harbor &amp; Pine (fictional). No legal advice is given.</p>
    </section>
  );
}
