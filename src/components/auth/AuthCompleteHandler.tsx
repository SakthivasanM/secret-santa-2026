"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { sanitizeRedirectPath } from "@/lib/utils";

export function AuthCompleteHandler({ nextPath }: { nextPath: string }) {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    async function completeAuthFromHash() {
      const safeNext = sanitizeRedirectPath(nextPath);
      const hash = window.location.hash.replace(/^#/, "");
      const params = new URLSearchParams(hash);
      const hashError = params.get("error") || params.get("error_description");
      const accessToken = params.get("access_token");
      const refreshToken = params.get("refresh_token");
      const hashType = params.get("type");

      if (hashError || !accessToken || !refreshToken) {
        if (!cancelled) {
          router.replace("/login?error=auth_callback_failed");
        }
        return;
      }

      try {
        const supabase = createClient();
        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (error || !data.user) {
          if (!cancelled) {
            router.replace("/login?error=auth_callback_failed");
          }
          return;
        }

        const mustChange =
          data.user.user_metadata?.must_change_password === true ||
          hashType === "invite";
        const destination =
          mustChange &&
          hashType !== "recovery" &&
          !safeNext.startsWith("/forgot-password")
            ? "/change-password"
            : safeNext;

        if (!cancelled) {
          router.replace(destination);
          router.refresh();
        }
      } catch {
        if (!cancelled) {
          router.replace("/login?error=auth_callback_failed");
        }
      }
    }

    void completeAuthFromHash();
    return () => {
      cancelled = true;
    };
  }, [nextPath, router]);

  return (
    <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
      <Loader2 className="h-7 w-7 animate-spin text-[#B91C31]" />
      <p className="text-sm font-medium text-[#101827]">
        Verifying your activation link...
      </p>
      <p className="text-xs text-[#4B5563]">
        Please wait while we finish signing you in.
      </p>
    </div>
  );
}
