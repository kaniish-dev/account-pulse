import { NextResponse } from "next/server";
import { getClients, addClient, clientIdTaken } from "@/lib/store";
import type { Client } from "@/lib/types";

export const dynamic = "force-dynamic";

function slugify(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "client";
}

export async function GET() {
  const clients = await getClients();
  return NextResponse.json({ clients: clients.map((c) => ({ id: c.id, name: c.name })) });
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

  const client: Client = {
    id,
    name: body.name.trim(),
    industry: body.industry?.trim() || "—",
    accountManager: body.accountManager?.trim() || "Unassigned",
    retainer: Number(body.retainer) || 0,
    plannedHours: Number(body.plannedHours) || 0,
    hoursUsed: Number(body.hoursUsed) || 0,
    monthlyTarget: Number(body.monthlyTarget) || 0,
    scope: body.scope?.trim() || "",
    services: Array.isArray(body.services) ? body.services : [],
    history: Array.isArray(body.history) ? body.history : [],
    manager: body.manager ?? { relationship: null, communication: null, commercial: null },
    relationship:
      body.relationship ?? {
        reviewCallsHeld: 0,
        reviewCallsPlanned: 0,
        consecutiveMissedCalls: 0,
        approvalsPending: 0,
        recommendationsLive: 0,
        recommendationsTotal: 0,
        lastContactDays: 0,
      },
    requests: Array.isArray(body.requests) ? body.requests : [],
    dataSources: body.dataSources ?? { ga4: null, gsc: null, sheet: null },
    createdAt: new Date().toISOString(),
  };

  await addClient(client);
  return NextResponse.json({ client });
}
