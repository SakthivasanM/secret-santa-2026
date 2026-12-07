"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Flame,
  CheckCircle2,
  XCircle,
  Search,
  ExternalLink,
  Loader2,
  Clock,
  Lock,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import { adminReviewDareAction } from "@/lib/actions/game-flow";
import { unlockChallenge2Action } from "@/lib/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoadingModal } from "@/components/ui/loading-modal";
import { formatISTDateTime } from "@/lib/utils";
import type { AdminGameFlowRow, DareStatus } from "@/lib/types/database";

const STATUS_BADGE: Record<
  DareStatus,
  { label: string; variant: "outline" | "gold" | "warning" | "success" | "danger" }
> = {
  not_assigned: { label: "Not Assigned", variant: "outline" },
  assigned: { label: "Assigned", variant: "gold" },
  change_requested: { label: "Change Requested", variant: "warning" },
  submitted: { label: "Awaiting Review", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  rejected: { label: "Rejected", variant: "danger" },
};

export function AdminDaresConsole({
  eventId,
  allocationLocked = true,
  challenge2Unlocked = true,
  challenge2UnlockedAt = null,
  rows,
  migrationRequired,
}: {
  eventId: string;
  allocationLocked?: boolean;
  challenge2Unlocked?: boolean;
  challenge2UnlockedAt?: string | null;
  rows: AdminGameFlowRow[];
  migrationRequired: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | DareStatus>("all");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();
  const [isUnlocking, startUnlock] = useTransition();

  const filtered = useMemo(() => {
    return rows.filter((row) => {
      if (statusFilter !== "all" && row.dare_status !== statusFilter) {
        return false;
      }
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        row.santa_name.toLowerCase().includes(q) ||
        row.recipient_name.toLowerCase().includes(q) ||
        (row.dare_title ?? "").toLowerCase().includes(q) ||
        (row.dare_text ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, statusFilter, search]);

  const counts = useMemo(
    () => ({
      submitted: rows.filter((r) => r.dare_status === "submitted").length,
      approved: rows.filter((r) => r.dare_status === "approved").length,
      assigned: rows.filter((r) => r.dare_status === "assigned").length,
      changeRequested: rows.filter(
        (r) => r.dare_status === "change_requested"
      ).length,
    }),
    [rows]
  );

  function handleDecision(
    recipientId: string,
    decision: "approved" | "rejected"
  ) {
    startTransition(async () => {
      const res = await adminReviewDareAction({
        eventId,
        recipientId,
        decision,
        reviewNote: reviewNotes[recipientId] ?? "",
      });
      if (res.ok) {
        toast.success(res.message || `Dare ${decision}.`);
      } else {
        toast.error(res.error || "Could not review dare.");
      }
    });
  }

  function handleUnlockChallenge2() {
    startUnlock(async () => {
      const res = await unlockChallenge2Action(eventId);
      if (res.ok) {
        toast.success(res.message || "Challenge 2 is now unlocked!");
        router.refresh();
      } else {
        toast.error(res.error || "Could not unlock Challenge 2.");
      }
    });
  }

  return (
    <div className="space-y-6">
      <LoadingModal
        open={isPending || isUnlocking}
        title={
          isUnlocking
            ? "Unlocking Challenge 2..."
            : "Recording Dare Decision..."
        }
        description={
          isUnlocking
            ? "Opening Dare Challenge for all approved participants and sending notifications."
            : "Updating dare status, unlocking gift delivery if approved, and notifying the pair."
        }
      />

      {!challenge2Unlocked ? (
        <div className="rounded-xl border border-[#D6A84B]/45 bg-[#FFFDF7] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#101827] flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#B91C31]" />
              {allocationLocked
                ? "Challenge 2 (Give a Dare) Is Locked"
                : "Secret Santa Pairs Not Locked Yet"}
            </p>
            <p className="text-xs text-[#4B5563]">
              {allocationLocked
                ? "Pairs are locked! Click Unlock Challenge 2 anytime (before or after Global Reveal) so participants can assign and complete dares."
                : "Confirm and lock Secret Santa pairs first on the Allocation page before unlocking Challenge 2."}
            </p>
          </div>
          {allocationLocked ? (
            <Button
              type="button"
              variant="gold"
              disabled={isUnlocking}
              onClick={handleUnlockChallenge2}
            >
              {isUnlocking ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Unlock className="h-4 w-4" />
              )}
              Unlock Challenge 2
            </Button>
          ) : (
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/allocation">Go to Allocation</Link>
            </Button>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 flex items-center gap-2 text-xs text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>
            <strong>Challenge 2 Unlocked</strong>
            {challenge2UnlockedAt
              ? ` on ${formatISTDateTime(challenge2UnlockedAt)}`
              : ""}
            . Participants can assign dares and submit proof.
          </span>
        </div>
      )}

      {migrationRequired ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Run migration <code>0014_secret_santa_redesign_workflow.sql</code> in
          Supabase SQL Editor to enable full Dare Management.
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase text-gray-500">
                Pending Admin Review
              </p>
              <p className="mt-1 text-2xl font-bold text-amber-700">
                {counts.submitted}
              </p>
            </div>
            <Clock className="h-7 w-7 text-amber-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase text-gray-500">
                Approved Dares
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {counts.approved}
              </p>
            </div>
            <CheckCircle2 className="h-7 w-7 text-emerald-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase text-gray-500">
                Active / In Progress
              </p>
              <p className="mt-1 text-2xl font-bold text-[#101827]">
                {counts.assigned}
              </p>
            </div>
            <Flame className="h-7 w-7 text-[#B91C31]" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase text-gray-500">
                Change Requested
              </p>
              <p className="mt-1 text-2xl font-bold text-rose-700">
                {counts.changeRequested}
              </p>
            </div>
            <XCircle className="h-7 w-7 text-rose-600" />
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Search by Santa, Receiver, or dare title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              "all",
              "submitted",
              "assigned",
              "change_requested",
              "approved",
              "rejected",
              "not_assigned",
            ] as const
          ).map((tab) => (
            <Button
              key={tab}
              size="sm"
              variant={statusFilter === tab ? "default" : "outline"}
              onClick={() => setStatusFilter(tab)}
            >
              {tab === "all" ? "All" : STATUS_BADGE[tab].label}
            </Button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[#4B5563]">
            No dare records match the current filter.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {filtered.map((row) => {
            const statusMeta = STATUS_BADGE[row.dare_status];
            return (
              <Card key={row.assignment_id}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">
                        {row.recipient_name}{" "}
                        <span className="font-normal text-sm text-[#4B5563]">
                          (Santa: {row.santa_name})
                        </span>
                      </CardTitle>
                      <CardDescription>
                        {row.recipient_department || "Engineering"} • Dare:{" "}
                        <strong>
                          {row.dare_title ||
                            (row.dare_text ? "Assigned Dare" : "Not assigned yet")}
                        </strong>
                      </CardDescription>
                    </div>
                    <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {row.dare_text ? (
                    <div className="rounded-xl bg-[#F9FAFB] border border-gray-200 p-3">
                      <p className="text-xs font-semibold uppercase text-gray-500">
                        Dare Instructions
                      </p>
                      <p className="mt-1 text-[#101827]">{row.dare_text}</p>
                      {row.dare_given_at ? (
                        <p className="mt-1 text-[11px] text-gray-500">
                          Given: {formatISTDateTime(row.dare_given_at)}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {row.dare_status === "change_requested" &&
                  row.dare_change_reason ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <strong>Receiver requested a different dare:</strong>{" "}
                      {row.dare_change_reason}
                    </div>
                  ) : null}

                  {row.dare_proof_text ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-1.5">
                      <p className="text-xs font-semibold uppercase text-emerald-800">
                        Receiver Proof Submission
                      </p>
                      <p className="text-[#101827]">{row.dare_proof_text}</p>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
                        {row.dare_submitted_at ? (
                          <span>
                            Submitted: {formatISTDateTime(row.dare_submitted_at)}
                          </span>
                        ) : null}
                        {row.dare_proof_url ? (
                          <a
                            href={row.dare_proof_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#B91C31] hover:underline"
                          >
                            Open Proof Link
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  {row.dare_status === "submitted" ? (
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center pt-1">
                      <Input
                        placeholder="Optional review note (e.g. Great job! Gift unlocked or reason to resubmit)"
                        value={reviewNotes[row.recipient_id] ?? ""}
                        onChange={(e) =>
                          setReviewNotes((prev) => ({
                            ...prev,
                            [row.recipient_id]: e.target.value,
                          }))
                        }
                        className="flex-1"
                        disabled={isPending}
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          disabled={isPending}
                          onClick={() =>
                            handleDecision(row.recipient_id, "approved")
                          }
                        >
                          {isPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          Approve &amp; Unlock Gift
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="text-red-700 border-red-200 hover:bg-red-50"
                          disabled={isPending}
                          onClick={() =>
                            handleDecision(row.recipient_id, "rejected")
                          }
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Request Resubmission
                        </Button>
                      </div>
                    </div>
                  ) : row.dare_review_note ? (
                    <p className="text-xs text-[#4B5563]">
                      Admin review note: {row.dare_review_note}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
