"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
  closeRegistrationAndAllocateAction,
  generateAssignmentsAction,
  lockAllocationAction,
  reopenRegistrationAction,
  resetAllocationLockAction,
  resetAndRegeneratePairsAction,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { LoadingModal } from "@/components/ui/loading-modal";
import { AdminGameFlowPanel } from "@/components/admin/AdminGameFlowPanel";
import { AdminChallenge1Dashboard } from "@/components/admin/AdminChallenge1Dashboard";
import { getAvatarUrl, getInitials } from "@/lib/utils";
import type {
  AdminAssignmentRow,
  AdminChallenge1Row,
  AdminGameFlowRow,
} from "@/lib/types/database";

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
  eventName,
  approvedCount,
  pendingCount,
  participantsLocked,
  assignmentsGenerated,
  allocationLocked = false,
  allocationVersion = 0,
  isRevealed = false,
  revealedAt = null,
  assignments = [],
  gameFlowRows = [],
  challenge1Rows = [],
  challenge1Stats,
  migrationRequired = false,
}: {
  eventId: string;
  eventName: string;
  approvedCount: number;
  pendingCount: number;
  participantsLocked: boolean;
  assignmentsGenerated: boolean;
  allocationLocked?: boolean;
  allocationVersion?: number;
  isRevealed?: boolean;
  revealedAt?: string | null;
  assignments?: AdminAssignmentRow[];
  gameFlowRows?: AdminGameFlowRow[];
  challenge1Rows?: AdminChallenge1Row[];
  challenge1Stats?: {
    totalApproved: number;
    completedCount: number;
    pendingCount: number;
    completionPct: number;
    allCompleted: boolean;
  };
  migrationRequired?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isEditing, setIsEditing] = useState(false);
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] = useState(false);
  const [confirmCloseRegOpen, setConfirmCloseRegOpen] = useState(false);
  const [confirmReopenRegOpen, setConfirmReopenRegOpen] = useState(false);
  const [confirmLockOpen, setConfirmLockOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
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

  const registrationOpen = !participantsLocked;
  const challenge1Started = (challenge1Stats?.completedCount ?? 0) > 0;
  const hasPairs = assignmentsGenerated && assignments.length > 0;

  function handleConfirmCloseRegistration() {
    startTransition(async () => {
      const res = await closeRegistrationAndAllocateAction(eventId);
      if (res.ok) {
        toast.success(res.message);
        setConfirmCloseRegOpen(false);
        setIsEditing(false);
        router.refresh();
      } else {
        toast.error(res.error || "Could not close registration.");
      }
    });
  }

  function handleConfirmReopenRegistration() {
    startTransition(async () => {
      const res = await reopenRegistrationAction(eventId);
      if (res.ok) {
        toast.success(res.message);
        setConfirmReopenRegOpen(false);
        setIsEditing(false);
        router.refresh();
      } else {
        toast.error(res.error || "Could not reopen registration.");
      }
    });
  }

  function handleGenerateOpenPairs() {
    startTransition(async () => {
      const res = await generateAssignmentsAction(eventId);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.error || "Secret Santa allocation failed.");
      }
    });
  }

  function handleConfirmRegeneratePairs() {
    startTransition(async () => {
      const res = await resetAndRegeneratePairsAction(eventId);
      if (res.ok) {
        toast.success(res.message);
        setConfirmRegenerateOpen(false);
        setIsEditing(false);
        router.refresh();
      } else {
        toast.error(res.error || "Failed to regenerate pairings.");
      }
    });
  }

  function handleConfirmLockAllocation() {
    startTransition(async () => {
      const res = await lockAllocationAction(eventId);
      if (res.ok) {
        toast.success(res.message);
        setConfirmLockOpen(false);
        setIsEditing(false);
        router.refresh();
      } else {
        toast.error(res.error || "Could not lock allocation.");
      }
    });
  }

  function handleConfirmResetAllocation() {
    startTransition(async () => {
      const res = await resetAllocationLockAction(eventId, true);
      if (res.ok) {
        toast.success(res.message);
        setConfirmResetOpen(false);
        router.refresh();
      } else {
        toast.error(res.error || "Could not reset allocation.");
      }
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
        router.refresh();
      } else {
        toast.error(res.error || "Failed to update pairings.");
      }
    });
  }

  return (
    <div className="space-y-6">
      <LoadingModal
        open={isPending}
        title="Updating Secret Santa Allocation..."
        description="Running atomic server-side derangement transaction & audit logging."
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
              Registration Status
            </p>
            <div className="mt-2">
              <Badge variant={registrationOpen ? "gold" : "success"}>
                {registrationOpen ? "Open (Live Roster)" : "Closed for Final Review"}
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
              <Badge
                variant={
                  allocationLocked
                    ? "success"
                    : hasPairs
                      ? "gold"
                      : "outline"
                }
              >
                {allocationLocked
                  ? "Locked (Challenge 1 Active)"
                  : hasPairs
                    ? `Pairs Ready (v${Math.max(1, allocationVersion)})`
                    : "Not Allocated"}
              </Badge>
            </div>
            <p className="mt-2 text-xs text-[#4B5563]">
              1-to-1 randomized derangement
            </p>
          </CardContent>
        </Card>
      </div>

      {hasPairs ? (
        <div className="space-y-5">
          {allocationLocked ? (
            <Card className="border-emerald-300 bg-emerald-50/70">
              <CardContent className="p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                    <Lock className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-emerald-950 sm:text-lg">
                      {isRevealed
                        ? "Allocation Locked & Secret Santas Revealed"
                        : "Final Allocation Locked — Challenge 1 Active"}
                    </h2>
                    <p className="text-sm text-emerald-900">
                      Pairings for all {assignments.length || approvedCount}{" "}
                      participants are locked (v{Math.max(1, allocationVersion)}).{" "}
                      {isRevealed
                        ? "All Secret Santas have been revealed."
                        : challenge1Started
                          ? "Participants have started Challenge 1 — assignments are permanently immutable."
                          : "Participants can now submit Find Your Secret Santa."}
                    </p>
                  </div>
                </div>

                {!isRevealed && !challenge1Started ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-red-300 bg-white text-red-700 hover:bg-red-50 shrink-0"
                    disabled={isPending}
                    onClick={() => setConfirmResetOpen(true)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Exceptional Pre-Challenge Reset
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ) : registrationOpen ? (
            <Card className="border-[#D6A84B]/50 bg-[#FFFBEB]/80">
              <CardContent className="p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#B91C31] text-white">
                    <Shuffle className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-[#101827] sm:text-lg">
                      Open Registration — Random Pairs Live (Admin Only, v
                      {Math.max(1, allocationVersion)})
                    </h2>
                    <p className="text-sm text-[#4B5563]">
                      Pairs auto-update whenever eligible participants join or are
                      approved. Participants cannot see any assignments. Reset &amp;
                      regenerate freely while open, then close registration to
                      generate and lock final pairs.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isPending || isEditing || assignments.length < 2}
                    onClick={() => setConfirmRegenerateOpen(true)}
                  >
                    <Shuffle className="h-4 w-4" />
                    Reset &amp; Regenerate Pairs
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    disabled={isPending || isEditing || approvedCount < 2}
                    onClick={() => setConfirmCloseRegOpen(true)}
                  >
                    <Lock className="h-4 w-4" />
                    Close Registration
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-[#D6A84B]/60 bg-emerald-50/70">
              <CardContent className="p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-[#101827] sm:text-lg">
                      Registration Closed — Final Pairs Ready for Confirmation (v
                      {Math.max(1, allocationVersion)})
                    </h2>
                    <p className="text-sm text-[#4B5563]">
                      Fresh final pairs have been generated from the final{" "}
                      {approvedCount} approved participants. Review them below, then
                      confirm to lock allocation and unlock Challenge 1.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isPending || isEditing}
                    onClick={() => setConfirmReopenRegOpen(true)}
                  >
                    <Unlock className="h-4 w-4" />
                    Reopen Registration
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    disabled={isPending || isEditing || assignments.length < 2}
                    onClick={() => setConfirmLockOpen(true)}
                  >
                    <Lock className="h-4 w-4" />
                    Confirm &amp; Lock Allocation
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Secret Santa Pairings ({assignments.length})</CardTitle>
                  <CardDescription>
                    {allocationLocked
                      ? "Allocation is locked and immutable. View all Secret Santa → Receiver mappings."
                      : registrationOpen
                        ? "View or swap current open-registration pairs, or reset & regenerate."
                        : "Review the final pairs generated after closing registration before locking."}
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {allocationLocked ? (
                    <Badge variant="success">
                      <Lock className="h-3 w-3" />
                      Locked &amp; Immutable
                    </Badge>
                  ) : isEditing ? (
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
                          setDraftMap(buildInitialDraft(assignments));
                          setIsEditing(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Change Santa Pairings
                      </Button>

                      {registrationOpen ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isPending || assignments.length < 2}
                          onClick={() => setConfirmRegenerateOpen(true)}
                        >
                          <Shuffle className="h-3.5 w-3.5" />
                          Reset &amp; Regenerate Pairs
                        </Button>
                      ) : null}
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

          {challenge1Stats ? (
            <AdminChallenge1Dashboard
              eventId={eventId}
              eventName={eventName}
              allocationLocked={allocationLocked}
              isRevealed={isRevealed}
              revealedAt={revealedAt}
              rows={challenge1Rows}
              totalApproved={challenge1Stats.totalApproved}
              completedCount={challenge1Stats.completedCount}
              pendingCount={challenge1Stats.pendingCount}
              completionPct={challenge1Stats.completionPct}
              allCompleted={challenge1Stats.allCompleted}
              migrationRequired={migrationRequired}
            />
          ) : null}

          {gameFlowRows.length > 0 ? (
            <AdminGameFlowPanel
              eventId={eventId}
              rows={gameFlowRows}
              migrationRequired={migrationRequired}
              title="Pair-by-Pair Game Flow Progress"
            />
          ) : null}
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Generate Random Secret Santa Pairs</CardTitle>
            <CardDescription>
              {approvedCount < 2
                ? "Add or approve at least 2 participants to automatically generate random Secret Santa pairs."
                : "Generate random pairs now while registration is open, or close registration to finalize the approved participant list and generate final pairs for review."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {approvedCount < 2 ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  At least <strong>2 approved participants</strong> are required
                  before valid Secret Santa pairings can be generated (currently{" "}
                  {approvedCount} approved).
                </span>
              </div>
            ) : null}

            {pendingCount > 0 ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  There are still <strong>{pendingCount}</strong> pending
                  participant request(s). Review them on Participants before
                  closing registration.
                </span>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-3">
              {registrationOpen ? (
                <>
                  <Button
                    type="button"
                    variant="default"
                    onClick={handleGenerateOpenPairs}
                    disabled={isPending || approvedCount < 2}
                  >
                    {isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Shuffle className="h-4 w-4" />
                    )}
                    <span>Generate Random Pairs</span>
                  </Button>

                  <Button
                    type="button"
                    variant="navy"
                    onClick={() => setConfirmCloseRegOpen(true)}
                    disabled={isPending || approvedCount < 2}
                  >
                    <Lock className="h-4 w-4" />
                    <span>Close Registration</span>
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmReopenRegOpen(true)}
                    disabled={isPending}
                  >
                    <Unlock className="h-4 w-4" />
                    <span>Reopen Registration</span>
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    onClick={handleGenerateOpenPairs}
                    disabled={isPending || approvedCount < 2}
                  >
                    <Shuffle className="h-4 w-4" />
                    <span>Generate Final Pairs</span>
                  </Button>
                </>
              )}
            </div>

            <div className="rounded-xl bg-[#F3F4F6] p-4 text-xs text-[#4B5563] space-y-1">
              <p className="font-semibold text-[#101827]">
                Allocation Guarantees:
              </p>
              <p>• Every eligible participant receives 1 unique giver and 1 unique receiver.</p>
              <p>• Self-assignment is strictly impossible (DB constraint + server derangement).</p>
              <p>• Closing registration generates a fresh final allocation from the closed list for review before locking.</p>
              <p>• Participants never see any pairings or their Santa before official reveal.</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Confirm Reset & Regenerate Dialog (While Registration Open) */}
      <Dialog
        open={confirmRegenerateOpen}
        onOpenChange={setConfirmRegenerateOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset &amp; Regenerate Random Pairs?</DialogTitle>
            <DialogDescription>
              This discards the current unconfirmed pairings and runs a fresh
              server-side random derangement across all {approvedCount} approved
              participants. This action is recorded in the audit log, and
              participants still cannot view pairings.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setConfirmRegenerateOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="default"
              disabled={isPending}
              onClick={handleConfirmRegeneratePairs}
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Shuffle className="h-4 w-4" />
              )}
              Confirm Regenerate Pairs
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm Close Registration & Generate Final Allocation Dialog */}
      <Dialog open={confirmCloseRegOpen} onOpenChange={setConfirmCloseRegOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close Registration &amp; Generate Final Pairs?</DialogTitle>
            <DialogDescription>
              Closing registration stops new signups and approvals for{" "}
              <strong>{eventName}</strong>, validates all {approvedCount} approved
              participants, and generates a fresh final allocation for your
              review before locking Challenge 1.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setConfirmCloseRegOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="default"
              disabled={isPending}
              onClick={handleConfirmCloseRegistration}
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
              Close Registration &amp; Generate Final Pairs
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm Reopen Registration Dialog */}
      <Dialog open={confirmReopenRegOpen} onOpenChange={setConfirmReopenRegOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reopen Registration?</DialogTitle>
            <DialogDescription>
              Reopening registration invalidates the previous closed-state final
              allocation so you can add or approve more participants. A brand-new
              final allocation will be generated when you close registration again.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setConfirmReopenRegOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={handleConfirmReopenRegistration}
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Unlock className="h-4 w-4" />
              )}
              Reopen &amp; Invalidate Unstarted Pairs
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm Lock Allocation Dialog */}
      <Dialog open={confirmLockOpen} onOpenChange={setConfirmLockOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm &amp; Lock Allocation?</DialogTitle>
            <DialogDescription>
              Locking allocation prevents further pair edits and opens{" "}
              <strong>Challenge 1: Find Your Secret Santa</strong> for all{" "}
              {assignments.length || approvedCount} approved participants.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setConfirmLockOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="default"
              disabled={isPending}
              onClick={handleConfirmLockAllocation}
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
              Lock Allocation &amp; Start Challenge 1
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm Reset Game & Unlock Pairs Dialog */}
      <Dialog open={confirmResetOpen} onOpenChange={setConfirmResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-red-700">
              Reset Challenge 1 &amp; Unlock Pairs?
            </DialogTitle>
            <DialogDescription>
              Warning: Unlocking pairs after Challenge 1 has started will{" "}
              <strong>clear all Challenge 1 guess submissions</strong> so the
              game remains fair when pairs are edited. Only proceed if you need
              to change pairs before reveal.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setConfirmResetOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={handleConfirmResetAllocation}
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              Confirm Reset &amp; Unlock
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
