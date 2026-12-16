import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

export const supabaseConfigured = Boolean(url && (service || anon));

let browserClient: SupabaseClient | null = null;
let adminClient: SupabaseClient | null = null;

/** Browser/publishable client (safe for the frontend). Null when not configured. */
export function getSupabaseBrowser(): SupabaseClient | null {
  if (!url || !anon) return null;
  if (!browserClient) browserClient = createClient(url, anon);
  return browserClient;
}

/** Server client with the secret / service-role key. Null when not configured. */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (!url || !(service || anon)) return null;
  if (!adminClient) adminClient = createClient(url, (service || anon)!, { auth: { persistSession: false } });
  return adminClient;
}
