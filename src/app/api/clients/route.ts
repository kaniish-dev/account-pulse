import { NextResponse } from "next/server";
import { getClients, addClient, clientIdTaken } from "@/lib/store";
import { buildNewClient } from "@/lib/clientInput";
import { readGoogleSheetsConfig, writeGoogleSheetsConfig } from "@/lib/googleSheetsLive";
import { syncClientCompetitorsInOps } from "@/lib/opsStore";
import type { Client } from "@/lib/types";

export const dynamic = "force-dynamic";

function slugify(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "client";
}

export async function GET() {
  const clients = await getClients();
  return NextResponse.json({
    clients: clients.map((c) => ({
      id: c.id,
      name: c.name,
      domain: c.domain ?? null,
      competitors: c.competitors ?? [],
    })),
  });
}

export async function POST(req: Request) {
  let body: Partial<Client>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.name || !body.name.trim()) {
    return NextResponse.json({ error: "Client name is required." }, { status: 400 });
  }

  // Assign a unique id.
  let id = slugify(body.name);
  let n = 2;
  while (await clientIdTaken(id)) id = `${slugify(body.name)}-${n++}`;

  const client = buildNewClient(id, body);
  await addClient(client);
  if (client.competitors && client.competitors.length > 0) {
    await syncClientCompetitorsInOps(client.id, client.competitors);
  }
  if (client.dataSources?.sheetId || client.dataSources?.driveFolderId) {
    const cfg = await readGoogleSheetsConfig();
    cfg.mappings[client.id] = {
      ...cfg.mappings[client.id],
      clientId: client.id,
      spreadsheetId: client.dataSources.sheetId ?? "",
      spreadsheetUrl: client.dataSources.sheetUrl ?? undefined,
      driveFolderId: client.dataSources.driveFolderId ?? undefined,
      driveFolderUrl: client.dataSources.driveFolderUrl ?? undefined,
      range: cfg.mappings[client.id]?.range || "Weekly KPI!A1:Z1000",
      lastSheetTitle: client.dataSources.sheet ?? undefined,
    };
    await writeGoogleSheetsConfig(cfg);
  }

  return NextResponse.json({ client });
}
