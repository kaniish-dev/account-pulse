import { NextResponse } from "next/server";
import { getClient, updateClient } from "@/lib/store";
import { sanitizeClientPatch } from "@/lib/clientInput";
import { readOpsState, syncClientCompetitorsInOps } from "@/lib/opsStore";
import { getClientDomain } from "@/lib/domains";
import type { Client } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: { id: string } }
) {
  const client = await getClient(params.id);
  if (!client) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }
  const ops = await readOpsState();
  const competitors =
    client.competitors ??
    (ops.competitorsByClient[client.id] ?? []).map((c) => c.domain);

  return NextResponse.json({
    client: {
      ...client,
      domain: getClientDomain(client) || undefined,
      competitors,
    },
  });
}

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  let body: Partial<Client>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (body.name !== undefined && !String(body.name).trim()) {
    return NextResponse.json({ error: "Client name cannot be empty." }, { status: 400 });
  }

  const patch = sanitizeClientPatch(body);
  const updated = await updateClient(params.id, patch);
  if (!updated) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

  if (patch.competitors !== undefined) {
    await syncClientCompetitorsInOps(updated.id, updated.competitors ?? []);
  }

  return NextResponse.json({ client: updated });
}
