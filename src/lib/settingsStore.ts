import { promises as fs } from "fs";
import { DATA_DIR, dataFilePath } from "./runtimeData";
import type { Currency } from "./types";
import type { ScopeRole } from "./scopeMaster";

const SETTINGS_FILE = dataFilePath("settings.json");

export type AddOnKey =
  | "teams"
  | "outlook"
  | "gmail"
  | "slack"
  | "basecamp"
  | "google_sheets"
  | "radar37"
  | "ahrefs"
  | "google_calendar"
  | "google_keyword_planner";

export interface AddOnConfig {
  enabled: boolean;
  target: string;
  notifyOn: "all" | "risk-only" | "weekly-digest";
}

export interface WorkspaceSettings {
  workspaceName: string;
  defaultCurrency: Currency;
  blendedHourlyRate: number;
  workloadAlertPct: number;
  defaultScopePeriod: string;
  defaultScopeRole: ScopeRole;
  aiDraftTone: "concise" | "consultative" | "executive";
  addOns: Record<AddOnKey, AddOnConfig>;
}

export const DEFAULT_ADD_ONS: Record<AddOnKey, AddOnConfig> = {
  teams: { enabled: false, target: "", notifyOn: "risk-only" },
  outlook: { enabled: false, target: "", notifyOn: "all" },
  gmail: { enabled: false, target: "", notifyOn: "all" },
  slack: { enabled: false, target: "", notifyOn: "risk-only" },
  basecamp: { enabled: false, target: "", notifyOn: "all" },
  google_sheets: { enabled: false, target: "", notifyOn: "weekly-digest" },
  radar37: { enabled: false, target: "", notifyOn: "weekly-digest" },
  ahrefs: { enabled: false, target: "", notifyOn: "weekly-digest" },
  google_calendar: { enabled: false, target: "", notifyOn: "all" },
  google_keyword_planner: { enabled: true, target: "DataForSEO Google Ads Live (active)", notifyOn: "all" },
};

export const DEFAULT_SETTINGS: WorkspaceSettings = {
  workspaceName: "Account Pulse Workspace",
  defaultCurrency: "INR",
  blendedHourlyRate: 7000,
  workloadAlertPct: 80,
  defaultScopePeriod: "2026-12",
  defaultScopeRole: "admin",
  aiDraftTone: "concise",
  addOns: DEFAULT_ADD_ONS,
};

function mergeAddOns(raw?: Partial<Record<AddOnKey, Partial<AddOnConfig>>>): Record<AddOnKey, AddOnConfig> {
  const out = {} as Record<AddOnKey, AddOnConfig>;
  for (const key of Object.keys(DEFAULT_ADD_ONS) as AddOnKey[]) {
    const src = raw?.[key];
    const def = DEFAULT_ADD_ONS[key];
    out[key] = {
      enabled: typeof src?.enabled === "boolean" ? src.enabled : def.enabled,
      target: typeof src?.target === "string" ? src.target : def.target,
      notifyOn:
        src?.notifyOn === "all" || src?.notifyOn === "risk-only" || src?.notifyOn === "weekly-digest"
          ? src.notifyOn
          : def.notifyOn,
    };
  }
  return out;
}

let settingsCache: { value: WorkspaceSettings; expiresAt: number } | null = null;
const SETTINGS_CACHE_TTL_MS = 30_000;

export async function readSettings(): Promise<WorkspaceSettings> {
  if (settingsCache && Date.now() < settingsCache.expiresAt) {
    return settingsCache.value;
  }
  try {
    const raw = await fs.readFile(SETTINGS_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<WorkspaceSettings>;
    const resolved: WorkspaceSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      defaultCurrency: "INR",
      blendedHourlyRate:
        typeof parsed.blendedHourlyRate === "number" && parsed.blendedHourlyRate > 0
          ? parsed.blendedHourlyRate < 500
            ? Math.round(parsed.blendedHourlyRate * 83)
            : parsed.blendedHourlyRate
          : DEFAULT_SETTINGS.blendedHourlyRate,
      workloadAlertPct:
        typeof parsed.workloadAlertPct === "number" && parsed.workloadAlertPct >= 50 && parsed.workloadAlertPct <= 100
          ? parsed.workloadAlertPct
          : DEFAULT_SETTINGS.workloadAlertPct,
      addOns: mergeAddOns(parsed.addOns),
    };
    settingsCache = { value: resolved, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
    return resolved;
  } catch {
    settingsCache = { value: DEFAULT_SETTINGS, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
    return DEFAULT_SETTINGS;
  }
}

export async function writeSettings(next: WorkspaceSettings): Promise<WorkspaceSettings> {
  settingsCache = { value: next, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(SETTINGS_FILE, JSON.stringify(next, null, 2), "utf8");
  return next;
}
