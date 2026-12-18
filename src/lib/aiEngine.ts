/**
 * Unified AI Engine — Multi-Provider LLM Layer + Token Cost & Budget Guardrails
 *
 * Supports:
 * 1. Google Gemini (gemini-3.5-flash-lite)
 * 2. Anthropic Claude (claude-3-5-haiku-latest)
 * 3. OpenAI (gpt-4o-mini)
 * 4. Automatic deterministic zero-token fallback when no key is set or monthly cap is hit.
 *
 * Credentials are read from environment variables or server-only `.data/ai-config.json`
 * and never exposed to client browsers.
 */
import fs from "fs";
import path from "path";
import { dataFilePath } from "./runtimeData";
import { getMonthlyAiSpend, readOpsState, writeOpsState } from "./opsStore";
import { readSettings } from "./settingsStore";

export type AiProvider = "gemini" | "anthropic" | "openai";

export interface StoredAiConfig {
  provider: AiProvider;
  apiKey: string;
  model?: string;
}

export interface AiConfigStatus {
  configured: boolean;
  provider: AiProvider | null;
  providerLabel: string | null;
  model: string | null;
  source: "env" | "settings" | "none";
}

export interface LlmCallResult {
  ok: boolean;
  provider: AiProvider | "deterministic";
  providerLabel: string;
  modeLabel: "Gemini AI" | "Claude AI" | "OpenAI" | "Pulse Brain";
  model: string;
  text: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  cacheHit: boolean;
  fallbackUsed: boolean;
  error?: string;
}

const AI_CONFIG_FILE = dataFilePath("ai-config.json");
const CACHE_TTL_MS = 5 * 60 * 1000;
const responseCache = new Map<string, { value: LlmCallResult; expiresAt: number }>();

const DEFAULT_MODELS: Record<AiProvider, string> = {
  gemini: "gemini-3.5-flash-lite",
  anthropic: "claude-3-5-haiku-latest",
  openai: "gpt-4o-mini",
};

const PROVIDER_LABELS: Record<AiProvider, string> = {
  gemini: "Google Gemini",
  anthropic: "Anthropic Claude",
  openai: "OpenAI",
};

const MODE_LABELS: Record<AiProvider, "Gemini AI" | "Claude AI" | "OpenAI"> = {
  gemini: "Gemini AI",
  anthropic: "Claude AI",
  openai: "OpenAI",
};

// USD per 1 token (configurable approximation for agency cost ledger)
const PRICING_PER_TOKEN: Record<AiProvider, { input: number; output: number }> = {
  gemini: { input: 0.00000015, output: 0.0000006 },
  anthropic: { input: 0.0000008, output: 0.000004 },
  openai: { input: 0.00000015, output: 0.0000006 },
};

export function estimateCostUsd(provider: AiProvider, inputTokens: number, outputTokens: number): number {
  const rates = PRICING_PER_TOKEN[provider];
  return Number((inputTokens * rates.input + outputTokens * rates.output).toFixed(6));
}

function readStoredConfig(): StoredAiConfig | null {
  try {
    const raw = fs.readFileSync(AI_CONFIG_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoredAiConfig>;
    if (
      (parsed.provider === "gemini" || parsed.provider === "anthropic" || parsed.provider === "openai") &&
      typeof parsed.apiKey === "string" &&
      parsed.apiKey.trim().length > 0
    ) {
      return {
        provider: parsed.provider,
        apiKey: parsed.apiKey.trim(),
        model: parsed.model?.trim() || undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveAiConfig(provider: AiProvider, apiKey: string, model?: string): AiConfigStatus {
  const cleanKey = apiKey.trim();
  const dir = path.dirname(AI_CONFIG_FILE);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    AI_CONFIG_FILE,
    JSON.stringify(
      {
        provider,
        apiKey: cleanKey,
        model: model?.trim() || DEFAULT_MODELS[provider],
      },
      null,
      2
    ),
    "utf8"
  );
  responseCache.clear();
  return getAiConfigStatus();
}

export function clearAiConfig(): AiConfigStatus {
  try {
    if (fs.existsSync(AI_CONFIG_FILE)) fs.unlinkSync(AI_CONFIG_FILE);
  } catch {
    // ignore unlink failure
  }
  responseCache.clear();
  return getAiConfigStatus();
}

function resolveActiveProvider(): {
  provider: AiProvider;
  apiKey: string;
  model: string;
  source: "env" | "settings";
} | null {
  const stored = readStoredConfig();
  if (stored) {
    return {
      provider: stored.provider,
      apiKey: stored.apiKey,
      model: stored.model || DEFAULT_MODELS[stored.provider],
      source: "settings",
    };
  }

  const geminiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY)?.trim();
  if (geminiKey) {
    return {
      provider: "gemini",
      apiKey: geminiKey,
      model: process.env.GEMINI_MODEL?.trim() || DEFAULT_MODELS.gemini,
      source: "env",
    };
  }

  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (anthropicKey) {
    return {
      provider: "anthropic",
      apiKey: anthropicKey,
      model: process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODELS.anthropic,
      source: "env",
    };
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    return {
      provider: "openai",
      apiKey: openaiKey,
      model: process.env.OPENAI_MODEL?.trim() || DEFAULT_MODELS.openai,
      source: "env",
    };
  }

  return null;
}

export function getAiConfigStatus(): AiConfigStatus {
  const active = resolveActiveProvider();
  if (!active) {
    return {
      configured: false,
      provider: null,
      providerLabel: null,
      model: null,
      source: "none",
    };
  }
  return {
    configured: true,
    provider: active.provider,
    providerLabel: PROVIDER_LABELS[active.provider],
    model: active.model,
    source: active.source,
  };
}

function makeCacheKey(operation: string, systemPrompt: string, messages: { role: string; content: string }[]): string {
  const joined = `${operation}::${systemPrompt.slice(0, 400)}::${messages
    .map((m) => `${m.role}:${m.content}`)
    .join("|")}`;
  let hash = 0;
  for (let i = 0; i < joined.length; i++) {
    hash = (hash * 31 + joined.charCodeAt(i)) | 0;
  }
  return `${operation}:${hash}`;
}

async function invokeProvider(params: {
  provider: AiProvider;
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: { role: "user" | "assistant"; content: string }[];
  maxTokens: number;
}): Promise<{ text: string; inputTokens: number; outputTokens: number }> {
  const { provider, apiKey, model, systemPrompt, messages, maxTokens } = params;

  if (provider === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const contents = messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          maxOutputTokens: maxTokens,
          temperature: 0.2,
        },
      }),
      signal: AbortSignal.timeout(18_000),
    });

    const data = (await res.json().catch(() => null)) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      error?: { message?: string };
    } | null;

    if (!res.ok) {
      throw new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
    }
    const parts = data?.candidates?.[0]?.content?.parts ?? [];
    const text = (parts.some((p) => !p.thought && p.text) ? parts.filter((p) => !p.thought) : parts)
      .map((p) => p.text || "")
      .join("")
      .trim();
    if (!text) throw new Error("Gemini returned an empty response.");
    return {
      text,
      inputTokens: data?.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: data?.usageMetadata?.candidatesTokenCount ?? 0,
    };
  }

  if (provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        system: systemPrompt,
        messages,
      }),
      signal: AbortSignal.timeout(12_000),
    });
    const data = (await res.json().catch(() => null)) as {
      content?: { type?: string; text?: string }[];
      usage?: { input_tokens?: number; output_tokens?: number };
      error?: { message?: string };
    } | null;
    if (!res.ok) {
      throw new Error(data?.error?.message || `Anthropic HTTP ${res.status}`);
    }
    const text = data?.content?.find((c) => c.type === "text")?.text?.trim();
    if (!text) throw new Error("Anthropic returned an empty response.");
    return {
      text,
      inputTokens: data?.usage?.input_tokens ?? 0,
      outputTokens: data?.usage?.output_tokens ?? 0,
    };
  }

  // OpenAI
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      temperature: 0.2,
      messages: [{ role: "system", content: systemPrompt }, ...messages],
    }),
    signal: AbortSignal.timeout(12_000),
  });
  const data = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
    error?: { message?: string };
  } | null;
  if (!res.ok) {
    throw new Error(data?.error?.message || `OpenAI HTTP ${res.status}`);
  }
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("OpenAI returned an empty response.");
  return {
    text,
    inputTokens: data?.usage?.prompt_tokens ?? 0,
    outputTokens: data?.usage?.completion_tokens ?? 0,
  };
}

export async function probeAiProvider(): Promise<{
  ok: boolean;
  provider?: string;
  model?: string;
  message: string;
}> {
  const active = resolveActiveProvider();
  if (!active) {
    return {
      ok: false,
      message: "No AI API key configured. Add Gemini, OpenAI, or Anthropic key above.",
    };
  }
  try {
    const out = await invokeProvider({
      provider: active.provider,
      apiKey: active.apiKey,
      model: active.model,
      systemPrompt: "Respond with OK.",
      messages: [{ role: "user", content: "Ping" }],
      maxTokens: 16,
    });
    return {
      ok: true,
      provider: PROVIDER_LABELS[active.provider],
      model: active.model,
      message: `Connected · ${PROVIDER_LABELS[active.provider]} (${active.model}) responded (${out.inputTokens + out.outputTokens} tokens)`,
    };
  } catch (err) {
    return {
      ok: false,
      provider: PROVIDER_LABELS[active.provider],
      model: active.model,
      message: err instanceof Error ? err.message : "AI provider probe failed.",
    };
  }
}

export async function callConfiguredLlm(params: {
  operation: string;
  clientId: string;
  systemPrompt: string;
  messages: { role: "user" | "assistant"; content: string }[];
  fallbackText: string;
  maxTokens?: number;
  skipLog?: boolean;
  modelOverride?: string;
  forceDeterministic?: boolean;
}): Promise<LlmCallResult> {
  const active = resolveActiveProvider();
  const maxTokens = params.maxTokens ?? 800;

  if (!active || params.forceDeterministic) {
    return {
      ok: true,
      provider: "deterministic",
      providerLabel: "Pulse Brain",
      modeLabel: "Pulse Brain",
      model: "pulse-brain-v2",
      text: params.fallbackText,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      cacheHit: false,
      fallbackUsed: true,
    };
  }

  const chosenModel = params.modelOverride?.trim() || active.model;
  const cacheKey = makeCacheKey(
    `${params.operation}:${chosenModel}`,
    params.systemPrompt,
    params.messages
  );
  const cached = responseCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    const hit: LlmCallResult = {
      ...cached.value,
      cacheHit: true,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
    };
    if (!params.skipLog) await logAiUsage(params.operation, params.clientId, hit);
    return hit;
  }

  const ops = await readOpsState();
  const spend = getMonthlyAiSpend(ops);
  if (spend.budgetExhausted && ops.aiFallbackEnabled) {
    const budgetFallback: LlmCallResult = {
      ok: true,
      provider: "deterministic",
      providerLabel: "Pulse Brain (Budget Cap)",
      modeLabel: "Pulse Brain",
      model: "pulse-brain-v2",
      text: params.fallbackText,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      cacheHit: false,
      fallbackUsed: true,
      error: `Monthly AI budget cap ($${spend.budgetUsd}) reached — served deterministic fallback.`,
    };
    if (!params.skipLog) await logAiUsage(params.operation, params.clientId, budgetFallback);
    return budgetFallback;
  }

  try {
    const result = await invokeProvider({
      provider: active.provider,
      apiKey: active.apiKey,
      model: chosenModel,
      systemPrompt: params.systemPrompt,
      messages: params.messages,
      maxTokens,
    });
    const costUsd = estimateCostUsd(active.provider, result.inputTokens, result.outputTokens);
    const out: LlmCallResult = {
      ok: true,
      provider: active.provider,
      providerLabel: PROVIDER_LABELS[active.provider],
      modeLabel: MODE_LABELS[active.provider],
      model: chosenModel,
      text: result.text,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      costUsd,
      cacheHit: false,
      fallbackUsed: false,
    };
    responseCache.set(cacheKey, { value: out, expiresAt: Date.now() + CACHE_TTL_MS });
    if (!params.skipLog) await logAiUsage(params.operation, params.clientId, out);
    return out;
  } catch (err) {
    const fb: LlmCallResult = {
      ok: true,
      provider: "deterministic",
      providerLabel: "Pulse Brain (Fallback)",
      modeLabel: "Pulse Brain",
      model: "pulse-brain-v2",
      text: params.fallbackText,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      cacheHit: false,
      fallbackUsed: true,
      error: err instanceof Error ? err.message : "Provider error; used fallback.",
    };
    if (!params.skipLog) await logAiUsage(params.operation, params.clientId, fb);
    return fb;
  }
}

export async function logAiUsage(operation: string, clientId: string, result: LlmCallResult): Promise<void> {
  try {
    const ops = await readOpsState();
    ops.aiUsageLogs = [
      {
        id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        provider: result.providerLabel,
        model: result.model,
        operation: operation.slice(0, 72),
        clientId: clientId || "portfolio",
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        costUsd: result.costUsd,
        cacheHit: result.cacheHit,
        fallbackUsed: result.fallbackUsed,
        timestamp: new Date().toISOString(),
      },
      ...ops.aiUsageLogs,
    ].slice(0, 120);
    await writeOpsState(ops);
  } catch {
    // Non-fatal logging failure
  }
}

export async function getActiveAiTone(): Promise<"concise" | "consultative" | "executive"> {
  const settings = await readSettings();
  return settings.aiDraftTone ?? "concise";
}
