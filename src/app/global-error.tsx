"use client";

import "./globals.css";
import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { getErrorDetails } from "@/components/layout/ErrorStateCard";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Global application error:", error);
  }, [error]);

  const { digest } = getErrorDetails(
    error,
    "A critical layout error occurred."
  );

  return (
    <html lang="en">
      <body className="min-h-dvh flex items-center justify-center bg-gradient-to-br from-[#101827] via-[#172136] to-[#2B1220] px-4 py-8 text-[#101827]">
        <title>Something Went Wrong | Kryptos Secret Santa 2026</title>
        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#D6A84B]/40 bg-white shadow-2xl">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />
          <div className="p-8 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-red-200 bg-red-50 text-red-600">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <h1 className="text-2xl font-bold text-[#101827]">
              Portal Temporarily Unavailable
            </h1>
            <p className="text-sm text-[#4B5563]">
              A critical layout error occurred. Click below to reload the
              Secret Santa portal.
            </p>
            {digest ? (
              <p className="text-[11px] font-mono text-gray-400">
                Reference ID: {digest}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={retry}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#B91C31] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#991527] cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                Try Again
              </button>
              <Link
                href="/"
                className="inline-flex h-10 items-center justify-center rounded-xl bg-[#101827] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#1f2937]"
              >
                Return Home
              </Link>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}
