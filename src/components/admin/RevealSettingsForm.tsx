"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, Sparkles, CheckCircle2, Lock, Unlock, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import {
  revertGlobalRevealAction,
  triggerManualRevealAction,
  unlockChallenge2Action,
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
  isChallenge2Unlocked,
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
  const [confirmRevertOpen, setConfirmRevertOpen] = useState(false);
  const [isRevealing, startTransition] = useTransition();
  const [isReverting, startRevertTransition] = useTransition();
  const [isUnlockingChallenge2, startUnlockChallenge2] = useTransition();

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

  function handleRevertReveal() {
    startRevertTransition(async () => {
      const res = await revertGlobalRevealAction(event.id);
      if (res.ok) {
        toast.success(
          res.message ||
            "Global Reveal reverted! Secret Santa identities are hidden again."
        );
        setConfirmRevertOpen(false);
        router.refresh();
      } else {
        toast.error(res.error || "Unable to revert Global Reveal.");
      }
    });
  }

  function handleUnlockChallenge2() {
    startUnlockChallenge2(async () => {
      const res = await unlockChallenge2Action(event.id);
      if (res.ok) {
        toast.success(
          res.message || "Challenge 2 (Give a Dare) is now unlocked!"
        );
        router.refresh();
      } else {
        toast.error(res.error || "Could not unlock Challenge 2.");
      }
    });
  }

  const revealed = isEventRevealed(event);
  const challenge2Unlocked = isChallenge2Unlocked(event);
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
                Configure your event schedule in IST. Official Secret Santa
                reveal is strictly Admin-triggered and can be launched anytime
                once pairs are locked.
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
                  { label: "05:30 AM", time24: "05:30" },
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
            Admin-Controlled Global Reveal
          </CardTitle>
          <CardDescription>
            Current target reveal time:{" "}
            <strong>{formatISTDateTime(event.reveal_at)}</strong>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {revealed ? (
            <div className="space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                  <div>
                    <p className="font-bold">Santa Reveal Completed!</p>
                    <p className="text-xs">
                      Revealed at {formatISTDateTime(event.revealed_at)}. Every
                      approved participant can now view who their Secret Santa was.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0 border-red-200 bg-white text-[#B91C31] hover:bg-red-50 hover:text-[#991B1B]"
                  disabled={isReverting}
                  onClick={() => setConfirmRevertOpen(true)}
                >
                  {isReverting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RotateCcw className="h-4 w-4" />
                  )}
                  Revert Global Reveal
                </Button>
              </div>

              <Dialog
                open={confirmRevertOpen}
                onOpenChange={setConfirmRevertOpen}
              >
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                      <RotateCcw className="h-5 w-5 text-[#B91C31]" />
                      Revert Global Reveal?
                    </DialogTitle>
                    <DialogDescription>
                      This will hide Secret Santa identities again for all
                      participants in {event.name}, clear the reveal timestamp,
                      and return the event to ALLOCATION_LOCKED. Existing
                      guesses, dares, and gift progress are preserved.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isReverting}
                      onClick={() => setConfirmRevertOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="default"
                      disabled={isReverting}
                      onClick={handleRevertReveal}
                    >
                      {isReverting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RotateCcw className="h-4 w-4" />
                      )}
                      Confirm Revert Reveal
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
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
                      {challenge1PendingCount} approved participant(s) have not
                      completed Challenge 1 yet (
                      {challenge1TotalCount - challenge1PendingCount}/
                      {challenge1TotalCount} done). You can wait for them or
                      click <strong>Reveal All Secret Santas</strong> anytime to
                      reveal immediately.
                    </p>
                  ) : (
                    <p className="text-emerald-800 font-medium">
                      100% of approved participants have completed Challenge 1!
                      Click Reveal All Secret Santas when you are ready.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="default"
                  disabled={
                    isRevealing || !allocated || !allocationLocked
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
                      {challenge1Completed
                        ? "This will simultaneously reveal every Secret Santa to their assigned Receiver and set the game stage to SANTA_REVEALED. You can then unlock Challenge 2 (Give a Dare) from the Admin UI."
                        : `${challenge1PendingCount} participant(s) have not completed Challenge 1 yet. Confirming will reveal all Secret Santas immediately and set the game stage to SANTA_REVEALED. You can then unlock Challenge 2 (Give a Dare) from the Admin UI.`}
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

          {allocated && allocationLocked ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#D6A84B]/35 bg-[#FFFDF7] p-4 text-sm">
              <div>
                <p className="font-bold text-[#101827]">
                  {challenge2Unlocked
                    ? "Challenge 2 (Give a Dare) Unlocked"
                    : "Challenge 2 (Give a Dare) Is Locked"}
                </p>
                <p className="text-xs text-[#4B5563]">
                  {challenge2Unlocked
                    ? `Unlocked${event.challenge2_unlocked_at ? ` at ${formatISTDateTime(event.challenge2_unlocked_at)}` : ""}. Participants can assign and complete dares.`
                    : "Click Unlock Challenge 2 anytime (before or after Global Reveal) for participants to start Dare Challenge."}
                </p>
              </div>
              {!challenge2Unlocked ? (
                <Button
                  type="button"
                  variant="gold"
                  disabled={isUnlockingChallenge2}
                  onClick={handleUnlockChallenge2}
                >
                  {isUnlockingChallenge2 ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Unlock className="h-4 w-4" />
                  )}
                  Unlock Challenge 2
                </Button>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
