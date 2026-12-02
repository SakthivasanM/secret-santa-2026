"use client";

import { useEffect } from "react";
import {
  ErrorStateCard,
  getErrorDetails,
} from "@/components/layout/ErrorStateCard";

export default function AdminError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Admin console error:", error);
  }, [error]);

  const { message, digest } = getErrorDetails(
    error,
    "A database or session error occurred while loading the admin console."
  );

  return (
    <div className="py-6">
      <ErrorStateCard
        variant="error"
        badgeText="Admin Console Error"
        title="Unable to Load Admin View"
        description={message}
        digest={digest}
        primaryHref="/admin/dashboard"
        primaryLabel="Admin Overview"
        onRetry={retry}
        retryLabel="Retry"
      />
    </div>
  );
}
