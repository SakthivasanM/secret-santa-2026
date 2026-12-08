"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  RotateCcw,
  Sparkles,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  revertGlobalRevealAction,
  triggerManualRevealAction,
} from "@/lib/actions/admin";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Progress } from "@/components/ui/progress";
import { LoadingModal } from "@/components/ui/loading-modal";
import { formatISTDateTime, getAvatarUrl, getInitials } from "@/lib/utils";
import type { AdminChallenge1Row } from "@/lib/types/database";

export function AdminChallenge1Dashboard({
  eventId,
  eventName,
  allocationLocked,
  isRevealed,
  revealedAt,
  rows,
  totalApproved,
  completedCount,
  pendingCount,
  completionPct,
  allCompleted,
  migrationRequired = false,
}: {
  eventId: string;
  eventName: string;
  allocationLocked: boolean;
  isRevealed: boolean;
  revealedAt: string | null;
  rows: AdminChallenge1Row[];
  totalApproved: number;
  completedCount: number;
  pendingCount: number;
  completionPct: number;
  allCompleted: boolean;
  migrationRequired?: boolean;
}) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmRevertOpen, setConfirmRevertOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [isReverting, startRevertTransition] = useTransition();

  function handleConfirmReveal() {
    startTransition(async () => {
      const res = await triggerManualRevealAction(eventId, true);
      if (res.ok) {
        toast.success(res.message);
        setConfirmOpen(false);
        router.refresh();
      } else {
        toast.error(res.error || "Could not reveal Secret Santas.");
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
    <Card className="border-[#D6A84B]/45 overflow-hidden">
      <LoadingModal
        open={isPending || isReverting}
        title={
          isReverting
            ? "Reverting Global Reveal..."
            : "Revealing All Secret Santas..."
        }
        description={
          isReverting
            ? "Restoring ALLOCATION_LOCKED stage and hiding Secret Santa identities again."
            : "Unlocking Secret Santa identities simultaneously for all participants."
        }
      />

      <div className="h-1.5 w-full bg-gradient-to-r from-[#101827] via-[#B91C31] to-[#D6A84B]" />
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[#B91C31]" />
              Challenge 1: Find Your Secret Santa — Progress Dashboard
            </CardTitle>
            <CardDescription>
              Track Challenge 1 guesses and trigger the official Secret Santa
              reveal anytime once pairs are locked — even if some teammates
              haven&apos;t guessed yet.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                isRevealed ? "success" : allCompleted ? "gold" : "outline"
              }
              className="tabular-nums text-xs px-3 py-1"
            >
              {isRevealed
                ? "SANTA_REVEALED"
                : `${completionPct}% Complete (${completedCount}/${totalApproved})`}
            </Badge>

            {!isRevealed ? (
              <Button
                type="button"
                variant={allocationLocked ? "gold" : "outline"}
                disabled={
                  isPending || !allocationLocked || totalApproved < 2
                }
                onClick={() => setConfirmOpen(true)}
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Reveal All Secret Santas
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-red-200 text-[#B91C31] hover:bg-red-50 hover:text-[#991B1B]"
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
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {migrationRequired ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
            Run{" "}
            <code className="font-mono font-semibold">
              supabase/migrations/0014_secret_santa_redesign_workflow.sql
            </code>{" "}
            in Supabase SQL Editor to enable Challenge 1 tracking and
            admin-controlled reveal.
          </div>
        ) : null}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-xl bg-[#F3F4F6] p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4B5563]">
              Approved
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[#101827]">
              {totalApproved}
            </p>
          </div>
          <div className="rounded-xl bg-[#F3F4F6] p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4B5563]">
              Submissions
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[#101827]">
              {completedCount}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
              Completed
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
              {completedCount}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              Pending
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">
              {pendingCount}
            </p>
          </div>
          <div className="col-span-2 lg:col-span-1 rounded-xl border border-[#D6A84B]/40 bg-[#FFFBEB] p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#92400E]">
              Completion
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[#B91C31]">
              {completionPct}%
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Progress value={completionPct} />
          {isRevealed ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                All Secret Santas were revealed simultaneously on{" "}
                <strong>{formatISTDateTime(revealedAt)}</strong>. You can
                unlock Challenge 2 (Give a Dare) from{" "}
                <a
                  href="/admin/reveal"
                  className="font-semibold underline underline-offset-2"
                >
                  Global Reveal
                </a>{" "}
                or{" "}
                <a
                  href="/admin/dares"
                  className="font-semibold underline underline-offset-2"
                >
                  Dare Management
                </a>
                .
              </span>
            </div>
          ) : !allocationLocked ? (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <Lock className="h-4 w-4 text-amber-700 shrink-0" />
              <span>
                Confirm and lock allocation first to open Challenge 1 for
                participants.
              </span>
            </div>
          ) : !allCompleted ? (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <Clock className="h-4 w-4 text-amber-700 shrink-0" />
              <span>
                {pendingCount} approved participant(s) have not submitted
                Challenge 1 yet. You can still click{" "}
                <strong>Reveal All Secret Santas</strong> above to reveal
                early without waiting.
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <Sparkles className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                100% of approved participants have completed Challenge 1! Click{" "}
                <strong>Reveal All Secret Santas</strong> above when ready.
              </span>
            </div>
          )}
        </div>

        {/* Participant-wise Table */}
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-[#F9FAFB] text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
              <tr>
                <th className="px-3 py-3 sm:px-4">Participant</th>
                <th className="hidden md:table-cell px-4 py-3">Department</th>
                <th className="px-3 py-3 sm:px-4">Guess Status</th>
                <th className="hidden sm:table-cell px-4 py-3">Submitted At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-6 text-center text-xs text-[#4B5563]"
                  >
                    No approved participants found for this event.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.user_id} className="hover:bg-[#F9FAFB]/60">
                    <td className="px-3 py-3 sm:px-4">
                      <div className="flex items-center gap-2.5">
                        <Avatar className="h-8 w-8">
                          <AvatarImage
                            src={getAvatarUrl(row.avatar_url, row.display_name)}
                            alt={row.display_name}
                          />
                          <AvatarFallback>
                            {getInitials(row.display_name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#101827] truncate">
                            {row.display_name}
                          </p>
                          {row.email ? (
                            <p className="text-[11px] text-[#4B5563] truncate">
                              {row.email}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="hidden md:table-cell px-4 py-3 text-xs text-[#4B5563]">
                      {row.department || "Engineering"}
                    </td>
                    <td className="px-3 py-3 sm:px-4 whitespace-nowrap">
                      {row.guess_status === "completed" ? (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" />
                          Completed
                        </Badge>
                      ) : (
                        <Badge variant="warning">
                          <Clock className="h-3 w-3" />
                          Pending
                        </Badge>
                      )}
                    </td>
                    <td className="hidden sm:table-cell px-4 py-3 text-xs text-[#4B5563]">
                      {row.submitted_at
                        ? formatISTDateTime(row.submitted_at)
                        : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </CardContent>

      {/* Confirmation Dialog before Global Reveal */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#B91C31]" />
              Reveal All Secret Santas?
            </DialogTitle>
            <DialogDescription>
              {allCompleted
                ? `Confirming will simultaneously reveal every Secret Santa identity for all ${totalApproved} approved participants in ${eventName} and update the game stage to SANTA_REVEALED. You can then unlock Challenge 2 (Give a Dare) from the Admin UI.`
                : `${completedCount}/${totalApproved} approved participants have completed Challenge 1 (${pendingCount} remaining). Confirming now will reveal every Secret Santa identity immediately and close remaining Challenge 1 guesses. You can then unlock Challenge 2 (Give a Dare) from the Admin UI.`}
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
              variant="default"
              disabled={isPending}
              onClick={handleConfirmReveal}
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Confirm &amp; Reveal All
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {/* Confirmation Dialog before Reverting Global Reveal */}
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
              to ALLOCATION_LOCKED. Existing guesses, dares, and gift progress
              are preserved.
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
              onClick={handleConfirmRevertReveal}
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
    </Card>
  );
}
