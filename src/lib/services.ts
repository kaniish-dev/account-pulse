import type { ServiceKey, ServiceMeta } from "./types";

export const SERVICES: Record<ServiceKey, ServiceMeta> = {
  technical: { key: "technical", label: "Technical SEO", short: "Technical" },
  content: { key: "content", label: "Content & On-page", short: "Content" },
  offpage: { key: "offpage", label: "Off-page / Link building", short: "Off-page" },
  aisearch: {
    key: "aisearch",
    label: "LLMs, AI Overviews & AI KPIs (GEO)",
    short: "AI / GEO",
  },
  local: { key: "local", label: "Local SEO", short: "Local" },
  gmb: { key: "gmb", label: "Google Business Profile (GMB)", short: "GMB" },
  aso: { key: "aso", label: "App Store Optimization (ASO)", short: "ASO" },
  digitalpr: { key: "digitalpr", label: "Digital PR", short: "Digital PR" },
  cro: { key: "cro", label: "CRO", short: "CRO" },
};

export const SERVICE_ORDER: ServiceKey[] = [
  "technical",
  "content",
  "offpage",
  "aisearch",
  "gmb",
  "aso",
  "local",
  "digitalpr",
  "cro",
];

export function serviceLabel(key: ServiceKey): string {
  return SERVICES[key].label;
}
