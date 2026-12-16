/**
 * Blueprint v1.1 Branded Weekly & Monthly PowerPoint (.pptx) Deck Generator
 * Follows the 19-slide Lakeview Terrace operational deck layout using PptxGenJS.
 * Enforces Blueprint Section 15 guardrails:
 *   - Never exposes internal agency financials, hourly margins, or private internal notes
 *   - Only includes contracted / relevant sections (no fake data for unavailable sections)
 */
import PptxGenJS from "pptxgenjs";
import type { BlueprintHealthEvaluation, ImplementationItem } from "./blueprintHealth";
import { buildKeywordProjection, projectAuthorityMetric, type KeywordProjectionInput } from "./keywordForecast";
import type { ClientAuthoritySnapshot, ClientContractedFlags, Radar37Snapshot } from "./opsStore";
import type { MomDeliverableRow } from "./sepParser";
import type { WowMomReport } from "./wowMom";

export interface PptxBuildInput {
  clientName: string;
  domain: string;
  accountManager: string;
  cadence: "Weekly" | "Monthly";
  periodLabel: string;
  wowMom?: WowMomReport;
  momDeliverables?: MomDeliverableRow[];
  implementationItems?: ImplementationItem[];
  radar37?: Radar37Snapshot;
  keywords?: KeywordProjectionInput[];
  authority?: ClientAuthoritySnapshot;
  contracted?: ClientContractedFlags;
  health?: BlueprintHealthEvaluation;
}

const DARK = "0A0A0A";
const CHARCOAL = "1A1A1A";
const BG_LIGHT = "F8F8F8";
const WHITE = "FFFFFF";
const BORDER = "E2E2E2";
const MUTED = "6B7280";
const GREEN = "16A34A";
const RED = "DC2626";

function addSlideHeader(
  slide: PptxGenJS.Slide,
  eyebrow: string,
  title: string,
  slideNumber: number
) {
  slide.background = { color: WHITE };
  // Top obsidian accent bar
  slide.addShape("rect", { x: 0, y: 0, w: 13.333, h: 0.08, fill: { color: DARK } });
  slide.addText(eyebrow.toUpperCase(), {
    x: 0.65,
    y: 0.35,
    w: 9,
    h: 0.25,
    fontFace: "Arial",
    fontSize: 9,
    bold: true,
    color: MUTED,
    charSpacing: 1.5,
  });
  slide.addText(title, {
    x: 0.65,
    y: 0.6,
    w: 11.2,
    h: 0.55,
    fontFace: "Arial",
    fontSize: 22,
    bold: true,
    color: DARK,
  });
  slide.addText(`Account Pulse • Client Report | ${slideNumber}`, {
    x: 8.5,
    y: 7.05,
    w: 4.2,
    h: 0.25,
    align: "right",
    fontFace: "Arial",
    fontSize: 8.5,
    color: MUTED,
  });
}

function addBullets(
  slide: PptxGenJS.Slide,
  lines: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  fontSize = 12
) {
  const safeLines = lines.length > 0 ? lines : ["Insufficient data recorded for this period."];
  slide.addText(
    safeLines.map((t) => ({ text: t, options: { bullet: true, breakLine: true } })),
    {
      x,
      y,
      w,
      h,
      fontFace: "Arial",
      fontSize,
      color: CHARCOAL,
      valign: "top",
      paraSpaceAfter: 6,
    }
  );
}

export async function generateClientPptxBuffer(input: PptxBuildInput): Promise<Buffer> {
  const pres = new PptxGenJS();
  pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
  pres.author = "Account Pulse";
  pres.title = `${input.clientName} — ${input.cadence} SEO Performance (${input.periodLabel})`;

  let num = 1;
  const contracted: ClientContractedFlags = input.contracted ?? {
    seo: true,
    geo: true,
    offPage: true,
    blogs: true,
    momDeliverables: true,
  };

  // SLIDE 1: Cover
  {
    const s = pres.addSlide();
    s.background = { color: DARK };
    s.addText(`${input.cadence.toUpperCase()} PERFORMANCE REVIEW`, {
      x: 0.9,
      y: 1.8,
      w: 10,
      h: 0.4,
      fontFace: "Arial",
      fontSize: 12,
      bold: true,
      color: "A3A3A3",
      charSpacing: 2,
    });
    s.addText(input.clientName, {
      x: 0.9,
      y: 2.35,
      w: 11,
      h: 1.0,
      fontFace: "Arial",
      fontSize: 42,
      bold: true,
      color: WHITE,
    });
    s.addText(`${input.domain}  •  ${input.periodLabel}`, {
      x: 0.9,
      y: 3.45,
      w: 10,
      h: 0.45,
      fontFace: "Arial",
      fontSize: 16,
      color: "D4D4D4",
    });
    s.addShape("rect", { x: 0.9, y: 5.5, w: 3.2, h: 0.03, fill: { color: WHITE } });
    s.addText(`Prepared by ${input.accountManager}  |  Powered by Account Pulse`, {
      x: 0.9,
      y: 5.75,
      w: 10,
      h: 0.35,
      fontFace: "Arial",
      fontSize: 11,
      color: "A3A3A3",
    });
  }

  // SLIDE 2: Agenda
  {
    const s = pres.addSlide();
    addSlideHeader(s, "Structure", "Agenda", ++num);
    const agendaItems = [
      "Tasks Accomplished & Execution Progress",
      `${input.cadence} KPIs ~ Organic Search & Engagement`,
      "Insights At a Glance ~ What Is Working & Worth Watching",
      "Category, Page-Type & Top Query Gains / Dips",
      ...(contracted.blogs ? ["Blogs & Content Publishing Impact"] : []),
      "Keywords Ranking ~ Pillar Pages & Blog Buckets",
      ...(contracted.geo ? ["AI First Growth ~ GEO & Radar 37 Visibility"] : []),
      "Authority Projections (DA / DR) & Technical Speed",
      "Tasks Dependency (Client vs Agency) & Way Ahead",
    ];
    addBullets(s, agendaItems, 0.8, 1.45, 11.4, 5.2, 14);
  }

  // SLIDE 3: Task Accomplished So Far
  {
    const s = pres.addSlide();
    addSlideHeader(s, "Execution", "Tasks Accomplished So Far", ++num);
    const doneItems = (input.implementationItems ?? [])
      .filter((i) => i.status === "Verified" || i.status === "Implemented" || i.status === "Shared with client")
      .map((i) => `[${i.category}] ${i.recommendation} — Status: ${i.status}`);
    addBullets(
      s,
      doneItems.length > 0
        ? doneItems
        : ["Deliverables are tracked in the Account Pulse Master SEP / Implementation register."],
      0.8,
      1.45,
      11.5,
      5.2,
      13
    );
  }

  // SLIDE 4: Weekly / Monthly KPIs ~ SEO
  {
    const s = pres.addSlide();
    addSlideHeader(
      s,
      `${input.cadence} Scorecard`,
      `${input.cadence} KPIs ~ SEO (${input.wowMom?.currentPeriodLabel ?? input.periodLabel})`,
      ++num
    );
    const kpiRows = input.wowMom?.kpis ?? [];
    if (kpiRows.length === 0) {
      addBullets(s, ["Insufficient KPI comparison rows for the selected period."], 0.8, 1.6, 11, 2);
    } else {
      const tableData: PptxGenJS.TableRow[] = [
        [
          { text: "Metric", options: { bold: true, fill: { color: DARK }, color: WHITE } },
          { text: input.wowMom?.previousPeriodLabel ?? "Previous", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
          { text: input.wowMom?.currentPeriodLabel ?? "Current", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
          { text: "Diff", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
          { text: "% Change", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
        ],
        ...kpiRows.slice(0, 9).map((k) => {
          const pct = k.pctChange;
          const isPositive = pct !== null && (k.invertTrend ? (k.diff ?? 0) < 0 : pct > 0);
          const isNegative = pct !== null && (k.invertTrend ? (k.diff ?? 0) > 0 : pct < 0);
          const trendColor = isPositive ? GREEN : isNegative ? RED : MUTED;
          const pctText = pct === null ? "N/A" : pct > 0 ? `+${pct}%` : `${pct}%`;
          return [
            { text: k.metric },
            { text: k.previousValue !== null ? String(k.previousValue) : "N/A", options: { align: "right" as const } },
            { text: k.currentValue !== null ? String(k.currentValue) : "N/A", options: { align: "right" as const, bold: true } },
            { text: k.diff !== null ? (k.diff > 0 ? `+${k.diff}` : String(k.diff)) : "N/A", options: { align: "right" as const, color: trendColor } },
            { text: pctText, options: { align: "right" as const, bold: true, color: trendColor } },
          ];
        }),
      ];
      s.addTable(tableData, {
        x: 0.65,
        y: 1.4,
        w: 12.0,
        border: { pt: 0.75, color: BORDER },
        fontFace: "Arial",
        fontSize: 11,
        rowH: 0.48,
      });
    }
  }

  // SLIDE 5: Insights At a Glance
  {
    const s = pres.addSlide();
    addSlideHeader(s, "Narrative", `${input.cadence} Insights ~ At a Glance`, ++num);
    // Left box: What is working
    s.addShape("rect", { x: 0.65, y: 1.45, w: 5.8, h: 5.1, fill: { color: BG_LIGHT }, line: { color: BORDER, pt: 1 } });
    s.addText("What Is Working", { x: 0.9, y: 1.65, w: 5.3, h: 0.4, fontFace: "Arial", fontSize: 14, bold: true, color: GREEN });
    addBullets(s, input.wowMom?.whatsWorking ?? [], 0.9, 2.15, 5.3, 4.1, 11.5);

    // Right box: Worth watching
    s.addShape("rect", { x: 6.85, y: 1.45, w: 5.8, h: 5.1, fill: { color: BG_LIGHT }, line: { color: BORDER, pt: 1 } });
    s.addText("Worth Watching", { x: 7.1, y: 1.65, w: 5.3, h: 0.4, fontFace: "Arial", fontSize: 14, bold: true, color: RED });
    addBullets(s, input.wowMom?.worthWatching ?? [], 7.1, 2.15, 5.3, 4.1, 11.5);
  }

  // SLIDE 6: Category & Segment KPIs
  {
    const s = pres.addSlide();
    addSlideHeader(s, "Segmentation", "Category & Branded vs Non-Branded KPIs", ++num);
    const segRows = (input.wowMom?.kpis ?? []).filter((k) => k.section !== "Overall");
    const lines =
      segRows.length > 0
        ? segRows.map(
            (k) =>
              `[${k.section}] ${k.metric}: ${k.previousValue ?? "N/A"} → ${k.currentValue ?? "N/A"} (${k.pctChange !== null ? (k.pctChange > 0 ? `+${k.pctChange}%` : `${k.pctChange}%`) : "N/A"})`
          )
        : ["No category-segmented rows recorded in this period."];
    addBullets(s, lines, 0.8, 1.5, 11.5, 5.0, 13);
  }

  // SLIDE 7: Top Queries - Dip
  {
    const s = pres.addSlide();
    addSlideHeader(s, "Search Console", "Top Queries ~ Dip Watchlist", ++num);
    const dips = input.wowMom?.topDips ?? [];
    if (dips.length === 0) {
      addBullets(s, ["No negative query clicks dips recorded for this window."], 0.8, 1.6, 11, 2);
    } else {
      const tbl: PptxGenJS.TableRow[] = [
        [
          { text: "Query", options: { bold: true, fill: { color: DARK }, color: WHITE } },
          { text: "Prev Clicks", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
          { text: "Curr Clicks", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
          { text: "Clicks Diff", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
          { text: "Avg Pos", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
        ],
        ...dips.map((q) => [
          { text: q.query },
          { text: String(q.prevClicks), options: { align: "right" as const } },
          { text: String(q.currClicks), options: { align: "right" as const } },
          { text: String(q.clicksDiff), options: { align: "right" as const, bold: true, color: RED } },
          { text: q.currPosition !== null ? String(q.currPosition) : "N/A", options: { align: "right" as const } },
        ]),
      ];
      s.addTable(tbl, { x: 0.65, y: 1.45, w: 12.0, border: { pt: 0.75, color: BORDER }, fontFace: "Arial", fontSize: 11, rowH: 0.45 });
    }
  }

  // SLIDE 8: Non-Branded Visibility ~ Wins
  {
    const s = pres.addSlide();
    addSlideHeader(s, "Search Console", "Non-Branded Visibility ~ Wins", ++num);
    const wins = (input.wowMom?.topWins ?? []).filter((q) => !q.isBranded);
    if (wins.length === 0) {
      addBullets(s, ["Non-branded query gains will populate automatically once GSC/WOW rows are synced."], 0.8, 1.6, 11, 2);
    } else {
      const tbl: PptxGenJS.TableRow[] = [
        [
          { text: "Non-Branded Query", options: { bold: true, fill: { color: DARK }, color: WHITE } },
          { text: "Prev Clicks", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
          { text: "Curr Clicks", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
          { text: "Clicks Gain", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
          { text: "Curr Pos", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
        ],
        ...wins.map((q) => [
          { text: q.query },
          { text: String(q.prevClicks), options: { align: "right" as const } },
          { text: String(q.currClicks), options: { align: "right" as const } },
          { text: `+${q.clicksDiff}`, options: { align: "right" as const, bold: true, color: GREEN } },
          { text: q.currPosition !== null ? String(q.currPosition) : "N/A", options: { align: "right" as const } },
        ]),
      ];
      s.addTable(tbl, { x: 0.65, y: 1.45, w: 12.0, border: { pt: 0.75, color: BORDER }, fontFace: "Arial", fontSize: 11, rowH: 0.45 });
    }
  }

  // SLIDE 9: Blogs & Content Impact (only if contracted)
  if (contracted.blogs) {
    const s = pres.addSlide();
    addSlideHeader(s, "Content", "Blogs & Content Publishing Impact", ++num);
    const blogPages = (input.wowMom?.pages ?? []).filter((p) => p.isBlog);
    const lines =
      blogPages.length > 0
        ? blogPages.map(
            (p) =>
              `${p.url}: Clicks ${p.prevClicks} → ${p.currClicks} (${p.clicksDiff >= 0 ? `+${p.clicksDiff}` : p.clicksDiff}), Impressions ${p.prevImpressions} → ${p.currImpressions}`
          )
        : ["Blog URL comparison metrics will appear once blog traffic data is supplied."];
    addBullets(s, lines, 0.8, 1.5, 11.5, 5.0, 12.5);
  }

  // SLIDES 10 & 11: Keywords Ranking ~ Pillar Pages & Blogs
  const projectedKws = (input.keywords ?? []).map((k) => buildKeywordProjection(k));
  const addKwSlide = (pageType: "Pillar" | "Blog", title: string) => {
    const s = pres.addSlide();
    addSlideHeader(s, "Keyword Forecasting", title, ++num);
    const subset = projectedKws.filter((k) => k.pageType === pageType);
    if (subset.length === 0) {
      addBullets(s, [`No ${pageType.toLowerCase()} keywords logged in the active SEP snapshot.`], 0.8, 1.6, 11, 2);
      return;
    }
    const tbl: PptxGenJS.TableRow[] = [
      [
        { text: "Keyword", options: { bold: true, fill: { color: DARK }, color: WHITE } },
        { text: "Volume", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
        { text: "Curr Rank", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
        { text: "Bucket", options: { bold: true, fill: { color: DARK }, color: WHITE } },
        { text: "Target", options: { bold: true, fill: { color: DARK }, color: WHITE } },
        { text: "Est P4 Traffic", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
      ],
      ...subset.slice(0, 8).map((k) => [
        { text: k.keyword },
        { text: k.searchVolume !== null ? k.searchVolume.toLocaleString() : "N/A", options: { align: "right" as const } },
        { text: k.currentRank !== null ? String(k.currentRank) : "Not ranking", options: { align: "right" as const } },
        { text: k.bucket },
        { text: k.targetLabel, options: { bold: true } },
        { text: k.periods[3]?.projectedTraffic !== null ? String(k.periods[3].projectedTraffic) : "N/A", options: { align: "right" as const } },
      ]),
    ];
    s.addTable(tbl, { x: 0.65, y: 1.45, w: 12.0, border: { pt: 0.75, color: BORDER }, fontFace: "Arial", fontSize: 10.5, rowH: 0.45 });
  };
  addKwSlide("Pillar", "Keywords Ranking ~ Pillar Pages & Target Projection");
  if (contracted.blogs) {
    addKwSlide("Blog", "Keywords Ranking ~ Blogs & Informational Clusters");
  }

  // SLIDE 12: AI First Growth (GEO / Radar 37)
  if (contracted.geo) {
    const s = pres.addSlide();
    addSlideHeader(s, "GEO & AI Search", "AI First Growth ~ Radar 37 Visibility", ++num);
    const r = input.radar37;
    const lines = r
      ? [
          `AI Visibility: ${r.aiVisibilityPct ?? "Insufficient Data"}%  |  Visibility Score: ${r.visibilityScore ?? "N/A"}  |  Share of Voice: ${r.shareOfVoicePct ?? "N/A"}%`,
          `Prompts Tracked: ${r.promptsTracking ?? "N/A"}  |  Prompts Citing Website: ${r.promptsCiting ?? "N/A"}  |  Prompts Mentioning Brand: ${r.promptsMentioning ?? "N/A"}`,
          `Brand Mentions: ${r.brandMentions ?? "N/A"}  |  Website Citations: ${r.websiteCitations ?? "N/A"}  |  Unique Cited Pages: ${r.uniqueCitedPages ?? "N/A"}`,
          ...(input.wowMom?.genAiRows ?? []).map(
            (g) => `LLM Referral (${g.sourceOrPage}): ${g.prevClicks} → ${g.currClicks} clicks (${g.clicksDiff >= 0 ? `+${g.clicksDiff}` : g.clicksDiff})`
          ),
        ]
      : ["Radar 37 / LLM visibility metrics pending connection or CSV import."];
    addBullets(s, lines, 0.8, 1.55, 11.5, 5.0, 13);
  }

  // SLIDE 13: Page Authority (DA/DR) & Page Speed M/D
  {
    const s = pres.addSlide();
    addSlideHeader(s, "Authority & Technical", "Domain Authority Projections & Page Speed (M / D)", ++num);
    const auth = input.authority;
    const da = projectAuthorityMetric("DA", auth?.da ?? null);
    const dr = projectAuthorityMetric("DR", auth?.dr ?? null);
    const lines = [
      `Moz DA: ${da.currentScore ?? "Insufficient Data"} (Tier ${da.tierLabel}) → Projected ${da.projectedNextRange} (${da.expectedGain} over ${da.timeframeLabel})`,
      `Ahrefs DR: ${dr.currentScore ?? "Insufficient Data"} (Tier ${dr.tierLabel}) → Projected ${dr.projectedNextRange} (${dr.expectedGain} over ${dr.timeframeLabel})`,
      `Referring Domains: ${auth?.referringDomains ?? "N/A"}  |  Spam Score: ${auth?.spamScore ?? "N/A"}%`,
      `Core Web Vitals / PageSpeed: Mobile ${auth?.pageSpeedMobile ?? "N/A"}  |  Desktop ${auth?.pageSpeedDesktop ?? "N/A"}`,
    ];
    addBullets(s, lines, 0.8, 1.55, 11.5, 5.0, 13);
  }

  // SLIDE 14: MOM Deliverables Summary (if contracted)
  if (contracted.momDeliverables && (input.momDeliverables?.length ?? 0) > 0) {
    const s = pres.addSlide();
    addSlideHeader(s, "Scope Tracking", "MOM Deliverables Reconciliation", ++num);
    const tbl: PptxGenJS.TableRow[] = [
      [
        { text: "Task / Deliverable", options: { bold: true, fill: { color: DARK }, color: WHITE } },
        { text: "Total Planned", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
        { text: "Delivered", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
        { text: "Diff", options: { bold: true, fill: { color: DARK }, color: WHITE, align: "right" } },
        { text: "Remarks", options: { bold: true, fill: { color: DARK }, color: WHITE } },
      ],
      ...(input.momDeliverables ?? []).slice(0, 8).map((m) => [
        { text: m.task },
        { text: m.totalNo !== null ? String(m.totalNo) : "N/A", options: { align: "right" as const } },
        { text: m.delivered !== null ? String(m.delivered) : "N/A", options: { align: "right" as const } },
        { text: m.difference !== null ? String(m.difference) : "N/A", options: { align: "right" as const } },
        { text: m.remarks || "—" },
      ]),
    ];
    s.addTable(tbl, { x: 0.65, y: 1.45, w: 12.0, border: { pt: 0.75, color: BORDER }, fontFace: "Arial", fontSize: 10.5, rowH: 0.48 });
  }

  // SLIDE 15: Tasks Dependency (Client vs Agency)
  {
    const s = pres.addSlide();
    addSlideHeader(s, "Alignment", "Tasks Dependency ~ Client vs Agency", ++num);
    const clientDeps = (input.implementationItems ?? [])
      .filter((i) => i.responsibleParty === "Client" && i.status !== "Verified" && i.status !== "Implemented")
      .map((i) => `${i.recommendation} (Owner: ${i.clientOwner || "Client Team"} — ${i.blocker || i.status})`);
    const agencyDeps = (input.implementationItems ?? [])
      .filter((i) => i.responsibleParty === "Agency" && i.status !== "Verified" && i.status !== "Implemented")
      .map((i) => `${i.recommendation} (Status: ${i.status})`);

    s.addShape("rect", { x: 0.65, y: 1.45, w: 5.8, h: 5.1, fill: { color: BG_LIGHT }, line: { color: BORDER, pt: 1 } });
    s.addText("Client Action Required", { x: 0.9, y: 1.65, w: 5.3, h: 0.4, fontFace: "Arial", fontSize: 14, bold: true, color: DARK });
    addBullets(s, clientDeps.length > 0 ? clientDeps : ["No open client-side blockers."], 0.9, 2.15, 5.3, 4.1, 11.5);

    s.addShape("rect", { x: 6.85, y: 1.45, w: 5.8, h: 5.1, fill: { color: BG_LIGHT }, line: { color: BORDER, pt: 1 } });
    s.addText("Agency In-Flight Action", { x: 7.1, y: 1.65, w: 5.3, h: 0.4, fontFace: "Arial", fontSize: 14, bold: true, color: DARK });
    addBullets(s, agencyDeps.length > 0 ? agencyDeps : ["All agency deliverables are up to date."], 7.1, 2.15, 5.3, 4.1, 11.5);
  }

  // SLIDE 16: Client-Safe Health Summary (No internal margins/costs)
  if (input.health) {
    const s = pres.addSlide();
    addSlideHeader(s, "Account Scorecard", "3-Pillar Delivery & Partnership Summary", ++num);
    const h = input.health;
    addBullets(
      s,
      [
        `Overall Account Health: ${h.overallScore !== null ? `${h.overallScore}/100` : "Insufficient Data"} — ${h.bandLabel}`,
        `SEO Outcome Pillar (50%): ${h.seoHealth.score !== null ? `${h.seoHealth.score}/100` : h.seoHealth.reason || "Insufficient Data"}`,
        `Coordination & Governance Pillar (25%): ${h.bgoAmHealth.score !== null ? `${h.bgoAmHealth.score}/100` : h.bgoAmHealth.reason || "Insufficient Data"}`,
        `Implementation & Delivery Pillar (25%): ${h.implementationHealth.score !== null ? `${h.implementationHealth.score}/100` : h.implementationHealth.reason || "Insufficient Data"} (${h.implementationHealth.agencyDeliveryPct ?? 0}% delivered by agency)`,
      ],
      0.8,
      1.55,
      11.5,
      5.0,
      13
    );
  }

  // SLIDE 17: Way Ahead
  {
    const s = pres.addSlide();
    addSlideHeader(s, "Next Sprint", "Way Ahead ~ Upcoming Priorities", ++num);
    addBullets(
      s,
      [
        "Prioritize technical & schema sign-offs marked in Client Dependency queue.",
        "Expand high-intent Non-Branded & GEO prompt coverage on target pillar pages.",
        "Review next week's GSC query dips and defend positions 4–10 toward Top 3.",
        "Reconcile Master SEP and MOM Deliverables before end-of-month close.",
      ],
      0.8,
      1.55,
      11.5,
      5.0,
      13.5
    );
  }

  // FINAL SLIDE: Thank You!
  {
    const s = pres.addSlide();
    s.background = { color: DARK };
    s.addText("Thank You!", {
      x: 0.9,
      y: 2.7,
      w: 11.5,
      h: 1.0,
      align: "center",
      fontFace: "Arial",
      fontSize: 44,
      bold: true,
      color: WHITE,
    });
    s.addText(`Account Pulse • ${input.clientName} • ${input.accountManager}`, {
      x: 0.9,
      y: 3.9,
      w: 11.5,
      h: 0.4,
      align: "center",
      fontFace: "Arial",
      fontSize: 13,
      color: "A3A3A3",
    });
  }

  const out = await pres.write({ outputType: "nodebuffer" });
  return Buffer.isBuffer(out) ? out : Buffer.from(out as Uint8Array);
}
