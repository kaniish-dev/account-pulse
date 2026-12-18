/**
 * Pulse Brain v2 — Multi-Turn Workspace Intelligence & Reasoning Engine
 *
 * Combines:
 * 1. A local, deterministic multi-turn Reasoning Engine (0 external tokens required)
 *    capable of coreference resolution, multi-client comparisons, rankings, score
 *    diagnostics, WOW/MOM & query breakdowns, client drafts, scope/2-week impact,
 *    team ops/BGO workflows, profitability (INR), and SEO/GEO/Reddit forecasts.
 * 2. Optional live Claude / OpenAI synthesis grounded strictly in verified live
 *    workspace facts when ANTHROPIC_API_KEY or OPENAI_API_KEY is configured.
 */
import { buildDraft } from "./drafts";
import { callConfiguredLlm, getAiConfigStatus } from "./aiEngine";
import { computePortfolio, forecastClient, rankOpportunities, type OpportunityContext } from "./engine";
import { computeBlueprintHealth } from "./blueprintHealth";
import { performanceScore } from "./engine";
import { REDDIT_PERFORMANCE_BY_CLIENT } from "./data/sepDetails";
import { formatINR, toINR } from "./money";
import { getRolePermissions, readOpsState } from "./opsStore";
import { getClientScopeSummaryMap, readScopeStore } from "./scopeStore";
import { readSettings } from "./settingsStore";
import { getClients, getManagers } from "./store";
import { getGoogleSheetsIntegrationSummary, readGoogleSheetsConfig } from "./googleSheetsLive";
import { getRadar37Config } from "./radar37Mcp";
import { dataforseoConfigured } from "./dataforseo";
import { serpApiConfigured } from "./serpapi";
import { supabaseConfigured } from "./supabase";

export interface PulseLink {
  label: string;
  href: string;
}

export interface PulseHistoryTurn {
  role: "user" | "assistant" | "pulse";
  text: string;
}

export interface PulseReply {
  answer: string;
  highlights: { label: string; value: string }[];
  links: PulseLink[];
  suggestedFollowUps: string[];
  mode: "Pulse Brain" | "Gemini AI" | "Claude AI" | "OpenAI";
  resolvedClientId?: string | null;
  reasoningSummary?: string;
  tokensUsed?: { input: number; output: number; model: string; provider: string };
}

async function gatherWorkspaceSnapshot() {
  const [clients, managers, ops, scopeStore, scopeMap, settings, sheetsSummary, sheetsCfg, radarCfg] =
    await Promise.all([
      getClients(),
      getManagers(),
      readOpsState(),
      readScopeStore(),
      getClientScopeSummaryMap("2026-12"),
      readSettings(),
      getGoogleSheetsIntegrationSummary(),
      readGoogleSheetsConfig(),
      getRadar37Config(),
    ]);

  const contextByClient: Record<string, OpportunityContext> = {};
  for (const c of clients) {
    contextByClient[c.id] = {
      competitors: ops.competitorsByClient[c.id] ?? [],
      authority: ops.authorityByClient[c.id] ?? null,
      keywords: ops.keywordsByClient[c.id] ?? [],
      scopeSummary: scopeMap[c.id] ?? undefined,
    };
  }

  const portfolio = computePortfolio(clients, managers, scopeMap, contextByClient);
  const opps = rankOpportunities(clients, portfolio.bands, managers, contextByClient);

  const canViewRetainer = getRolePermissions(ops.activeRole).canViewRetainer;

  const clientSummaries = portfolio.views.map((v) => {
    const c = v.client;
    const retainerInr = toINR(c.retainer, c.currency);
    const scopeItems = scopeStore.items.filter(
      (i) => i.clientId === c.id && i.period === "2026-12"
    );
    const scopePlanned = scopeItems.reduce((s, i) => s + (i.plannedQuantity ?? 0), 0);
    const scopeCompleted = scopeItems.reduce((s, i) => s + (i.completedQuantity ?? 0), 0);
    const imps = scopeStore.implementations.filter((i) => i.clientId === c.id);
    const wow = ops.wowMomReports.find((r) => r.clientId === c.id && r.cadence === "WOW") ?? null;
    const mom = ops.wowMomReports.find((r) => r.clientId === c.id && r.cadence === "MOM") ?? null;
    const reddit = REDDIT_PERFORMANCE_BY_CLIENT[c.id] ?? null;
    const fc = forecastClient(c);
    const revPerPlannedUnitInr =
      v.workload.plannedUnits > 0 ? Math.round(retainerInr / v.workload.plannedUnits) : 0;
    const revPerDeliveredUnitInr =
      v.workload.deliveredUnits > 0 ? Math.round(retainerInr / v.workload.deliveredUnits) : 0;
    const keywords = ops.keywordsByClient[c.id] ?? [];
    const clientOpps = opps.all.filter((o) => o.clientId === c.id);
    const seoScore = performanceScore(c, fc);
    const blueprintHealth = computeBlueprintHealth({
      clientId: c.id,
      seoScore,
      bgoDimensions: ops.bgoScoresByClient[c.id] ?? ops.bgoScoresByClient.lakeview ?? [],
      implementationItems: ops.implementationByClient[c.id] ?? [],
      config: ops.healthConfig,
    });

    return {
      client: c,
      retainerInr,
      view: v,
      blueprintHealth,
      scopeItems,
      scopePlanned,
      scopeCompleted,
      implementations: imps,
      wow,
      mom,
      reddit,
      forecast: fc,
      revPerPlannedUnitInr,
      revPerDeliveredUnitInr,
      keywords,
      opportunities: clientOpps,
      authority: ops.authorityByClient[c.id] ?? null,
      workflows: ops.workflowTasks.filter((w) => w.clientId === c.id),
      commsDrafts: ops.communicationLogs.filter((d) => d.clientId === c.id),
    };
  });

  return {
    clients,
    managers,
    portfolio,
    opps,
    ops,
    scopeStore,
    settings,
    sheetsSummary,
    sheetsCfg,
    radarCfg,
    clientSummaries,
    canViewRetainer,
  };
}

type Snapshot = Awaited<ReturnType<typeof gatherWorkspaceSnapshot>>;
type ClientSummary = Snapshot["clientSummaries"][number];

function matchesClientName(text: string, s: ClientSummary): boolean {
  const lower = text.toLowerCase();
  const id = s.client.id.toLowerCase();
  const name = s.client.name.toLowerCase();
  return (
    lower.includes(name) ||
    lower.includes(id) ||
    (id === "vipshaadi" && /\b(vip|shaddi|shaadi|vipshaadi)\b/i.test(lower)) ||
    (id === "costseg" && /\b(cost\s*seg|costseg|segregation)\b/i.test(lower)) ||
    (id === "abcoffee" && /\b(ab\s*coffee|abcoffee|coffee)\b/i.test(lower)) ||
    (id === "lakeview" && /\b(lakeview|terrace)\b/i.test(lower)) ||
    (id === "happyco" && /\b(happy|happyco)\b/i.test(lower))
  );
}

function resolveClientContext(
  query: string,
  focusClientId: string | undefined,
  history: PulseHistoryTurn[],
  summaries: ClientSummary[]
): {
  mentioned: ClientSummary[];
  focused: ClientSummary | null;
  inferredFromHistory: boolean;
} {
  const mentioned = summaries.filter((s) => matchesClientName(query, s));
  if (mentioned.length > 0) {
    return { mentioned, focused: mentioned[0], inferredFromHistory: false };
  }

  // Check if user explicitly selected a client filter
  if (focusClientId && focusClientId !== "all") {
    const picked = summaries.find((s) => s.client.id === focusClientId) ?? null;
    if (picked) return { mentioned: [], focused: picked, inferredFromHistory: false };
  }

  // Multi-turn coreference: resolve pronoun / follow-up context from previous turns
  const hasPronounOrFollowUp =
    /\b(it|its|them|they|their|this|that|this account|this client|uska|uski|uske|iske|unka|woh|ye|same|next step|why|more details|elaborate|draft)\b/i.test(
      query
    ) || query.trim().split(/\s+/).length <= 5;

  if (hasPronounOrFollowUp && history.length > 0) {
    for (let i = history.length - 1; i >= Math.max(0, history.length - 6); i--) {
      const hit = summaries.filter((s) => matchesClientName(history[i].text, s));
      if (hit.length === 1) {
        return { mentioned: [], focused: hit[0], inferredFromHistory: true };
      }
    }
  }

  return { mentioned: [], focused: null, inferredFromHistory: false };
}

function isWorkspaceCrmQuestion(
  q: string,
  ctx: ReturnType<typeof resolveClientContext>,
  snap: Snapshot,
  focusClientId?: string
): boolean {
  if (ctx.mentioned.length > 0 || ctx.inferredFromHistory) return true;

  const lower = q.toLowerCase();
  // Mentioned an Account Manager by name
  if (snap.managers.some((m) => lower.includes(m.name.toLowerCase()))) return true;

  // Explicit Account Pulse CRM / agency operations / workspace terminology
  const crmSignal =
    /\b(account\s*pulse|portfolio|all\s*clients|all\s*5|our\s*clients|our\s*accounts|book\s*health|retainer|master\s*sep|\bsep\b|scope\s*master|3[- ]pillar|bgo|handoff|reconcil|outreach\s*qc|backlink\s*qc|\bwow\b|\bmom\b|radar\s*37|radar37|dataforseo|serpapi|google\s*sheets?|google\s*drive|ai\s*cost|token\s*spend|2[- ]week\s*impact|pending\s*push|over[- ]?deliver|out[- ]of[- ]scope|upsell|cross[- ]?sell|health\s*score|red\s*account|green\s*account|amber\s*account|in\s*crm|our\s*crm|this\s*tool|account\s*manager|ams?\b|workload|profitability|rescue\s*plan|wins\s*summary|wins\s*update)\b/i.test(
      lower
    );
  if (crmSignal) return true;

  // If a specific client filter is locked in the composer and the prompt asks about an account attribute
  if (
    focusClientId &&
    focusClientId !== "all" &&
    /\b(health|score|scope|forecast|report|deliver|upsell|pitch|draft|implement|query|queries|page|pages|risk|red|amber|green|why|status|summary|overview|keyword|reddit|geo|ai\s*visibility)\b/i.test(
      lower
    )
  ) {
    return true;
  }

  return false;
}

function buildDeterministicReply(
  q: string,
  snap: Snapshot,
  ctx: ReturnType<typeof resolveClientContext>,
  isCrmQuestion: boolean
): PulseReply {
  const lower = q.toLowerCase();
  const { mentioned, focused, inferredFromHistory } = ctx;

  const contextNote = focused
    ? inferredFromHistory
      ? `Resolved follow-up context → ${focused.client.name} (${focused.client.accountManager})`
      : `Focused on ${focused.client.name} (${focused.client.accountManager})`
    : `Analyzed all ${snap.clients.length} active accounts across live workspace modules`;

  // 0. Greetings / Who are you / Help
  if (
    /^(hi|hello|hey|hii|namaste|good morning|good evening|who are you|help|what can you do|capabilities)\b/i.test(
      lower
    ) &&
    q.trim().split(/\s+/).length <= 6
  ) {
    return {
      answer: `### Hello! I'm **Pulse** — your Account Pulse & General AI Copilot\n\nI'm trained on all of **Account Pulse CRM** (live health, WOW/MOM, scope deliverables, forecasting, team ops, APIs) **and** powered by Google Gemini so you can also ask **any question outside the CRM** (SEO strategy, coding, Excel/GA4 regex, writing, or general Q&A).\n\n**Try asking me:**\n- **CRM Diagnosis:** *"Why is Cost Segregation red and what should Rajat do first?"*\n- **Compare Accounts:** *"Compare VIP Shaadi and AB Coffee across health, scope & margin"*\n- **Scope & Impact:** *"Which implementations are pending client push?"*\n- **Out-of-CRM Strategy / General:** *"Give me a technical SEO checklist for Next.js SSR"* or *"Write a GSC regex to filter brand terms"*`,
      highlights: [
        { label: "Active Accounts", value: `${snap.clients.length}` },
        { label: "Healthy / Watch / Risk", value: `${snap.portfolio.counts.green} / ${snap.portfolio.counts.amber} / ${snap.portfolio.counts.red}` },
        { label: "Over-Delivered", value: `${snap.portfolio.overDeliveredClients} clients` },
      ],
      links: [
        { label: "Client Health", href: "/" },
        { label: "Scope Master", href: "/scope" },
        { label: "Reports & PPTX", href: "/reports" },
      ],
      suggestedFollowUps: [
        "Compare all 5 clients in a summary table",
        "Why is Cost Segregation at risk?",
        "Write a GSC regex to exclude brand queries",
      ],
      mode: "Pulse Brain",
      resolvedClientId: focused?.client.id ?? null,
      reasoningSummary: contextNote,
    };
  }

  // 0B. General / Out-of-CRM local deterministic fallback (when local 0-token Pulse Brain is forced)
  if (!isCrmQuestion) {
    return {
      answer: `### Outside CRM Scope (0-Token Local Mode)\n\nYou selected **Pulse Brain (0-Token Local)**, which only queries live **Account Pulse CRM** records cleanly at zero token cost.\n\nTo get a complete answer to general, strategy, coding, or non-CRM questions like *"${q.slice(0, 120)}"*, switch the model selector below to **Gemini 3.5 Flash-Lite** (connected and ready).`,
      highlights: [],
      links: [],
      suggestedFollowUps: [
        "Compare all 5 clients in a summary table",
        "Show Cost Segregation health diagnosis",
      ],
      mode: "Pulse Brain",
      resolvedClientId: null,
      reasoningSummary: "Out-of-CRM query routed to Gemini General Assistant when Gemini is active",
    };
  }

  // 1. Multi-Client Comparison OR Portfolio Comparison / Ranking Table
  const wantsCompare =
    mentioned.length >= 2 ||
    /\b(compare|comparison|vs\b|versus|rank|ranking|table|sabse|best|worst|highest|lowest|top\s*client|most\s*(risk|profitable|unpaid|behind|healthy))\b/i.test(
      lower
    );

  if (wantsCompare) {
    let rows = mentioned.length >= 2 ? [...mentioned] : [...snap.clientSummaries];

    if (/\b(profit|margin|contribution|retainer|revenue|yield)\b/i.test(lower)) {
      rows.sort((a, b) => b.retainerInr - a.retainerInr);
    } else if (/\b(unpaid|overrun|over-deliver|out-of-scope|leakage)\b/i.test(lower)) {
      rows.sort(
        (a, b) =>
          b.view.workload.outOfScopeRequests - a.view.workload.outOfScopeRequests ||
          b.view.workload.usedPct - a.view.workload.usedPct
      );
    } else if (/\b(scope|deliver|behind)\b/i.test(lower)) {
      const pct = (x: ClientSummary) => (x.scopePlanned > 0 ? x.scopeCompleted / x.scopePlanned : 1);
      rows.sort((a, b) => pct(a) - pct(b));
    } else if (/\b(worst|risk|red|lowest)\b/i.test(lower)) {
      rows.sort((a, b) => a.view.health.score - b.view.health.score);
    } else {
      rows.sort((a, b) => b.view.health.score - a.view.health.score);
    }

    const tableHeader = `| Client | AM | Health | Retainer / mo | Scope (Dec) | Out-of-Scope | Rev / Unit |\n| :--- | :--- | :---: | :---: | :---: | :---: | :---: |`;
    const tableLines = rows.map((s) => {
      const pct = s.scopePlanned > 0 ? Math.round((s.scopeCompleted / s.scopePlanned) * 100) : 0;
      const retCell = snap.canViewRetainer ? formatINR(s.retainerInr) : "Restricted";
      const unitCell = snap.canViewRetainer ? formatINR(s.revPerDeliveredUnitInr || s.revPerPlannedUnitInr) : "Restricted";
      return `| **${s.client.name}** | ${s.client.accountManager} | ${s.view.health.score}/100 (${s.view.health.band.toUpperCase()}) | ${retCell} | ${s.scopeCompleted}/${s.scopePlanned} (${pct}%) | ${s.view.workload.outOfScopeRequests} req | ${unitCell} |`;
    });

    const topHealth = [...snap.clientSummaries].sort((a, b) => b.view.health.score - a.view.health.score)[0];
    const topRisk = [...snap.clientSummaries].sort((a, b) => a.view.health.score - b.view.health.score)[0];
    const topRetainer = [...snap.clientSummaries].sort((a, b) => b.retainerInr - a.retainerInr)[0];

    return {
      answer: `### ${mentioned.length >= 2 ? `Side-by-Side Comparison (${rows.map((r) => r.client.name).join(" vs ")})` : "Portfolio Comparison & Ranking"}\n\n${tableHeader}\n${tableLines.join("\n")}\n\n**Key Takeaways:**\n- **Strongest Health:** **${topHealth.client.name}** (${topHealth.view.health.score}/100 · ${topHealth.client.accountManager})\n- **Highest Churn Risk:** **${topRisk.client.name}** (${topRisk.view.health.score}/100 · ${topRisk.view.health.reason})${snap.canViewRetainer ? `\n- **Largest Retainer:** **${topRetainer.client.name}** (${formatINR(topRetainer.retainerInr)}/mo)` : ""}`,
      highlights: [
        { label: "Top Health", value: `${topHealth.client.name} (${topHealth.view.health.score})` },
        { label: "Highest Risk", value: `${topRisk.client.name} (${topRisk.view.health.score})` },
        { label: snap.canViewRetainer ? "Top Retainer" : "Active Role", value: snap.canViewRetainer ? formatINR(topRetainer.retainerInr) : snap.ops.activeRole },
      ],
      links: [
        { label: "Client Health", href: "/" },
        { label: "Workload & Profit", href: "/workload" },
        { label: "Scope Matrix", href: "/scope" },
      ],
      suggestedFollowUps: [
        `Why is ${topRisk.client.name} scored ${topRisk.view.health.score}?`,
        `Draft a rescue plan for ${topRisk.client.name}`,
        "Which clients have eligible upsell gaps?",
      ],
      mode: "Pulse Brain",
      resolvedClientId: rows[0]?.client.id ?? null,
      reasoningSummary: `Compared ${rows.length} accounts across health, scope, unpaid hours, and INR profitability`,
    };
  }

  // 2. Draft / Compose Client Communication (Email, Slack, Rescue Plan, Wins, Scope Reminder, Pitch)
  if (/\b(draft|write|compose|email|mail|slack|whatsapp|message|reply|letter|send|bhejo|likho|bana)\b/i.test(lower)) {
    const target =
      focused ??
      [...snap.clientSummaries].sort((a, b) => a.view.health.score - b.view.health.score)[0];
    const topOpp = target.opportunities.find((o) => !o.blocked) ?? target.opportunities[0] ?? null;

    let kind = target.view.recommendation.draftKind;
    if (/\b(rescue|save|risk|escalation)\b/i.test(lower)) kind = "rescue";
    else if (/\b(upsell|cross|pitch|proposal|expand|add-on)\b/i.test(lower)) kind = "pitch";
    else if (/\b(scope|overrun|unpaid|boundary|reminder)\b/i.test(lower)) kind = "scope";
    else if (/\b(win|wins|summary|weekly|mom|update)\b/i.test(lower)) kind = "wins";

    const draft = buildDraft(target.view, kind, target.forecast, topOpp);

    return {
      answer: `### ${draft.title}\n\nReady-to-review draft prepared from **${target.client.name}**'s live metrics (AM: **${target.client.accountManager}**):\n\n\`\`\`text\n${draft.body}\n\`\`\`\n\n*Note: Pulse never auto-sends client emails. Review and copy directly from the block above.*`,
      highlights: [
        { label: "Client", value: target.client.name },
        { label: "Draft Type", value: kind.toUpperCase() },
        { label: "Health", value: `${target.view.health.score}/100` },
      ],
      links: [
        { label: `Open ${target.client.name} Workbench`, href: `/clients/${target.client.id}` },
        { label: "Comms Governance", href: "/operations" },
      ],
      suggestedFollowUps: [
        `Show ${target.client.name}'s full WOW/MOM & top queries`,
        `Why is ${target.client.name}'s health ${target.view.health.score}?`,
        `Draft an upsell pitch for AB Coffee`,
      ],
      mode: "Pulse Brain",
      resolvedClientId: target.client.id,
      reasoningSummary: `${contextNote} · Composed ${kind} draft using live metrics`,
    };
  }

  // 3. Health Score Diagnostics ("why is X red", "how is health calculated", parameter breakdown)
  if (
    /\b(why|reason|kaise|score|breakdown|red|amber|green|at risk|at-risk|health|diagnos|problem|issue)\b/i.test(
      lower
    ) &&
    focused
  ) {
    const s = focused;
    const paramRows = s.view.health.params
      .map(
        (p) =>
          `| ${p.label} | ${Math.round(p.weight * 100)}% | **${p.score === null ? "Missing" : `${p.score}/100`}** | ${p.note || "Signal tracked"} |`
      )
      .join("\n");

    const pillars = s.blueprintHealth;
    const composite = pillars.overallScore ?? pillars.provisionalScore ?? "Insufficient data";
    const riskFlags =
      pillars.alerts.length > 0
        ? `\n\n**Critical Risk Alerts (${pillars.redDiagnosis}):**\n${pillars.alerts.map((a) => `- ${a}`).join("\n")}`
        : "";

    return {
      answer: `### Health Diagnosis — **${s.client.name}** (${s.view.health.score}/100 · ${s.view.health.band.toUpperCase()})\n\n**Primary Reason:** ${s.view.health.reason}\n\n| Dimension | Weight | Score | Signal |\n| :--- | :---: | :---: | :--- |\n${paramRows}\n\n**3-Pillar Blueprint Composite (${composite}/100):**\n- **SEO Performance (50%):** ${pillars.seoHealth.score ?? "Insufficient data"}/100\n- **BGO / AM Coordination (25%):** ${pillars.bgoAmHealth.score ?? "Insufficient data"}/100\n- **Client Implementation (25%):** ${pillars.implementationHealth.score ?? "Insufficient data"}/100${riskFlags}\n\n**Recommended Next Action:** **${s.view.recommendation.label}** — ${s.view.recommendation.rationale}`,
      highlights: [
        { label: "Account Health", value: `${s.view.health.score}/100` },
        { label: "3-Pillar Score", value: `${composite}/100` },
        { label: "Clicks vs Target", value: `${s.client.history.at(-1)?.clicks.toLocaleString() ?? 0} / ${s.client.monthlyTarget.toLocaleString()}` },
      ],
      links: [
        { label: `Open ${s.client.name}`, href: `/clients/${s.client.id}` },
        { label: "Team Ops 3-Pillar", href: "/operations" },
      ],
      suggestedFollowUps: [
        `Draft a ${s.view.recommendation.draftKind} message for ${s.client.name}`,
        `Check ${s.client.name}'s implementation blockers`,
        `Show ${s.client.name}'s WOW/MOM metrics`,
      ],
      mode: "Pulse Brain",
      resolvedClientId: s.client.id,
      reasoningSummary: `${contextNote} · Evaluated 5-dimension health + 3-pillar blueprint model`,
    };
  }

  // 4. WOW / MOM Reports, Top Queries & Page Movement Breakdown
  if (/\b(wow|mom|query|queries|keyword|keywords|pages?|url|clicks|impressions|ctr|avg position|gsc|ga4|report|ppt|pptx)\b/i.test(lower)) {
    if (focused) {
      const s = focused;
      const report = (/\bmom\b/i.test(lower) ? s.mom : s.wow) ?? s.wow ?? s.mom;
      if (!report) {
        return {
          answer: `No WOW/MOM sheet has been imported for **${s.client.name}** yet. You can upload a WOW/MOM workbook or sync their live Google Sheet in **Reports & PPTX**, or download their branded **.pptx** deck directly.`,
          highlights: [
            { label: "Client", value: s.client.name },
            { label: "Tracked KWs", value: `${s.keywords.length}` },
          ],
          links: [{ label: "Open Reports & PPTX", href: "/reports" }],
          suggestedFollowUps: [
            "Show live Google Sheets mappings",
            `Show ${s.client.name}'s monthly scope & 2-week impact`,
          ],
          mode: "Pulse Brain",
          resolvedClientId: s.client.id,
          reasoningSummary: contextNote,
        };
      }

      const kpiTable = report.kpis
        .slice(0, 8)
        .map(
          (k) =>
            `| ${k.metric} | ${k.section} | ${k.previousValue ?? "—"} | **${k.currentValue ?? "—"}** | ${k.pctChange !== null && k.pctChange !== undefined ? `${k.pctChange >= 0 ? "+" : ""}${k.pctChange.toFixed(1)}%` : "—"} |`
        )
        .join("\n");

      const topQueries = report.queries.slice(0, 10);
      const queryTable =
        topQueries.length > 0
          ? `\n\n**Top Queries (${report.currentPeriodLabel}):**\n| Query | Segment | Prev Clicks | Curr Clicks | Delta |\n| :--- | :---: | :---: | :---: | :---: |\n${topQueries
              .map(
                (qr) =>
                  `| ${qr.query} | ${qr.isBranded ? "Branded" : "Non-Branded"} | ${qr.prevClicks} | **${qr.currClicks}** | ${qr.clicksDiff >= 0 ? `+${qr.clicksDiff}` : qr.clicksDiff} |`
              )
              .join("\n")}`
          : "";

      return {
        answer: `### ${report.cadence} Performance Breakdown — **${s.client.name}**\n*${report.previousPeriodLabel} → ${report.currentPeriodLabel}*\n\n| Metric | Section | Previous | Current | Change |\n| :--- | :--- | :---: | :---: | :---: |\n${kpiTable}${queryTable}`,
        highlights: [
          { label: "Cadence", value: report.cadence },
          { label: "KPIs Tracked", value: `${report.kpis.length}` },
          { label: "Top Queries", value: `${report.queries.length}` },
          { label: "Pages Tracked", value: `${report.pages.length}` },
        ],
        links: [
          { label: "Reports & PPTX Builder", href: "/reports" },
          { label: "Google Keyword Planner", href: "/reports" },
        ],
        suggestedFollowUps: [
          `Draft a weekly wins update for ${s.client.name}`,
          `Show ${s.client.name}'s SEO, GEO & Reddit forecast`,
        ],
        mode: "Pulse Brain",
        resolvedClientId: s.client.id,
        reasoningSummary: `${contextNote} · Extracted ${report.cadence} KPIs and query movement`,
      };
    }

    const available = snap.clientSummaries
      .map((s) => {
        const w = s.wow ? `WOW (${s.wow.kpis.length} KPIs, ${s.wow.queries.length} queries)` : "No WOW";
        const m = s.mom ? `MOM (${s.mom.kpis.length} KPIs)` : "No MOM";
        return `| **${s.client.name}** | ${w} | ${m} | ${s.keywords.length} keywords |`;
      })
      .join("\n");

    return {
      answer: `### WOW / MOM Reports & Query Coverage\n\n| Client | Weekly (WOW) | Monthly (MOM) | Tracked Keywords |\n| :--- | :--- | :--- | :---: |\n${available}\n\nAsk about any specific client (e.g. *"Show Lakeview Terrace WOW queries"*) to inspect their Top 20 query & page breakdown.`,
      highlights: [
        { label: "WOW Reports", value: `${snap.ops.wowMomReports.filter((r) => r.cadence === "WOW").length}` },
        { label: "MOM Reports", value: `${snap.ops.wowMomReports.filter((r) => r.cadence === "MOM").length}` },
      ],
      links: [{ label: "Open Reports & PPTX", href: "/reports" }],
      suggestedFollowUps: [
        "Show Lakeview Terrace WOW KPIs & top queries",
        "Show VIP Shaadi MOM deliverables",
      ],
      mode: "Pulse Brain",
      resolvedClientId: null,
      reasoningSummary: "Summarized WOW/MOM reports and keyword tracking across portfolio",
    };
  }

  // 5. Team Ops, Workflows, BGO Coordination, QC & Audit Trail
  if (/\b(ops|team ops|workflow|qc|outreach|rework|handoff|bgo|coordination|bottleneck|audit|governance)\b/i.test(lower)) {
    const list = focused ? focused.workflows : snap.ops.workflowTasks;
    const pendingQc = list.filter((w) => w.stage === "Submitted for QC" || w.stage === "Rework" || w.stage === "Rejected");
    const missingSep = list.filter((w) => w.chatDoneClaimed && !w.inMasterSep);
    const pendingComms = (focused ? focused.commsDrafts : snap.ops.communicationLogs).filter((c) => !c.humanApproved);

    const wfLines = list.slice(0, 7).map(
      (w) =>
        `| **${w.title}** | ${w.clientId} | ${w.assigneeRole} (${w.assigneeName}) | **${w.stage}** | ${w.inMasterSep ? "Yes" : "Missing in SEP"} |`
    );

    return {
      answer: `### Team Operations, QC & Coordination Governance${focused ? ` — ${focused.client.name}` : ""}\n\n| Task | Client | Owner | Stage | Master SEP |\n| :--- | :--- | :--- | :--- | :---: |\n${wfLines.join("\n") || "| No active workflow tasks | — | — | — | — |"}\n\n**Operational Alerts:**\n- **QC / Rework Pending:** ${pendingQc.length} task(s)\n- **Chat Done Claimed but Missing from Master SEP:** ${missingSep.length} reconciliation flag(s)\n- **Client Comms Awaiting Human Approval:** ${pendingComms.length} draft(s)`,
      highlights: [
        { label: "Workflow Tasks", value: `${list.length}` },
        { label: "QC / Rework", value: `${pendingQc.length}` },
        { label: "SEP Mismatch", value: `${missingSep.length}` },
        { label: "Pending Approvals", value: `${pendingComms.length}` },
      ],
      links: [{ label: "Open Team Ops & Health", href: "/operations" }],
      suggestedFollowUps: [
        "Show Account Managers & client ownership",
        "Show implementation blockers & 2-week impact",
      ],
      mode: "Pulse Brain",
      resolvedClientId: focused?.client.id ?? null,
      reasoningSummary: `${contextNote} · Checked QC workflows, SEP mismatches, and comms approvals`,
    };
  }

  // 6. Account Managers & Ownership
  if (/\b(ams?|account managers?|managers?|owners?|who handles|kis|kon)\b/i.test(lower)) {
    const table = snap.clientSummaries
      .map(
        (s) =>
          `| **${s.client.name}** | **${s.client.accountManager}** | ${s.client.industry} | ${s.view.health.score}/100 (${s.view.health.band.toUpperCase()}) | ${snap.canViewRetainer ? `${formatINR(s.retainerInr)}/mo` : "Restricted"} |`
      )
      .join("\n");
    const managerNames = snap.managers.map((m) => `**${m.name}**`).join(", ");
    return {
      answer: `### Account Manager Roster & Client Ownership\n\n**Active AMs (${snap.managers.length}):** ${managerNames}\n\n| Client | Account Manager | Industry | Health | Retainer |\n| :--- | :--- | :--- | :---: | :---: |\n${table}`,
      highlights: [
        { label: "Total AMs", value: `${snap.managers.length}` },
        { label: "Active Clients", value: `${snap.clients.length}` },
      ],
      links: [
        { label: "Client Health", href: "/" },
        { label: "Scope Matrix", href: "/scope" },
      ],
      suggestedFollowUps: [
        "Compare all clients by scope delivery & unit yield",
        "Show top upsell & cross-sell plans",
      ],
      mode: "Pulse Brain",
      resolvedClientId: focused?.client.id ?? null,
      reasoningSummary: "Loaded active Account Manager roster and client ownership matrix",
    };
  }

  // 7. Integrations / Google Sheets / APIs / Radar37 / DataForSEO / SerpApi
  if (
    /\b(integrat|api|sheet|sheets|dataforseo|serpapi|radar|radar37|mcp|supabase|firebase|addon|add-on|setting|live read|connect)\b/i.test(
      lower
    )
  ) {
    const mappedList = Object.values(snap.sheetsCfg.mappings)
      .map(
        (m) =>
          `- **${m.clientId}**: \`${m.spreadsheetId}\` (${m.lastSheetTitle ?? "Configured"}${m.lastSyncedAt ? ` · synced ${m.lastSyncedAt.slice(0, 10)}` : ""})`
      )
      .join("\n");
    const enabledAddOns = Object.entries(snap.settings.addOns)
      .filter(([, cfg]) => cfg.enabled)
      .map(([k]) => k);

    return {
      answer: `### Connected Stack & Integration Status\n\n| Integration | Status | Notes |\n| :--- | :---: | :--- |\n| **Google Sheets Live Sync** | ${snap.sheetsSummary.configured ? "Ready" : "Off"} | ${snap.sheetsSummary.serviceAccountEmail ?? "Set GOOGLE_SERVICE_ACCOUNT_FILE"} |\n| **DataForSEO (Keyword Planner)** | ${dataforseoConfigured ? "Live" : "Off"} | Google Ads Search Volume & CPC |\n| **SerpApi (Live SERP)** | ${serpApiConfigured ? "Live" : "Off"} | Live SERP & AI Overview check |\n| **Radar 37 MCP** | ${snap.radarCfg.token ? "Authorized" : "OAuth Req."} | ${snap.radarCfg.url} |\n| **Supabase Database** | ${supabaseConfigured ? "Connected" : "Fallback JSON"} | Clients & Outcomes store |\n| **Workspace Add-ons** | ${enabledAddOns.length ? `${enabledAddOns.length} Enabled` : "Standby"} | ${enabledAddOns.join(", ") || "Teams, Outlook, Gmail, Slack, Basecamp"} |\n\n**Mapped Client Sheets:**\n${mappedList || "- No Google Sheets mapped yet"}`,
      highlights: [
        { label: "Google Sheets", value: snap.sheetsSummary.configured ? "Ready" : "Off" },
        { label: "DataForSEO", value: dataforseoConfigured ? "Live" : "Off" },
        { label: "SerpApi", value: serpApiConfigured ? "Live" : "Off" },
        { label: "Radar 37 MCP", value: snap.radarCfg.token ? "Authorized" : "OAuth Req." },
      ],
      links: [
        { label: "Settings & Keys", href: "/settings" },
        { label: "Sync Live Sheets", href: "/reports" },
        { label: "Radar 37 Tab", href: "/operations" },
      ],
      suggestedFollowUps: [
        "Show live Radar 37 GEO visibility signals",
        "Check portfolio health & at-risk accounts",
      ],
      mode: "Pulse Brain",
      resolvedClientId: null,
      reasoningSummary: "Audited live environment variables, Google Sheets mappings, and Radar 37 status",
    };
  }

  // 8. Implementation & 2-Week Impact Window
  if (/\b(implement|impact|2 week|2-week|two week|discover|delivered|blocker|dependency|live push)\b/i.test(lower)) {
    const imps = focused ? focused.implementations : snap.scopeStore.implementations;
    const measured = imps.filter((i) => i.clientImplementedDate && (i.gscClicksPost !== null || i.gaSessionsPost !== null));
    const pending = imps.filter((i) => !i.clientImplementedDate);
    const rows = imps.slice(0, 8).map((i) => {
      const gsc = i.gscClicksPre !== null && i.gscClicksPost !== null ? `${i.gscClicksPre} → **${i.gscClicksPost}**` : "Pending";
      const ga = i.gaSessionsPre !== null && i.gaSessionsPost !== null ? `${i.gaSessionsPre} → **${i.gaSessionsPost}**` : "—";
      return `| **${i.taskName}** | ${i.clientId} | ${i.discoveredBy} (${i.discoveredDate}) | ${i.clientImplementedDate ?? "Pending push"} | ${gsc} | ${ga} |`;
    });
    return {
      answer: `### Implementation Lifecycle & 2-Week Pre/Post Impact${focused ? ` — ${focused.client.name}` : " (Portfolio)"}\n\n| Task | Client | Discovered | Implemented | GSC Clicks (14d) | GA Sessions (14d) |\n| :--- | :--- | :--- | :---: | :---: | :---: |\n${rows.join("\n") || "| No implementation items logged yet | — | — | — | — | — |"}`,
      highlights: [
        { label: "Total Tracked", value: `${imps.length}` },
        { label: "2-Wk Measured", value: `${measured.length}` },
        { label: "Pending Push", value: `${pending.length}` },
      ],
      links: [
        { label: "Implementation & Impact", href: `/scope${focused ? `?client=${focused.client.id}` : ""}` },
        { label: "Team Ops Register", href: "/operations" },
      ],
      suggestedFollowUps: [
        "Show December monthly scope completion by client",
        "Compare all 5 clients in a summary table",
      ],
      mode: "Pulse Brain",
      resolvedClientId: focused?.client.id ?? null,
      reasoningSummary: `${contextNote} · Evaluated 2-week pre/post GSC, GA & DA/DR implementation windows`,
    };
  }

  // 9. Scope Master Deliverables (Client-specific OR Portfolio Matrix)
  if (/\b(scope|deliverable|backlink|guest post|gp|website content|pr\b|completion|kitna|bacha)\b/i.test(lower)) {
    if (focused) {
      const s = focused;
      const pct = s.scopePlanned > 0 ? Math.round((s.scopeCompleted / s.scopePlanned) * 100) : 0;
      const tableRows = s.scopeItems.map(
        (i) =>
          `| **${i.activityName}** | ${i.service} | ${i.completedQuantity ?? 0} / ${i.plannedQuantity ?? 0} ${i.unit} | ${i.status} | ${i.owner} |`
      );
      return {
        answer: `### Monthly Scope — **${s.client.name}** (Dec 2026)\nOverall completion: **${s.scopeCompleted}/${s.scopePlanned} (${pct}%)** · Account Manager: **${s.client.accountManager}**\n\n| Deliverable | Service | Progress | Status | Owner |\n| :--- | :---: | :---: | :---: | :--- |\n${tableRows.join("\n") || "| No scope rows configured | — | — | — | — |"}`,
        highlights: [
          { label: "Completed", value: `${s.scopeCompleted}/${s.scopePlanned}` },
          { label: "Progress", value: `${pct}%` },
          { label: "Delivery Status", value: s.view.workload.deliveryStatus === "over" ? "Over-delivered" : s.view.workload.deliveryStatus === "under" ? "Under-delivered" : "On scope" },
        ],
        links: [
          { label: `Open ${s.client.name} Scope`, href: `/scope?client=${s.client.id}` },
          { label: "Workload & Profit", href: "/workload" },
        ],
        suggestedFollowUps: [
          `Show ${s.client.name}'s 2-week implementation impact`,
          `Check ${s.client.name}'s upsell opportunities`,
        ],
        mode: "Pulse Brain",
        resolvedClientId: s.client.id,
        reasoningSummary: `${contextNote} · Read December 2026 Scope Master rows`,
      };
    }

    const lines = snap.clientSummaries.map((s) => {
      const tags = s.scopeItems.map((i) => `${i.activityName}: ${i.completedQuantity ?? 0}/${i.plannedQuantity ?? 0}`).join(" · ");
      const pct = s.scopePlanned > 0 ? Math.round((s.scopeCompleted / s.scopePlanned) * 100) : 0;
      return `| **${s.client.name}** | ${s.client.accountManager} | **${s.scopeCompleted}/${s.scopePlanned} (${pct}%)** | ${tags} |`;
    });
    const totalPlanned = snap.clientSummaries.reduce((a, s) => a + s.scopePlanned, 0);
    const totalComp = snap.clientSummaries.reduce((a, s) => a + s.scopeCompleted, 0);
    return {
      answer: `### December 2026 Client-Wise Scope Matrix\n\n| Client | AM | Progress | Contracted Deliverables |\n| :--- | :--- | :---: | :--- |\n${lines.join("\n")}`,
      highlights: [
        { label: "Portfolio Scope", value: `${totalComp}/${totalPlanned}` },
        { label: "Completion", value: `${totalPlanned > 0 ? Math.round((totalComp / totalPlanned) * 100) : 0}%` },
      ],
      links: [
        { label: "Scope Master", href: "/scope" },
        { label: "Scope Workload", href: "/workload" },
      ],
      suggestedFollowUps: [
        "Show implementation 2-week impact",
        "Compare scope vs profitability in ₹",
      ],
      mode: "Pulse Brain",
      resolvedClientId: null,
      reasoningSummary: "Aggregated December 2026 deliverables across all 5 accounts",
    };
  }

  // 10. Upsell / Cross-Sell (expressed as % vs current retainer + strictly zero acceptance percentages!)
  if (/\b(upsell|cross-sell|cross sell|pitch|opportunity|opportunities|expansion|revenue)\b/i.test(lower)) {
    const list = focused ? focused.opportunities : snap.opps.all;
    const rows = list.slice(0, 8).map((o) => {
      const st = o.blocked ? `Deferred (${o.blockReason})` : `Ready · Priority ${o.priorityScore}/100`;
      const compNote = o.competitorSignals[0] ?? "Performance-triggered";
      return `| **${o.clientName}** | ${o.opportunityKind}: ${o.serviceLabel} | ${o.currentState} → **${o.recommendedPlan}** | ${compNote} | **+${o.retainerLiftPct}% vs retainer** (EV +${o.expectedLiftPct}%) | ${st} |`;
    });
    const avgReadyLift =
      snap.opps.scheduled.length > 0
        ? Math.round(snap.opps.scheduled.reduce((a, o) => a + o.retainerLiftPct, 0) / snap.opps.scheduled.length)
        : 0;
    return {
      answer: `### Upsell & Cross-Sell Pipeline${focused ? ` — ${focused.client.name}` : ""} (% Lift vs Current Retainer)\n\n| Client | Plan Type | Current → Recommended Plan | Competitor / Signal | Retainer Lift | Status |\n| :--- | :--- | :--- | :--- | :---: | :--- |\n${rows.join("\n") || "| No active service gaps | — | — | — | — | — |"}`,
      highlights: [
        { label: "Eligible Plans", value: `${snap.opps.all.filter((o) => !o.blocked).length}` },
        { label: "Avg Ready Lift", value: `+${avgReadyLift}% vs retainer` },
        { label: "Deferred", value: `${snap.opps.all.filter((o) => o.blocked).length}` },
      ],
      links: [{ label: "Upsell / Cross-Sell Workbench", href: "/opportunities" }],
      suggestedFollowUps: [
        "Draft an upsell pitch for AB Coffee",
        "Convert VIP Shaadi's out-of-scope requests to a paid add-on",
      ],
      mode: "Pulse Brain",
      resolvedClientId: focused?.client.id ?? null,
      reasoningSummary: `${contextNote} · Evaluated current gaps, performance momentum, and competitor benchmarks`,
    };
  }

  // 11. Workload & Profitability (Scope-Delivered)
  if (/\b(workload|profit|profitability|margin|unpaid|out-of-scope|out of scope|over-deliver|under-deliver|cost|retainer|contribution|paisa|price|inr|rupee)\b/i.test(lower)) {
    const list = focused ? [focused] : snap.clientSummaries;
    const totalRetainer = snap.clientSummaries.reduce((a, s) => a + s.retainerInr, 0);
    const rows = list.map((s) => {
      const w = s.view.workload;
      const statusLabel = w.deliveryStatus === "over" ? "Over-delivered" : w.deliveryStatus === "under" ? "Under-delivered" : "On scope";
      const retCell = snap.canViewRetainer ? `${formatINR(s.retainerInr)}/mo` : "Restricted";
      const unitCell = snap.canViewRetainer ? `${formatINR(s.revPerDeliveredUnitInr || s.revPerPlannedUnitInr)}/unit` : "Restricted";
      return `| **${s.client.name}** | ${s.client.accountManager} | ${retCell} | ${w.deliveredUnits}/${w.plannedUnits} (${Math.round(w.usedPct * 100)}%) | ${w.outOfScopeRequests} req | **${unitCell}** | ${statusLabel} |`;
    });
    return {
      answer: `### Scope-Delivered Workload & Unit Economics${snap.canViewRetainer ? " (₹)" : " (Retainers Restricted)"}\n\n| Client | AM | Retainer | Deliverables Done | Out-of-Scope | Rev / Delivered Unit | Status |\n| :--- | :--- | :---: | :---: | :---: | :---: | :--- |\n${rows.join("\n")}`,
      highlights: [
        { label: snap.canViewRetainer ? "Total Book" : "Role Access", value: snap.canViewRetainer ? formatINR(totalRetainer) : `Restricted (${snap.ops.activeRole})` },
        { label: "Over-Delivered", value: `${snap.portfolio.overDeliveredClients} clients` },
        { label: "Out-of-Scope Req", value: `${snap.portfolio.outOfScopeRequests}` },
      ],
      links: [
        { label: "Workload & Profitability", href: "/workload" },
        { label: "Scope Master", href: "/scope" },
      ],
      suggestedFollowUps: [
        "Draft a scope-conversion pitch for VIP Shaadi",
        "Compare all clients by scope delivery & unit yield",
      ],
      mode: "Pulse Brain",
      resolvedClientId: focused?.client.id ?? null,
      reasoningSummary: `${contextNote} · Computed unit yield by Scope Master deliverables completed vs planned`,
    };
  }

  // 12. Multi-Channel Forecasting (SEO / GEO / Reddit / Authority)
  if (/\b(forecast|projection|seo performance|geo performance|reddit|thread|comment|subreddit|aio|llm|chatgpt|perplexity|da|dr|authority)\b/i.test(lower)) {
    if (focused) {
      const s = focused;
      const aiKpis = (s.wow?.kpis ?? s.mom?.kpis ?? []).filter((k) => k.section === "AI & LLM");
      const aiSummary = aiKpis.length
        ? aiKpis.slice(0, 4).map((k) => `- **${k.metric}:** ${k.previousValue ?? "—"} → **${k.currentValue ?? "—"}**`).join("\n")
        : "- No AI & LLM KPIs loaded yet";
      const red = s.reddit;
      const redditLine = red?.contracted
        ? `${red.threadsLive} threads live, ${red.commentsLive} comments live (target ${red.threadsPlannedMonthly}T / ${red.commentsPlannedMonthly}C/mo; communities: ${red.topCommunities.join(", ")})`
        : "Reddit marketing not contracted";
      const auth = s.authority
        ? `DA **${s.authority.da ?? "—"}** · DR **${s.authority.dr ?? "—"}**`
        : "No baseline logged";
      return {
        answer: `### Multi-Channel Forecast — **${s.client.name}**\n\n- **SEO Forecast (${s.forecast.nextMonth}):** **${s.forecast.forecast.toLocaleString()}** organic clicks (90% band ${s.forecast.lower.toLocaleString()}–${s.forecast.upper.toLocaleString()} · **${s.forecast.reliable ? "Reliable" : "Unreliable / Watch"}**)\n- **Authority Snapshot:** ${auth}\n- **Reddit Performance:** ${redditLine}\n\n**GEO / AI Visibility Signals:**\n${aiSummary}`,
        highlights: [
          { label: "Next Mo SEO", value: `${s.forecast.forecast.toLocaleString()}` },
          { label: "Reddit Live", value: red?.contracted ? `${red.threadsLive}T / ${red.commentsLive}C` : "Off" },
          { label: "Tracked KWs", value: `${s.keywords.length}` },
        ],
        links: [
          { label: "Open Forecasting", href: "/forecast" },
          { label: "Reports & Keywords", href: "/reports" },
        ],
        suggestedFollowUps: [
          `Show top queries & WOW/MOM for ${s.client.name}`,
          `What is ${s.client.name}'s monthly scope?`,
        ],
        mode: "Pulse Brain",
        resolvedClientId: s.client.id,
        reasoningSummary: `${contextNote} · Synthesized SEO ensemble, GEO signals, DA/DR & Reddit tracking`,
      };
    }

    const rows = snap.clientSummaries.map((s) => {
      const r = s.reddit;
      const rTxt = r?.contracted ? `${r.threadsLive}T / ${r.commentsLive}C` : "Off";
      return `| **${s.client.name}** | **${s.forecast.forecast.toLocaleString()}** | ${s.forecast.reliable ? "Reliable" : "Watch"} | ${rTxt} | ${s.keywords.length} |`;
    });
    return {
      answer: `### Multi-Channel Forecasting (SEO, GEO & Reddit)\n\n| Client | Next-Mo SEO Clicks | Reliability | Reddit (Live) | Tracked KWs |\n| :--- | :---: | :---: | :---: | :---: |\n${rows.join("\n")}`,
      highlights: [
        { label: "Total Clients", value: `${snap.clients.length}` },
        { label: "Active Reddit", value: `${Object.values(REDDIT_PERFORMANCE_BY_CLIENT).filter((r) => r.contracted).length}` },
      ],
      links: [
        { label: "Forecasting (SEO / GEO / Reddit)", href: "/forecast" },
        { label: "Keyword Projections", href: "/reports" },
      ],
      suggestedFollowUps: [
        "Tell me VIP Shaadi's Reddit & SEO forecast",
        "Tell me Cost Segregation's GEO & AI metrics",
      ],
      mode: "Pulse Brain",
      resolvedClientId: null,
      reasoningSummary: "Aggregated SEO, GEO & Reddit channel projections across portfolio",
    };
  }

  // 13. Client 360° Brief (whenever a specific client is named or inferred from thread history)
  if (focused) {
    const s = focused;
    const scopeStr = s.scopeItems
      .map((i) => `${i.activityName}: ${i.completedQuantity ?? 0}/${i.plannedQuantity ?? 0}`)
      .join(" · ");
    const latestReport = s.wow ?? s.mom;
    const topKpis = latestReport
      ? latestReport.kpis
          .slice(0, 5)
          .map((k) => `| ${k.metric} | ${k.previousValue ?? "—"} | **${k.currentValue ?? "—"}** |`)
          .join("\n")
      : "";
    const topQueries = (latestReport?.queries ?? [])
      .slice(0, 5)
      .map((qRow) => `\`${qRow.query}\` (${qRow.currClicks})`)
      .join(", ");
    const pendingImp = s.implementations.filter((i) => !i.clientImplementedDate).length;

    return {
      answer: `### ${s.client.name} — 360° Account Brief\n*${s.client.industry} · Owner: **${s.client.accountManager}** · Domain: ${s.client.dataSources?.gsc ?? "N/A"}*\n\n- **Health Score:** **${s.view.health.score}/100 (${s.view.health.band.toUpperCase()})** — ${s.view.health.reason}\n- **Recommended Action:** **${s.view.recommendation.label}** — ${s.view.recommendation.rationale}\n- **Commercials & Scope:** ${snap.canViewRetainer ? `**${formatINR(s.retainerInr)}/mo**` : "Retainer restricted"} · Scope **${s.scopeCompleted}/${s.scopePlanned}** (${scopeStr || "Configured"})\n- **Implementation Queue:** ${s.implementations.length} item(s) tracked (${pendingImp} pending client deployment)${topQueries ? `\n- **Top Search Queries:** ${topQueries}` : ""}${topKpis ? `\n\n**Latest ${latestReport?.cadence} Snapshot:**\n| Metric | Previous | Current |\n| :--- | :---: | :---: |\n${topKpis}` : ""}`,
      highlights: [
        { label: "Health", value: `${s.view.health.score}/100` },
        { label: "Retainer", value: snap.canViewRetainer ? `${formatINR(s.retainerInr)}/mo` : "Restricted" },
        { label: "Scope Done", value: `${s.scopeCompleted}/${s.scopePlanned}` },
        { label: "Rev / Unit", value: snap.canViewRetainer ? formatINR(s.revPerDeliveredUnitInr || s.revPerPlannedUnitInr) : "Restricted" },
      ],
      links: [
        { label: `Open ${s.client.name}`, href: `/clients/${s.client.id}` },
        { label: "Scope & Impact", href: `/scope?client=${s.client.id}` },
        { label: "Reports & PPTX", href: "/reports" },
      ],
      suggestedFollowUps: [
        `Why is ${s.client.name} scored ${s.view.health.score}?`,
        `Draft a ${s.view.recommendation.draftKind} message for ${s.client.name}`,
        `Show ${s.client.name}'s SEO, GEO & Reddit forecast`,
      ],
      mode: "Pulse Brain",
      resolvedClientId: s.client.id,
      reasoningSummary: contextNote,
    };
  }

  // 14. General Portfolio Executive Brief
  const clientTable = snap.clientSummaries
    .map(
      (s) =>
        `| **${s.client.name}** | ${s.client.accountManager} | **${s.view.health.score}** (${s.view.health.band.toUpperCase()}) | ${snap.canViewRetainer ? `${formatINR(s.retainerInr)}/mo` : "Restricted"} | ${s.scopeCompleted}/${s.scopePlanned} | ${s.view.recommendation.label} |`
    )
    .join("\n");

  return {
    answer: `### Executive Portfolio Brief — Account Pulse\n\n- **Book Status:** **${snap.portfolio.counts.green}/${snap.clients.length}** Healthy, **${snap.portfolio.counts.amber}** Watch, **${snap.portfolio.counts.red}** At Risk\n- **Retainer at Risk:** **${snap.canViewRetainer ? formatINR(snap.portfolio.retainerAtRisk, "USD") : "Restricted"}** · **Expansion Ready:** **${snap.opps.scheduled.length} plans** · **Over-Delivered:** **${snap.portfolio.overDeliveredClients} clients**\n\n| Client | AM | Health | Retainer | Scope | Recommended Action |\n| :--- | :--- | :---: | :---: | :---: | :--- |\n${clientTable}\n\nAsk follow-up questions naturally — e.g., *"Why is Cost Segregation red?"*, *"Compare VIP Shaadi and AB Coffee"*, or *"Draft an update for Happy Co."*`,
    highlights: [
      { label: "Book Health", value: `${snap.portfolio.counts.green}/${snap.clients.length}` },
      { label: "At Risk", value: snap.canViewRetainer ? formatINR(snap.portfolio.retainerAtRisk, "USD") : "Restricted" },
      { label: "Ready Plans", value: `${snap.opps.scheduled.length} pitches` },
      { label: "Out-of-Scope", value: `${snap.portfolio.outOfScopeRequests} req` },
    ],
    links: [
      { label: "Client Health", href: "/" },
      { label: "Reports & PPTX", href: "/reports" },
      { label: "Scope Master", href: "/scope" },
      { label: "Upsell / Cross-Sell", href: "/opportunities" },
    ],
    suggestedFollowUps: [
      "Compare all 5 clients in a summary table",
      "Why is Cost Segregation at risk?",
      "Show workload & unit yield by scope delivered",
      "Draft an upsell pitch for AB Coffee",
    ],
    mode: "Pulse Brain",
    resolvedClientId: null,
    reasoningSummary: contextNote,
  };
}

function buildCompactFactsForLlm(snap: Snapshot, focused: ClientSummary | null) {
  const summarizeClient = (s: ClientSummary) => ({
    id: s.client.id,
    name: s.client.name,
    industry: s.client.industry,
    am: s.client.accountManager,
    retainerInr: snap.canViewRetainer ? s.retainerInr : null,
    health: {
      score: s.view.health.score,
      band: s.view.health.band,
      reason: s.view.health.reason,
      blueprint3Pillar: s.blueprintHealth.overallScore ?? s.blueprintHealth.provisionalScore,
    },
    action: s.view.recommendation.label,
    scopeDec2026: `${s.scopeCompleted}/${s.scopePlanned}`,
    scopeBreakdown: s.scopeItems.map((i) => `${i.activityName}:${i.completedQuantity ?? 0}/${i.plannedQuantity ?? 0}`),
    deliveryStatus: `${s.view.workload.deliveredUnits}/${s.view.workload.plannedUnits} units (${s.view.workload.deliveryStatus}, ${s.view.workload.outOfScopeRequests} out-of-scope req)`,
    revPerUnitInr: snap.canViewRetainer ? (s.revPerDeliveredUnitInr || s.revPerPlannedUnitInr) : null,
    seoForecastNextMo: s.forecast.forecast,
    reddit: s.reddit?.contracted ? `${s.reddit.threadsLive}T/${s.reddit.commentsLive}C` : "Off",
    implementationsPendingPush: s.implementations.filter((i) => !i.clientImplementedDate).length,
    wowTopQueries: (s.wow?.queries ?? s.mom?.queries ?? []).slice(0, 6).map((q) => `${q.query}:${q.currClicks}`),
  });

  return {
    portfolio: {
      counts: snap.portfolio.counts,
      retainerAtRiskInr: snap.canViewRetainer ? Math.round(toINR(snap.portfolio.retainerAtRisk, "USD")) : null,
      overDeliveredClients: snap.portfolio.overDeliveredClients,
      outOfScopeRequests: snap.portfolio.outOfScopeRequests,
    },
    focusedClient: focused ? summarizeClient(focused) : null,
    allClients: snap.clientSummaries.map(summarizeClient),
    managers: snap.managers.map((m) => m.name),
  };
}

async function tryLiveLlmReasoning(params: {
  question: string;
  history: PulseHistoryTurn[];
  snap: Snapshot;
  baseline: PulseReply;
  focused: ClientSummary | null;
  isCrmQuestion: boolean;
  modelChoice?: string;
}): Promise<PulseReply | null> {
  if (params.modelChoice === "pulse-brain") return null;
  if (!getAiConfigStatus().configured) return null;

  const recentHistory = params.history.slice(-6).map((m) => ({
    role: m.role === "user" ? ("user" as const) : ("assistant" as const),
    content: m.text.slice(0, 1200),
  }));

  const crmDomainTraining = `OPOSITIVE ACCOUNT PULSE DOMAIN TRAINING:
- Account Pulse is Opositive's internal agency intelligence CRM covering SEO, GEO/AI SEO, GMB, ASO, Digital PR, Reddit Forum Marketing, and CRO.
- Active accounts (${params.snap.clients.length}): ${params.snap.clientSummaries.map((s) => `${s.client.name} (AM: ${s.client.accountManager}, Band: ${s.view.health.band.toUpperCase()} ${s.view.health.score}/100)`).join("; ")}.
- Account Managers: ${params.snap.managers.map((m) => m.name).join(", ")}.
- Health Framework: 50% Performance (GSC/GA4 vs targets & 6-model SEO/GEO forecasts), 25% BGO/AM Coordination (communication, follow-ups, governance, client satisfaction, scope expectation, escalation, hygiene), 25% Implementation (strictly separates agency delivery credit from client-side deployment blockers).
- Scope & Financials: Tracked by monthly deliverable units (Planned vs Delivered in Scope Master + 2-week pre/post GSC/GA4/DA-DR impact). All currency must be shown in Indian Rupees (₹). Never mention "acceptance %" or "acceptance probability".
- Connected APIs: Google Sheets (read-only Master SEP), Google Drive, GSC, GA4, DataForSEO Keyword Planner, SerpApi, Radar 37 MCP, Supabase, Firebase.`;

  let systemPrompt: string;
  if (params.isCrmQuestion) {
    const facts = JSON.stringify(buildCompactFactsForLlm(params.snap, params.focused));
    systemPrompt = `You are Pulse, the Gemini-powered executive assistant trained on Opositive's Account Pulse CRM.
Answer clearly in structured Markdown (headings, crisp bullets, Markdown tables when comparing).
${crmDomainTraining}

STRICT CRM ACCURACY RULES:
- For any client metric, retainer, score, deliverable count, query, or forecast, use ONLY verified facts from WORKSPACE_FACTS JSON or BASELINE_ANALYSIS below. Never invent CRM metrics, dates, or URLs.
- Express all monetary amounts in Indian Rupees (₹).
- Never cite "acceptance probability" or "acceptance %".

WORKSPACE_FACTS:
${facts}

BASELINE_ANALYSIS:
${params.baseline.answer}`;
  } else {
    systemPrompt = `You are Pulse, a helpful, intelligent Gemini-powered AI assistant embedded inside Opositive's Account Pulse platform.
${crmDomainTraining}

GENERAL / OUT-OF-CRM MODE:
- The user's current question is outside live Account Pulse CRM records (general knowledge, SEO/GEO/marketing strategy, Excel/SQL/coding, regex, brainstorming, writing, or everyday Q&A).
- Answer it directly, thoroughly, and naturally using your full Gemini knowledge. Do NOT refuse, and do NOT force unrelated CRM client tables into the response unless the user specifically asks about a client or Opositive CRM account.
- Use clean Markdown formatting (headings, code blocks, steps, or bullets where helpful).`;
  }

  const res = await callConfiguredLlm({
    operation: params.isCrmQuestion
      ? `Pulse Chat (CRM): ${params.question.slice(0, 54)}`
      : `Pulse Chat (General): ${params.question.slice(0, 50)}`,
    clientId: params.isCrmQuestion ? (params.focused?.client.id ?? "portfolio") : "general",
    systemPrompt,
    messages: [...recentHistory, { role: "user", content: params.question }],
    fallbackText: params.baseline.answer,
    maxTokens: params.isCrmQuestion ? 900 : 1200,
    modelOverride: params.modelChoice,
  });

  if (res.fallbackUsed) return null;

  if (!params.isCrmQuestion) {
    return {
      answer: res.text,
      highlights: [],
      links: [],
      suggestedFollowUps: [
        "Check our portfolio health summary",
        "Compare all 5 clients in Account Pulse",
      ],
      mode: res.modeLabel,
      resolvedClientId: null,
      reasoningSummary: `Answered out-of-CRM question using ${res.model} + Agency Copilot training`,
      tokensUsed: {
        input: res.inputTokens,
        output: res.outputTokens,
        model: res.model,
        provider: res.providerLabel,
      },
    };
  }

  return {
    ...params.baseline,
    answer: res.text,
    mode: res.modeLabel,
    tokensUsed: {
      input: res.inputTokens,
      output: res.outputTokens,
      model: res.model,
      provider: res.providerLabel,
    },
  };
}

export async function answerWithPulse(params: {
  question: string;
  focusClientId?: string;
  history?: PulseHistoryTurn[];
  modelChoice?: string;
}): Promise<PulseReply> {
  const q = params.question.trim();
  const history = Array.isArray(params.history) ? params.history : [];
  const snap = await gatherWorkspaceSnapshot();
  const ctx = resolveClientContext(q, params.focusClientId, history, snap.clientSummaries);
  const isCrmQuestion = isWorkspaceCrmQuestion(q, ctx, snap, params.focusClientId);
  const baseline = buildDeterministicReply(q, snap, ctx, isCrmQuestion);

  // Synthesize via Gemini / Claude / OpenAI with CRM grounding OR full general knowledge for out-of-CRM queries
  const llm = await tryLiveLlmReasoning({
    question: q,
    history,
    snap,
    baseline,
    focused: ctx.focused,
    isCrmQuestion,
    modelChoice: params.modelChoice,
  });

  return llm ?? baseline;
}
