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
  { name: "Anadi", freeHours: 8 },
  { name: "Neha", freeHours: 8 },
  { name: "Rajat", freeHours: 4 },
  { name: "Ayush", freeHours: 8 },
  { name: "Krishna Kant", freeHours: 8 },
  { name: "Tahir", freeHours: 8 },
  { name: "Bhanvi", freeHours: 8 },
  { name: "Fatima", freeHours: 8 },
  { name: "Sakina", freeHours: 8 },
];

export const CLIENTS: Client[] = [
  // Mixed currency: INR for India-based clients, USD otherwise.
  {
    id: "abcoffee",
    name: "AB Coffee",
    industry: "Coffee D2C (India)",
    dataSources: { ga4: "GA4-ABCOFFEE", gsc: "https://abcoffee.in/", sheet: "abcoffee - Master SEP.xlsx" },
    accountManager: "Krishna Kant",
    currency: "INR",
    retainer: 220000,
    plannedHours: 34,
    hoursUsed: 25,
    monthlyTarget: 24000,
    scope: "5 website content, 30 backlinks, 5 PR, 5 guest post.",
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
    dataSources: { ga4: "GA4-VIPSHAADI", gsc: "https://www.vipshaadi.com/", sheet: "Copy of VIP Shaadi - SEP.xlsx" },
    accountManager: "Anadi",
    currency: "INR",
    retainer: 300000,
    plannedHours: 40,
    hoursUsed: 46,
    monthlyTarget: 35000,
    scope: "15 website content, 35 backlinks, 5 guest post.",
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
    industry: "Property operations SaaS (US)",
    dataSources: { ga4: null, gsc: "https://happy.co/", sheet: "Happy Co - SEP(GP Status).csv" },
    accountManager: "Ayush",
    currency: "USD",
    retainer: 2100,
    plannedHours: 32,
    hoursUsed: 39,
    monthlyTarget: 15000,
    scope: "10 website content, 20 backlinks, 5 guest post.",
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
      { key: "content", contracted: 6, delivered: 5, expected: 6, pricePerUnit: 145, pitchHours: 3, evidence: "none", asks: 0 },
      { key: "offpage", contracted: 2, delivered: 2, expected: 3, pricePerUnit: 110, pitchHours: 2, evidence: "moderate", asks: 0 },
    ],
    requests: [
      { id: "hap-1", date: "2026-10-22", text: "Can you write the holiday gifting landing page?", service: "content", estimatedHours: 3, inScope: false },
      { id: "hap-2", date: "2026-11-09", text: "Need a blog on holiday home-decor trends this week.", service: "content", estimatedHours: 3, inScope: false },
    ],
  },
  {
    id: "costseg",
    name: "Cost Segregation",
    industry: "Real-estate tax services (US)",
    dataSources: { ga4: "GA4-COSTSEG", gsc: "https://www.costsegregation.com/", sheet: "Master SEP - Cost Seg.xlsx" },
    accountManager: "Rajat",
    currency: "USD",
    retainer: 6000,
    plannedHours: 42,
    hoursUsed: 33,
    monthlyTarget: 18000,
    scope: "10 website content, 20 backlinks, 5 GP on actual.",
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
    industry: "Senior living / CCRC (US)",
    dataSources: { ga4: "GA4-LAKEVIEW", gsc: "https://www.lakeviewterrace.com/", sheet: "WOW Analysis - Lakeview Terrace.xlsx" },
    accountManager: "Ayush",
    currency: "USD",
    retainer: 5200,
    plannedHours: 36,
    hoursUsed: 26,
    monthlyTarget: 16000,
    scope: "5 website content, 25 backlinks, 5 guest post.",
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
