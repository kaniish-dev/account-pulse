import { computeBlueprintHealth } from "@/lib/blueprintHealth";
import { getClientDomain } from "@/lib/domains";
import { performanceScore, forecastClient } from "@/lib/engine";
import { buildKeywordProjection, projectAuthorityMetric } from "@/lib/keywordForecast";
import { getMonthlyAiSpend, getRolePermissions, readOpsState } from "@/lib/opsStore";
import { getClients } from "@/lib/store";

export async function buildBlueprintPayload(opts?: { lite?: "operations" }) {
  const [ops, clients] = await Promise.all([readOpsState(), getClients()]);
  const permissions = getRolePermissions(ops.activeRole);
  const isOpsLite = opts?.lite === "operations";

  const healthByClient = clients.map((c) => {
    const fc = forecastClient(c);
    const seoScore = performanceScore(c, fc);
    const bgoDimensions = ops.bgoScoresByClient[c.id] ?? ops.bgoScoresByClient.lakeview ?? [];
    const implItems = ops.implementationByClient[c.id] ?? [];
    const evalRes = computeBlueprintHealth({
      clientId: c.id,
      seoScore,
      bgoDimensions,
      implementationItems: implItems,
      config: ops.healthConfig,
    });
    return {
      client: {
        id: c.id,
        name: c.name,
        domain: getClientDomain(c) || `${c.id}.com`,
        industry: c.industry,
        accountManager: c.accountManager,
      },
      health: evalRes,
    };
  });

  const keywordProjectionsByClient: Record<
    string,
    ReturnType<typeof buildKeywordProjection>[]
  > = {};
  if (!isOpsLite) {
    for (const c of clients) {
      const kws = ops.keywordsByClient[c.id] ?? [];
      keywordProjectionsByClient[c.id] = kws.map((k) => buildKeywordProjection(k));
    }
  }

  const authorityProjectionsByClient: Record<
    string,
    {
      da: ReturnType<typeof projectAuthorityMetric>;
      dr: ReturnType<typeof projectAuthorityMetric>;
      raw: (typeof ops.authorityByClient)[string] | null;
    }
  > = {};
  if (!isOpsLite) {
    for (const c of clients) {
      const auth = ops.authorityByClient[c.id] ?? null;
      authorityProjectionsByClient[c.id] = {
        da: projectAuthorityMetric("DA", auth?.da ?? null),
        dr: projectAuthorityMetric("DR", auth?.dr ?? null),
        raw: auth,
      };
    }
  }

  const trimmedOps = isOpsLite
    ? {
        ...ops,
        wowMomReports: [],
        momDeliverablesByClient: {},
        sepSnapshots: [],
        keywordsByClient: {},
        competitorsByClient: {},
        marketEvents: [],
        forecastRevisions: [],
      }
    : ops;

  return {
    ops: trimmedOps,
    permissions,
    clients: clients.map((c) => ({
      id: c.id,
      name: c.name,
      domain: getClientDomain(c) || `${c.id}.com`,
      industry: c.industry,
      managerName: c.accountManager,
    })),
    healthByClient,
    keywordProjectionsByClient,
    authorityProjectionsByClient,
    monthlyAiSpend: getMonthlyAiSpend(ops),
  };
}

export type BlueprintServerPayload = Awaited<ReturnType<typeof buildBlueprintPayload>>;
