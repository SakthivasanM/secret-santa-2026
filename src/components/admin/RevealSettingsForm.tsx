"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, Sparkles, CheckCircle2, Lock } from "lucide-react";
import { toast } from "sonner";
import {
  triggerManualRevealAction,
  updateRevealSettingsAction,
  type SimpleActionResult,
} from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { DateTimePicker } from "@/components/ui/date-time-picker";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LoadingModal } from "@/components/ui/loading-modal";
import { formatISTDateTime } from "@/lib/utils";
import {
  hasEventAssignments,
  isEventRevealed,
  type SecretSantaEvent,
} from "@/lib/types/database";

const initialState: SimpleActionResult = { ok: false };

function toISTDatetimeLocal(iso: string | null, fallback: string): string {
  if (!iso) return fallback;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return fallback;
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 16);
}

function isAfterDailyCronWindowIST(iso: string | null): boolean {
  if (!iso) return false;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  const istTime = toISTDatetimeLocal(iso, "2026-12-25T05:30").slice(11, 16);
  return istTime > "05:30";
}

export function RevealSettingsForm({
  event,
  allocationLocked = false,
  challenge1Completed = false,
  challenge1PendingCount = 0,
  challenge1TotalCount = 0,
}: {
  event: SecretSantaEvent;
  allocationLocked?: boolean;
  challenge1Completed?: boolean;
  challenge1PendingCount?: number;
  challenge1TotalCount?: number;
}) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(
    updateRevealSettingsAction,
    initialState
  );
  const [confirmRevealOpen, setConfirmRevealOpen] = useState(false);
  const [isRevealing, startTransition] = useTransition();

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  function handleReveal(force: boolean) {
    startTransition(async () => {
      const res = await triggerManualRevealAction(event.id, force);
      if (res.ok) {
        toast.success(res.message);
        setConfirmRevealOpen(false);
        router.refresh();
      } else {
        toast.error(res.error || "Unable to reveal event.");
      }
    });
  }

  const revealed = isEventRevealed(event);
  const allocated = hasEventAssignments(event);

  return (
    <div className="space-y-6">
      <LoadingModal
        open={isPending || isRevealing}
        title={
          isRevealing
            ? "Triggering Secret Santa Reveal..."
            : "Saving Schedule Settings..."
        }
        description={
          isRevealing
            ? "Unlocking Secret Santa identities atomically in PostgreSQL."
            : "Updating Asia/Kolkata schedule and event settings."
        }
      />
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Schedule &amp; Reveal Configuration (IST)</CardTitle>
              <CardDescription>
                Automated scheduling checks this daily and you can trigger the
                secure admin reveal backup at any exact time.
              </CardDescription>
            </div>
            <Badge variant={revealed ? "success" : "gold"}>
              {revealed ? "Revealed" : "Scheduled"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="eventId" value={event.id} />

            <div className="space-y-1.5">
              <Label htmlFor="startAt">Event Start Date &amp; Time (IST)</Label>
              <DateTimePicker
                id="startAt"
                name="startAt"
                defaultValue={toISTDatetimeLocal(event.start_at, "2026-12-21T09:00")}
                presets={[
                  { label: "09:00 AM", time24: "09:00" },
                  { label: "10:00 AM", time24: "10:00" },
                  { label: "12:00 PM", time24: "12:00" },
                  { label: "06:00 PM", time24: "18:00" },
                ]}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="revealAt">Reveal Date &amp; Time (IST)</Label>
              <DateTimePicker
                id="revealAt"
                name="revealAt"
                defaultValue={toISTDatetimeLocal(event.reveal_at, "2026-12-25T05:30")}
                align="right"
                presets={[
                  { label: "05:30 AM (Cron)", time24: "05:30" },
                  { label: "12:00 PM", time24: "12:00" },
                  { label: "06:00 PM", time24: "18:00" },
                  { label: "08:00 PM", time24: "20:00" },
                ]}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="registrationOpen">Registration</Label>
              <select
                id="registrationOpen"
                name="registrationOpen"
                defaultValue={event.registration_open ? "true" : "false"}
                className="flex h-10 w-full rounded-xl border border-[#101827]/15 bg-white px-3.5 py-2 text-sm text-[#101827] focus:outline-none focus:ring-2 focus:ring-[#D6A84B]"
              >
                <option value="true">Open</option>
                <option value="false">Closed</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eventStatus">Event Status</Label>
              <select
                id="eventStatus"
                name="eventStatus"
                defaultValue={event.event_status}
                className="flex h-10 w-full rounded-xl border border-[#101827]/15 bg-white px-3.5 py-2 text-sm text-[#101827] focus:outline-none focus:ring-2 focus:ring-[#D6A84B]"
              >
                <option value="registration">Registration</option>
                <option value="allocation">Allocation</option>
                <option value="active">Active</option>
                <option value="revealed">Revealed</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving schedule...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Schedule Settings
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="border-[#D6A84B]/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#B91C31]" />
            Automatic Cron &amp; Admin Reveal Backup
          </CardTitle>
          <CardDescription>
            Current target reveal time:{" "}
            <strong>{formatISTDateTime(event.reveal_at)}</strong>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {revealed ? (
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <div>
                <p className="font-bold">Santa Reveal Completed!</p>
                <p className="text-xs">
                  Revealed at {formatISTDateTime(event.revealed_at)}. Every
                  approved participant can now view who their Secret Santa was.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl bg-[#F3F4F6] p-4 text-xs text-[#4B5563]">
                {challenge1Completed && allocationLocked ? (
                  <Sparkles className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                ) : (
                  <Lock className="h-4 w-4 shrink-0 text-[#B91C31] mt-0.5" />
                )}
                <div className="space-y-1">
                  <p className="font-semibold text-[#101827]">
                    Admin-Controlled Global Reveal Gate
                  </p>
                  {!allocationLocked ? (
                    <p>
                      Confirm and lock your Secret Santa allocation first so
                      participants can complete Challenge 1 (Find Your Secret
                      Santa).
                    </p>
                  ) : !challenge1Completed ? (
                    <p>
                      <strong>Reveal All Secret Santas</strong> stays disabled
                      until all {challenge1PendingCount} remaining approved
                      participant(s) complete Challenge 1 ({challenge1TotalCount - challenge1PendingCount}/
                      {challenge1TotalCount} done).
                    </p>
                  ) : (
                    <p className="text-emerald-800 font-medium">
                      100% of approved participants have completed Challenge 1!
                      Click Reveal All Secret Santas when you are ready.
                    </p>
                  )}
                  {isAfterDailyCronWindowIST(event.reveal_at) ? (
                    <p className="text-amber-800">
                      Scheduled time is after 05:30 AM IST — use the Admin
                      reveal control below once Challenge 1 reaches 100%.
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="default"
                  disabled={
                    isRevealing ||
                    !allocated ||
                    !allocationLocked ||
                    !challenge1Completed
                  }
                  onClick={() => setConfirmRevealOpen(true)}
                >
                  {isRevealing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Reveal All Secret Santas
                </Button>
              </div>

              <Dialog
                open={confirmRevealOpen}
                onOpenChange={setConfirmRevealOpen}
              >
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                      <Sparkles className="h-5 w-5 text-[#B91C31]" />
                      Confirm Global Reveal?
                    </DialogTitle>
                    <DialogDescription>
                      This will simultaneously reveal every Secret Santa to
                      their assigned Receiver, set the game stage to{" "}
                      <strong>SANTA_REVEALED</strong>, and unlock Challenge 2
                      (Give a Dare).
                    </DialogDescription>
                  </DialogHeader>
                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isRevealing}
                      onClick={() => setConfirmRevealOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="default"
                      disabled={isRevealing}
                      onClick={() => handleReveal(true)}
                    >
                      {isRevealing ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      Confirm &amp; Reveal All
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
