"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function ParticipantError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Participant portal error:", error);
  }, [error]);

  return (
    <Card className="border-red-200 bg-white">
      <CardContent className="p-8 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-bold text-[#101827]">
          Something Went Wrong
        </h2>
        <p className="mx-auto max-w-md text-sm text-[#4B5563]">
          {error.message ||
            "We could not load your Secret Santa portal data right now."}
        </p>
        <Button type="button" onClick={reset}>
          <RefreshCw className="h-4 w-4" />
          Try Again
        </Button>
      </CardContent>
    </Card>
  );
}
