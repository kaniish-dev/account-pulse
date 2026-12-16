/**
 * Pulse — Workspace Knowledge & Chat Engine
 *
 * Answers questions across every module of Account Pulse using verified live
 * workspace state (Client Health, Scope Master, Implementation 2-week impact,
 * WOW/MOM Reports, Upsell/Cross-Sell, Workload/Profitability, SEO/GEO/Reddit
 * Forecasting, Account Managers, and live Integrations).
 */
import { computePortfolio, forecastClient, rankOpportunities } from "./engine";
import { REDDIT_PERFORMANCE_BY_CLIENT } from "./data/sepDetails";
import { formatINR, toINR } from "./money";
import { readOpsState } from "./opsStore";
import { readScopeStore } from "./scopeStore";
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

export interface PulseReply {
  answer: string;
  highlights: { label: string; value: string }[];
  links: PulseLink[];
  suggestedFollowUps: string[];
  mode: "Deterministic Engine" | "LLM Assisted";
}

async function gatherWorkspaceSnapshot() {
  const [clients, managers, ops, scopeStore, settings, sheetsSummary, sheetsCfg, radarCfg] =
    await Promise.all([
      getClients(),
      getManagers(),
      readOpsState(),
      readScopeStore(),
      readSettings(),
      getGoogleSheetsIntegrationSummary(),
      readGoogleSheetsConfig(),
      getRadar37Config(),
    ]);

  const portfolio = computePortfolio(clients, managers);
  const opps = rankOpportunities(clients, portfolio.bands, managers);

  const rawRate = settings.blendedHourlyRate || 7000;
  const blendedRateInr = rawRate < 500 ? Math.round(toINR(rawRate, "USD")) : Math.round(rawRate);

  const clientSummaries = portfolio.views.map((v) => {
    const c = v.client;
    const retainerInr = toINR(c.retainer, c.currency);
    const scopeItems = scopeStore.items.filter(
      (i) => i.clientId === c.id && i.period === "2026-12"
    );
    const scopePlanned = scopeItems.reduce((s, i) => s + (i.plannedQuantity ?? 0), 0);
    const scopeCompleted = scopeStore.items
      .filter((i) => i.clientId === c.id && i.period === "2026-12")
      .reduce((s, i) => s + (i.completedQuantity ?? 0), 0);
    const imps = scopeStore.implementations.filter((i) => i.clientId === c.id);
    const wow = ops.wowMomReports.find((r) => r.clientId === c.id && r.cadence === "WOW") ?? null;
    const mom = ops.wowMomReports.find((r) => r.clientId === c.id && r.cadence === "MOM") ?? null;
    const reddit = REDDIT_PERFORMANCE_BY_CLIENT[c.id] ?? null;
    const fc = forecastClient(c);
    const estCost = v.workload.usedHours * blendedRateInr;
    const grossContributionInr = retainerInr - estCost;
    const revPerHrInr = v.workload.usedHours > 0 ? retainerInr / v.workload.usedHours : 0;
    const keywords = ops.keywordsByClient[c.id] ?? [];
    const clientOpps = opps.all.filter((o) => o.clientId === c.id);

    return {
      client: c,
      retainerInr,
      view: v,
      scopeItems,
      scopePlanned,
      scopeCompleted,
      implementations: imps,
      wow,
      mom,
      reddit,
      forecast: fc,
      grossContributionInr,
      revPerHrInr,
      keywords,
      opportunities: clientOpps,
      authority: ops.authorityByClient[c.id] ?? null,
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
    blendedRateInr,
    sheetsSummary,
    sheetsCfg,
    radarCfg,
    clientSummaries,
  };
}

function findMentionedClient(
  query: string,
  focusClientId: string | undefined,
  summaries: Awaited<ReturnType<typeof gatherWorkspaceSnapshot>>["clientSummaries"]
) {
  const lower = query.toLowerCase();
  const matched = summaries.find((s) => {
    const id = s.client.id.toLowerCase();
    const name = s.client.name.toLowerCase();
    return (
      lower.includes(name) ||
      lower.includes(id) ||
      (id === "vipshaadi" && (lower.includes("vip") || lower.includes("shaddi") || lower.includes("shaadi"))) ||
      (id === "costseg" && (lower.includes("cost seg") || lower.includes("costseg"))) ||
      (id === "abcoffee" && (lower.includes("ab coffee") || lower.includes("abcoffee") || lower.includes("coffee"))) ||
      (id === "lakeview" && lower.includes("lakeview")) ||
      (id === "happyco" && (lower.includes("happy") || lower.includes("happyco")))
    );
  });
  if (matched) return matched;
  if (focusClientId && focusClientId !== "all") {
    return summaries.find((s) => s.client.id === focusClientId) ?? null;
  }
  return null;
}

export async function answerWithPulse(params: {
  question: string;
  focusClientId?: string;
}): Promise<PulseReply> {
  const q = params.question.trim();
  const lower = q.toLowerCase();
  const snap = await gatherWorkspaceSnapshot();
  const focused = findMentionedClient(q, params.focusClientId, snap.clientSummaries);

  // 1. Account Managers & Ownership queries
  if (/\b(ams?|account managers?|managers?|owners?|team|who handles|kis|kon)\b/i.test(lower)) {
    const lines = snap.clientSummaries.map(
      (s) =>
        `• **${s.client.name}** → **${s.client.accountManager}** (${s.client.industry}, health ${s.view.health.score}/100 · ${s.view.health.band.toUpperCase()})`
    );
    const managerNames = snap.managers.map((m) => `${m.name} (${m.freeHours}h free)`).join(", ");
    return {
      answer: `Here is the active Account Manager roster and client ownership:\n\n**Active AMs (${snap.managers.length}):** ${managerNames}\n\n**Client Assignments:**\n${lines.join("\n")}`,
      highlights: [
        { label: "Total AMs", value: `${snap.managers.length}` },
        { label: "Active Clients", value: `${snap.clients.length}` },
      ],
      links: [
        { label: "Client Health", href: "/" },
        { label: "Scope Matrix", href: "/scope" },
      ],
      suggestedFollowUps: [
        "Show overall portfolio health & at-risk clients",
        "Check workload and unpaid hours by client",
        "Which upsell pitches fit AM hours?",
      ],
      mode: "Deterministic Engine",
    };
  }

  // 2. Integrations / Google Sheets / APIs / Radar37 / DataForSEO / SerpApi
  if (
    /\b(integrat|api|sheet|sheets|dataforseo|serpapi|radar|radar37|mcp|supabase|firebase|addon|add-on|setting|live read|connect)\b/i.test(
      lower
    )
  ) {
    const mappedList = Object.values(snap.sheetsCfg.mappings)
      .map(
        (m) =>
          `• **${m.clientId}**: \`${m.spreadsheetId}\` (${m.lastSheetTitle ?? "Configured"}${m.lastSyncedAt ? ` · synced ${m.lastSyncedAt.slice(0, 10)}` : ""})`
      )
      .join("\n");
    const enabledAddOns = Object.entries(snap.settings.addOns)
      .filter(([, cfg]) => cfg.enabled)
      .map(([k]) => k);

    return {
      answer: `Live integration & API status across Account Pulse:\n\n• **Google Sheets Live Sync (Read-Only):** ${snap.sheetsSummary.configured ? `Configured (${snap.sheetsSummary.serviceAccountEmail})` : "Not configured"}\n${mappedList || "• No sheets mapped yet"}\n• **DataForSEO (Google Keyword Planner):** ${dataforseoConfigured ? "Connected & Verified" : "Not configured"}\n• **SerpApi (Live SERP):** ${serpApiConfigured ? "Active" : "Not configured"}\n• **Radar 37 MCP:** ${snap.radarCfg.url} (${snap.radarCfg.token ? "Token saved" : "Awaiting OAuth / Bearer token"})\n• **Supabase:** ${supabaseConfigured ? "Connected" : "Fallback JSON"}\n• **Enabled Add-ons:** ${enabledAddOns.length ? enabledAddOns.join(", ") : "None enabled"}`,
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
        "How do I connect another Google Sheet?",
        "Show Cost Segregation live sheet metrics",
        "Summarize Keyword Planner capabilities",
      ],
      mode: "Deterministic Engine",
    };
  }

  // 3. Implementation & 2-Week Impact Window
  if (/\b(implement|impact|2 week|2-week|two week|discover|delivered|blocker|dependency)\b/i.test(lower)) {
    const imps = focused ? focused.implementations : snap.scopeStore.implementations;
    const measured = imps.filter((i) => i.clientImplementedDate && (i.gscClicksPost !== null || i.gaSessionsPost !== null));
    const pending = imps.filter((i) => !i.clientImplementedDate);
    const lines = imps.slice(0, 8).map((i) => {
      const gsc = i.gscClicksPre !== null && i.gscClicksPost !== null ? `GSC ${i.gscClicksPre}→${i.gscClicksPost}` : "GSC pending";
      const ga = i.gaSessionsPre !== null && i.gaSessionsPost !== null ? `GA ${i.gaSessionsPre}→${i.gaSessionsPost}` : "GA —";
      return `• **${i.taskName}** (${i.clientId}) — Discovered by **${i.discoveredBy}** (${i.discoveredDate}), Delivered ${i.seoDeliveredDate ?? "Pending"}, Implemented: **${i.clientImplementedDate ?? "Pending client push"}** · ${gsc}, ${ga}`;
    });
    return {
      answer: `Implementation lifecycle & 2-week measurement summary${focused ? ` for **${focused.client.name}**` : " (Portfolio)"}:\n\n${lines.join("\n") || "No implementation items logged yet."}`,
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
        "Which clients have overdue implementation blockers?",
        "Show scope deliverables breakdown",
      ],
      mode: "Deterministic Engine",
    };
  }

  // 4. Scope Master Deliverables
  if (/\b(scope|deliverable|backlink|guest post|gp|website content|pr\b|completion|target)\b/i.test(lower) && !focused) {
    const lines = snap.clientSummaries.map((s) => {
      const tags = s.scopeItems.map((i) => `${i.activityName}: ${i.completedQuantity ?? 0}/${i.plannedQuantity ?? 0}`).join(" · ");
      const pct = s.scopePlanned > 0 ? Math.round((s.scopeCompleted / s.scopePlanned) * 100) : 0;
      return `• **${s.client.name}** (${s.client.accountManager}) — **${s.scopeCompleted}/${s.scopePlanned} (${pct}%)** → ${tags}`;
    });
    const totalPlanned = snap.clientSummaries.reduce((a, s) => a + s.scopePlanned, 0);
    const totalComp = snap.clientSummaries.reduce((a, s) => a + s.scopeCompleted, 0);
    return {
      answer: `December 2026 Client-Wise Monthly Scope & Execution:\n\n${lines.join("\n")}`,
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
      mode: "Deterministic Engine",
    };
  }

  // 5. Upsell / Cross-Sell
  if (/\b(upsell|cross-sell|cross sell|pitch|opportunity|opportunities|expansion|revenue)\b/i.test(lower)) {
    const list = focused ? focused.opportunities : snap.opps.all;
    const lines = list.slice(0, 7).map((o) => {
      const st = o.blocked ? `Blocked (${o.blockReason})` : `${Math.round(o.acceptance * 100)}% acceptance`;
      return `• **${o.clientName} — ${o.serviceLabel}** (+${o.gapUnits} unit): Price **${formatINR(o.monthlyPrice, o.currency)}/mo** · EV **${formatINR(o.expectedValue, o.currency)}/mo** · ${st}`;
    });
    return {
      answer: `Upsell & Cross-Sell pipeline${focused ? ` for **${focused.client.name}**` : ""} (all amounts in INR):\n\n${lines.join("\n") || "No active service gaps."}`,
      highlights: [
        { label: "Eligible EV / mo", value: formatINR(snap.opps.all.filter((o) => !o.blocked).reduce((a, o) => a + toINR(o.expectedValue, o.currency), 0), "INR") },
        { label: "Scheduled / mo", value: formatINR(snap.opps.scheduled.reduce((a, o) => a + toINR(o.expectedValue, o.currency), 0), "INR") },
        { label: "Blocked", value: `${snap.opps.all.filter((o) => o.blocked).length}` },
      ],
      links: [{ label: "Upsell / Cross-Sell Workbench", href: "/opportunities" }],
      suggestedFollowUps: [
        "Which upsell opportunities are blocked and why?",
        "Show workload & AM capacity",
      ],
      mode: "Deterministic Engine",
    };
  }

  // 6. Workload & Profitability
  if (/\b(workload|profit|profitability|margin|unpaid|out-of-scope|out of scope|hours|cost|retainer|contribution|paisa|price|inr|rupee)\b/i.test(lower)) {
    const list = focused ? [focused] : snap.clientSummaries;
    const totalGross = snap.clientSummaries.reduce((a, s) => a + s.grossContributionInr, 0);
    const lines = list.map(
      (s) =>
        `• **${s.client.name}** (${s.client.accountManager}): Retainer **${formatINR(s.retainerInr)}/mo** · Scope **${s.scopeCompleted}/${s.scopePlanned}** · Hours **${s.view.workload.usedHours}/${s.view.workload.plannedHours}h** (${s.view.workload.outOfScopeHours}h unpaid) · Rev/Hr **${formatINR(s.revPerHrInr)}/h** · Gross Contrib **${formatINR(s.grossContributionInr)}**`
    );
    return {
      answer: `Scope-linked Workload & Profitability (all in ₹, blended rate ${formatINR(snap.blendedRateInr)}/hr):\n\n${lines.join("\n")}`,
      highlights: [
        { label: "Gross Contrib", value: formatINR(totalGross) },
        { label: "Unpaid Hours", value: `${snap.portfolio.unpaidHours} hrs` },
        { label: "Unpaid Leakage", value: formatINR(snap.portfolio.unpaidHours * snap.blendedRateInr) },
      ],
      links: [
        { label: "Workload & Profitability", href: "/workload" },
        { label: "Scope Master", href: "/scope" },
      ],
      suggestedFollowUps: [
        "Which client is over-delivering most?",
        "Show upsell opportunities for healthy accounts",
      ],
      mode: "Deterministic Engine",
    };
  }

  // 7. Forecasting (SEO / GEO / Reddit)
  if (/\b(forecast|projection|seo performance|geo performance|reddit|thread|comment|subreddit|aio|llm|chatgpt|perplexity)\b/i.test(lower)) {
    if (focused) {
      const s = focused;
      const aiKpis = (s.wow?.kpis ?? s.mom?.kpis ?? []).filter((k) => k.section === "AI & LLM");
      const aiSummary = aiKpis.length
        ? aiKpis.slice(0, 4).map((k) => `${k.metric}: ${k.previousValue ?? "—"} → ${k.currentValue ?? "—"}`).join(" · ")
        : "No AI & LLM KPIs loaded yet";
      const red = s.reddit;
      const redditLine = red?.contracted
        ? `${red.threadsLive} threads live, ${red.commentsLive} comments live (target ${red.threadsPlannedMonthly}T / ${red.commentsPlannedMonthly}C/mo; communities: ${red.topCommunities.join(", ")})`
        : "Reddit marketing not contracted";
      return {
        answer: `Channel Forecast for **${s.client.name}**:\n\n• **SEO Forecast (${s.forecast.nextMonth}):** Projected **${s.forecast.forecast.toLocaleString()}** organic clicks (90% range ${s.forecast.lower.toLocaleString()}–${s.forecast.upper.toLocaleString()} · ${s.forecast.reliable ? "Reliable" : "Watch"})\n• **GEO / AI Performance:** ${aiSummary}\n• **Reddit Performance:** ${redditLine}`,
        highlights: [
          { label: "Next Mo SEO", value: `${s.forecast.forecast.toLocaleString()}` },
          { label: "Reddit Live", value: red?.contracted ? `${red.threadsLive}T / ${red.commentsLive}C` : "Off" },
        ],
        links: [
          { label: "Open Forecasting", href: "/forecast" },
          { label: "Reports & Keywords", href: "/reports" },
        ],
        suggestedFollowUps: [
          `Show top queries & WOW/MOM for ${s.client.name}`,
          `What is ${s.client.name}'s monthly scope?`,
        ],
        mode: "Deterministic Engine",
      };
    }

    const lines = snap.clientSummaries.map((s) => {
      const r = s.reddit;
      const rTxt = r?.contracted ? `Reddit ${r.threadsLive}T/${r.commentsLive}C` : "Reddit Off";
      return `• **${s.client.name}**: SEO **${s.forecast.forecast.toLocaleString()}** clicks/mo (${s.forecast.reliable ? "Reliable" : "Unreliable"}) · ${rTxt} · Tracked KWs: ${s.keywords.length}`;
    });
    return {
      answer: `Multi-Channel Forecasting (SEO, GEO & Reddit) across portfolio:\n\n${lines.join("\n")}`,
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
      mode: "Deterministic Engine",
    };
  }

  // 8. Client Deep Dive (whenever a specific client is named or selected)
  if (focused) {
    const s = focused;
    const scopeStr = s.scopeItems
      .map((i) => `${i.activityName}: ${i.completedQuantity ?? 0}/${i.plannedQuantity ?? 0}`)
      .join(" · ");
    const latestReport = s.wow ?? s.mom;
    const topKpis = latestReport
      ? latestReport.kpis.slice(0, 5).map((k) => `${k.metric}: ${k.previousValue ?? "—"} → ${k.currentValue ?? "—"}`).join("\n  - ")
      : "No WOW/MOM sheet uploaded yet.";
    const topQueries = (latestReport?.queries ?? []).slice(0, 5).map((qRow) => `${qRow.query} (${qRow.currClicks} clicks)`).join(", ");
    const pendingImp = s.implementations.filter((i) => !i.clientImplementedDate).length;

    return {
      answer: `Complete Pulse Brief for **${s.client.name}** (${s.client.industry}):\n\n• **Account Manager:** ${s.client.accountManager} · **Retainer:** ${formatINR(s.retainerInr)}/mo · **Domain:** ${s.client.dataSources?.gsc ?? "N/A"}\n• **Health:** **${s.view.health.score}/100 (${s.view.health.band.toUpperCase()})** — ${s.view.health.reason}\n• **Recommended Action:** ${s.view.recommendation.label} (${s.view.recommendation.rationale})\n• **Monthly Scope (2026-12):** ${s.scopeCompleted}/${s.scopePlanned} delivered (${scopeStr})\n• **Implementation Queue:** ${s.implementations.length} tracked (${pendingImp} awaiting client implementation)\n• **Latest ${latestReport?.cadence ?? "KPI"} Highlights:**\n  - ${topKpis}${topQueries ? `\n• **Top Queries:** ${topQueries}` : ""}`,
      highlights: [
        { label: "Health", value: `${s.view.health.score}/100` },
        { label: "Retainer", value: `${formatINR(s.retainerInr)}/mo` },
        { label: "Scope Done", value: `${s.scopeCompleted}/${s.scopePlanned}` },
        { label: "Gross Contrib", value: formatINR(s.grossContributionInr) },
      ],
      links: [
        { label: `Open ${s.client.name}`, href: `/clients/${s.client.id}` },
        { label: "Scope & Impact", href: `/scope?client=${s.client.id}` },
        { label: "Reports & PPTX", href: "/reports" },
      ],
      suggestedFollowUps: [
        `What are ${s.client.name}'s upsell opportunities?`,
        `Show ${s.client.name}'s SEO, GEO & Reddit forecast`,
        `Check ${s.client.name}'s implementation blockers`,
      ],
      mode: "Deterministic Engine",
    };
  }

  // 9. Default / Portfolio Overview / General "Tell me about the tool"
  const clientLines = snap.clientSummaries.map(
    (s) =>
      `• **${s.client.name}** (${s.client.accountManager}): Health **${s.view.health.score}** (${s.view.health.band.toUpperCase()}) · Retainer **${formatINR(s.retainerInr)}/mo** · Scope **${s.scopeCompleted}/${s.scopePlanned}** · Action: *${s.view.recommendation.label}*`
  );

  return {
    answer: `Hi! I'm **Pulse**, your workspace assistant with live visibility across all Account Pulse modules:\n\n• **Portfolio Health:** ${snap.portfolio.counts.green}/${snap.clients.length} Healthy, ${snap.portfolio.counts.amber} Watch, ${snap.portfolio.counts.red} At Risk · Retainer at risk: **${formatINR(snap.portfolio.retainerAtRisk, "USD")}** · Expansion ready: **${formatINR(snap.portfolio.expansionReady, "USD")}/mo**\n\n**Active Client Roster:**\n${clientLines.join("\n")}\n\nAsk me anything about client health, WOW/MOM KPIs, Top 20 queries, monthly scope, 2-week implementation impact, upsell pitches, workload profitability (₹), SEO/GEO/Reddit forecasts, or live Google Sheets & API integrations.`,
    highlights: [
      { label: "Book Health", value: `${snap.portfolio.counts.green}/${snap.clients.length}` },
      { label: "At Risk", value: formatINR(snap.portfolio.retainerAtRisk, "USD") },
      { label: "Expansion Ready", value: `${formatINR(snap.portfolio.expansionReady, "USD")}/mo` },
      { label: "Unpaid Hours", value: `${snap.portfolio.unpaidHours} hrs` },
    ],
    links: [
      { label: "Client Health", href: "/" },
      { label: "Reports & PPTX", href: "/reports" },
      { label: "Scope Master", href: "/scope" },
      { label: "Upsell / Cross-Sell", href: "/opportunities" },
    ],
    suggestedFollowUps: [
      "Tell me everything about VIP Shaadi",
      "Show client-wise scope & implementation impact",
      "Show workload profitability in ₹ & unpaid work",
      "Which integrations & live Google Sheets are connected?",
    ],
    mode: "Deterministic Engine",
  };
}
