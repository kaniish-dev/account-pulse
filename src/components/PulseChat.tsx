"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import {
  ArrowUp,
  ArrowUpRight,
  Brain,
  Check,
  ChevronDown,
  Copy,
  History,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import type { PulseLink, PulseReply } from "@/lib/pulseAssistant";
import type { AiConfigStatus } from "@/lib/aiEngine";
import { PulseWaveform } from "./Tactile";

interface ChatMessage {
  id: string;
  role: "user" | "pulse";
  text: string;
  highlights?: { label: string; value: string }[];
  links?: PulseLink[];
  followUps?: string[];
  mode?: string;
  model?: string;
  tokenTotal?: number;
  reasoningSummary?: string;
  feedback?: "up" | "down";
}

const PULSE_MODELS = [
  { value: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite" },
  { value: "gemini-3.1-flash-lite-preview", label: "Gemini 3.1 Flash-Lite" },
  { value: "gemini-flash-lite-latest", label: "Gemini Flash-Lite Latest" },
  { value: "pulse-brain", label: "Pulse Brain (0-Token Local)" },
] as const;

interface ChatThread {
  id: string;
  title: string;
  focusClientId: string;
  updatedAt: number;
  messages: ChatMessage[];
}

const STORAGE_KEY = "ap_pulse_threads_v2";

const STARTER_CARDS = [
  {
    tag: "HEALTH & RISK",
    title: "Diagnose at-risk accounts",
    prompt: "Why is Cost Segregation at risk and what should Rajat do first?",
  },
  {
    tag: "GENERAL / STRATEGY",
    title: "Ask anything outside CRM too",
    prompt: "Write a GSC regex to exclude brand queries & explain programmatic SEO best practices",
  },
  {
    tag: "REPORTS & QUERIES",
    title: "Inspect WOW KPIs & Top Queries",
    prompt: "Show Lakeview Terrace WOW KPIs and top search queries",
  },
  {
    tag: "COMPOSE DRAFT",
    title: "Draft an upsell pitch for AB Coffee",
    prompt: "Draft a client-ready upsell pitch for AB Coffee",
  },
];

function renderInline(text: string): ReactNode[] {
  // Split inline code, bold, and italic spans safely
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={i}
          className="rounded border border-paper-border bg-paper-soft px-1.5 py-0.5 font-mono text-[11.5px] text-ink"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-ink">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      return (
        <em key={i} className="italic text-ink-muted">
          {tok.slice(1, -1)}
        </em>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

function CopyableCodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-paper-border bg-paper-soft">
      <div className="flex items-center justify-between border-b border-paper-line bg-white px-3 py-1.5">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
          Draft / Copyable Message
        </span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
          className="inline-flex items-center gap-1 rounded-md border border-paper-border bg-paper-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-ink hover:border-ink"
        >
          {copied ? <Check size={11} /> : <Copy size={11} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="whitespace-pre-wrap break-words p-3.5 font-sans text-[13px] leading-relaxed text-ink">
        {code}
      </pre>
    </div>
  );
}

function renderMarkdown(raw: string) {
  const blocks: ReactNode[] = [];
  const codeFenceParts = raw.split(/```(?:text|markdown|md)?\n([\s\S]*?)```/g);

  codeFenceParts.forEach((segment, segIdx) => {
    if (segIdx % 2 === 1) {
      blocks.push(<CopyableCodeBlock key={`code-${segIdx}`} code={segment.trim()} />);
      return;
    }

    const lines = segment.split("\n");
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];

      // Markdown table block
      if (line.trim().startsWith("|") && i + 1 < lines.length && lines[i + 1].trim().startsWith("|")) {
        const tableLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          tableLines.push(lines[i].trim());
          i++;
        }
        const parseRow = (r: string) =>
          r
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((c) => c.trim());

        const headers = parseRow(tableLines[0]);
        const bodyRows = tableLines.slice(2).map(parseRow);

        blocks.push(
          <div key={`tbl-${segIdx}-${i}`} className="my-2.5 overflow-x-auto rounded-xl border border-paper-border bg-white">
            <table className="w-full min-w-[460px] text-left text-xs">
              <thead>
                <tr className="border-b border-paper-line bg-paper-soft font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                  {headers.map((h, hi) => (
                    <th key={hi} className="px-3 py-2 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-line">
                {bodyRows.map((row, ri) => (
                  <tr key={ri} className="hover:bg-paper-soft/50">
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3 py-2 text-ink-soft">
                        {renderInline(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      // Headings
      if (line.startsWith("### ")) {
        blocks.push(
          <h4 key={`h3-${segIdx}-${i}`} className="mt-2.5 text-[15px] font-bold tracking-[-0.02em] text-ink first:mt-0">
            {renderInline(line.slice(4))}
          </h4>
        );
        i++;
        continue;
      }

      // Bullet list block
      if (/^\s*[-•]\s+/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^\s*[-•]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-•]\s+/, ""));
          i++;
        }
        blocks.push(
          <ul key={`ul-${segIdx}-${i}`} className="my-1.5 space-y-1 pl-4">
            {items.map((it, li) => (
              <li key={li} className="list-disc text-[13.5px] leading-relaxed text-ink-soft">
                {renderInline(it)}
              </li>
            ))}
          </ul>
        );
        continue;
      }

      if (line.trim() === "") {
        i++;
        continue;
      }

      blocks.push(
        <p key={`p-${segIdx}-${i}`} className="my-1.5 text-[13.5px] leading-relaxed text-ink-soft">
          {renderInline(line)}
        </p>
      );
      i++;
    }
  });

  return blocks;
}

function createThread(focusClientId = "all"): ChatThread {
  return {
    id: `th_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: "New chat",
    focusClientId,
    updatedAt: Date.now(),
    messages: [],
  };
}

export function PulseChat({
  clients,
  initialAiStatus,
}: {
  clients: { id: string; name: string; accountManager: string }[];
  initialAiStatus?: AiConfigStatus;
}) {
  const [threads, setThreads] = useState<ChatThread[]>(() => [createThread("all")]);
  const [activeId, setActiveId] = useState<string>("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileThreadsOpen, setMobileThreadsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [modelChoice, setModelChoice] = useState<string>(() =>
    initialAiStatus?.configured ? initialAiStatus.model || "gemini-3.5-flash-lite" : "pulse-brain"
  );
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [openReasoning, setOpenReasoning] = useState<Record<string, boolean>>({});
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [streamedLen, setStreamedLen] = useState<number>(0);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const streamTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Hydrate saved threads from localStorage cleanly
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatThread[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setThreads(parsed);
          setActiveId(parsed[0].id);
          return;
        }
      }
    } catch {}
    setThreads((prev) => {
      setActiveId(prev[0]?.id ?? "");
      return prev;
    });
  }, []);

  // Persist threads on change
  useEffect(() => {
    if (!activeId) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(threads.slice(0, 20)));
    } catch {}
  }, [threads, activeId]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeId) ?? threads[0],
    [threads, activeId]
  );

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [input]);

  // Smooth scroll on new messages / streaming updates
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread?.messages.length, busy, streamedLen]);

  useEffect(() => {
    return () => {
      if (streamTimerRef.current) clearInterval(streamTimerRef.current);
    };
  }, []);

  function stopStreaming() {
    if (streamTimerRef.current) {
      clearInterval(streamTimerRef.current);
      streamTimerRef.current = null;
    }
    setStreamingMsgId(null);
  }

  function startNewChat() {
    stopStreaming();
    const t = createThread(activeThread?.focusClientId ?? "all");
    setThreads((prev) => [t, ...prev]);
    setActiveId(t.id);
    setMobileThreadsOpen(false);
    setTimeout(() => textareaRef.current?.focus(), 50);
  }

  function deleteThread(id: string) {
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (next.length === 0) {
        const fresh = createThread("all");
        setActiveId(fresh.id);
        return [fresh];
      }
      if (activeId === id) setActiveId(next[0].id);
      return next;
    });
  }

  function setFocusClientId(nextClientId: string) {
    if (!activeThread) return;
    setThreads((prev) =>
      prev.map((t) => (t.id === activeThread.id ? { ...t, focusClientId: nextClientId } : t))
    );
  }

  function setMessageFeedback(msgId: string, val: "up" | "down") {
    if (!activeThread) return;
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              messages: t.messages.map((m) =>
                m.id === msgId ? { ...m, feedback: m.feedback === val ? undefined : val } : m
              ),
            }
          : t
      )
    );
  }

  function revealMessageSmoothly(msgId: string, fullText: string) {
    stopStreaming();
    if (fullText.length < 40) return;
    setStreamingMsgId(msgId);
    setStreamedLen(24);
    const step = Math.max(18, Math.ceil(fullText.length / 32));
    streamTimerRef.current = setInterval(() => {
      setStreamedLen((curr) => {
        const next = curr + step;
        if (next >= fullText.length) {
          stopStreaming();
          return fullText.length;
        }
        return next;
      });
    }, 22);
  }

  async function askPulse(questionText: string, overrideMessages?: ChatMessage[]) {
    const q = questionText.trim();
    if (!q || busy || !activeThread) return;

    stopStreaming();
    const baseMsgs = overrideMessages ?? activeThread.messages;
    const userMsg: ChatMessage = { id: `u_${Date.now()}`, role: "user", text: q };
    const nextTitle =
      baseMsgs.length === 0 ? (q.length > 36 ? `${q.slice(0, 36)}…` : q) : activeThread.title;

    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? { ...t, title: nextTitle, updatedAt: Date.now(), messages: [...baseMsgs, userMsg] }
          : t
      )
    );
    setInput("");
    setBusy(true);

    try {
      const historyPayload = baseMsgs.slice(-8).map((m) => ({
        role: m.role === "user" ? ("user" as const) : ("assistant" as const),
        text: m.text,
      }));

      const res = await fetch("/api/pulse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          focusClientId: activeThread.focusClientId,
          history: historyPayload,
          modelChoice,
        }),
      });
      const json = (await res.json()) as Partial<PulseReply> & { error?: string };
      if (!res.ok) throw new Error(json.error || "Pulse failed to reply.");

      const fullAnswer = json.answer || "No data returned.";
      const replyId = `p_${Date.now()}`;
      const tokCount = json.tokensUsed ? (json.tokensUsed.input ?? 0) + (json.tokensUsed.output ?? 0) : 0;
      const pulseMsg: ChatMessage = {
        id: replyId,
        role: "pulse",
        text: fullAnswer,
        highlights: json.highlights,
        links: json.links,
        followUps: json.suggestedFollowUps,
        mode: json.mode,
        model: json.tokensUsed?.model,
        tokenTotal: tokCount > 0 ? tokCount : undefined,
        reasoningSummary: json.reasoningSummary,
      };

      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? { ...t, updatedAt: Date.now(), messages: [...t.messages, pulseMsg] }
            : t
        )
      );
      revealMessageSmoothly(replyId, fullAnswer);
    } catch (err) {
      const errMsg: ChatMessage = {
        id: `err_${Date.now()}`,
        role: "pulse",
        text: err instanceof Error ? err.message : "Could not reach Pulse.",
      };
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id ? { ...t, messages: [...t.messages, errMsg] } : t
        )
      );
    } finally {
      setBusy(false);
    }
  }

  function handleRegenerate(pulseMsgIndex: number) {
    if (!activeThread || busy) return;
    const prevUser = [...activeThread.messages]
      .slice(0, pulseMsgIndex)
      .reverse()
      .find((m) => m.role === "user");
    if (!prevUser) return;
    const trimmed = activeThread.messages.slice(0, pulseMsgIndex - 1);
    askPulse(prevUser.text, trimmed);
  }

  const ThreadList = (
    <div className="flex h-full flex-col bg-paper-soft/60">
      <div className="flex items-center justify-between gap-2 border-b border-paper-line px-3.5 py-3">
        <button
          type="button"
          onClick={startNewChat}
          className="btn-primary flex-1 justify-center py-2 text-xs"
        >
          <MessageSquarePlus size={14} /> New Chat
        </button>
        <button
          type="button"
          onClick={() => setMobileThreadsOpen(false)}
          aria-label="Close history"
          className="rounded-lg p-1.5 text-ink-faint hover:bg-paper-muted hover:text-ink lg:hidden"
        >
          <X size={16} />
        </button>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto p-2.5">
        <div className="px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
          Recent Conversations
        </div>
        {threads.map((t) => {
          const isActive = t.id === activeThread?.id;
          return (
            <div
              key={t.id}
              className={clsx(
                "group flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 text-xs transition-colors",
                isActive ? "bg-ink text-white" : "text-ink-soft hover:bg-white"
              )}
            >
              <button
                type="button"
                onClick={() => {
                  stopStreaming();
                  setActiveId(t.id);
                  setMobileThreadsOpen(false);
                }}
                className="min-w-0 flex-1 text-left"
              >
                <div className="truncate font-medium">{t.title}</div>
                <div
                  className={clsx(
                    "font-mono text-[10px]",
                    isActive ? "text-white/60" : "text-ink-faint"
                  )}
                >
                  {t.messages.length} msgs
                </div>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteThread(t.id);
                }}
                aria-label="Delete thread"
                className={clsx(
                  "rounded p-1 opacity-60 transition-opacity hover:opacity-100",
                  isActive ? "hover:bg-white/15 text-white" : "hover:bg-paper-muted text-ink-faint"
                )}
              >
                <Trash2 size={12} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );

  const messages = activeThread?.messages ?? [];

  return (
    <div className="card relative flex h-[calc(100dvh-116px)] min-h-[520px] overflow-hidden lg:h-[calc(100dvh-82px)]">
      {/* Desktop collapsible Threads Sidebar */}
      {sidebarOpen && (
        <aside className="hidden w-64 shrink-0 border-r border-paper-line lg:block">
          {ThreadList}
        </aside>
      )}

      {/* Mobile Threads Drawer */}
      {mobileThreadsOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
            onClick={() => setMobileThreadsOpen(false)}
          />
          <aside className="animate-fade-in absolute left-0 top-0 h-full w-72 border-r border-paper-line bg-white shadow-2xl">
            {ThreadList}
          </aside>
        </div>
      )}

      {/* Main Assistant Column */}
      <div className="flex min-w-0 flex-1 flex-col bg-white">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 border-b border-paper-line px-3.5 py-2.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              title={sidebarOpen ? "Hide history" : "Show history"}
              className="hidden h-8 w-8 items-center justify-center rounded-lg border border-paper-border text-ink-muted hover:border-ink hover:text-ink lg:inline-flex"
            >
              {sidebarOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
            </button>
            <button
              type="button"
              onClick={() => setMobileThreadsOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-paper-border px-2.5 font-mono text-[11px] font-semibold text-ink lg:hidden"
            >
              <History size={13} /> Chats
            </button>

            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-ink text-white">
              <PulseWaveform size={14} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-ink">Pulse</span>
                {initialAiStatus?.configured && modelChoice !== "pulse-brain" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#16A34A]">
                    ● Gemini AI · {modelChoice}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-paper-border bg-paper-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-muted">
                    ● Pulse Brain · 0 Tokens
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={startNewChat}
              className="btn-ghost px-2.5 py-1.5 text-xs"
            >
              <MessageSquarePlus size={13} /> <span className="hidden sm:inline">New Chat</span>
            </button>
          </div>
        </div>

        {/* Conversation Area */}
        <div className="flex-1 overflow-y-auto px-3.5 py-5 sm:px-6">
          {messages.length === 0 ? (
            /* Centered ChatGPT / Claude Welcome Canvas */
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center py-4 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-[1.5px] border-ink bg-ink text-white shadow-tactile-sm">
                <PulseWaveform size={22} activeHover />
              </div>
              <h2 className="mt-4 text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-[26px]">
                What should we analyze today?
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-ink-faint sm:text-sm">
                Trained on live Account Pulse CRM (health, WOW/MOM, scope, forecasts) — and ready
                for any general SEO, coding, Excel, or strategy question outside the CRM.
              </p>

              <div className="mt-6 grid w-full gap-2.5 text-left sm:grid-cols-2">
                {STARTER_CARDS.map((card) => (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => askPulse(card.prompt)}
                    className="group rounded-2xl border border-paper-border bg-paper-soft/50 p-3.5 transition-all duration-200 ease-spring hover:-translate-y-0.5 hover:border-ink hover:bg-white hover:shadow-tactile-xs"
                  >
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
                      {card.tag}
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs font-bold text-ink sm:text-[13px]">
                      <span>{card.title}</span>
                      <ArrowUpRight size={14} className="shrink-0 text-ink-faint group-hover:text-ink" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              {messages.map((m, idx) => {
                const isStreamingThis = streamingMsgId === m.id;
                const displayText = isStreamingThis ? m.text.slice(0, streamedLen) : m.text;
                const showReasoning = Boolean(openReasoning[m.id]);

                return (
                  <div
                    key={m.id}
                    className={clsx("flex", m.role === "user" ? "justify-end" : "justify-start")}
                  >
                    {m.role === "user" ? (
                      <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-ink px-4 py-2.5 text-sm leading-relaxed text-white shadow-tactile-xs sm:max-w-[75%]">
                        {m.text}
                      </div>
                    ) : (
                      <div className="w-full max-w-[96%] space-y-3 rounded-2xl border border-[#E5E5E5] bg-paper-soft/35 p-4 sm:p-5">
                        {/* Header & Reasoning Toggle */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
                            <Sparkles size={11} className="text-ink" />
                            Pulse {m.mode ? `· ${m.mode}` : ""}
                            {m.model ? ` · ${m.model}` : ""}
                            {m.tokenTotal ? ` (${m.tokenTotal} tok)` : ""}
                          </div>
                          {m.reasoningSummary && (
                            <button
                              type="button"
                              onClick={() =>
                                setOpenReasoning((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-paper-border bg-white px-2.5 py-0.5 font-mono text-[10px] text-ink-muted hover:border-ink hover:text-ink"
                            >
                              <Brain size={10} /> Context
                              <ChevronDown
                                size={10}
                                className={clsx("transition-transform", showReasoning && "rotate-180")}
                              />
                            </button>
                          )}
                        </div>

                        {showReasoning && m.reasoningSummary && (
                          <div className="rounded-xl border border-paper-border bg-white px-3 py-2 font-mono text-[11px] text-ink-muted">
                            {m.reasoningSummary}
                          </div>
                        )}

                        {/* Formatted Answer */}
                        <div className="min-w-0">{renderMarkdown(displayText)}</div>

                        {/* KPI Highlights (shown after reveal completes) */}
                        {!isStreamingThis && m.highlights && m.highlights.length > 0 && (
                          <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                            {m.highlights.map((h) => (
                              <div
                                key={h.label}
                                className="rounded-xl border border-paper-border bg-white px-3 py-2"
                              >
                                <div className="font-mono text-[9px] uppercase tracking-wider text-ink-faint">
                                  {h.label}
                                </div>
                                <div className="mt-0.5 truncate font-mono text-xs font-bold text-ink tnum">
                                  {h.value}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Deep links */}
                        {!isStreamingThis && m.links && m.links.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {m.links.map((l) => (
                              <Link
                                key={l.href + l.label}
                                href={l.href}
                                className="inline-flex items-center gap-1 rounded-lg border border-ink/20 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-ink transition-colors hover:border-ink hover:bg-ink hover:text-white"
                              >
                                {l.label} <ArrowUpRight size={11} />
                              </Link>
                            ))}
                          </div>
                        )}

                        {/* Action Bar: Copy, Regenerate, Feedback */}
                        {!isStreamingThis && (
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-paper-line pt-2.5">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(m.text);
                                  setCopiedMsgId(m.id);
                                  setTimeout(() => setCopiedMsgId(null), 1600);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[10px] font-medium text-ink-faint hover:bg-white hover:text-ink"
                              >
                                {copiedMsgId === m.id ? <Check size={11} /> : <Copy size={11} />}
                                {copiedMsgId === m.id ? "Copied" : "Copy"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRegenerate(idx)}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-[10px] font-medium text-ink-faint hover:bg-white hover:text-ink"
                              >
                                <RotateCcw size={11} /> Regenerate
                              </button>
                              <button
                                type="button"
                                onClick={() => setMessageFeedback(m.id, "up")}
                                aria-label="Helpful"
                                className={clsx(
                                  "rounded-lg p-1.5 hover:bg-white",
                                  m.feedback === "up" ? "text-[#16A34A]" : "text-ink-faint hover:text-ink"
                                )}
                              >
                                <ThumbsUp size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setMessageFeedback(m.id, "down")}
                                aria-label="Needs improvement"
                                className={clsx(
                                  "rounded-lg p-1.5 hover:bg-white",
                                  m.feedback === "down" ? "text-[#DC2626]" : "text-ink-faint hover:text-ink"
                                )}
                              >
                                <ThumbsDown size={11} />
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Follow-up suggestions */}
                        {!isStreamingThis && m.followUps && m.followUps.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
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
                );
              })}

              {busy && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-2xl border border-paper-border bg-paper-soft px-4 py-2.5 font-mono text-xs text-ink-muted">
                    <span className="h-2 w-2 animate-ping rounded-full bg-ink" />
                    Thinking across live workspace metrics…
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Modern Multi-Line Composer Dock */}
        <div className="border-t border-paper-line bg-white px-3.5 py-3 sm:px-6 sm:py-3.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              askPulse(input);
            }}
            className="mx-auto max-w-3xl rounded-2xl border-[1.5px] border-paper-border bg-paper-soft/40 p-2 transition-all focus-within:border-ink focus-within:bg-white focus-within:shadow-tactile-sm"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  askPulse(input);
                }
              }}
              placeholder="Ask about Account Pulse CRM or anything outside CRM (SEO strategy, regex, code, general Q&A)..."
              className="w-full resize-none bg-transparent px-2.5 py-1.5 text-sm text-ink outline-none placeholder:text-ink-faint/75"
            />
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={activeThread?.focusClientId ?? "all"}
                  onChange={(e) => setFocusClientId(e.target.value)}
                  aria-label="Focus Client Scope"
                  className="rounded-lg border border-paper-border bg-white px-2.5 py-1 font-mono text-[11px] font-medium text-ink outline-none hover:border-ink"
                >
                  <option value="all">Scope: All Portfolio ({clients.length})</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      Scope: {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={modelChoice}
                  onChange={(e) => setModelChoice(e.target.value)}
                  aria-label="AI Model"
                  className="rounded-lg border border-paper-border bg-white px-2.5 py-1 font-mono text-[11px] font-medium text-ink outline-none hover:border-ink"
                >
                  {PULSE_MODELS.map((m) => (
                    <option
                      key={m.value}
                      value={m.value}
                      disabled={m.value !== "pulse-brain" && !initialAiStatus?.configured}
                    >
                      {m.label}
                    </option>
                  ))}
                </select>
                <span className="hidden font-mono text-[10px] text-ink-faint sm:inline">
                  Enter to send · Shift+Enter newline
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {streamingMsgId ? (
                  <button
                    type="button"
                    onClick={stopStreaming}
                    className="inline-flex h-8 items-center gap-1 rounded-xl border border-ink bg-white px-2.5 font-mono text-[11px] font-semibold text-ink hover:bg-paper-soft"
                  >
                    <Square size={11} className="fill-ink" /> Skip
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={busy || !input.trim()}
                    aria-label="Send message"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-ink text-white transition-all hover:bg-ink-soft disabled:opacity-35"
                  >
                    <ArrowUp size={16} />
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
