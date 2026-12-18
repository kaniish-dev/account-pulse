import { NextRequest, NextResponse } from "next/server";
import { OAUTH_COOKIE_NAME } from "@/lib/googleGaGsc";
import {
  extractGoogleSheetId,
  fetchGoogleSheetMetadata,
  getGoogleSheetsIntegrationSummary,
  readGoogleSheetsConfig,
  readGoogleSheetValues,
  syncLiveGoogleSheetForClient,
  writeGoogleSheetsConfig,
} from "@/lib/googleSheetsLive";
import { appendAuditLog, readOpsState, writeOpsState } from "@/lib/opsStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const cookieRaw = req.cookies.get(OAUTH_COOKIE_NAME)?.value ?? null;
  const { searchParams } = new URL(req.url);
  const probe = searchParams.get("probe");
  const spreadsheetIdParam = searchParams.get("spreadsheetId")?.trim();
  const rangeParam = searchParams.get("range")?.trim();

  const [summary, config] = await Promise.all([
    getGoogleSheetsIntegrationSummary(cookieRaw),
    readGoogleSheetsConfig(),
  ]);

  if (probe === "1" || probe === "true") {
    const targetId = extractGoogleSheetId(
      spreadsheetIdParam || summary.defaultSheetId || ""
    );
    if (!summary.configured) {
      return NextResponse.json(
        { ok: false, error: "Connect Google OAuth or configure GOOGLE_SERVICE_ACCOUNT_FILE first." },
        { status: 400 }
      );
    }
    if (!targetId) {
      return NextResponse.json(
        { ok: false, error: "No Google Sheet ID provided or set in GOOGLE_SHEET_ID." },
        { status: 400 }
      );
    }
    try {
      const meta = await fetchGoogleSheetMetadata(targetId, cookieRaw);
      const effectiveRange =
        rangeParam ||
        (meta.tabs.includes(summary.defaultRange.split("!")[0])
          ? summary.defaultRange
          : `'${(meta.tabs[0] || "Sheet1").replace(/'/g, "''")}'!A1:Z25`);
      const valuesRes = await readGoogleSheetValues(targetId, effectiveRange, cookieRaw);
      return NextResponse.json({
        ok: true,
        spreadsheetId: meta.spreadsheetId,
        title: meta.title,
        tabs: meta.tabs,
        resolvedRange: valuesRes.resolvedRange,
        rowCount: valuesRes.values.length,
        previewRows: valuesRes.values.slice(0, 10),
        serviceAccountEmail: summary.serviceAccountEmail,
        oauthEmail: summary.oauthEmail,
      });
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to read Google Sheet.",
          serviceAccountEmail: summary.serviceAccountEmail,
          oauthEmail: summary.oauthEmail,
        },
        { status: 400 }
      );
    }
  }

  return NextResponse.json({
    ok: true,
    ...summary,
    mappings: config.mappings,
    workspaceConfig: config.workspaceConfig ?? {},
  });
}

export async function POST(req: NextRequest) {
  const cookieRaw = req.cookies.get(OAUTH_COOKIE_NAME)?.value ?? null;
  try {
    const body = (await req.json()) as {
      action?: "save_mapping" | "sync_client";
      clientId?: string;
      spreadsheetId?: string;
      range?: string;
    };

    const action = body.action || "sync_client";
    const clientId = String(body.clientId || "").trim();
    if (!clientId) {
      return NextResponse.json({ error: "clientId is required" }, { status: 400 });
    }

    const [summary, config] = await Promise.all([
      getGoogleSheetsIntegrationSummary(cookieRaw),
      readGoogleSheetsConfig(),
    ]);

    const existingMapping = config.mappings[clientId];
    const spreadsheetId = extractGoogleSheetId(
      String(body.spreadsheetId || existingMapping?.spreadsheetId || summary.defaultSheetId || "")
    );
    const range = String(
      body.range || existingMapping?.range || summary.defaultRange || "A1:Z1000"
    ).trim();

    if (action === "save_mapping") {
      if (!spreadsheetId) {
        return NextResponse.json({ error: "Spreadsheet ID or Google Sheets URL is required." }, { status: 400 });
      }
      config.mappings[clientId] = {
        ...existingMapping,
        clientId,
        spreadsheetId,
        range,
      };
      await writeGoogleSheetsConfig(config);
      return NextResponse.json({ ok: true, mapping: config.mappings[clientId], mappings: config.mappings });
    }

    if (action === "sync_client") {
      if (!summary.configured) {
        return NextResponse.json(
          { error: "Connect Google OAuth or configure GOOGLE_SERVICE_ACCOUNT_FILE first." },
          { status: 400 }
        );
      }
      if (!spreadsheetId) {
        return NextResponse.json(
          { error: `No Google Sheet linked for '${clientId}'. Paste its Sheet URL or ID first.` },
          { status: 400 }
        );
      }

      const ops = await readOpsState();
      const result = await syncLiveGoogleSheetForClient({
        clientId,
        spreadsheetId,
        range,
        existingSnapshots: ops.sepSnapshots.map((s) => ({
          id: s.id,
          contentHash: s.contentHash,
        })),
        cookieRaw,
      });

      // Read-only import into Account Pulse store (never writes back to source Google Sheet)
      ops.sepSnapshots = [result.snapshot, ...ops.sepSnapshots].slice(0, 30);
      if (result.snapshot.momDeliverables.length > 0) {
        ops.momDeliverablesByClient[clientId] = result.snapshot.momDeliverables;
      }
      if (result.liveWowReport) {
        ops.wowMomReports = [
          result.liveWowReport,
          ...ops.wowMomReports.filter((r) => !r.id.startsWith(`live_wow_${clientId}_`)),
        ].slice(0, 25);
      }
      if (result.liveImplementations.length > 0) {
        ops.implementationByClient[clientId] = result.liveImplementations;
      }
      if (result.liveKeywords.length > 0) {
        ops.keywordsByClient[clientId] = result.liveKeywords;
      }

      appendAuditLog(ops, {
        user: ops.activeRole,
        role: ops.activeRole,
        clientId,
        action: `Synced live Google Sheet '${result.title}'`,
        previousValue: existingMapping?.lastSyncedAt || "Manual snapshot",
        updatedValue: `${result.tabs.length} tabs · ${result.liveImplementations.length} tasks · ${result.liveKeywords.length} keywords`,
        source: "Google Sheets Live Read-Only API v4",
        approvalStatus: "System Logged",
      });

      await writeOpsState(ops);

      config.mappings[clientId] = {
        ...existingMapping,
        clientId,
        spreadsheetId: result.spreadsheetId,
        spreadsheetUrl:
          existingMapping?.spreadsheetUrl ||
          `https://docs.google.com/spreadsheets/d/${result.spreadsheetId}/edit`,
        range,
        lastSyncedAt: new Date().toISOString(),
        lastSheetTitle: result.title,
        lastTabCount: result.tabs.length,
        lastRowCount: result.previewRows.length,
      };
      await writeGoogleSheetsConfig(config);

      return NextResponse.json({
        ok: true,
        mapping: config.mappings[clientId],
        mappings: config.mappings,
        title: result.title,
        spreadsheetId: result.spreadsheetId,
        tabs: result.tabs,
        previewTab: result.previewTab,
        previewRows: result.previewRows,
        snapshot: result.snapshot,
        counts: {
          tabs: result.tabs.length,
          wowKpis: result.liveWowReport?.kpis.length ?? 0,
          tasks: result.liveImplementations.length,
          keywords: result.liveKeywords.length,
          momRows: result.snapshot.momDeliverables.length,
        },
      });
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Live Google Sheets sync failed." },
      { status: 500 }
    );
  }
}
