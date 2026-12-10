import type { ServiceKey, ServiceMeta } from "./types";

export const SERVICES: Record<ServiceKey, ServiceMeta> = {
  technical: { key: "technical", label: "Technical SEO", short: "Technical" },
  content: { key: "content", label: "Content & On-page", short: "Content" },
  offpage: { key: "offpage", label: "Off-page / Link building", short: "Off-page" },
  aisearch: { key: "aisearch", label: "AI Search (AEO / GEO)", short: "AI Search" },
  local: { key: "local", label: "Local SEO", short: "Local" },
  digitalpr: { key: "digitalpr", label: "Digital PR", short: "Digital PR" },
  cro: { key: "cro", label: "CRO", short: "CRO" },
};

export const SERVICE_ORDER: ServiceKey[] = [
  "technical",
  "content",
  "offpage",
  "aisearch",
  "local",
  "digitalpr",
  "cro",
];

export function serviceLabel(key: ServiceKey): string {
  return SERVICES[key].label;
}
