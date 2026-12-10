import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const supabaseConfigured = Boolean(url && anon);

/** Browser/anon client (safe for the frontend). Null when not configured. */
export function getSupabaseBrowser(): SupabaseClient | null {
  if (!url || !anon) return null;
  return createClient(url, anon);
}

/** Server client with the service-role key. Null when not configured. */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (!url || !(service || anon)) return null;
  return createClient(url, (service || anon)!, { auth: { persistSession: false } });
}
