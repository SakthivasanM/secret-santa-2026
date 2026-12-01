"use client";

import { useTransition } from "react";
import { Loader2, Power } from "lucide-react";
import { toast } from "sonner";
import { setEventActiveAction } from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";

export function EventStatusControls({
  eventId,
  isActive,
}: {
  eventId: string;
  isActive: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  function handleToggle() {
    startTransition(async () => {
      const res = await setEventActiveAction(eventId, !isActive);
      if (res.ok) toast.success(res.message);
      else toast.error(res.error || "Unable to update event status.");
    });
  }

  return (
    <Button
      type="button"
      size="sm"
      variant={isActive ? "outline" : "navy"}
      disabled={isPending}
      onClick={handleToggle}
    >
      {isPending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Power className="h-3.5 w-3.5" />
      )}
      <span>{isActive ? "Deactivate" : "Set Active"}</span>
    </Button>
  );
}
