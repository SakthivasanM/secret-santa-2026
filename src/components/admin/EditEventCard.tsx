"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { updateEventDetailsAction } from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DateTimePicker } from "@/components/ui/date-time-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { SecretSantaEvent } from "@/lib/types/database";

function toISTInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return parts.replace(" ", "T");
}

export function EditEventButton({ event }: { event: SecretSantaEvent }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await updateEventDetailsAction({ ok: false }, formData);
      if (res.ok) {
        toast.success(res.message || "Event details updated.");
        setOpen(false);
        router.refresh();
      } else {
        toast.error(res.error || "Could not update event details.");
      }
    });
  }

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Pencil className="h-3.5 w-3.5" />
        Edit Event
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Event Details</DialogTitle>
            <DialogDescription>
              Update title, budget, registration window, and IST ceremony
              schedule for {event.name}.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2 pt-2">
            <input type="hidden" name="eventId" value={event.id} />
            <input
              type="hidden"
              name="registrationOpen"
              value={String(event.registration_open)}
            />

            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor={`edit-name-${event.id}`}>Event Name</Label>
              <Input
                id={`edit-name-${event.id}`}
                name="name"
                defaultValue={event.name}
                required
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor={`edit-desc-${event.id}`}>Description</Label>
              <Textarea
                id={`edit-desc-${event.id}`}
                name="description"
                defaultValue={event.description ?? ""}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`edit-min-${event.id}`}>Min Budget (₹)</Label>
              <Input
                id={`edit-min-${event.id}`}
                name="minBudgetInr"
                type="number"
                defaultValue={event.gift_budget_min ?? 300}
                min={50}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`edit-max-${event.id}`}>Max Budget (₹)</Label>
              <Input
                id={`edit-max-${event.id}`}
                name="maxBudgetInr"
                type="number"
                defaultValue={event.gift_budget_max ?? 500}
                min={100}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`edit-reg-start-${event.id}`}>
                Registration Opens (IST)
              </Label>
              <DateTimePicker
                id={`edit-reg-start-${event.id}`}
                name="registrationStartAt"
                defaultValue={toISTInputValue(event.registration_start_at) || ""}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`edit-reg-end-${event.id}`}>
                Registration Closes (IST)
              </Label>
              <DateTimePicker
                id={`edit-reg-end-${event.id}`}
                name="registrationEndAt"
                defaultValue={toISTInputValue(event.registration_end_at) || ""}
                align="right"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`edit-start-${event.id}`}>
                Event Start (IST)
              </Label>
              <DateTimePicker
                id={`edit-start-${event.id}`}
                name="startAt"
                defaultValue={
                  toISTInputValue(event.start_at) || "2026-12-21T09:00"
                }
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`edit-reveal-${event.id}`}>
                Target Reveal Time (IST)
              </Label>
              <DateTimePicker
                id={`edit-reveal-${event.id}`}
                name="revealAt"
                defaultValue={
                  toISTInputValue(event.reveal_at) || "2026-12-25T16:00"
                }
                align="right"
                required
              />
            </div>

            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Changes
                  </>
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
