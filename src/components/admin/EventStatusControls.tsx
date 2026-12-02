"use client";

import { useTransition } from "react";
import { Loader2, Power } from "lucide-react";
import { toast } from "sonner";
import { updateEventRegistrationAction } from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { LoadingModal } from "@/components/ui/loading-modal";

export function EventStatusControls({
  eventId,
  registrationOpen,
  disabled,
}: {
  eventId: string;
  registrationOpen: boolean;
  disabled?: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  function handleToggle() {
    startTransition(async () => {
      const res = await updateEventRegistrationAction(
        eventId,
        !registrationOpen,
        !registrationOpen ? "registration" : "allocation"
      );
      if (res.ok) toast.success(res.message);
      else toast.error(res.error || "Unable to update event registration.");
    });
  }

  return (
    <>
      <LoadingModal
        open={isPending}
        title="Updating Registration..."
        description="Applying your event registration status change."
      />
      <Button
        type="button"
        size="sm"
        variant={registrationOpen ? "outline" : "navy"}
        disabled={isPending || disabled}
        onClick={handleToggle}
      >
        {isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Power className="h-3.5 w-3.5" />
        )}
        <span>{registrationOpen ? "Close Registration" : "Open Registration"}</span>
      </Button>
    </>
  );
}
