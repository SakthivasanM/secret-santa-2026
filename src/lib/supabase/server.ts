import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import {
  getRequiredSupabaseEnv,
  getSupabaseSecretKey,
} from "@/lib/env";

export async function createClient() {
  const { url, anonKey } = getRequiredSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component where setting cookies is a no-op;
          // proxy.ts handles refreshing session cookies.
        }
      },
    },
  });
}

/**
 * Service-role client for trusted server-only automation (e.g., Vercel Cron reveal).
 * NEVER import or expose to client code, and NEVER use to expose secret assignments to admins.
 */
export function createServiceRoleClient() {
  const { url } = getRequiredSupabaseEnv();
  const serviceRoleKey = getSupabaseSecretKey();
  if (!serviceRoleKey) {
    throw new Error(
      "Missing SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY for server-only administrative operation."
    );
  }

  return createSupabaseClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
