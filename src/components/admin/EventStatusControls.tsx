"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Power, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  deleteEventAction,
  updateEventRegistrationAction,
} from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { LoadingModal } from "@/components/ui/loading-modal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function EventStatusControls({
  eventId,
  registrationOpen,
  disabled,
}: {
  eventId: string;
  registrationOpen: boolean;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleConfirmToggle() {
    startTransition(async () => {
      const res = await updateEventRegistrationAction(
        eventId,
        !registrationOpen
      );
      if (res.ok) {
        toast.success(res.message);
        setConfirmOpen(false);
        router.refresh();
      } else {
        toast.error(res.error || "Unable to update event registration.");
      }
    });
  }

  return (
    <>
      <LoadingModal
        open={isPending}
        title={
          registrationOpen
            ? "Closing Registration & Generating Final Pairs..."
            : "Reopening Registration..."
        }
        description="Running atomic database update & audit log."
      />
      <Button
        type="button"
        size="sm"
        variant={registrationOpen ? "outline" : "navy"}
        disabled={isPending || disabled}
        onClick={() => setConfirmOpen(true)}
      >
        {isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Power className="h-3.5 w-3.5" />
        )}
        <span>{registrationOpen ? "Close Registration" : "Reopen Registration"}</span>
      </Button>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {registrationOpen
                ? "Close Registration & Generate Final Pairs?"
                : "Reopen Registration?"}
            </DialogTitle>
            <DialogDescription>
              {registrationOpen
                ? "Closing registration stops new participant signups/approvals and generates fresh final Secret Santa pairs from the final approved participant list for review before locking."
                : "Reopening registration invalidates the previous closed-state unstarted pairs so you can add or approve more participants. You will need to close registration again to generate a fresh final allocation."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={registrationOpen ? "default" : "destructive"}
              disabled={isPending}
              onClick={handleConfirmToggle}
            >
              {isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : null}
              {registrationOpen
                ? "Close Registration"
                : "Reopen & Invalidate Pairs"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeleteEventButton({
  eventId,
  eventName,
}: {
  eventId: string;
  eventName: string;
}) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleDelete() {
    startTransition(async () => {
      const res = await deleteEventAction(eventId);
      if (res.ok) {
        toast.success(res.message || `Deleted "${eventName}".`);
        setConfirmOpen(false);
        router.refresh();
      } else {
        toast.error(res.error || "Unable to delete event.");
      }
    });
  }

  return (
    <>
      <LoadingModal
        open={isPending}
        title="Deleting Event..."
        description="Removing the event and all associated participants, invite codes, pairs, dares, and gifts."
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="text-red-700 border-red-200 hover:bg-red-50"
        disabled={isPending}
        onClick={() => setConfirmOpen(true)}
      >
        <Trash2 className="h-3.5 w-3.5" />
        <span>Delete</span>
      </Button>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete &ldquo;{eventName}&rdquo;?</DialogTitle>
            <DialogDescription>
              This permanently removes the event and all its registrations,
              invite codes, pairs, dares, gifts, messages, and notifications.
              User login profiles are preserved.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={handleDelete}
            >
              {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Delete Event Permanently
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
