"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Users,
  SearchCheck,
  Flame,
  Unlock,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import {
  revertGlobalRevealAction,
  triggerManualRevealAction,
  unlockChallenge2Action,
} from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LoadingModal } from "@/components/ui/loading-modal";
import { formatISTDateTime } from "@/lib/utils";
import type { AdminChallenge1Row } from "@/lib/types/database";

export function AdminRevealConsole({
  eventId,
  eventName,
  allocationLocked,
  isRevealed,
  revealedAt,
  revealedByLabel,
  challenge2Unlocked = false,
  challenge2UnlockedAt = null,
  totalApproved,
  completedCount,
  pendingCount,
  completionPct,
  allCompleted,
  rows,
}: {
  eventId: string;
  eventName: string;
  allocationLocked: boolean;
  isRevealed: boolean;
  revealedAt: string | null;
  revealedByLabel: string | null;
  challenge2Unlocked?: boolean;
  challenge2UnlockedAt?: string | null;
  totalApproved: number;
  completedCount: number;
  pendingCount: number;
  completionPct: number;
  allCompleted: boolean;
  rows: AdminChallenge1Row[];
}) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmRevertOpen, setConfirmRevertOpen] = useState(false);
  const [confirmChallenge2Open, setConfirmChallenge2Open] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [isReverting, startRevertTransition] = useTransition();
  const [isUnlockingChallenge2, startUnlockChallenge2] = useTransition();

  const canReveal = allocationLocked && totalApproved >= 2 && !isRevealed;

  function handleConfirmReveal() {
    startTransition(async () => {
      const res = await triggerManualRevealAction(eventId, !allCompleted);
      if (res.ok) {
        toast.success(
          res.message ||
            "All Secret Santas revealed! You can now unlock Challenge 2 when ready."
        );
        setConfirmOpen(false);
        router.refresh();
      } else {
        toast.error(res.error || "Could not reveal Secret Santas.");
      }
    });
  }

  function handleConfirmUnlockChallenge2() {
    startUnlockChallenge2(async () => {
      const res = await unlockChallenge2Action(eventId);
      if (res.ok) {
        toast.success(
          res.message || "Challenge 2 (Give a Dare) is now unlocked!"
        );
        setConfirmChallenge2Open(false);
        router.refresh();
      } else {
        toast.error(res.error || "Could not unlock Challenge 2.");
      }
    });
  }

  function handleConfirmRevertReveal() {
    startRevertTransition(async () => {
      const res = await revertGlobalRevealAction(eventId);
      if (res.ok) {
        toast.success(
          res.message ||
            "Global Reveal reverted! Secret Santa identities are hidden again."
        );
        setConfirmRevertOpen(false);
        router.refresh();
      } else {
        toast.error(res.error || "Could not revert Global Reveal.");
      }
    });
  }

  return (
    <div className="space-y-6">
      <LoadingModal
        open={isPending || isReverting || isUnlockingChallenge2}
        title={
          isReverting
            ? "Reverting Global Reveal..."
            : isUnlockingChallenge2
              ? "Unlocking Challenge 2 (Give a Dare)..."
              : "Revealing All Secret Santas..."
        }
        description={
          isReverting
            ? "Restoring ALLOCATION_LOCKED stage and hiding Secret Santa identities again."
            : isUnlockingChallenge2
              ? "Opening Dare Challenge for all approved participants and sending notifications."
              : "Updating game stage to SANTA_REVEALED, recording timestamps, and notifying every participant."
        }
      />

      {/* Gate Checklist & Action Hero */}
      <Card className="border-[#D6A84B]/40 overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#166534]" />
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <Badge variant={isRevealed ? "success" : "gold"}>
                <Sparkles className="h-3 w-3" />
                {isRevealed ? "SANTA_REVEALED" : "Admin-Controlled Global Reveal"}
              </Badge>
              <Badge variant="outline">Atomic &amp; Idempotent</Badge>
            </div>
            <CardTitle className="text-xl">{eventName}</CardTitle>
            <CardDescription className="mt-1">
              The system never reveals Secret Santas automatically when guesses
              are submitted. An Admin can trigger the official reveal anytime
              once pairs are locked — whether Challenge 1 is 100% complete or
              still in progress.
            </CardDescription>
          </div>

          <div className="w-full lg:w-auto shrink-0">
            {isRevealed ? (
              <div className="flex flex-col gap-2 sm:items-end">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                  <p className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    Secret Santas Revealed
                  </p>
                  <p className="text-xs mt-0.5">
                    {revealedAt ? formatISTDateTime(revealedAt) : "Recorded"}
                    {revealedByLabel ? ` • By ${revealedByLabel}` : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full sm:w-auto border-red-200 text-[#B91C31] hover:bg-red-50 hover:text-[#991B1B]"
                  disabled={isReverting}
                  onClick={() => setConfirmRevertOpen(true)}
                >
                  {isReverting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Reverting...
                    </>
                  ) : (
                    <>
                      <RotateCcw className="h-4 w-4" />
                      Revert Global Reveal
                    </>
                  )}
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="gold"
                size="lg"
                className="w-full sm:w-auto"
                disabled={!canReveal || isPending}
                onClick={() => setConfirmOpen(true)}
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Revealing...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Reveal All Secret Santas
                  </>
                )}
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-gray-200 bg-[#F9FAFB] p-3.5">
              <p className="text-xs font-semibold uppercase text-gray-500">
                Step 1: Allocation Locked
              </p>
              <p className="mt-1 text-sm font-bold flex items-center gap-1.5 text-[#101827]">
                {allocationLocked ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Confirmed &amp; Locked
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 text-amber-600" />
                    Not Locked Yet
                  </>
                )}
              </p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-[#F9FAFB] p-3.5">
              <p className="text-xs font-semibold uppercase text-gray-500">
                Step 2: Find Your Santa (Optional)
              </p>
              <p className="mt-1 text-sm font-bold text-[#101827]">
                {completedCount}/{totalApproved} Completed ({completionPct}%)
              </p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-[#F9FAFB] p-3.5">
              <p className="text-xs font-semibold uppercase text-gray-500">
                Pending Guesses
              </p>
              <p className="mt-1 text-sm font-bold text-[#B91C31]">
                {pendingCount} Remaining
              </p>
            </div>
          </div>

          <Progress value={completionPct} />

          {!isRevealed && !allocationLocked ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Generate pairs and click &ldquo;Confirm &amp; Lock Pairs for
                Challenge 1&rdquo; first.
              </span>
              <Button asChild size="sm" variant="outline">
                <Link href="/admin/allocation">Go to Allocation</Link>
              </Button>
            </div>
          ) : null}

          {!isRevealed && allocationLocked && !allCompleted ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <span className="flex items-center gap-2">
                <SearchCheck className="h-4 w-4 shrink-0" />
                {pendingCount} approved participant(s) have not submitted
                Challenge 1 yet. You can wait for them or click{" "}
                <strong>Reveal All Secret Santas</strong> anytime to reveal
                early.
              </span>
              <Button asChild size="sm" variant="outline">
                <Link href="/admin/find-your-santa">Monitor Guesses</Link>
              </Button>
            </div>
          ) : null}

          <div className="rounded-xl border border-[#D6A84B]/35 bg-[#FFFDF7] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#101827]">
                  <Flame className="h-4 w-4 text-[#B91C31]" />
                  Challenge 2: Dare Challenge (Give a Dare)
                </span>
                <Badge
                  variant={
                    challenge2Unlocked
                      ? "success"
                      : allocationLocked
                        ? "warning"
                        : "outline"
                  }
                >
                  {challenge2Unlocked
                    ? "Unlocked"
                    : allocationLocked
                      ? "Locked — Ready to Unlock"
                      : "Locked Until Pairs Locked"}
                </Badge>
              </div>
              <p className="text-xs text-[#4B5563]">
                {challenge2Unlocked
                  ? `Challenge 2 is active${challenge2UnlockedAt ? ` (unlocked ${formatISTDateTime(challenge2UnlockedAt)})` : ""}. Participants can assign dares and submit proof.`
                  : allocationLocked
                    ? "Pairs are locked! Unlock Challenge 2 anytime (even before Global Reveal) so participants can assign and complete dares."
                    : "Confirm and lock pairs first before unlocking Challenge 2 for participants."}
              </p>
            </div>
            <div className="shrink-0">
              {challenge2Unlocked ? (
                <Button asChild variant="outline" size="sm">
                  <Link href="/admin/dares">Manage Dares</Link>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant={allocationLocked ? "gold" : "outline"}
                  disabled={!allocationLocked || isUnlockingChallenge2}
                  onClick={() => setConfirmChallenge2Open(true)}
                >
                  {isUnlockingChallenge2 ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Unlocking...
                    </>
                  ) : (
                    <>
                      <Unlock className="h-4 w-4" />
                      Unlock Challenge 2
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Reveal Completion Monitor Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-[#B91C31]" />
            Participant Reveal Readiness &amp; Status ({rows.length})
          </CardTitle>
          <CardDescription>
            Each participant can view ONLY their own assigned Secret Santa after
            you confirm the global reveal.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-sm text-[#4B5563]">
              No approved participants found for this event.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-gray-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F9FAFB] text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-3 py-2.5 sm:px-4">Participant</th>
                    <th className="hidden sm:table-cell px-4 py-2.5">Department</th>
                    <th className="px-3 py-2.5 sm:px-4">Challenge 1 Guess</th>
                    <th className="px-3 py-2.5 sm:px-4">Reveal Visibility</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {rows.map((row) => (
                    <tr key={row.user_id}>
                      <td className="px-3 py-2.5 sm:px-4 font-semibold text-[#101827]">
                        {row.display_name}
                      </td>
                      <td className="hidden sm:table-cell px-4 py-2.5 text-[#4B5563]">
                        {row.department || "Engineering"}
                      </td>
                      <td className="px-3 py-2.5 sm:px-4 whitespace-nowrap">
                        <Badge
                          variant={
                            row.guess_status === "completed"
                              ? "success"
                              : "warning"
                          }
                        >
                          {row.guess_status === "completed"
                            ? "Completed"
                            : "Pending"}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 sm:px-4 whitespace-nowrap">
                        <Badge variant={isRevealed ? "success" : "outline"}>
                          {isRevealed ? "Santa Revealed" : "Hidden"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reveal All Secret Santas Now?</DialogTitle>
            <DialogDescription>
              {allCompleted
                ? `All ${totalApproved} approved participants have completed Challenge 1. Confirming will simultaneously reveal every participant's assigned Secret Santa, record your reveal timestamp, and notify everyone. You can then unlock Challenge 2 (Give a Dare) from the Admin UI whenever you're ready.`
                : `${completedCount} of ${totalApproved} approved participants have completed Challenge 1 (${pendingCount} remaining). Confirming will immediately reveal every participant's assigned Secret Santa, close remaining Challenge 1 guesses, and notify everyone. You can then unlock Challenge 2 (Give a Dare) from the Admin UI whenever you're ready.`}
            </DialogDescription>
          </DialogHeader>
          {!allCompleted ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              Early Reveal: {pendingCount} participant(s) have not submitted
              Find Your Secret Santa yet. They will still see their revealed
              Secret Santa once revealed.
            </div>
          ) : null}
          <div className="flex justify-end gap-2 pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="gold"
              disabled={isPending}
              onClick={handleConfirmReveal}
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Revealing...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {allCompleted
                    ? "Confirm Global Reveal"
                    : "Reveal All Anyway"}
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmRevertOpen} onOpenChange={setConfirmRevertOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="h-5 w-5 text-[#B91C31]" />
              Revert Global Reveal?
            </DialogTitle>
            <DialogDescription>
              This will hide Secret Santa identities again for all participants
              in {eventName}, clear the reveal timestamp, and return the event
              to the locked Challenge 1 stage. Existing guesses, dares, and gift
              progress are preserved.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmRevertOpen(false)}
              disabled={isReverting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="default"
              disabled={isReverting}
              onClick={handleConfirmRevertReveal}
            >
              {isReverting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Reverting...
                </>
              ) : (
                <>
                  <RotateCcw className="h-4 w-4" />
                  Confirm Revert Reveal
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmChallenge2Open}
        onOpenChange={setConfirmChallenge2Open}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-[#B91C31]" />
              Unlock Challenge 2 (Give a Dare)?
            </DialogTitle>
            <DialogDescription>
              Confirming will open Challenge 2 (Dare Challenge) for all{" "}
              {totalApproved} approved participants in {eventName} and send them
              an instant notification to assign and complete dares.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmChallenge2Open(false)}
              disabled={isUnlockingChallenge2}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="gold"
              disabled={isUnlockingChallenge2}
              onClick={handleConfirmUnlockChallenge2}
            >
              {isUnlockingChallenge2 ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Unlocking...
                </>
              ) : (
                <>
                  <Unlock className="h-4 w-4" />
                  Confirm &amp; Unlock Challenge 2
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
