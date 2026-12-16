"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowUpRight, RotateCcw, Send, Sparkles } from "lucide-react";
import type { PulseLink, PulseReply } from "@/lib/pulseAssistant";
import { PulseWaveform } from "./Tactile";

interface ChatMessage {
  id: string;
  role: "user" | "pulse";
  text: string;
  highlights?: { label: string; value: string }[];
  links?: PulseLink[];
  followUps?: string[];
  mode?: string;
}

const STARTER_PROMPTS = [
  "Portfolio health summary & at-risk accounts",
  "Show all Account Managers & client assignments",
  "Show Dec 2026 client-wise monthly scope & progress",
  "Implementation 2-week impact & pending blockers",
  "Top Upsell & Cross-Sell opportunities in ₹",
  "Workload profitability & unpaid hours by client",
  "Compare SEO, GEO & Reddit forecasts",
  "Integrations & live Google Sheets status",
];

function renderFormattedText(text: string) {
  return text.split("\n").map((line, idx) => {
    const parts = line.split(/(\*\*.*?\*\*)/g);
    return (
      <p key={idx} className={clsx("leading-relaxed", idx > 0 && "mt-1.5")}>
        {parts.map((part, pIdx) =>
          part.startsWith("**") && part.endsWith("**") ? (
            <strong key={pIdx} className="font-semibold text-ink">
              {part.slice(2, -2)}
            </strong>
          ) : (
            <span key={pIdx}>{part}</span>
          )
        )}
      </p>
    );
  });
}

export function PulseChat({
  clients,
}: {
  clients: { id: string; name: string; accountManager: string }[];
}) {
  const [focusClientId, setFocusClientId] = useState<string>("all");
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "pulse-welcome",
      role: "pulse",
      text: "Hello! I'm **Pulse**, your assistant across all of Account Pulse.\n\nAsk me anything about **Client Health**, **WOW/MOM KPIs & Top 20 Queries**, **Monthly Scope & 2-Week Implementation Impact**, **Upsell / Cross-Sell pitches (₹)**, **Workload & Profitability**, **SEO / GEO / Reddit Forecasts**, **Account Managers**, or **Live Google Sheets & API integrations**.",
      followUps: [
        "Portfolio health summary & at-risk accounts",
        "Tell me everything about VIP Shaadi",
        "Show Cost Segregation scope & 2-week impact",
      ],
    },
  ]);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  async function askPulse(questionText: string) {
    const q = questionText.trim();
    if (!q || busy) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      text: q,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setBusy(true);

    try {
      const res = await fetch("/api/pulse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, focusClientId }),
      });
      const json = (await res.json()) as Partial<PulseReply> & { error?: string };
      if (!res.ok) throw new Error(json.error || "Pulse failed to reply.");

      setMessages((prev) => [
        ...prev,
        {
          id: `p_${Date.now()}`,
          role: "pulse",
          text: json.answer || "No data returned.",
          highlights: json.highlights,
          links: json.links,
          followUps: json.suggestedFollowUps,
          mode: json.mode,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: "pulse",
          text: err instanceof Error ? err.message : "Could not reach Pulse.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      {/* Left context & quick prompts */}
      <div className="space-y-4">
        <div className="card card-pad">
          <div className="kicker">Context Filter</div>
          <label className="mt-2 block text-xs font-semibold text-ink">
            Focus Client Scope
          </label>
          <select
            value={focusClientId}
            onChange={(e) => setFocusClientId(e.target.value)}
            className="inp mt-1.5 py-2 text-xs font-medium"
          >
            <option value="all">All Portfolio (5 Clients)</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.accountManager})
              </option>
            ))}
          </select>
          <p className="mt-2 text-[11px] leading-snug text-ink-faint">
            Select a client or ask directly by name in chat. Pulse reads live workspace state across all modules.
          </p>
        </div>

        <div className="card card-pad">
          <div className="kicker">Quick Questions</div>
          <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1.5 lg:overflow-visible lg:pb-0">
            {STARTER_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                disabled={busy}
                onClick={() => askPulse(p)}
                className="shrink-0 whitespace-nowrap rounded-xl border border-paper-border bg-paper-soft px-3 py-2 text-left text-xs font-medium text-ink transition-all hover:border-ink hover:bg-white disabled:opacity-50 lg:shrink lg:whitespace-normal"
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main chat surface */}
      <div className="card flex h-[calc(100dvh-230px)] min-h-[460px] max-h-[680px] flex-col overflow-hidden lg:h-[680px]">
        {/* Header bar */}
        <div className="flex items-center justify-between gap-2 border-b border-paper-line px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ink text-white shadow-tactile-xs">
              <PulseWaveform size={15} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="text-sm font-bold tracking-tight text-ink">Pulse</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#16A34A]">
                  ● Live Workspace
                </span>
              </div>
              <div className="truncate font-mono text-[10px] text-ink-faint">
                Health · Scope · Implementation · Reports · Upsell · Workload · Forecast
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setMessages((prev) => prev.slice(0, 1))
            }
            className="btn-ghost shrink-0 px-2.5 py-1.5 text-xs"
            title="Reset conversation"
          >
            <RotateCcw size={13} /> Clear
          </button>
        </div>

        {/* Messages scroll area */}
        <div className="flex-1 space-y-4 overflow-y-auto bg-paper-soft/40 p-3.5 sm:p-5">
          {messages.map((m) => (
            <div
              key={m.id}
              className={clsx(
                "flex",
                m.role === "user" ? "justify-end" : "justify-start"
              )}
            >
              {m.role === "user" ? (
                <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-ink px-4 py-2.5 text-sm text-white shadow-tactile-xs">
                  {m.text}
                </div>
              ) : (
                <div className="max-w-[92%] space-y-3 rounded-2xl rounded-bl-sm border border-[#E2E2E2] bg-white p-4 text-sm text-ink-soft shadow-card">
                  <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
                    <Sparkles size={11} className="text-ink" />
                    Pulse {m.mode ? `· ${m.mode}` : ""}
                  </div>

                  <div className="text-[13px] text-ink-soft">{renderFormattedText(m.text)}</div>

                  {m.highlights && m.highlights.length > 0 && (
                    <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                      {m.highlights.map((h) => (
                        <div
                          key={h.label}
                          className="rounded-xl border border-paper-border bg-paper-soft px-3 py-2"
                        >
                          <div className="font-mono text-[9px] uppercase tracking-wider text-ink-faint">
                            {h.label}
                          </div>
                          <div className="mt-0.5 font-mono text-xs font-bold text-ink tnum">
                            {h.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {m.links && m.links.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {m.links.map((l) => (
                        <Link
                          key={l.href + l.label}
                          href={l.href}
                          className="inline-flex items-center gap-1 rounded-lg border border-ink/20 bg-paper-soft px-2.5 py-1 font-mono text-[11px] font-semibold text-ink transition-colors hover:border-ink hover:bg-ink hover:text-white"
                        >
                          {l.label} <ArrowUpRight size={11} />
                        </Link>
                      ))}
                    </div>
                  )}

                  {m.followUps && m.followUps.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 border-t border-paper-line pt-2.5">
                      {m.followUps.map((f) => (
                        <button
                          key={f}
                          type="button"
                          disabled={busy}
                          onClick={() => askPulse(f)}
                          className="rounded-full border border-paper-border bg-white px-2.5 py-1 text-[11px] font-medium text-ink-muted transition-colors hover:border-ink hover:text-ink"
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {busy && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-paper-border bg-white px-4 py-2.5 font-mono text-xs text-ink-faint">
                Pulse is reading live workspace data…
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            askPulse(input);
          }}
          className="flex items-center gap-2 border-t border-paper-line bg-white p-3 sm:p-3.5"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Pulse about health, scope, upsell, ₹ margin..."
            className="inp min-w-0 flex-1 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="btn-primary shrink-0 px-3.5 py-2.5 text-xs disabled:opacity-40 sm:px-4"
          >
            <Send size={14} /> <span className="hidden sm:inline">Ask Pulse</span><span className="sm:hidden">Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
}
