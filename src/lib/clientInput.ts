import { mergeUniqueDomains, normalizeDomain } from "./domains";
import type { Client, Currency } from "./types";

function cleanDomainField(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  return normalizeDomain(trimmed) || trimmed.toLowerCase();
}

function cleanCompetitorsField(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return mergeUniqueDomains(
    [],
    raw.filter((item): item is string => typeof item === "string")
  );
}

function cleanCurrency(raw: unknown): Currency | undefined {
  if (raw === "USD" || raw === "INR") return raw;
  return undefined;
}

/** Build a sanitized partial Client update from a request body. */
export function sanitizeClientPatch(body: Partial<Client>): Partial<Client> {
  const patch: Partial<Client> = {};

  if (typeof body.name === "string") patch.name = body.name.trim();
  if ("domain" in body) patch.domain = cleanDomainField(body.domain);
  if ("competitors" in body) patch.competitors = cleanCompetitorsField(body.competitors) ?? [];
  if (typeof body.industry === "string") patch.industry = body.industry.trim() || "—";
  if (typeof body.accountManager === "string") {
    patch.accountManager = body.accountManager.trim() || "Unassigned";
  }
  const currency = cleanCurrency(body.currency);
  if (currency) patch.currency = currency;

  if (body.retainer !== undefined) patch.retainer = Number(body.retainer) || 0;
  if (body.plannedHours !== undefined) patch.plannedHours = Number(body.plannedHours) || 0;
  if (body.hoursUsed !== undefined) patch.hoursUsed = Number(body.hoursUsed) || 0;
  if (body.monthlyTarget !== undefined) patch.monthlyTarget = Number(body.monthlyTarget) || 0;
  if (typeof body.scope === "string") patch.scope = body.scope.trim();
  if (Array.isArray(body.services)) patch.services = body.services;
  if (Array.isArray(body.history)) patch.history = body.history;
  if (body.manager) patch.manager = body.manager;
  if (body.relationship) patch.relationship = body.relationship;
  if (Array.isArray(body.requests)) patch.requests = body.requests;
  if (body.dataSources) {
    patch.dataSources = {
      ga4: body.dataSources.ga4?.trim() || null,
      gsc: body.dataSources.gsc?.trim() || null,
      sheet: body.dataSources.sheet?.trim() || null,
      driveFolderId: body.dataSources.driveFolderId?.trim() || null,
      driveFolderUrl: body.dataSources.driveFolderUrl?.trim() || null,
      sheetId: body.dataSources.sheetId?.trim() || null,
      sheetUrl: body.dataSources.sheetUrl?.trim() || null,
    };
  }

  return patch;
}

/** Build a complete new Client object from a POST /api/clients body. */
export function buildNewClient(id: string, body: Partial<Client>): Client {
  const patch = sanitizeClientPatch(body);
  return {
    id,
    name: patch.name || "Untitled client",
    domain: patch.domain,
    competitors: patch.competitors ?? [],
    industry: patch.industry || "—",
    accountManager: patch.accountManager || "Unassigned",
    currency: patch.currency ?? "INR",
    retainer: patch.retainer ?? 0,
    plannedHours: patch.plannedHours ?? 0,
    hoursUsed: patch.hoursUsed ?? 0,
    monthlyTarget: patch.monthlyTarget ?? 0,
    scope: patch.scope ?? "",
    services: patch.services ?? [],
    history: patch.history ?? [],
    manager: patch.manager ?? { relationship: null, communication: null, commercial: null },
    relationship:
      patch.relationship ?? {
        reviewCallsHeld: 0,
        reviewCallsPlanned: 0,
        consecutiveMissedCalls: 0,
        approvalsPending: 0,
        recommendationsLive: 0,
        recommendationsTotal: 0,
        lastContactDays: 0,
      },
    requests: patch.requests ?? [],
    dataSources: patch.dataSources ?? { ga4: null, gsc: null, sheet: null },
    createdAt: new Date().toISOString(),
  };
}
