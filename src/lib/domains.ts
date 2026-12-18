import type { Client } from "./types";

/**
 * Normalize a domain or URL into a clean lowercase hostname (e.g. "abcoffee.in").
 * Returns "" when the input does not look like a valid domain.
 */
export function normalizeDomain(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .replace(/^\/\//, "")
    .split(/[/?#]/)[0]
    .replace(/:\d+$/, "")
    .replace(/\.+$/, "");

  if (!cleaned || /\s/.test(cleaned) || !cleaned.includes(".")) {
    return "";
  }
  return cleaned;
}

/**
 * Parse a free-form string containing one or more domains (separated by
 * commas, semicolons, spaces, or newlines) into unique normalized domains.
 */
export function parseCompetitorDomains(raw: string): string[] {
  const parts = raw.split(/[\s,;]+/).filter(Boolean);
  return mergeUniqueDomains([], parts);
}

/**
 * Normalize and merge incoming domain strings onto an existing list while
 * preserving insertion order and preventing case-insensitive duplicates.
 */
export function mergeUniqueDomains(existing: string[], incoming: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const item of [...existing, ...incoming]) {
    const normalized = normalizeDomain(item);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

/** Resolve the primary domain for a client from `client.domain` or GSC URL. */
export function getClientDomain(client: Pick<Client, "domain" | "dataSources">): string {
  if (client.domain) {
    const d = normalizeDomain(client.domain);
    if (d) return d;
  }
  if (client.dataSources?.gsc) {
    const d = normalizeDomain(client.dataSources.gsc);
    if (d) return d;
  }
  return "";
}
