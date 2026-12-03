"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Snowfall } from "@/components/christmas/Snowfall";
import { SantaCrestLogo } from "@/components/christmas/ChristmasIllustrations";
import {
  ErrorStateCard,
  getErrorDetails,
} from "@/components/layout/ErrorStateCard";

export default function RootError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const details = getErrorDetails(
    error,
    "An unexpected error occurred while loading this page."
  );

  useEffect(() => {
    console.error("Application error:", error);
  }, [error]);

  return (
    <div className="relative min-h-dvh flex flex-col justify-center overflow-x-hidden bg-gradient-to-br from-[#101827] via-[#172136] to-[#2B1220] px-4 py-8">
      <Snowfall count={18} />
      <div className="relative z-20 mx-auto w-full max-w-lg space-y-5">
        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-3 group focus:outline-none"
          >
            <SantaCrestLogo className="h-10 w-10 transition-transform group-hover:scale-105" />
            <div className="text-left">
              <p className="text-base font-bold text-white leading-tight">
                Kryptos Secret Santa 2026
              </p>
              <p className="text-xs text-[#D6A84B]">
                Kryptos Company Portal
              </p>
            </div>
          </Link>
        </div>

        <ErrorStateCard
          variant="error"
          badgeText="Unexpected Error"
          title="Something Went Wrong"
          description={details.message}
          digest={details.digest}
          onRetry={retry}
        />
      </div>
    </div>
  );
}
