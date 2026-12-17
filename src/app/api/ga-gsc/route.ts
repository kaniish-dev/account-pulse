import { NextRequest, NextResponse } from "next/server";
import {
  cleanGa4PropertyId,
  discoverGaAndGscProperties,
  getGaGscIntegrationSummary,
  OAUTH_COOKIE_NAME,
  readGaGscConfig,
  syncClientGaAndGsc,
  writeGaGscConfig,
  writeOAuthTokens,
} from "@/lib/googleGaGsc";
import { appendAuditLog, readOpsState, writeOpsState } from "@/lib/opsStore";
import { getClients } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const cookieRaw = req.cookies.get(OAUTH_COOKIE_NAME)?.value ?? null;
  const discover = req.nextUrl.searchParams.get("discover");
  const summary = await getGaGscIntegrationSummary(cookieRaw);

  if (discover === "1" || discover === "true") {
    try {
      const discovery = await discoverGaAndGscProperties(cookieRaw);
      return NextResponse.json({
        ok: discovery.errors.length === 0 || discovery.gscSites.length > 0 || discovery.ga4Properties.length > 0,
        ...summary,
        discovery,
      });
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          ...summary,
          error: err instanceof Error ? err.message : "Failed to discover GA4/GSC properties.",
        },
        { status: 400 }
      );
    }
  }

  return NextResponse.json({ ok: true, ...summary });
}

export async function POST(req: NextRequest) {
  const cookieRaw = req.cookies.get(OAUTH_COOKIE_NAME)?.value ?? null;
  try {
    const body = (await req.json()) as {
      action?: "save_mapping" | "sync_client" | "save_oauth_creds" | "disconnect_oauth";
      clientId?: string;
      gscSiteUrl?: string;
      ga4PropertyId?: string;
      cadence?: "WOW" | "MOM";
      oauthClientId?: string;
      oauthClientSecret?: string;
    };

    const action = body.action || "save_mapping";

    if (action === "disconnect_oauth") {
      await writeOAuthTokens(null);
      const res = NextResponse.json({ ok: true, message: "Google OAuth disconnected." });
      res.cookies.delete(OAUTH_COOKIE_NAME);
      return res;
    }

    if (action === "save_oauth_creds") {
      const clientId = String(body.oauthClientId || "").trim();
      const clientSecret = String(body.oauthClientSecret || "").trim();
      if (!clientId || !clientSecret) {
        return NextResponse.json(
          { error: "Both Google OAuth Client ID and Client Secret are required." },
          { status: 400 }
        );
      }
      const cfg = await readGaGscConfig();
      await writeGaGscConfig({
        ...cfg,
        oauthClientIdOverride: clientId,
        oauthClientSecretOverride: clientSecret,
      });
      const summary = await getGaGscIntegrationSummary(cookieRaw);
      return NextResponse.json({ ok: true, ...summary });
    }

    const clientId = String(body.clientId || "").trim();
    if (!clientId) {
      return NextResponse.json({ error: "clientId is required." }, { status: 400 });
    }

    const cfg = await readGaGscConfig();
    const prev = cfg.mappings[clientId];
    const gscSiteUrl = String(body.gscSiteUrl ?? prev?.gscSiteUrl ?? "").trim();
    const ga4PropertyId = String(body.ga4PropertyId ?? prev?.ga4PropertyId ?? "").trim();

    if (action === "save_mapping") {
      cfg.mappings[clientId] = {
        clientId,
        gscSiteUrl,
        ga4PropertyId: cleanGa4PropertyId(ga4PropertyId) || ga4PropertyId,
        lastSyncedAt: prev?.lastSyncedAt,
        lastSyncSummary: prev?.lastSyncSummary,
      };
      await writeGaGscConfig(cfg);
      const summary = await getGaGscIntegrationSummary(cookieRaw);
      return NextResponse.json({ ok: true, ...summary });
    }

    // action === "sync_client"
    const clients = await getClients();
    const client = clients.find((c) => c.id === clientId);
    const effectiveGsc = gscSiteUrl || client?.dataSources?.gsc || "";
    const effectiveGa4 = ga4PropertyId || client?.dataSources?.ga4 || "";

    const cadence = body.cadence === "MOM" ? "MOM" : "WOW";
    const { report, authMode, identity, warnings } = await syncClientGaAndGsc({
      clientId,
      clientName: client?.name ?? clientId,
      cadence,
      gscSiteUrl: effectiveGsc,
      ga4PropertyId: effectiveGa4,
      cookieRaw,
    });

    const ops = await readOpsState();
    ops.wowMomReports = [
      report,
      ...ops.wowMomReports.filter(
        (r) => !(r.clientId === clientId && r.cadence === cadence && r.id.startsWith("gagsc_"))
      ),
    ];
    appendAuditLog(ops, {
      user: identity,
      role: ops.activeRole,
      clientId,
      action: `Synced Live ${cadence} from GA4/GSC (${authMode})`,
      previousValue: prev?.lastSyncedAt ?? "Never",
      updatedValue: `${report.kpis.length} KPIs, ${report.queries.length} queries, ${report.pages.length} pages`,
      source: "Live GA4 & GSC API",
      approvalStatus: "System Logged",
    });
    await writeOpsState(ops);

    const kpiPreview = report.kpis
      .slice(0, 3)
      .map((k) => `${k.metric}: ${k.currentValue}`)
      .join(" · ");

    cfg.mappings[clientId] = {
      clientId,
      gscSiteUrl: effectiveGsc,
      ga4PropertyId: cleanGa4PropertyId(effectiveGa4) || effectiveGa4,
      lastSyncedAt: new Date().toISOString(),
      lastSyncSummary: kpiPreview,
    };
    await writeGaGscConfig(cfg);

    const summary = await getGaGscIntegrationSummary(cookieRaw);
    return NextResponse.json({
      ok: true,
      ...summary,
      report,
      warnings,
      authMode,
      identity,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "GA4/GSC request failed." },
      { status: 400 }
    );
  }
}
