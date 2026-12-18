import { NextRequest, NextResponse } from "next/server";
import { getGaGscIntegrationSummary, OAUTH_COOKIE_NAME } from "@/lib/googleGaGsc";
import {
  extractGoogleDriveFolderId,
  listClientFolderFiles,
  listDriveFolders,
  provisionClientDriveAndSep,
  readDriveFilePreview,
  searchRelevantDriveForClient,
} from "@/lib/googleDriveLive";
import {
  extractGoogleSheetId,
  fetchGoogleSheetMetadata,
  getGoogleSheetsIntegrationSummary,
  readGoogleSheetsConfig,
  writeGoogleSheetsConfig,
} from "@/lib/googleSheetsLive";
import { appendAuditLog, readOpsState, writeOpsState } from "@/lib/opsStore";
import { getClient, updateClient } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const cookieRaw = req.cookies.get(OAUTH_COOKIE_NAME)?.value ?? null;
  const { searchParams } = req.nextUrl;
  const mode = searchParams.get("mode") || "status";

  const [gaGsc, sheetsSummary, config] = await Promise.all([
    getGaGscIntegrationSummary(cookieRaw),
    getGoogleSheetsIntegrationSummary(cookieRaw),
    readGoogleSheetsConfig(),
  ]);

  if (mode === "status") {
    return NextResponse.json({
      ok: true,
      connected: sheetsSummary.configured,
      oauthClientConfigured: gaGsc.oauthClientConfigured,
      oauthSignedIn: gaGsc.oauthSignedIn,
      oauthEmail: gaGsc.oauthEmail,
      serviceAccountConfigured: gaGsc.serviceAccountConfigured,
      serviceAccountEmail: gaGsc.serviceAccountEmail,
      workspaceConfig: config.workspaceConfig ?? {},
      mappings: config.mappings,
    });
  }

  try {
    if (mode === "folders") {
      const parentId = searchParams.get("parentId")?.trim() || null;
      const query = searchParams.get("q")?.trim() || undefined;
      const res = await listDriveFolders({ cookieRaw, parentId, query });
      return NextResponse.json({ ok: true, ...res });
    }

    if (mode === "client_search") {
      const clientName = searchParams.get("clientName")?.trim() || undefined;
      const clientDomain = searchParams.get("domain")?.trim() || undefined;
      const query = searchParams.get("q")?.trim() || undefined;
      const res = await searchRelevantDriveForClient({
        cookieRaw,
        clientName,
        clientDomain,
        query,
        rootFolderId: config.workspaceConfig?.rootFolderId ?? null,
      });
      return NextResponse.json({
        ok: true,
        ...res,
        scopedToRootFolder: Boolean(config.workspaceConfig?.rootFolderId),
      });
    }

    if (mode === "client_files") {
      const clientId = searchParams.get("clientId")?.trim();
      let folderId = searchParams.get("folderId")?.trim() || "";
      if (!folderId && clientId) {
        const client = await getClient(clientId);
        folderId =
          client?.dataSources?.driveFolderId ||
          config.mappings[clientId]?.driveFolderId ||
          "";
      }
      if (!folderId) {
        return NextResponse.json(
          { ok: false, error: "No Google Drive folder linked to this client yet." },
          { status: 400 }
        );
      }
      const res = await listClientFolderFiles({ cookieRaw, folderId });
      return NextResponse.json({ ok: true, folderId, ...res });
    }

    if (mode === "read_file") {
      const fileId = searchParams.get("fileId")?.trim() || "";
      const mimeType = searchParams.get("mimeType")?.trim() || undefined;
      if (!fileId) {
        return NextResponse.json({ ok: false, error: "fileId is required." }, { status: 400 });
      }
      const preview = await readDriveFilePreview({ cookieRaw, fileId, mimeType });
      return NextResponse.json({ ok: true, preview });
    }

    return NextResponse.json({ ok: false, error: `Unknown mode: ${mode}` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Google Drive request failed.",
      },
      { status: 400 }
    );
  }
}

export async function POST(req: NextRequest) {
  const cookieRaw = req.cookies.get(OAUTH_COOKIE_NAME)?.value ?? null;
  try {
    const body = (await req.json()) as {
      action?: "save_workspace_config" | "provision_sep" | "link_client_drive";
      rootFolderId?: string | null;
      rootFolderName?: string | null;
      masterSepTemplateId?: string | null;
      clientId?: string;
      clientName?: string;
      domain?: string;
      existingFolderId?: string | null;
      parentFolderId?: string | null;
      templateSpreadsheetId?: string | null;
      spreadsheetId?: string | null;
      spreadsheetTitle?: string | null;
    };

    const action = body.action || "provision_sep";
    const config = await readGoogleSheetsConfig();

    if (action === "save_workspace_config") {
      const rawFolder = body.rootFolderId ? extractGoogleDriveFolderId(body.rootFolderId) : null;
      const rawTemplate = body.masterSepTemplateId
        ? extractGoogleSheetId(body.masterSepTemplateId)
        : null;
      config.workspaceConfig = {
        rootFolderId: rawFolder || null,
        rootFolderName: body.rootFolderName?.trim() || null,
        masterSepTemplateId: rawTemplate || null,
      };
      await writeGoogleSheetsConfig(config);
      return NextResponse.json({ ok: true, workspaceConfig: config.workspaceConfig });
    }

    if (action === "provision_sep") {
      let clientName = String(body.clientName || "").trim();
      let domain = body.domain?.trim();
      const clientId = body.clientId?.trim() || undefined;

      if (clientId && !clientName) {
        const existing = await getClient(clientId);
        if (existing) {
          clientName = existing.name;
          domain = domain || existing.domain;
        }
      }
      if (!clientName) {
        return NextResponse.json({ error: "Client name is required." }, { status: 400 });
      }

      const result = await provisionClientDriveAndSep({
        cookieRaw,
        clientId,
        clientName,
        domain,
        existingFolderId: body.existingFolderId,
        parentFolderId: body.parentFolderId,
        templateSpreadsheetId: body.templateSpreadsheetId,
      });

      if (clientId) {
        const ops = await readOpsState();
        appendAuditLog(ops, {
          user: ops.activeRole,
          role: ops.activeRole,
          clientId,
          action: `Provisioned Drive folder & SEP '${result.title}'`,
          previousValue: "Not linked",
          updatedValue: result.spreadsheetUrl,
          source: `Google Drive + Sheets (${result.authMode})`,
          approvalStatus: "System Logged",
        });
        await writeOpsState(ops);
      }

      return NextResponse.json({ ok: true, ...result });
    }

    if (action === "link_client_drive") {
      const clientId = String(body.clientId || "").trim();
      if (!clientId) {
        return NextResponse.json({ error: "clientId is required." }, { status: 400 });
      }
      const client = await getClient(clientId);
      if (!client) {
        return NextResponse.json({ error: "Client not found." }, { status: 404 });
      }

      const folderId = body.existingFolderId
        ? extractGoogleDriveFolderId(body.existingFolderId)
        : client.dataSources?.driveFolderId ?? null;
      const folderUrl = folderId ? `https://drive.google.com/drive/folders/${folderId}` : null;

      const sheetId = body.spreadsheetId
        ? extractGoogleSheetId(body.spreadsheetId)
        : client.dataSources?.sheetId ?? null;
      let sheetTitle = body.spreadsheetTitle?.trim() || client.dataSources?.sheet || null;
      if (sheetId && !body.spreadsheetTitle) {
        try {
          const meta = await fetchGoogleSheetMetadata(sheetId, cookieRaw);
          sheetTitle = meta.title;
        } catch {
          sheetTitle = sheetTitle || sheetId;
        }
      }
      const sheetUrl = sheetId
        ? `https://docs.google.com/spreadsheets/d/${sheetId}/edit`
        : null;

      const prevMapping = config.mappings[clientId];
      config.mappings[clientId] = {
        ...prevMapping,
        clientId,
        spreadsheetId: sheetId || prevMapping?.spreadsheetId || "",
        spreadsheetUrl: sheetUrl || prevMapping?.spreadsheetUrl,
        driveFolderId: folderId || prevMapping?.driveFolderId,
        driveFolderUrl: folderUrl || prevMapping?.driveFolderUrl,
        range: prevMapping?.range || "Weekly KPI!A1:Z1000",
        lastSheetTitle: sheetTitle || prevMapping?.lastSheetTitle,
      };
      await writeGoogleSheetsConfig(config);

      const updated = await updateClient(clientId, {
        dataSources: {
          ga4: client.dataSources?.ga4 ?? null,
          gsc: client.dataSources?.gsc ?? null,
          sheet: sheetTitle,
          sheetId,
          sheetUrl,
          driveFolderId: folderId,
          driveFolderUrl: folderUrl,
        },
      });

      return NextResponse.json({
        ok: true,
        client: updated,
        mapping: config.mappings[clientId],
      });
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Google Drive operation failed." },
      { status: 400 }
    );
  }
}
