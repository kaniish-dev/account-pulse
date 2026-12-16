import { NextResponse } from "next/server";
import { answerWithPulse } from "@/lib/pulseAssistant";
import { readOpsState, writeOpsState } from "@/lib/opsStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      question?: string;
      focusClientId?: string;
    };
    const question = String(body.question || "").trim();
    if (!question) {
      return NextResponse.json({ error: "Please enter a question for Pulse." }, { status: 400 });
    }

    const reply = await answerWithPulse({
      question,
      focusClientId: body.focusClientId,
    });

    // Record zero-token deterministic usage in AI Cost Governance log
    const ops = await readOpsState();
    ops.aiUsageLogs = [
      {
        id: `ai_pulse_${Date.now()}`,
        provider: "Deterministic Engine",
        model: "pulse-workspace-rag-v1",
        operation: `Pulse Chat: ${question.slice(0, 60)}`,
        clientId: body.focusClientId || "portfolio",
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        cacheHit: true,
        fallbackUsed: true,
        timestamp: new Date().toISOString(),
      },
      ...ops.aiUsageLogs,
    ].slice(0, 120);
    await writeOpsState(ops);

    return NextResponse.json({ ok: true, ...reply });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Pulse could not process your question." },
      { status: 500 }
    );
  }
}
