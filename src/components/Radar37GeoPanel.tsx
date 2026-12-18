"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { CheckCircle2, RefreshCw, Sparkles } from "lucide-react";

interface RadarTool {
  name: string;
  description?: string;
}

export function Radar37GeoPanel({
  clientId,
  clientName,
  clientDomain,
  canExecute,
  onLogObservation,
}: {
  clientId: string;
  clientName: string;
  clientDomain?: string;
  canExecute: boolean;
  onLogObservation: (obs: {
    prompt: string;
    platform: "ChatGPT" | "Perplexity" | "Google AI Overview" | "Claude" | "Gemini";
    brandPresent: boolean;
    citationsCount: number;
    citedUrls: string[];
    competitorMentions: string;
    notes: string;
  }) => Promise<void>;
}) {
  const [probing, setProbing] = useState(false);
  const [running, setRunning] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [connected, setConnected] = useState(false);
  const [tools, setTools] = useState<RadarTool[]>([]);
  const [selectedTool, setSelectedTool] = useState("");
  const [promptInput, setPromptInput] = useState("");
  const [rawResult, setRawResult] = useState<string>("");
  const [error, setError] = useState("");

  async function probeRadar37() {
    setProbing(true);
    setError("");
    try {
      const res = await fetch("/api/radar37?probe=1");
      const json = (await res.json()) as {
        ok?: boolean;
        tools?: RadarTool[];
        message?: string;
      };
      setConnected(Boolean(json.ok));
      setTools(json.tools ?? []);
      if (json.tools && json.tools.length > 0 && !selectedTool) {
        setSelectedTool(json.tools[0].name);
      }
      setStatusMsg(json.message || (json.ok ? "Connected to Radar 37." : "Radar 37 auth needed."));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach Radar 37 MCP.");
    } finally {
      setProbing(false);
    }
  }

  useEffect(() => {
    probeRadar37();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runRadarTool() {
    if (!selectedTool) return;
    setRunning(true);
    setError("");
    setRawResult("");
    try {
      const res = await fetch("/api/radar37", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "call_tool",
          toolName: selectedTool,
          arguments: {
            brand: clientName,
            client: clientName,
            domain: clientDomain || undefined,
            prompt: promptInput.trim() || undefined,
            query: promptInput.trim() || undefined,
          },
        }),
      });
      const json = (await res.json()) as { ok?: boolean; result?: unknown; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || "Radar 37 call failed.");
      setRawResult(JSON.stringify(json.result, null, 2));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Radar 37 tool failed.");
    } finally {
      setRunning(false);
    }
  }

  async function importResultToGeo() {
    if (!rawResult) return;
    const lower = rawResult.toLowerCase();
    const brandLower = clientName.toLowerCase().split(/\s+/)[0] || clientId;
    const urls = Array.from(new Set(rawResult.match(/https?:\/\/[^\s"'\\)]+/gi) ?? [])).slice(0, 6);
    const brandPresent = lower.includes(brandLower) || (clientDomain ? lower.includes(clientDomain.toLowerCase()) : false);

    await onLogObservation({
      prompt: promptInput.trim() || `${clientName} — Radar 37 (${selectedTool})`,
      platform: "ChatGPT",
      brandPresent,
      citationsCount: urls.length,
      citedUrls: urls,
      competitorMentions: "",
      notes: `Synced from Radar 37 tool "${selectedTool}": ${rawResult.slice(0, 220)}`,
    });
    setRawResult("");
  }

  return (
    <div className="rounded-2xl border border-paper-border bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="kicker">Radar 37 Tool API (MCP)</div>
          <h3 className="mt-0.5 text-base font-bold">Live GEO Visibility Sync via Radar 37</h3>
          <p className="mt-1 text-xs text-ink-faint">
            Query your connected Radar 37 MCP endpoint for live AI visibility prompts, citations, and brand presence, then log straight into this client&apos;s GEO Visibility table.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={clsx(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold",
              connected
                ? "border border-[#16A34A]/25 bg-[#DCFCE7] text-[#16A34A]"
                : "border border-paper-border bg-paper-soft text-ink-muted"
            )}
          >
            {connected && <CheckCircle2 size={12} />}
            {connected ? `Connected · ${tools.length} tool(s)` : "Auth / Token Needed"}
          </span>
          <button
            type="button"
            onClick={probeRadar37}
            disabled={probing}
            className="btn-ghost px-3 py-1.5 text-xs"
          >
            <RefreshCw size={12} className={clsx(probing && "animate-spin")} />
            Check Radar 37
          </button>
          {!connected && (
            <Link href="/settings" className="btn-primary px-3 py-1.5 text-xs">
              Configure Token in Settings
            </Link>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="mt-3 rounded-xl border border-paper-border bg-paper-soft px-3.5 py-2 font-mono text-[11px] text-ink-muted">
          {statusMsg}
        </div>
      )}
      {error && (
        <div className="mt-3 rounded-xl border-[1.5px] border-ink bg-paper-soft px-3.5 py-2 text-xs font-medium text-ink">
          {error}
        </div>
      )}

      {tools.length > 0 && (
        <div className="mt-4 grid gap-2.5 sm:grid-cols-[1fr_1.5fr_auto]">
          <select
            value={selectedTool}
            onChange={(e) => setSelectedTool(e.target.value)}
            className="inp text-xs"
          >
            {tools.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name}
              </option>
            ))}
          </select>
          <input
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder={`Prompt or topic to check for ${clientName}…`}
            className="inp text-xs"
          />
          <button
            type="button"
            onClick={runRadarTool}
            disabled={running || !selectedTool}
            className="btn-primary px-3.5 py-2 text-xs disabled:opacity-45"
          >
            <Sparkles size={13} />
            {running ? "Running…" : "Fetch from Radar 37"}
          </button>
        </div>
      )}

      {rawResult && (
        <div className="mt-4 space-y-2 rounded-xl border border-paper-border bg-paper-soft p-3.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold text-ink">Radar 37 Response</span>
            {canExecute && (
              <button
                type="button"
                onClick={importResultToGeo}
                className="btn-primary px-3 py-1 text-[11px]"
              >
                Import into GEO Visibility Log
              </button>
            )}
          </div>
          <pre className="max-h-48 overflow-auto rounded-lg border border-paper-border bg-white p-2.5 font-mono text-[11px] text-ink">
            {rawResult}
          </pre>
        </div>
      )}
    </div>
  );
}
