import { NextResponse } from "next/server";
import { answerWithPulse, type PulseHistoryTurn } from "@/lib/pulseAssistant";
import { readOpsState, writeOpsState } from "@/lib/opsStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      question?: string;
      focusClientId?: string;
      history?: PulseHistoryTurn[];
      modelChoice?: string;
    };
    const question = String(body.question || "").trim();
    if (!question) {
      return NextResponse.json({ error: "Please enter a question for Pulse." }, { status: 400 });
    }

    const reply = await answerWithPulse({
      question,
      focusClientId: body.focusClientId,
      history: body.history,
      modelChoice: body.modelChoice,
    });

    // AI Engine usage is already logged inside callConfiguredLlm() when live/cached LLM runs;
    // log local Pulse Brain turns here so Settings > AI Cost Governance tracks every chat turn.
    if (!reply.tokensUsed) {
      const ops = await readOpsState();
      ops.aiUsageLogs = [
        {
          id: `ai_pulse_${Date.now()}`,
          provider: "Pulse Brain",
          model: "pulse-brain-v2",
          operation: `Pulse Chat: ${question.slice(0, 60)}`,
          clientId: reply.resolvedClientId || body.focusClientId || "portfolio",
          inputTokens: 0,
          outputTokens: 0,
          costUsd: 0,
          cacheHit: true,
          fallbackUsed: true,
          timestamp: new Date().toISOString(),
        },
        ...ops.aiUsageLogs,
      ].slice(0, 120);
      writeOpsState(ops).catch(() => {});
    }

    return NextResponse.json({ ok: true, ...reply });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Pulse could not process your question." },
      { status: 500 }
    );
  }
}
