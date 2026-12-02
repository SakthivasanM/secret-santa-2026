import "server-only";
import { headers } from "next/headers";
import { resolveAppUrlFromEnvAndHost } from "@/lib/env";

/**
 * Resolves the active application base URL inside Server Actions / Server Components,
 * prioritizing a non-localhost `NEXT_PUBLIC_APP_URL` and otherwise deriving the
 * origin from incoming request headers or Vercel deployment environment variables.
 */
export async function getServerAppUrl(): Promise<string> {
  try {
    const headerStore = await headers();
    return resolveAppUrlFromEnvAndHost({
      forwardedHost: headerStore.get("x-forwarded-host"),
      host: headerStore.get("host"),
      forwardedProto: headerStore.get("x-forwarded-proto"),
    });
  } catch {
    return resolveAppUrlFromEnvAndHost();
  }
}
