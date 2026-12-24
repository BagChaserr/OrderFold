import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { env } from "./env";

/** Acts as the person making the request. Row-level security limits what it can read. */
export async function userClient(): Promise<SupabaseClient> {
  const store = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        for (const { name, value, options } of list) store.set(name, value, options);
      },
    },
  });
}

let admin: SupabaseClient | null = null;

/** Bypasses row-level security. Every caller must have checked who is asking. */
export function adminClient(): SupabaseClient {
  if (!env.supabaseSecret) throw new Error("SUPABASE_SECRET_KEY is not set");
  admin ??= createClient(env.supabaseUrl, env.supabaseSecret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return admin;
}
