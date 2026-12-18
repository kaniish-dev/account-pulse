import { NextResponse } from "next/server";
import { callConfiguredLlm, getAiConfigStatus } from "@/lib/aiEngine";
import { computeBlueprintHealth } from "@/lib/blueprintHealth";
import { REDDIT_PERFORMANCE_BY_CLIENT } from "@/lib/data/sepDetails";
import { buildDraft } from "@/lib/drafts";
import {
  clientOpportunities,
  computeGaps,
  computeHealth,
  computeWorkload,
  forecastClient,
  performanceScore,
  recommendAction,
} from "@/lib/engine";
import { formatINR, toINR } from "@/lib/money";
import { getMonthlyAiSpend, readOpsState } from "@/lib/opsStore";
import type { WorkflowStage } from "@/lib/opsTypes";
import { readScopeStore } from "@/lib/scopeStore";
import { readSettings } from "@/lib/settingsStore";
import { getClients } from "@/lib/store";
import type { DraftKind } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AiTaskKind = "client_diagnosis" | "comms_draft" | "forecast_explain" | "workflow_classify";

const WORKFLOW_STAGE_LIST: WorkflowStage[] = [
  "Research",
  "Submitted for QC",
  "Approved",
  "Rejected",
  "Rework",
  "Execution",
  "Delivery verification",
  "Master SEP reconciliation",
];

function fallbackClassifyChat(
  rawChat: string,
  defaultClientId: string,
  clientIds: { id: string; name: string }[]
): {
  clientId: string;
  title: string;
  assigneeName: string;
  stage: WorkflowStage;
  chatDoneClaimed: boolean;
  inMasterSep: boolean;
  summary: string;
} {
  const lower = rawChat.toLowerCase();
  const matchedClient =
    clientIds.find((c) => lower.includes(c.id.toLowerCase()) || lower.includes(c.name.toLowerCase()))?.id ??
    defaultClientId;

  let stage: WorkflowStage = "Execution";
  if (/\b(qc|review|check|pending approval)\b/i.test(lower)) stage = "Submitted for QC";
  else if (/\b(reject|failed|change|rework|fix|update)\b/i.test(lower)) stage = "Rework";
  else if (/\b(approve|cleared|greenlit)\b/i.test(lower)) stage = "Approved";
  else if (/\b(research|prospect|list|shortlist)\b/i.test(lower)) stage = "Research";
  else if (/\b(sep|sheet|sync|missing)\b/i.test(lower)) stage = "Master SEP reconciliation";
  else if (/\b(done|live|published|delivered|completed)\b/i.test(lower)) stage = "Delivery verification";

  const chatDoneClaimed = /\b(done|live|published|delivered|completed|sent)\b/i.test(lower);
  const inMasterSep = !/\b(not in sep|missing.*sep|update sep|add to sep)\b/i.test(lower) && stage === "Master SEP reconciliation";

  const title = rawChat
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 68);

  return {
    clientId: matchedClient,
    title: title || "Teams workflow update",
    assigneeName: "SEO Execution",
    stage,
    chatDoneClaimed,
    inMasterSep,
    summary: `Classified as "${stage}"${chatDoneClaimed ? " (delivery claimed in chat — verify in Master SEP before marking complete)" : ""}.`,
  };
}

export async function GET() {
  const [status, ops] = await Promise.all([Promise.resolve(getAiConfigStatus()), readOpsState()]);
  return NextResponse.json({
    ok: true,
    status,
    spend: getMonthlyAiSpend(ops),
    fallbackEnabled: ops.aiFallbackEnabled,
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      task?: AiTaskKind;
      clientId?: string;
      channel?: "seo" | "geo" | "reddit" | "Email" | "Teams" | "Slack";
      draftKind?: DraftKind;
      chatMessage?: string;
      instruction?: string;
    };

    const task = body.task;
    if (!task) {
      return NextResponse.json({ error: "Missing AI task type." }, { status: 400 });
    }

    const [clients, ops, scopeStore, settings] = await Promise.all([
      getClients(),
      readOpsState(),
      readScopeStore(),
      readSettings(),
    ]);

    if (task === "workflow_classify") {
      const rawChat = String(body.chatMessage || "").trim();
      if (!rawChat) {
        return NextResponse.json({ error: "Paste a Teams or Slack update to classify." }, { status: 400 });
      }
      const clientList = clients.map((c) => ({ id: c.id, name: c.name }));
      const fallback = fallbackClassifyChat(rawChat, body.clientId || clients[0]?.id || "vipshaadi", clientList);
      const fallbackJson = JSON.stringify(fallback);

      const res = await callConfiguredLlm({
        operation: "Workflow Chat Triage",
        clientId: fallback.clientId,
        systemPrompt: `You classify agency Microsoft Teams / Slack messages into Account Pulse workflow items.
Return ONLY valid JSON with exact keys:
{"clientId":"<one of ${clientList.map((c) => c.id).join("|")}>","title":"<short task title <=65 chars>","assigneeName":"<person or team name>","stage":"<one of ${WORKFLOW_STAGE_LIST.join("|")}>","chatDoneClaimed":boolean,"inMasterSep":boolean,"summary":"<1 concise sentence>"}
Rule: If chat claims work is done/live without confirming Master SEP entry, set chatDoneClaimed=true and inMasterSep=false.`,
        messages: [{ role: "user", content: rawChat.slice(0, 800) }],
        fallbackText: fallbackJson,
        maxTokens: 250,
      });

      let structured = fallback;
      if (!res.fallbackUsed) {
        try {
          const match = res.text.match(/\{[\s\S]*\}/);
          if (match) {
            const parsed = JSON.parse(match[0]) as Partial<typeof fallback>;
            structured = {
              clientId: clientList.some((c) => c.id === parsed.clientId) ? String(parsed.clientId) : fallback.clientId,
              title: parsed.title ? String(parsed.title).slice(0, 80) : fallback.title,
              assigneeName: parsed.assigneeName ? String(parsed.assigneeName).slice(0, 40) : fallback.assigneeName,
              stage: WORKFLOW_STAGE_LIST.includes(parsed.stage as WorkflowStage)
                ? (parsed.stage as WorkflowStage)
                : fallback.stage,
              chatDoneClaimed: typeof parsed.chatDoneClaimed === "boolean" ? parsed.chatDoneClaimed : fallback.chatDoneClaimed,
              inMasterSep: typeof parsed.inMasterSep === "boolean" ? parsed.inMasterSep : fallback.inMasterSep,
              summary: parsed.summary ? String(parsed.summary) : fallback.summary,
            };
          }
        } catch {
          structured = fallback;
        }
      }

      return NextResponse.json({
        ok: true,
        structured,
        text: structured.summary,
        mode: res.modeLabel,
        provider: res.providerLabel,
        model: res.model,
        tokensUsed: { input: res.inputTokens, output: res.outputTokens },
        costUsd: res.costUsd,
        cacheHit: res.cacheHit,
        fallbackUsed: res.fallbackUsed,
      });
    }

    const client = clients.find((c) => c.id === body.clientId) ?? clients[0];
    if (!client) {
      return NextResponse.json({ error: "Client not found." }, { status: 404 });
    }

    const fc = forecastClient(client);
    const health = computeHealth(client, fc);
    const workload = computeWorkload(client);
    const gaps = computeGaps(client);
    const opps = clientOpportunities(client, health.band);
    const topOpp = opps.find((o) => !o.blocked) ?? null;
    const rec = recommendAction(health.band, workload, topOpp);
    const retainerInr = toINR(client.retainer, client.currency);
    const scopeItems = scopeStore.items.filter((i) => i.clientId === client.id && i.period === "2026-12");
    const imps = scopeStore.implementations.filter((i) => i.clientId === client.id);
    const pendingImp = imps.filter((i) => !i.clientImplementedDate);
    const bpHealth = computeBlueprintHealth({
      clientId: client.id,
      seoScore: performanceScore(client, fc),
      bgoDimensions: ops.bgoScoresByClient[client.id] ?? ops.bgoScoresByClient.lakeview ?? [],
      implementationItems: ops.implementationByClient[client.id] ?? [],
      config: ops.healthConfig,
    });

    const compactClientFacts = JSON.stringify({
      client: client.name,
      industry: client.industry,
      am: client.accountManager,
      retainerInr: Math.round(retainerInr),
      health: { score: health.score, band: health.band, reason: health.reason },
      blueprint3Pillar: {
        score: bpHealth.overallScore ?? bpHealth.provisionalScore,
        status: bpHealth.bandLabel,
        warnings: bpHealth.alerts,
      },
      delivery: {
        deliveredUnits: workload.deliveredUnits,
        plannedUnits: workload.plannedUnits,
        varianceUnits: workload.varianceUnits,
        status: workload.deliveryStatus,
        outOfScopeRequests: workload.outOfScopeRequests,
      },
      seoForecast: {
        nextMonth: fc.nextMonth,
        clicks: fc.forecast,
        range: [fc.lower, fc.upper],
        reliable: fc.reliable,
        drift: fc.driftDetected ? fc.driftMonth : null,
      },
      scopeDec2026: scopeItems.map((s) => `${s.activityName}: ${s.completedQuantity}/${s.plannedQuantity}`),
      pendingImplementations: pendingImp.map((p) => `${p.taskName} (by ${p.discoveredBy}, notes: ${p.notes || "client push"})`),
      topRecommendation: rec.label,
      topUpsellInr: topOpp ? { name: topOpp.serviceLabel, priceInr: Math.round(toINR(topOpp.monthlyPrice, client.currency)) } : null,
      tone: settings.aiDraftTone,
    });

    if (task === "client_diagnosis") {
      const fallbackText = [
        `**Account Diagnosis — ${client.name} (${health.score}/100 · ${health.band.toUpperCase()})**`,
        `- **Primary Driver:** ${health.reason}`,
        `- **Delivery vs Client Dependencies:** ${scopeItems.map((s) => `${s.activityName} ${s.completedQuantity}/${s.plannedQuantity}`).join(" · ") || `${workload.deliveredUnits}/${workload.plannedUnits} units`} (${pendingImp.length} item(s) pending client implementation).`,
        `- **Scope & Retainer Exposure:** ${workload.deliveredUnits}/${workload.plannedUnits} units delivered (${workload.deliveryStatus}, ${workload.outOfScopeRequests} out-of-scope requests) on ${formatINR(retainerInr)}/mo.`,
        `- **Recommended Next 7-Day Moves:** 1) ${rec.rationale} 2) Close pending client implementations (${pendingImp[0]?.taskName ?? "none blocking"}). 3) Review ${fc.nextMonth} forecast (${fc.forecast.toLocaleString()} clicks${fc.driftDetected ? ", drift flagged" : ""}).`,
      ].join("\n");

      const res = await callConfiguredLlm({
        operation: `Client Diagnosis (${client.name})`,
        clientId: client.id,
        systemPrompt: `You are an agency account strategist at Opositive analyzing verified data for ${client.name}.
Write a crisp 4-bullet Executive Diagnosis using ONLY the verified numbers in CLIENT_FACTS:
1) Root Cause (health + metrics)
2) Agency Delivery vs Client Implementation Bottleneck
3) Margin / Hours Exposure (in ₹)
4) Top 3 Concrete 7-Day Actions for ${client.accountManager}
Never invent numbers or mention acceptance %.
CLIENT_FACTS: ${compactClientFacts}`,
        messages: [{ role: "user", content: body.instruction?.trim() || `Diagnose ${client.name} and prioritize next moves.` }],
        fallbackText,
        maxTokens: 650,
      });

      return NextResponse.json({
        ok: true,
        text: res.text,
        mode: res.modeLabel,
        provider: res.providerLabel,
        model: res.model,
        tokensUsed: { input: res.inputTokens, output: res.outputTokens },
        costUsd: res.costUsd,
        cacheHit: res.cacheHit,
        fallbackUsed: res.fallbackUsed,
      });
    }

    if (task === "forecast_explain") {
      type AiTaskChannel = "seo" | "geo" | "reddit" | "dadr" | "ai_visibility" | "ai_overviews" | "llm_referral" | "keyword_rankings" | "non_branded" | "Email" | "Teams" | "Slack";
      const rawCh = (body.channel || "seo") as AiTaskChannel;
      const ch = rawCh;
      const reddit = REDDIT_PERFORMANCE_BY_CLIENT[client.id];
      const fallbackText =
        ch === "reddit"
          ? `${client.name} Reddit channel: ${reddit?.contracted ? `${reddit.threadsLive}/${reddit.threadsPlannedMonthly} threads & ${reddit.commentsLive}/${reddit.commentsPlannedMonthly} comments live (${reddit.topCommunities.join(", ") || "core subreddits"}).` : "Reddit Forum Marketing is not currently contracted — eligible expansion lever."}`
          : ch === "geo" || ch === "ai_visibility" || ch === "ai_overviews" || ch === "llm_referral"
            ? `${client.name} GEO / AI search trajectory depends on brand entity mentions, citation share on AI Overviews / ChatGPT / Perplexity / Gemini, and technical llms.txt + schema implementation (${pendingImp.length} technical pushes pending).`
            : `${client.name} SEO projection for ${fc.nextMonth} is ${fc.forecast.toLocaleString()} clicks (90% range ${fc.lower.toLocaleString()}–${fc.upper.toLocaleString()}). ${fc.driftDetected ? `Drift was detected in ${fc.driftMonth}, widening uncertainty; ` : ""}${fc.reliable ? "Prediction band is within tight tolerance." : "Band is currently wide—audit unimplemented fixes and keyword velocity."}`;

      const res = await callConfiguredLlm({
        operation: `Forecast Narrative (${ch.toUpperCase()} · ${client.name})`,
        clientId: client.id,
        systemPrompt: `You explain multi-channel forecasts cleanly to agency account managers and clients.
Focus on channel=${ch.toUpperCase()} for ${client.name}. Explain what drives the projection, confidence/drift signals, and 2 levers to beat forecast next month. Use ONLY CLIENT_FACTS. Keep under 160 words.
CLIENT_FACTS: ${compactClientFacts}
REDDIT_METRICS: ${JSON.stringify(reddit ?? null)}`,
        messages: [{ role: "user", content: `Explain the ${ch.toUpperCase()} forecast for ${client.name}.` }],
        fallbackText,
        maxTokens: 450,
      });

      return NextResponse.json({
        ok: true,
        text: res.text,
        mode: res.modeLabel,
        provider: res.providerLabel,
        model: res.model,
        tokensUsed: { input: res.inputTokens, output: res.outputTokens },
        costUsd: res.costUsd,
        cacheHit: res.cacheHit,
        fallbackUsed: res.fallbackUsed,
      });
    }

    if (task === "comms_draft") {
      const kind: DraftKind = body.draftKind ?? rec.draftKind;
      const view = { client, health, workload, gaps, recommendation: rec, topOpportunity: topOpp };
      const ruleDraft = buildDraft(view, kind, fc, topOpp);
      const deliveryChannel = body.channel === "Teams" || body.channel === "Slack" ? body.channel : "Email";

      const res = await callConfiguredLlm({
        operation: `AI Draft (${kind} · ${client.name})`,
        clientId: client.id,
        systemPrompt: `You write client-ready ${deliveryChannel} communications for Opositive Account Managers.
Tone: ${settings.aiDraftTone}.
Draft type: ${kind} (${ruleDraft.title}).
Rules:
- Use ONLY verified facts from CLIENT_FACTS and RULE_BASELINE below.
- Express money ONLY in Indian Rupees (₹). Never mention acceptance %.
- Keep it crisp, warm, accountable, and ready for AM human sign-off.
- Start with "Subject: ..." on the first line, then a blank line, then the message body.
CLIENT_FACTS: ${compactClientFacts}
RULE_BASELINE:
${ruleDraft.body}`,
        messages: [
          {
            role: "user",
            content: body.instruction?.trim() || `Write a ${settings.aiDraftTone} ${deliveryChannel} ${kind} message for ${client.name}.`,
          },
        ],
        fallbackText: `Subject: ${ruleDraft.title}\n\n${ruleDraft.body}`,
        maxTokens: 650,
      });

      const firstLineMatch = res.text.match(/^Subject:\s*(.+)\r?\n\r?\n([\s\S]+)$/i);
      const subject = firstLineMatch ? firstLineMatch[1].trim() : ruleDraft.title;
      const draftBody = firstLineMatch ? firstLineMatch[2].trim() : res.text.trim();

      return NextResponse.json({
        ok: true,
        subject,
        text: draftBody,
        mode: res.modeLabel,
        provider: res.providerLabel,
        model: res.model,
        tokensUsed: { input: res.inputTokens, output: res.outputTokens },
        costUsd: res.costUsd,
        cacheHit: res.cacheHit,
        fallbackUsed: res.fallbackUsed,
      });
    }

    return NextResponse.json({ error: `Unsupported task: ${task}` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI task failed." },
      { status: 500 }
    );
  }
}
