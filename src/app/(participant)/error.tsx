"use client";

import { useEffect } from "react";
import {
  ErrorStateCard,
  getErrorDetails,
} from "@/components/layout/ErrorStateCard";

export default function ParticipantError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Participant portal error:", error);
  }, [error]);

  const { message, digest } = getErrorDetails(
    error,
    "We could not load your Secret Santa portal data right now."
  );

  return (
    <div className="py-6">
      <ErrorStateCard
        variant="error"
        badgeText="Portal Error"
        title="Something Went Wrong"
        description={message}
        digest={digest}
        primaryHref="/dashboard"
        primaryLabel="Back to Dashboard"
        onRetry={retry}
        retryLabel="Try Again"
      />
    </div>
  );
}
