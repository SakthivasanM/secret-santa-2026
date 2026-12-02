"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Lock,
  Unlock,
  Shuffle,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  ArrowRight,
  Pencil,
  Save,
  X,
  Search,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import {
  generateAssignmentsAction,
  reshuffleAssignmentsAction,
  toggleParticipantsLockAction,
  updateAssignmentsAction,
} from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { LoadingModal } from "@/components/ui/loading-modal";
import { getAvatarUrl, getInitials } from "@/lib/utils";
import type { AdminAssignmentRow } from "@/lib/types/database";

interface DraftValidation {
  valid: boolean;
  reason?: string;
  duplicateRecipients: Set<string>;
  selfMatchSantas: Set<string>;
}

function validateDraftPairs(
  assignments: AdminAssignmentRow[],
  draftMap: Record<string, string>
): DraftValidation {
  const duplicateRecipients = new Set<string>();
  const selfMatchSantas = new Set<string>();
  const recipientCounts = new Map<string, number>();

  for (const row of assignments) {
    const recipientId = draftMap[row.santa_id] ?? row.recipient_id;
    if (recipientId === row.santa_id) {
      selfMatchSantas.add(row.santa_id);
    }
    recipientCounts.set(recipientId, (recipientCounts.get(recipientId) ?? 0) + 1);
  }

  for (const [id, count] of recipientCounts.entries()) {
    if (count > 1) {
      duplicateRecipients.add(id);
    }
  }

  if (selfMatchSantas.size > 0) {
    return {
      valid: false,
      reason: "A participant cannot be assigned as their own Secret Santa.",
      duplicateRecipients,
      selfMatchSantas,
    };
  }

  if (duplicateRecipients.size > 0) {
    return {
      valid: false,
      reason: "Each participant must be assigned as a Receiver exactly once.",
      duplicateRecipients,
      selfMatchSantas,
    };
  }

  return {
    valid: true,
    duplicateRecipients,
    selfMatchSantas,
  };
}

function buildInitialDraft(
  assignments: AdminAssignmentRow[]
): Record<string, string> {
  return Object.fromEntries(
    assignments.map((row) => [row.santa_id, row.recipient_id])
  );
}

export function AllocationControls({
  eventId,
  approvedCount,
  pendingCount,
  participantsLocked,
  assignmentsGenerated,
  isRevealed = false,
  assignments = [],
}: {
  eventId: string;
  approvedCount: number;
  pendingCount: number;
  participantsLocked: boolean;
  assignmentsGenerated: boolean;
  isRevealed?: boolean;
  assignments?: AdminAssignmentRow[];
}) {
  const [isPending, startTransition] = useTransition();
  const [isEditing, setIsEditing] = useState(false);
  const [confirmReshuffle, setConfirmReshuffle] = useState(false);
  const [search, setSearch] = useState("");
  const [draftMap, setDraftMap] = useState<Record<string, string>>(() =>
    buildInitialDraft(assignments)
  );

  const participantById = useMemo(
    () =>
      new Map(
        assignments.map((row) => [
          row.santa_id,
          {
            id: row.santa_id,
            name: row.santa_name,
            email: row.santa_email,
            department: row.santa_department,
            avatarUrl: row.santa_avatar_url,
          },
        ])
      ),
    [assignments]
  );

  const validation = useMemo(
    () => validateDraftPairs(assignments, draftMap),
    [assignments, draftMap]
  );

  const filteredAssignments = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return assignments;
    return assignments.filter((row) => {
      const currentRecipientId = isEditing
        ? draftMap[row.santa_id] ?? row.recipient_id
        : row.recipient_id;
      const recipientInfo = participantById.get(currentRecipientId);
      const recName = recipientInfo?.name ?? row.recipient_name;
      const recEmail = recipientInfo?.email ?? row.recipient_email ?? "";
      return (
        row.santa_name.toLowerCase().includes(q) ||
        (row.santa_email ?? "").toLowerCase().includes(q) ||
        recName.toLowerCase().includes(q) ||
        recEmail.toLowerCase().includes(q)
      );
    });
  }, [assignments, search, isEditing, draftMap, participantById]);

  const hasChanges = useMemo(
    () =>
      assignments.some(
        (row) => (draftMap[row.santa_id] ?? row.recipient_id) !== row.recipient_id
      ),
    [assignments, draftMap]
  );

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

  function handleChangeRecipient(santaId: string, nextRecipientId: string) {
    setDraftMap((prev) => {
      const previousRecipientId = prev[santaId];
      if (!previousRecipientId || previousRecipientId === nextRecipientId) {
        return prev;
      }

      const next = { ...prev, [santaId]: nextRecipientId };
      // Auto-swap with the Santa who currently holds nextRecipientId to preserve 1-to-1 pairings.
      const otherSantaId = Object.keys(prev).find(
        (id) => id !== santaId && prev[id] === nextRecipientId
      );
      if (otherSantaId) {
        next[otherSantaId] = previousRecipientId;
      }
      return next;
    });
  }

  function handleSavePairings() {
    if (!validation.valid) {
      toast.error(validation.reason || "Fix invalid pairings before saving.");
      return;
    }

    const pairs = assignments.map((row) => ({
      santaId: row.santa_id,
      recipientId: draftMap[row.santa_id] ?? row.recipient_id,
    }));

    startTransition(async () => {
      const res = await updateAssignmentsAction(eventId, pairs);
      if (res.ok) {
        toast.success(res.message);
        setIsEditing(false);
      } else {
        toast.error(res.error || "Failed to update pairings.");
      }
    });
  }

  function handleReshuffle() {
    startTransition(async () => {
      const res = await reshuffleAssignmentsAction(eventId);
      if (res.ok) {
        toast.success(res.message);
        setConfirmReshuffle(false);
        setIsEditing(false);
      } else {
        toast.error(res.error || "Failed to reshuffle pairings.");
      }
    });
  }

  return (
    <div className="space-y-6">
      <LoadingModal
        open={isPending}
        title={
          assignmentsGenerated
            ? "Updating Secret Santa Pairings..."
            : participantsLocked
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
              1-to-1 Secret Santa pairings
            </p>
          </CardContent>
        </Card>
      </div>

      {assignmentsGenerated ? (
        <div className="space-y-5">
          <Card className="border-emerald-300 bg-emerald-50/70">
            <CardContent className="p-5 flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-emerald-950 sm:text-lg">
                  Secret Santa Allocation Complete
                </h2>
                <p className="text-sm text-emerald-900">
                  All {assignments.length || approvedCount} approved participants
                  are paired in a valid 1-to-1 Secret Santa cycle. You can review
                  or adjust pairings below.
                </p>
              </div>
            </CardContent>
          </Card>

          {isRevealed ? (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
              <span>
                This event has already been revealed. Any pairing changes you save
                here will immediately change who participants see as their Secret
                Santa.
              </span>
            </div>
          ) : null}

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Secret Santa Pairings ({assignments.length})</CardTitle>
                  <CardDescription>
                    View who each participant is gifting to, edit individual matches,
                    or reshuffle all pairings.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isEditing ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isPending || !hasChanges}
                        onClick={() => setDraftMap(buildInitialDraft(assignments))}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => {
                          setDraftMap(buildInitialDraft(assignments));
                          setIsEditing(false);
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="default"
                        disabled={isPending || !validation.valid || !hasChanges}
                        onClick={handleSavePairings}
                      >
                        {isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        Save Changes
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="navy"
                        disabled={isPending || assignments.length < 2}
                        onClick={() => {
                          setConfirmReshuffle(false);
                          setDraftMap(buildInitialDraft(assignments));
                          setIsEditing(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Change Santa Pairings
                      </Button>

                      {confirmReshuffle ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            disabled={isPending}
                            onClick={handleReshuffle}
                          >
                            Confirm Reshuffle
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() => setConfirmReshuffle(false)}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isPending || assignments.length < 2}
                          onClick={() => setConfirmReshuffle(true)}
                        >
                          <Shuffle className="h-3.5 w-3.5" />
                          Reshuffle All
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {isEditing ? (
                <div
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    validation.valid
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-red-200 bg-red-50 text-red-900"
                  }`}
                >
                  {validation.valid ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>
                        Changing a Receiver automatically swaps with the other Santa
                        to keep every pairing valid.
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                      <span>{validation.reason}</span>
                    </>
                  )}
                </div>
              ) : null}

              <div className="relative max-w-md">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-gray-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by Santa or Receiver..."
                  className="pl-10"
                />
              </div>

              {filteredAssignments.length === 0 ? (
                <div className="rounded-xl bg-[#F3F4F6] p-6 text-center text-sm text-[#4B5563]">
                  No pairings match your search.
                </div>
              ) : (
                <div className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white overflow-hidden">
                  {filteredAssignments.map((row) => {
                    const activeRecipientId = isEditing
                      ? draftMap[row.santa_id] ?? row.recipient_id
                      : row.recipient_id;
                    const recipientInfo = participantById.get(activeRecipientId);
                    const recName = recipientInfo?.name ?? row.recipient_name;
                    const recEmail =
                      recipientInfo?.email ?? row.recipient_email ?? null;
                    const recDept =
                      recipientInfo?.department ?? row.recipient_department;
                    const recAvatar =
                      recipientInfo?.avatarUrl ?? row.recipient_avatar_url;

                    const isRowConflict =
                      isEditing &&
                      (validation.selfMatchSantas.has(row.santa_id) ||
                        validation.duplicateRecipients.has(activeRecipientId));

                    return (
                      <div
                        key={row.assignment_id}
                        className={`grid gap-3 p-4 md:grid-cols-12 md:items-center ${
                          isRowConflict ? "bg-red-50/70" : ""
                        }`}
                      >
                        {/* Santa (Giver) */}
                        <div className="flex items-center gap-3 min-w-0 md:col-span-5">
                          <Avatar className="h-10 w-10 shrink-0">
                            <AvatarImage
                              src={getAvatarUrl(
                                row.santa_avatar_url,
                                row.santa_name
                              )}
                              alt={row.santa_name}
                            />
                            <AvatarFallback>
                              {getInitials(row.santa_name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B91C31]">
                              Secret Santa
                            </p>
                            <p className="font-bold text-sm text-[#101827] truncate">
                              {row.santa_name}
                            </p>
                            <p className="text-xs text-[#4B5563] truncate">
                              {row.santa_email
                                ? `${row.santa_email} • `
                                : ""}
                              {row.santa_department || "Engineering"}
                            </p>
                          </div>
                        </div>

                        <div className="hidden md:flex md:col-span-1 justify-center text-gray-400">
                          <ArrowRight className="h-4 w-4" />
                        </div>

                        {/* Assigned Receiver */}
                        <div className="min-w-0 md:col-span-6">
                          {isEditing ? (
                            <div className="space-y-1">
                              <label
                                htmlFor={`recipient-${row.santa_id}`}
                                className="text-[11px] font-semibold uppercase tracking-wider text-[#4B5563] block"
                              >
                                Gifting To (Receiver)
                              </label>
                              <select
                                id={`recipient-${row.santa_id}`}
                                value={activeRecipientId}
                                onChange={(e) =>
                                  handleChangeRecipient(
                                    row.santa_id,
                                    e.target.value
                                  )
                                }
                                disabled={isPending}
                                className={`flex h-10 w-full rounded-xl border bg-white px-3 py-2 text-sm text-[#101827] focus:outline-none focus:ring-2 focus:ring-[#D6A84B] ${
                                  isRowConflict
                                    ? "border-red-400"
                                    : "border-[#101827]/15"
                                }`}
                              >
                                {assignments.map((opt) => (
                                  <option
                                    key={opt.santa_id}
                                    value={opt.santa_id}
                                    disabled={opt.santa_id === row.santa_id}
                                  >
                                    {opt.santa_name}
                                    {opt.santa_email
                                      ? ` (${opt.santa_email})`
                                      : ""}
                                    {opt.santa_id === row.santa_id
                                      ? " — Cannot match self"
                                      : ""}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ) : (
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar className="h-10 w-10 shrink-0">
                                <AvatarImage
                                  src={getAvatarUrl(recAvatar, recName)}
                                  alt={recName}
                                />
                                <AvatarFallback>
                                  {getInitials(recName)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                                  Gifting To
                                </p>
                                <p className="font-bold text-sm text-[#101827] truncate">
                                  {recName}
                                </p>
                                <p className="text-xs text-[#4B5563] truncate">
                                  {recEmail ? `${recEmail} • ` : ""}
                                  {recDept || "Engineering"}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Run Atomic Secret Santa Allocation</CardTitle>
            <CardDescription>
              Step 1: Lock the participant list. Step 2: Generate Secret Santa
              pairings inside the database.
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
                Assignment Guarantees:
              </p>
              <p>• Every approved participant receives exactly 1 recipient.</p>
              <p>• Nobody can ever be assigned to themselves.</p>
              <p>• Admins can view, adjust, or reshuffle pairings anytime.</p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
