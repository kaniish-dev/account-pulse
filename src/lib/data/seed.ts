import type { Client, AccountManager, MonthPoint } from "../types";

// ─────────────────────────────────────────────────────────────
// Built-in sample dataset. All clients and figures are fictional.
// Histories are generated deterministically so every run is identical.
// ─────────────────────────────────────────────────────────────

const MONTHS = 30; // ends 2026-11, forecasting 2026-12
const START = { year: 2024, month: 6 }; // 2024-06

function monthLabel(i: number): string {
  const d = new Date(START.year, START.month - 1 + i, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Small deterministic PRNG (mulberry32).
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SeriesOpts {
  seed: number;
  base: number;
  growth: number; // per-month multiplier
  seasonalAmp: number; // 0..1
  phase: number; // seasonal phase shift
  noise: number; // 0..1
  shockStart?: number; // month index where a step change begins
  shockMult?: number; // multiply from shockStart onward
}

function series(o: SeriesOpts): MonthPoint[] {
  const r = rng(o.seed);
  const out: MonthPoint[] = [];
  for (let i = 0; i < MONTHS; i++) {
    const monthOfYear = ((START.month - 1 + i) % 12) + 1;
    const seasonal = 1 + o.seasonalAmp * Math.sin((2 * Math.PI * monthOfYear) / 12 + o.phase);
    const trend = o.base * Math.pow(o.growth, i);
    let value = trend * seasonal * (1 + o.noise * (r() - 0.5) * 2);
    if (o.shockStart !== undefined && i >= o.shockStart) value *= o.shockMult ?? 1;
    out.push({ month: monthLabel(i), clicks: Math.max(0, Math.round(value)) });
  }
  return out;
}

export const MANAGERS: AccountManager[] = [
  { name: "Priya Nair", freeHours: 8 },
  { name: "Dan Osei", freeHours: 4 },
  { name: "Mei Lin", freeHours: 8 },
];

export const CLIENTS: Client[] = [
  {
    id: "aurora",
    name: "Aurora Stays",
    industry: "Boutique hotels",
    accountManager: "Priya Nair",
    retainer: 6500,
    plannedHours: 45,
    hoursUsed: 32,
    monthlyTarget: 22000,
    scope: "Content (8 articles/mo), technical maintenance (2 fixes/mo).",
    history: series({ seed: 101, base: 27000, growth: 1.012, seasonalAmp: 0.34, phase: -1.4, noise: 0.05 }),
    manager: { relationship: 85, communication: 80, commercial: 75 },
    relationship: {
      reviewCallsHeld: 3,
      reviewCallsPlanned: 3,
      consecutiveMissedCalls: 0,
      approvalsPending: 0,
      recommendationsLive: 7,
      recommendationsTotal: 8,
      lastContactDays: 4,
    },
    services: [
      { key: "content", contracted: 8, delivered: 8, expected: 8, pricePerUnit: 900, pitchHours: 3, evidence: "none", asks: 0 },
      { key: "technical", contracted: 2, delivered: 2, expected: 2, pricePerUnit: 700, pitchHours: 3, evidence: "none", asks: 0 },
      { key: "aisearch", contracted: 0, delivered: 0, expected: 2, pricePerUnit: 1200, pitchHours: 4, evidence: "strong", asks: 1, evidenceNote: "Competitors cited in AI Overviews for 'boutique hotels'; Aurora absent in 9/10 prompts tracked." },
      { key: "digitalpr", contracted: 0, delivered: 0, expected: 1, pricePerUnit: 1500, pitchHours: 4, evidence: "moderate", asks: 0, evidenceNote: "Thin referring-domain growth vs two rising competitors." },
    ],
    requests: [
      { id: "aur-1", date: "2026-11-18", text: "Can you add FAQ schema to the 4 new city pages?", service: "technical", estimatedHours: 2, inScope: true },
    ],
  },
  {
    id: "kestrel",
    name: "Kestrel Tyres",
    industry: "Automotive e-commerce",
    accountManager: "Dan Osei",
    retainer: 7000,
    plannedHours: 50,
    hoursUsed: 40,
    monthlyTarget: 46000,
    scope: "Technical (3 fixes/mo), content (6 articles/mo), off-page (2 links/mo).",
    history: series({ seed: 202, base: 43000, growth: 1.001, seasonalAmp: 0.08, phase: 0.3, noise: 0.05, shockStart: 26, shockMult: 0.6 }),
    manager: { relationship: 48, communication: 50, commercial: 55 },
    relationship: {
      reviewCallsHeld: 2,
      reviewCallsPlanned: 3,
      consecutiveMissedCalls: 1,
      approvalsPending: 2,
      recommendationsLive: 4,
      recommendationsTotal: 9,
      lastContactDays: 16,
    },
    services: [
      { key: "technical", contracted: 3, delivered: 2, expected: 3, pricePerUnit: 700, pitchHours: 3, evidence: "moderate", asks: 1 },
      { key: "content", contracted: 6, delivered: 5, expected: 6, pricePerUnit: 900, pitchHours: 3, evidence: "none", asks: 0 },
      { key: "offpage", contracted: 2, delivered: 2, expected: 4, pricePerUnit: 800, pitchHours: 2, evidence: "moderate", asks: 1, evidenceNote: "Lost 3 positions on money terms to a better-linked competitor." },
    ],
    requests: [
      { id: "kes-1", date: "2026-10-30", text: "Why has traffic fallen? Need an explanation for the board.", service: "content", estimatedHours: 3, inScope: true },
    ],
  },
  {
    id: "pawprint",
    name: "PawPrint",
    industry: "Pet supplies D2C",
    accountManager: "Priya Nair",
    retainer: 5000,
    plannedHours: 36,
    hoursUsed: 44,
    monthlyTarget: 28000,
    scope: "Content (10 articles/mo), technical (1 fix/mo), off-page (2 links/mo).",
    history: series({ seed: 303, base: 29000, growth: 1.03, seasonalAmp: 0.12, phase: 0.6, noise: 0.05 }),
    manager: { relationship: 82, communication: 78, commercial: 80 },
    relationship: {
      reviewCallsHeld: 3,
      reviewCallsPlanned: 3,
      consecutiveMissedCalls: 0,
      approvalsPending: 1,
      recommendationsLive: 9,
      recommendationsTotal: 10,
      lastContactDays: 2,
    },
    services: [
      { key: "content", contracted: 10, delivered: 10, expected: 10, pricePerUnit: 900, pitchHours: 3, evidence: "none", asks: 0 },
      { key: "technical", contracted: 1, delivered: 1, expected: 3, pricePerUnit: 700, pitchHours: 3, evidence: "strong", asks: 3, evidenceNote: "12 product templates still unstructured; schema requested 3× outside scope this quarter." },
      { key: "offpage", contracted: 2, delivered: 2, expected: 3, pricePerUnit: 800, pitchHours: 2, evidence: "moderate", asks: 0 },
    ],
    requests: [
      { id: "paw-1", date: "2026-09-29", text: "Quick one — can you fix the schema on the new collection pages?", service: "technical", estimatedHours: 3, inScope: false },
      { id: "paw-2", date: "2026-10-21", text: "Product schema missing on 40 SKUs, can you sort it?", service: "technical", estimatedHours: 4, inScope: false },
      { id: "paw-3", date: "2026-11-12", text: "Rich results dropped again — need schema across the catalogue.", service: "technical", estimatedHours: 5, inScope: false },
    ],
  },
  {
    id: "meridian",
    name: "Meridian Dental",
    industry: "Multi-clinic healthcare",
    accountManager: "Mei Lin",
    retainer: 4500,
    plannedHours: 40,
    hoursUsed: 43,
    monthlyTarget: 13000,
    scope: "Local SEO (4 locations/mo), content (4 articles/mo), technical (1 fix/mo).",
    history: series({ seed: 404, base: 13200, growth: 1.002, seasonalAmp: 0.1, phase: 0.2, noise: 0.06 }),
    manager: { relationship: 62, communication: 60, commercial: 65 },
    relationship: {
      reviewCallsHeld: 2,
      reviewCallsPlanned: 3,
      consecutiveMissedCalls: 1,
      approvalsPending: 2,
      recommendationsLive: 5,
      recommendationsTotal: 8,
      lastContactDays: 11,
    },
    services: [
      { key: "local", contracted: 4, delivered: 2, expected: 4, pricePerUnit: 500, pitchHours: 2, evidence: "none", asks: 0 },
      { key: "content", contracted: 4, delivered: 4, expected: 6, pricePerUnit: 900, pitchHours: 3, evidence: "moderate", asks: 2, evidenceNote: "Two clinics have no service-page content for high-intent treatments." },
      { key: "technical", contracted: 1, delivered: 1, expected: 1, pricePerUnit: 700, pitchHours: 3, evidence: "none", asks: 0 },
    ],
    requests: [
      { id: "mer-1", date: "2026-10-14", text: "Can you write up the new implant service page?", service: "content", estimatedHours: 3, inScope: false },
      { id: "mer-2", date: "2026-11-03", text: "Need a landing page for the whitening promo.", service: "content", estimatedHours: 3, inScope: false },
    ],
  },
  {
    id: "northwind",
    name: "Northwind Logistics",
    industry: "B2B logistics",
    accountManager: "Dan Osei",
    retainer: 8000,
    plannedHours: 48,
    hoursUsed: 56,
    monthlyTarget: 30000,
    scope: "Content (6 articles/mo), technical (2 fixes/mo).",
    history: series({ seed: 505, base: 26000, growth: 0.986, seasonalAmp: 0.06, phase: 0.1, noise: 0.05 }),
    manager: { relationship: 40, communication: 38, commercial: 45 },
    relationship: {
      reviewCallsHeld: 1,
      reviewCallsPlanned: 3,
      consecutiveMissedCalls: 2,
      approvalsPending: 4,
      recommendationsLive: 1,
      recommendationsTotal: 9,
      lastContactDays: 24,
    },
    services: [
      { key: "content", contracted: 6, delivered: 5, expected: 6, pricePerUnit: 900, pitchHours: 3, evidence: "none", asks: 0 },
      { key: "technical", contracted: 2, delivered: 1, expected: 2, pricePerUnit: 700, pitchHours: 3, evidence: "moderate", asks: 0 },
      { key: "aisearch", contracted: 0, delivered: 0, expected: 1, pricePerUnit: 1200, pitchHours: 4, evidence: "weak", asks: 0 },
    ],
    requests: [
      { id: "nor-1", date: "2026-10-09", text: "Can you also look at our paid landing pages?", service: "cro", estimatedHours: 4, inScope: false },
      { id: "nor-2", date: "2026-10-28", text: "Need a competitor teardown for the QBR.", service: "content", estimatedHours: 5, inScope: false },
    ],
  },
  {
    id: "vertex",
    name: "Vertex Software",
    industry: "B2B SaaS",
    accountManager: "Priya Nair",
    retainer: 5500,
    plannedHours: 42,
    hoursUsed: 30,
    monthlyTarget: 26000,
    scope: "Content (6 articles/mo), technical (2 fixes/mo).",
    history: series({ seed: 606, base: 22000, growth: 1.006, seasonalAmp: 0.07, phase: 0.0, noise: 0.05 }),
    manager: { relationship: 66, communication: 52, commercial: null },
    relationship: {
      reviewCallsHeld: 3,
      reviewCallsPlanned: 3,
      consecutiveMissedCalls: 0,
      approvalsPending: 2,
      recommendationsLive: 6,
      recommendationsTotal: 9,
      lastContactDays: 9,
    },
    services: [
      { key: "content", contracted: 6, delivered: 6, expected: 6, pricePerUnit: 900, pitchHours: 3, evidence: "none", asks: 0 },
      { key: "aisearch", contracted: 0, delivered: 0, expected: 2, pricePerUnit: 1200, pitchHours: 4, evidence: "strong", asks: 1, evidenceNote: "Category increasingly answered in ChatGPT/Perplexity; Vertex not cited." },
      { key: "technical", contracted: 2, delivered: 2, expected: 2, pricePerUnit: 700, pitchHours: 3, evidence: "none", asks: 0 },
    ],
    requests: [
      { id: "ver-1", date: "2026-11-07", text: "Can you review our new pricing page copy?", service: "content", estimatedHours: 2, inScope: true },
    ],
  },
  {
    id: "bloom",
    name: "Bloom & Bean",
    industry: "Coffee retail / e-commerce",
    accountManager: "Mei Lin",
    retainer: 4000,
    plannedHours: 32,
    hoursUsed: 24,
    monthlyTarget: 18000,
    scope: "Content (6 articles/mo), off-page (2 links/mo).",
    history: series({ seed: 707, base: 18500, growth: 1.02, seasonalAmp: 0.14, phase: 0.8, noise: 0.05 }),
    manager: { relationship: 80, communication: 82, commercial: 78 },
    relationship: {
      reviewCallsHeld: 3,
      reviewCallsPlanned: 3,
      consecutiveMissedCalls: 0,
      approvalsPending: 0,
      recommendationsLive: 8,
      recommendationsTotal: 9,
      lastContactDays: 5,
    },
    services: [
      { key: "content", contracted: 6, delivered: 6, expected: 6, pricePerUnit: 900, pitchHours: 3, evidence: "none", asks: 0 },
      { key: "cro", contracted: 0, delivered: 0, expected: 2, pricePerUnit: 1000, pitchHours: 3, evidence: "strong", asks: 1, evidenceNote: "Checkout drop-off at 68%; strong organic traffic not converting." },
      { key: "offpage", contracted: 2, delivered: 2, expected: 3, pricePerUnit: 800, pitchHours: 2, evidence: "moderate", asks: 0 },
    ],
    requests: [],
  },

  // ── Added clients (mixed currency: INR for India-based, USD otherwise) ──
  {
    id: "abcoffee",
    name: "AB Coffee",
    industry: "Coffee D2C (India)",
    accountManager: "Priya Nair",
    currency: "INR",
    retainer: 220000,
    plannedHours: 34,
    hoursUsed: 25,
    monthlyTarget: 24000,
    scope: "Content (8 articles/mo), technical (1 fix/mo).",
    history: series({ seed: 808, base: 23000, growth: 1.028, seasonalAmp: 0.14, phase: 0.5, noise: 0.05 }),
    manager: { relationship: 84, communication: 80, commercial: 82 },
    relationship: {
      reviewCallsHeld: 3,
      reviewCallsPlanned: 3,
      consecutiveMissedCalls: 0,
      approvalsPending: 0,
      recommendationsLive: 7,
      recommendationsTotal: 8,
      lastContactDays: 3,
    },
    services: [
      { key: "content", contracted: 8, delivered: 8, expected: 8, pricePerUnit: 12000, pitchHours: 3, evidence: "none", asks: 0 },
      { key: "technical", contracted: 1, delivered: 1, expected: 1, pricePerUnit: 10000, pitchHours: 3, evidence: "none", asks: 0 },
      { key: "aisearch", contracted: 0, delivered: 0, expected: 2, pricePerUnit: 18000, pitchHours: 4, evidence: "strong", asks: 1, evidenceNote: "Coffee buying queries increasingly answered in AI Overviews; AB Coffee absent in most tracked prompts." },
    ],
    requests: [
      { id: "abc-1", date: "2026-11-20", text: "Can you add recipe schema to the brew-guide posts?", service: "technical", estimatedHours: 2, inScope: true },
    ],
  },
  {
    id: "vipshaadi",
    name: "Vip Shaadi",
    industry: "Wedding services (India)",
    accountManager: "Mei Lin",
    currency: "INR",
    retainer: 300000,
    plannedHours: 40,
    hoursUsed: 46,
    monthlyTarget: 35000,
    scope: "Local SEO (6 cities/mo), content (6 articles/mo).",
    history: series({ seed: 909, base: 33000, growth: 1.02, seasonalAmp: 0.28, phase: 1.0, noise: 0.06 }),
    manager: { relationship: 82, communication: 84, commercial: 80 },
    relationship: {
      reviewCallsHeld: 3,
      reviewCallsPlanned: 3,
      consecutiveMissedCalls: 0,
      approvalsPending: 1,
      recommendationsLive: 8,
      recommendationsTotal: 9,
      lastContactDays: 4,
    },
    services: [
      { key: "local", contracted: 6, delivered: 6, expected: 6, pricePerUnit: 6000, pitchHours: 2, evidence: "none", asks: 0 },
      { key: "content", contracted: 6, delivered: 6, expected: 6, pricePerUnit: 12000, pitchHours: 3, evidence: "none", asks: 0 },
    ],
    requests: [
      { id: "vip-1", date: "2026-09-26", text: "Can you build venue pages for 3 more cities?", service: "local", estimatedHours: 4, inScope: false },
      { id: "vip-2", date: "2026-10-18", text: "Need 4 more city landing pages for the season.", service: "local", estimatedHours: 5, inScope: false },
      { id: "vip-3", date: "2026-11-14", text: "Add two more metro city pages before peak season.", service: "local", estimatedHours: 4, inScope: false },
    ],
  },
  {
    id: "happyco",
    name: "Happy Co.",
    industry: "Home & lifestyle D2C (India)",
    accountManager: "Dan Osei",
    currency: "INR",
    retainer: 175000,
    plannedHours: 32,
    hoursUsed: 39,
    monthlyTarget: 15000,
    scope: "Content (6 articles/mo), off-page (2 links/mo).",
    history: series({ seed: 1010, base: 15000, growth: 1.004, seasonalAmp: 0.1, phase: 0.2, noise: 0.06 }),
    manager: { relationship: 60, communication: 58, commercial: 62 },
    relationship: {
      reviewCallsHeld: 2,
      reviewCallsPlanned: 3,
      consecutiveMissedCalls: 1,
      approvalsPending: 2,
      recommendationsLive: 5,
      recommendationsTotal: 9,
      lastContactDays: 12,
    },
    services: [
      { key: "content", contracted: 6, delivered: 5, expected: 6, pricePerUnit: 12000, pitchHours: 3, evidence: "none", asks: 0 },
      { key: "offpage", contracted: 2, delivered: 2, expected: 3, pricePerUnit: 9000, pitchHours: 2, evidence: "moderate", asks: 0 },
    ],
    requests: [
      { id: "hap-1", date: "2026-10-22", text: "Can you write the festive gifting landing page?", service: "content", estimatedHours: 3, inScope: false },
      { id: "hap-2", date: "2026-11-09", text: "Need a blog on Diwali home-decor trends this week.", service: "content", estimatedHours: 3, inScope: false },
    ],
  },
  {
    id: "costseg",
    name: "Cost Segregation",
    industry: "Real-estate tax services (US)",
    accountManager: "Dan Osei",
    currency: "USD",
    retainer: 6000,
    plannedHours: 42,
    hoursUsed: 33,
    monthlyTarget: 18000,
    scope: "Content (6 articles/mo), technical (2 fixes/mo).",
    history: series({ seed: 1111, base: 20000, growth: 0.985, seasonalAmp: 0.06, phase: 0.1, noise: 0.05, shockStart: 25, shockMult: 0.7 }),
    manager: { relationship: 44, communication: 42, commercial: 48 },
    relationship: {
      reviewCallsHeld: 1,
      reviewCallsPlanned: 3,
      consecutiveMissedCalls: 2,
      approvalsPending: 4,
      recommendationsLive: 2,
      recommendationsTotal: 9,
      lastContactDays: 21,
    },
    services: [
      { key: "content", contracted: 6, delivered: 5, expected: 6, pricePerUnit: 900, pitchHours: 3, evidence: "none", asks: 0 },
      { key: "technical", contracted: 2, delivered: 1, expected: 2, pricePerUnit: 700, pitchHours: 3, evidence: "moderate", asks: 0 },
    ],
    requests: [
      { id: "cos-1", date: "2026-11-05", text: "Traffic is down — need an explanation for the partners.", service: "content", estimatedHours: 3, inScope: true },
    ],
  },
  {
    id: "lakeview",
    name: "Lakeview Terrace",
    industry: "Hospitality / resorts (US)",
    accountManager: "Mei Lin",
    currency: "USD",
    retainer: 5200,
    plannedHours: 36,
    hoursUsed: 26,
    monthlyTarget: 16000,
    scope: "Content (6 articles/mo), local SEO (3 locations/mo).",
    history: series({ seed: 1212, base: 15500, growth: 1.008, seasonalAmp: 0.2, phase: 0.6, noise: 0.05 }),
    manager: { relationship: 66, communication: 58, commercial: 68 },
    relationship: {
      reviewCallsHeld: 3,
      reviewCallsPlanned: 3,
      consecutiveMissedCalls: 0,
      approvalsPending: 1,
      recommendationsLive: 6,
      recommendationsTotal: 9,
      lastContactDays: 8,
    },
    services: [
      { key: "content", contracted: 6, delivered: 6, expected: 6, pricePerUnit: 900, pitchHours: 3, evidence: "none", asks: 0 },
      { key: "local", contracted: 3, delivered: 3, expected: 3, pricePerUnit: 500, pitchHours: 2, evidence: "none", asks: 0 },
      { key: "aisearch", contracted: 0, delivered: 0, expected: 1, pricePerUnit: 1200, pitchHours: 4, evidence: "weak", asks: 0 },
    ],
    requests: [
      { id: "lak-1", date: "2026-11-11", text: "Can you review the new spa package page copy?", service: "content", estimatedHours: 2, inScope: true },
    ],
  },
];
