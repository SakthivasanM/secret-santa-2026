"use client";

import { useTransition } from "react";
import {
  Lock,
  Unlock,
  Shuffle,
  CheckCircle2,
  ShieldCheck,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import {
  generateAssignmentsAction,
  toggleParticipantsLockAction,
} from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { LoadingModal } from "@/components/ui/loading-modal";

export function AllocationControls({
  eventId,
  approvedCount,
  pendingCount,
  participantsLocked,
  assignmentsGenerated,
}: {
  eventId: string;
  approvedCount: number;
  pendingCount: number;
  participantsLocked: boolean;
  assignmentsGenerated: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  function handleLockToggle() {
    startTransition(async () => {
      const res = await toggleParticipantsLockAction(
        eventId,
        !participantsLocked
      );
      if (res.ok) toast.success(res.message);
      else toast.error(res.error || "Could not update lock state.");
    });
  }

  function handleAllocate() {
    startTransition(async () => {
      const res = await generateAssignmentsAction(eventId);
      if (res.ok) toast.success(res.message);
      else toast.error(res.error || "Secret Santa allocation failed.");
    });
  }

  return (
    <div className="space-y-6">
      <LoadingModal
        open={isPending}
        title={
          participantsLocked
            ? "Generating Secret Santa Pairings..."
            : "Updating Registration Lock..."
        }
        description="Running atomic server-side database transaction."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
              Approved Participants
            </p>
            <p className="mt-1.5 text-3xl font-bold text-[#101827]">
              {approvedCount}
            </p>
            <p className="mt-1 text-xs text-[#4B5563]">
              Minimum 2 approved required
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
              Participant List
            </p>
            <div className="mt-2">
              <Badge variant={participantsLocked ? "success" : "warning"}>
                {participantsLocked ? "Locked" : "Open for Registration"}
              </Badge>
            </div>
            <p className="mt-2 text-xs text-[#4B5563]">
              {pendingCount} pending request(s)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
              Allocation Status
            </p>
            <div className="mt-2">
              <Badge variant={assignmentsGenerated ? "success" : "gold"}>
                {assignmentsGenerated ? "Assignments Generated" : "Not Allocated"}
              </Badge>
            </div>
            <p className="mt-2 text-xs text-[#4B5563]">
              One-time atomic DB transaction
            </p>
          </CardContent>
        </Card>
      </div>

      {assignmentsGenerated ? (
        <Card className="border-emerald-300 bg-emerald-50/70">
          <CardContent className="p-6 flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-emerald-950">
                Secret Santa Allocation Complete!
              </h2>
              <p className="text-sm text-emerald-900">
                All {approvedCount} approved participants have been randomly
                paired in a secure single-cycle derangement inside PostgreSQL.
              </p>
              <p className="text-xs font-medium text-emerald-800 flex items-center gap-1.5 pt-1">
                <ShieldCheck className="h-4 w-4" />
                Zero-knowledge privacy active: No assignment pairings are shown
                to admins.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Run Atomic Secret Santa Allocation</CardTitle>
            <CardDescription>
              Step 1: Lock the participant list. Step 2: Generate Secret Santa
              pairings inside the PostgreSQL database. This can only run once.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {pendingCount > 0 ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  There are still <strong>{pendingCount}</strong> pending
                  participant request(s). Review them on the Participants page
                  before locking.
                </span>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant={participantsLocked ? "outline" : "navy"}
                onClick={handleLockToggle}
                disabled={isPending}
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : participantsLocked ? (
                  <Unlock className="h-4 w-4" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                <span>
                  {participantsLocked
                    ? "Unlock Participant List"
                    : "Lock Participant List"}
                </span>
              </Button>

              <Button
                type="button"
                variant="default"
                onClick={handleAllocate}
                disabled={
                  isPending || !participantsLocked || approvedCount < 2
                }
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Shuffle className="h-4 w-4" />
                )}
                <span>Generate Secret Santa Assignments</span>
              </Button>
            </div>

            <div className="rounded-xl bg-[#F3F4F6] p-4 text-xs text-[#4B5563] space-y-1">
              <p className="font-semibold text-[#101827]">
                PostgreSQL Guarantee:
              </p>
              <p>• Every approved participant receives exactly 1 recipient.</p>
              <p>• Nobody can ever be assigned to themselves.</p>
              <p>• Admin views only confirmation counts, never the mapping.</p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
