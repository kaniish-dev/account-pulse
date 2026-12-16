import { NextResponse } from "next/server";
import { computeBlueprintHealth } from "@/lib/blueprintHealth";
import { forecastClient, performanceScore } from "@/lib/engine";
import { getRolePermissions, readOpsState } from "@/lib/opsStore";
import { generateClientPptxBuffer } from "@/lib/pptxGenerator";
import { getClients } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      clientId?: string;
      cadence?: "Weekly" | "Monthly";
      periodLabel?: string;
    };

    const clientId = body.clientId || "lakeview";
    const cadence = body.cadence === "Monthly" ? "Monthly" : "Weekly";

    const [ops, clients] = await Promise.all([readOpsState(), getClients()]);
    const perms = getRolePermissions(ops.activeRole);
    if (!perms.canGeneratePptx) {
      return NextResponse.json(
        { error: `Role '${ops.activeRole}' does not have permission to generate client PPTX decks.` },
        { status: 403 }
      );
    }

    const client = clients.find((c) => c.id === clientId) ?? clients[0];
    if (!client) {
      return NextResponse.json({ error: "Client not found." }, { status: 404 });
    }

    const managerName = client.accountManager;
    const wowMom =
      ops.wowMomReports.find(
        (r) => r.clientId === client.id && (cadence === "Weekly" ? r.cadence === "WOW" : r.cadence === "MOM")
      ) ?? ops.wowMomReports.find((r) => r.clientId === client.id);

    const fc = forecastClient(client);
    const seoScore = performanceScore(client, fc);
    const health = computeBlueprintHealth({
      clientId: client.id,
      seoScore,
      bgoDimensions: ops.bgoScoresByClient[client.id] ?? ops.bgoScoresByClient.lakeview ?? [],
      implementationItems: ops.implementationByClient[client.id] ?? [],
    });

    const periodLabel =
      body.periodLabel ||
      wowMom?.currentPeriodLabel ||
      (cadence === "Weekly" ? "Weekly Update" : "Monthly Update");

    const buf = await generateClientPptxBuffer({
      clientName: client.name,
      domain: client.dataSources?.gsc ?? `${client.id}.com`,
      accountManager: managerName,
      cadence,
      periodLabel,
      wowMom,
      momDeliverables: ops.momDeliverablesByClient[client.id],
      implementationItems: ops.implementationByClient[client.id],
      radar37: ops.radar37ByClient[client.id],
      keywords: ops.keywordsByClient[client.id],
      authority: ops.authorityByClient[client.id],
      contracted: ops.contractedByClient[client.id],
      health,
    });

    const safeSlug = client.name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    const filename = `${safeSlug}_${cadence.toLowerCase()}_report.pptx`;

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate PPTX deck" },
      { status: 500 }
    );
  }
}
