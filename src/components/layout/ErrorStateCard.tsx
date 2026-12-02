"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Compass,
  Home,
  LayoutDashboard,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function getErrorDetails(
  error: unknown,
  fallbackMessage: string
): { message: string; digest?: string } {
  if (error instanceof Error) {
    const withDigest = error as Error & { digest?: string };
    return {
      message: error.message || fallbackMessage,
      digest: withDigest.digest,
    };
  }
  return { message: fallbackMessage };
}

interface ErrorStateCardProps {
  variant: "not-found" | "error";
  badgeText: string;
  title: string;
  description: string;
  digest?: string;
  primaryHref?: string;
  primaryLabel?: string;
  onRetry?: () => void;
  retryLabel?: string;
  showBackButton?: boolean;
}

export function ErrorStateCard({
  variant,
  badgeText,
  title,
  description,
  digest,
  primaryHref = "/dashboard",
  primaryLabel = "Go to Dashboard",
  onRetry,
  retryLabel = "Try Again",
  showBackButton = true,
}: ErrorStateCardProps) {
  const router = useRouter();
  const Icon = variant === "not-found" ? Compass : AlertTriangle;

  return (
    <Card className="mx-auto w-full max-w-lg overflow-hidden border-[#D6A84B]/40 bg-white shadow-xl">
      <div className="h-1.5 w-full bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />
      <CardContent className="p-7 text-center space-y-5 sm:p-9">
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border ${
            variant === "not-found"
              ? "border-[#D6A84B]/40 bg-[#FFFBEB] text-[#B91C31]"
              : "border-red-200 bg-red-50 text-red-600"
          }`}
        >
          <Icon className="h-7 w-7" />
        </div>

        <div className="space-y-2">
          <Badge variant={variant === "not-found" ? "gold" : "danger"}>
            {badgeText}
          </Badge>
          <h1
            className="text-2xl font-bold text-[#101827] sm:text-3xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {title}
          </h1>
          <p className="mx-auto max-w-md text-sm text-[#4B5563] leading-relaxed">
            {description}
          </p>
          {digest ? (
            <p className="pt-1 text-[11px] font-mono text-gray-400">
              Reference ID: {digest}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {onRetry ? (
            <Button type="button" onClick={onRetry}>
              <RefreshCw className="h-4 w-4" />
              {retryLabel}
            </Button>
          ) : (
            <Button asChild>
              <Link href={primaryHref}>
                <LayoutDashboard className="h-4 w-4" />
                {primaryLabel}
              </Link>
            </Button>
          )}

          {showBackButton ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => router.back()}
            >
              <ArrowLeft className="h-4 w-4" />
              Go Back
            </Button>
          ) : null}

          <Button asChild variant="navy">
            <Link href="/">
              <Home className="h-4 w-4" />
              Home
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
