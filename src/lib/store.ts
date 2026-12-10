import { promises as fs } from "fs";
import path from "path";
import type { Client, AccountManager } from "./types";
import { CLIENTS, MANAGERS } from "./data/seed";
import { getSupabaseAdmin, supabaseConfigured } from "./supabase";

// Local JSON persistence for onboarded clients when Supabase isn't configured.
// Survives dev-server restarts; swap to Supabase by setting the env keys.
const DATA_DIR = path.join(process.cwd(), ".data");
const CLIENTS_FILE = path.join(DATA_DIR, "clients.json");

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
// Data layer. Today it serves the built-in sample dataset.
// When Supabase is configured, client/manager reads and outcome
// writes move to the `ap_clients` / `ap_outcomes` tables — the
// single source of truth the deck's checklist asks for.
// ─────────────────────────────────────────────────────────────

export async function getClients(): Promise<Client[]> {
  if (supabaseConfigured) {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data } = await sb.from("ap_clients").select("data");
      if (data && data.length) return data.map((r: { data: Client }) => r.data);
    }
  }
  return [...CLIENTS, ...(await readLocalClients())];
}

export async function addClient(client: Client): Promise<Client> {
  if (supabaseConfigured) {
    const sb = getSupabaseAdmin();
    if (sb) {
      await sb.from("ap_clients").upsert({ id: client.id, data: client });
      return client;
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
  if (supabaseConfigured) {
    const sb = getSupabaseAdmin();
    if (sb) {
      const { data } = await sb.from("ap_outcomes").select("*").order("recordedAt", { ascending: false });
      if (data) return data as Outcome[];
    }
  }
  return [...memoryOutcomes].reverse();
}

export async function addOutcome(o: Omit<Outcome, "id" | "recordedAt">): Promise<Outcome> {
  const outcome: Outcome = { ...o, id: crypto.randomUUID(), recordedAt: new Date().toISOString() };
  if (supabaseConfigured) {
    const sb = getSupabaseAdmin();
    if (sb) {
      await sb.from("ap_outcomes").insert(outcome);
      return outcome;
    }
  }
  memoryOutcomes.push(outcome);
  return outcome;
}
