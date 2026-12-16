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
    };
    const question = String(body.question || "").trim();
    if (!question) {
      return NextResponse.json({ error: "Please enter a question for Pulse." }, { status: 400 });
    }

    const reply = await answerWithPulse({
      question,
      focusClientId: body.focusClientId,
      history: body.history,
    });

    // Record usage in AI Cost Governance log without blocking response unnecessarily
    const ops = await readOpsState();
    const tok = reply.tokensUsed;
    ops.aiUsageLogs = [
      {
        id: `ai_pulse_${Date.now()}`,
        provider: tok?.provider ?? "Pulse Brain",
        model: tok?.model ?? "pulse-brain-v2",
        operation: `Pulse Chat: ${question.slice(0, 60)}`,
        clientId: reply.resolvedClientId || body.focusClientId || "portfolio",
        inputTokens: tok?.input ?? 0,
        outputTokens: tok?.output ?? 0,
        costUsd: tok ? Number(((tok.input * 0.0000008 + tok.output * 0.000004)).toFixed(6)) : 0,
        cacheHit: !tok,
        fallbackUsed: !tok,
        timestamp: new Date().toISOString(),
      },
      ...ops.aiUsageLogs,
    ].slice(0, 120);
    writeOpsState(ops).catch(() => {});

    return NextResponse.json({ ok: true, ...reply });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Pulse could not process your question." },
      { status: 500 }
    );
  }
}
