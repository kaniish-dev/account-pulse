import { promises as fs } from "fs";
import { DATA_DIR, dataFilePath } from "./runtimeData";
import type { Client, AccountManager } from "./types";
import { CLIENTS, MANAGERS } from "./data/seed";
import { getSupabaseAdmin, supabaseConfigured } from "./supabase";

// Local JSON persistence for onboarded clients when Supabase isn't configured
// or its tables haven't been created yet.
const CLIENTS_FILE = dataFilePath("clients.json");

async function readLocalClients(): Promise<Client[]> {
  try {
    const raw = await fs.readFile(CLIENTS_FILE, "utf8");
    return JSON.parse(raw) as Client[];
  } catch {
    return [];
  }
}

async function writeLocalClients(clients: Client[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(CLIENTS_FILE, JSON.stringify(clients, null, 2), "utf8");
}

// ─────────────────────────────────────────────────────────────
// Data layer. Uses Supabase (`ap_clients` / `ap_outcomes`) when
// configured and schema is present; falls back cleanly otherwise.
// ─────────────────────────────────────────────────────────────

const CACHE_TTL_MS = 30_000;
let clientsCache: { value: Client[]; expiresAt: number } | null = null;
let clientsInFlight: Promise<Client[]> | null = null;
let outcomesCache: { value: Outcome[]; expiresAt: number } | null = null;
let outcomesInFlight: Promise<Outcome[]> | null = null;

export async function getClients(): Promise<Client[]> {
  const now = Date.now();
  if (clientsCache && now < clientsCache.expiresAt) return clientsCache.value;
  if (clientsInFlight) return clientsInFlight;

  clientsInFlight = (async () => {
    try {
      if (supabaseConfigured) {
        const sb = getSupabaseAdmin();
        if (sb) {
          const { data, error } = await sb.from("ap_clients").select("data");
          if (!error && data && data.length) {
            const rows = data.map((r: { data: Client }) => r.data);
            clientsCache = { value: rows, expiresAt: Date.now() + CACHE_TTL_MS };
            return rows;
          }
        }
      }
      const byId = new Map<string, Client>(CLIENTS.map((c) => [c.id, c]));
      for (const local of await readLocalClients()) {
        byId.set(local.id, local);
      }
      const fallback = Array.from(byId.values());
      clientsCache = { value: fallback, expiresAt: Date.now() + CACHE_TTL_MS };
      return fallback;
    } finally {
      clientsInFlight = null;
    }
  })();

  return clientsInFlight;
}

export async function addClient(client: Client): Promise<Client> {
  clientsCache = null;
  if (supabaseConfigured) {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { error } = await sb.from("ap_clients").upsert({ id: client.id, data: client });
      if (!error) return client;
    }
  }
  const local = await readLocalClients();
  const idx = local.findIndex((c) => c.id === client.id);
  if (idx >= 0) local[idx] = client;
  else local.push(client);
  await writeLocalClients(local);
  return client;
}

export async function clientIdTaken(id: string): Promise<boolean> {
  const all = await getClients();
  return all.some((c) => c.id === id);
}

export async function getClient(id: string): Promise<Client | undefined> {
  const all = await getClients();
  return all.find((c) => c.id === id);
}

export async function updateClient(id: string, patch: Partial<Client>): Promise<Client | null> {
  const existing = await getClient(id);
  if (!existing) return null;

  const updated: Client = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
  };
  return addClient(updated);
}

export async function getManagers(): Promise<AccountManager[]> {
  return MANAGERS;
}

// ── Outcome log ──
export interface Outcome {
  id: string;
  clientId: string;
  clientName: string;
  action: string;
  result: "accepted" | "declined" | "saved" | "lost" | "pending";
  note: string;
  recordedAt: string;
}

// In-memory fallback (kept only while the server process is alive —
// matches the prototype's "recorded outcomes kept only for the session").
const memoryOutcomes: Outcome[] = [];

export async function getOutcomes(): Promise<Outcome[]> {
  const now = Date.now();
  if (outcomesCache && now < outcomesCache.expiresAt) return outcomesCache.value;
  if (outcomesInFlight) return outcomesInFlight;

  outcomesInFlight = (async () => {
    try {
      if (supabaseConfigured) {
        const sb = getSupabaseAdmin();
        if (sb) {
          const { data, error } = await sb
            .from("ap_outcomes")
            .select("*")
            .order("recordedAt", { ascending: false });
          if (!error && data) {
            const rows = data as Outcome[];
            outcomesCache = { value: rows, expiresAt: Date.now() + CACHE_TTL_MS };
            return rows;
          }
        }
      }
      const rows = [...memoryOutcomes].reverse();
      outcomesCache = { value: rows, expiresAt: Date.now() + CACHE_TTL_MS };
      return rows;
    } finally {
      outcomesInFlight = null;
    }
  })();

  return outcomesInFlight;
}

export async function addOutcome(o: Omit<Outcome, "id" | "recordedAt">): Promise<Outcome> {
  outcomesCache = null;
  const outcome: Outcome = { ...o, id: crypto.randomUUID(), recordedAt: new Date().toISOString() };
  if (supabaseConfigured) {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { error } = await sb.from("ap_outcomes").insert(outcome);
      if (!error) return outcome;
    }
  }
  memoryOutcomes.push(outcome);
  return outcome;
}
