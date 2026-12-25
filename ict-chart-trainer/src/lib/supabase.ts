/**
 * Optional Supabase PostgreSQL integration stub.
 * Local-first persistence works immediately with zero configuration.
 * Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to connect
 * to the schema defined in /supabase/schema.sql.
 */
export const SUPABASE_CONFIG = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
  isConfigured: Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ),
};

export async function syncAttemptToSupabase(payload: Record<string, unknown>): Promise<boolean> {
  if (!SUPABASE_CONFIG.isConfigured) return false;
  try {
    const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/practice_attempts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_CONFIG.anonKey,
        Authorization: `Bearer ${SUPABASE_CONFIG.anonKey}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}
