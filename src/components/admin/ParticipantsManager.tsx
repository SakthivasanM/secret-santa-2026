"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  Search,
  Check,
  X,
  Eye,
  Loader2,
  Users,
  Lock,
  Pencil,
  Trash2,
  KeyRound,
  Copy,
  Mail,
  MessageCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminGenerateParticipantActivationLinkAction,
  adminRemoveParticipantAction,
  adminSetParticipantTempPasswordAction,
  adminUpdateParticipantProfileAction,
  bulkUpdateParticipantStatusAction,
  updateParticipantStatusAction,
} from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { LoadingModal } from "@/components/ui/loading-modal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { buildDraftPageHref } from "@/lib/draft-templates";
import { formatISTDateTime, getAvatarUrl, getInitials } from "@/lib/utils";
import type { AdminParticipantRow } from "@/lib/types/database";

export function ParticipantsManager({
  participants,
  isLocked,
}: {
  participants: AdminParticipantRow[];
  isLocked: boolean;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<
    "all" | "pending" | "approved" | "rejected"
  >("all");
  const [selected, setSelected] = useState<AdminParticipantRow | null>(null);
  const [editing, setEditing] = useState<AdminParticipantRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editDepartment, setEditDepartment] = useState("");
  const [editDesignation, setEditDesignation] = useState("");
  const [removing, setRemoving] = useState<AdminParticipantRow | null>(null);
  const [activationInfo, setActivationInfo] = useState<{
    userId: string;
    name: string;
    email: string;
    url: string;
    isInitialActivation: boolean;
    tempPassword?: string;
  } | null>(null);
  const [tempPasswordInput, setTempPasswordInput] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isPending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    return participants.filter((p) => {
      if (filter !== "all" && p.approval_status !== filter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        p.display_name.toLowerCase().includes(q) ||
        (p.email ?? "").toLowerCase().includes(q) ||
        (p.department ?? "").toLowerCase().includes(q) ||
        (p.designation ?? "").toLowerCase().includes(q)
      );
    });
  }, [participants, filter, search]);

  const validParticipantIdSet = useMemo(
    () => new Set(participants.map((p) => p.id)),
    [participants]
  );

  const selectedIdSet = useMemo(
    () => new Set(selectedIds.filter((id) => validParticipantIdSet.has(id))),
    [selectedIds, validParticipantIdSet]
  );

  const visibleSelectedCount = useMemo(
    () => filtered.filter((p) => selectedIdSet.has(p.id)).length,
    [filtered, selectedIdSet]
  );

  const allVisibleSelected =
    filtered.length > 0 && visibleSelectedCount === filtered.length;

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleSelectAllVisible() {
    const visibleIds = filtered.map((p) => p.id);
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
      return;
    }
    setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
  }

  function handleDecision(id: string, status: "approved" | "rejected") {
    startTransition(async () => {
      const res = await updateParticipantStatusAction(id, status);
      if (res.ok) {
        toast.success(res.message);
      } else {
        toast.error(res.error || "Action failed.");
      }
    });
  }

  function handleBulkDecision(status: "approved" | "rejected") {
    const targetIds = Array.from(selectedIdSet);
    if (targetIds.length === 0) return;

    startTransition(async () => {
      const res = await bulkUpdateParticipantStatusAction(targetIds, status);
      if (res.ok) {
        toast.success(res.message);
        setSelectedIds([]);
      } else {
        toast.error(res.error || "Bulk update failed.");
      }
    });
  }

  function openEditModal(item: AdminParticipantRow) {
    setEditing(item);
    setEditName(item.display_name);
    setEditDepartment(item.department ?? "");
    setEditDesignation(item.designation ?? "");
  }

  function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    startTransition(async () => {
      const res = await adminUpdateParticipantProfileAction({
        eventId: editing.event_id,
        userId: editing.user_id,
        displayName: editName,
        department: editDepartment,
        designation: editDesignation,
      });
      if (res.ok) {
        toast.success(res.message || "Participant updated.");
        setEditing(null);
      } else {
        toast.error(res.error || "Failed to update participant.");
      }
    });
  }

  function handleConfirmRemove() {
    if (!removing) return;
    startTransition(async () => {
      const res = await adminRemoveParticipantAction({
        eventId: removing.event_id,
        userId: removing.user_id,
      });
      if (res.ok) {
        toast.success(res.message || "Participant removed.");
        setRemoving(null);
      } else {
        toast.error(res.error || "Could not remove participant.");
      }
    });
  }

  function handleGenerateActivationLink(item: AdminParticipantRow) {
    startTransition(async () => {
      const res = await adminGenerateParticipantActivationLinkAction(
        item.user_id
      );
      if (res.ok && res.activationUrl) {
        setTempPasswordInput("");
        setActivationInfo({
          userId: item.user_id,
          name: item.display_name,
          email: res.email ?? item.email ?? "",
          url: res.activationUrl,
          isInitialActivation: Boolean(res.isInitialActivation),
        });
      } else {
        toast.error(res.error || "Could not generate activation link.");
      }
    });
  }

  function handleSetTempPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!activationInfo) return;
    const trimmedPassword = tempPasswordInput.trim();
    startTransition(async () => {
      const res = await adminSetParticipantTempPasswordAction({
        userId: activationInfo.userId,
        tempPassword: trimmedPassword,
      });
      if (res.ok) {
        toast.success(res.message || "Temporary password updated.");
        setActivationInfo((prev) =>
          prev ? { ...prev, tempPassword: trimmedPassword } : prev
        );
        setTempPasswordInput("");
      } else {
        toast.error(res.error || "Could not set temporary password.");
      }
    });
  }

  async function handleCopyActivationUrl() {
    if (!activationInfo?.url) return;
    try {
      await navigator.clipboard.writeText(activationInfo.url);
      toast.success(`Copied link for ${activationInfo.name}`);
    } catch {
      toast.error("Unable to copy to clipboard.");
    }
  }

  return (
    <div className="space-y-4">
      <LoadingModal
        open={isPending}
        title="Updating Participant Records..."
        description="Syncing participant directory, approvals, and event eligibility."
      />
      {isLocked ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            Registration is closed or final allocation is locked. Participant
            additions, removals, and status approvals are frozen so pairings
            stay valid.
          </span>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Search by name, email, department, designation..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["all", "pending", "approved", "rejected"] as const).map((tab) => (
            <Button
              key={tab}
              size="sm"
              variant={filter === tab ? "default" : "outline"}
              onClick={() => setFilter(tab)}
              className="capitalize"
            >
              {tab}
            </Button>
          ))}
        </div>
      </div>

      {filtered.length > 0 && !isLocked ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-2.5">
          <label className="flex items-center gap-2.5 text-sm font-medium text-[#101827] cursor-pointer">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleSelectAllVisible}
              className="h-4 w-4 rounded border-gray-300 text-[#B91C31] focus:ring-[#B91C31]"
            />
            <span>
              Select all visible ({filtered.length})
              {selectedIdSet.size > 0
                ? ` • ${selectedIdSet.size} selected`
                : ""}
            </span>
          </label>

          {selectedIdSet.size > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="default"
                disabled={isPending}
                onClick={() => handleBulkDecision("approved")}
              >
                <Check className="h-3.5 w-3.5" />
                Approve Selected ({selectedIdSet.size})
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-red-700 border-red-200 hover:bg-red-50"
                disabled={isPending}
                onClick={() => handleBulkDecision("rejected")}
              >
                <X className="h-3.5 w-3.5" />
                Reject Selected ({selectedIdSet.size})
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={isPending}
                onClick={() => setSelectedIds([])}
              >
                Clear
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[#4B5563]">
            <Users className="mx-auto h-8 w-8 text-gray-300 mb-2" />
            No participants match the current filter.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {filtered.map((item) => (
            <Card key={item.id}>
              <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  {!isLocked ? (
                    <input
                      type="checkbox"
                      aria-label={`Select ${item.display_name}`}
                      checked={selectedIdSet.has(item.id)}
                      onChange={() => toggleSelect(item.id)}
                      className="h-4 w-4 shrink-0 rounded border-gray-300 text-[#B91C31] focus:ring-[#B91C31] cursor-pointer"
                    />
                  ) : null}
                  <Avatar className="h-10 w-10">
                    <AvatarImage
                      src={getAvatarUrl(item.avatar_url, item.display_name)}
                      alt={item.display_name}
                    />
                    <AvatarFallback>
                      {getInitials(item.display_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-[#101827] truncate">
                        {item.display_name}
                      </p>
                      <Badge
                        variant={
                          item.approval_status === "approved"
                            ? "success"
                            : item.approval_status === "rejected"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {item.approval_status}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#4B5563] truncate">
                      {item.email ? `${item.email} • ` : ""}
                      {item.department || "Engineering"}
                      {item.designation ? ` (${item.designation})` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelected(item)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Details
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openEditModal(item)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => handleGenerateActivationLink(item)}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Access / Password
                  </Button>
                  {item.approval_status !== "approved" ? (
                    <Button
                      size="sm"
                      variant="default"
                      disabled={isPending || isLocked}
                      onClick={() => handleDecision(item.id, "approved")}
                    >
                      {isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Approve
                    </Button>
                  ) : null}
                  {item.approval_status !== "rejected" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-amber-700 border-amber-200 hover:bg-amber-50"
                      disabled={isPending || isLocked}
                      onClick={() => handleDecision(item.id, "rejected")}
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  ) : null}
                  {!isLocked ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-red-700 border-red-200 hover:bg-red-50"
                      disabled={isPending}
                      onClick={() => setRemoving(item)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Details Modal */}
      <Dialog open={Boolean(selected)} onOpenChange={() => setSelected(null)}>
        <DialogContent>
          {selected ? (
            <>
              <DialogHeader>
                <DialogTitle>{selected.display_name}</DialogTitle>
                <DialogDescription>
                  Status: {selected.approval_status}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-sm">
                <div className="rounded-xl bg-[#F3F4F6] p-3">
                  <span className="text-xs font-semibold text-gray-500 block">
                    Email
                  </span>
                  <span className="font-medium text-[#101827] break-all">
                    {selected.email || "Not available"}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#F3F4F6] p-3">
                    <span className="text-xs font-semibold text-gray-500 block">
                      Department / Team
                    </span>
                    <span className="font-medium text-[#101827]">
                      {selected.department || "Engineering"}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#F3F4F6] p-3">
                    <span className="text-xs font-semibold text-gray-500 block">
                      Designation
                    </span>
                    <span className="font-medium text-[#101827]">
                      {selected.designation || "Not specified"}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-gray-500 pt-1">
                  <span>
                    Joined: {formatISTDateTime(selected.joined_at)}
                  </span>
                  {selected.approved_at ? (
                    <span>
                      Approved: {formatISTDateTime(selected.approved_at)}
                    </span>
                  ) : null}
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Edit Modal */}
      <Dialog open={Boolean(editing)} onOpenChange={() => setEditing(null)}>
        <DialogContent>
          {editing ? (
            <>
              <DialogHeader>
                <DialogTitle>Edit Participant Info</DialogTitle>
                <DialogDescription>
                  Update display name, department, or designation for{" "}
                  {editing.display_name}.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSaveEdit} className="space-y-4 pt-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-p-name">Display Name</Label>
                  <Input
                    id="edit-p-name"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-p-dept">Department</Label>
                  <Input
                    id="edit-p-dept"
                    value={editDepartment}
                    onChange={(e) => setEditDepartment(e.target.value)}
                    placeholder="Engineering"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-p-desig">Designation</Label>
                  <Input
                    id="edit-p-desig"
                    value={editDesignation}
                    onChange={(e) => setEditDesignation(e.target.value)}
                    placeholder="Senior Developer"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditing(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isPending}>
                    Save Changes
                  </Button>
                </div>
              </form>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Remove Confirmation Modal */}
      <Dialog open={Boolean(removing)} onOpenChange={() => setRemoving(null)}>
        <DialogContent>
          {removing ? (
            <>
              <DialogHeader>
                <DialogTitle>Remove Participant?</DialogTitle>
                <DialogDescription>
                  Are you sure you want to remove{" "}
                  <strong>{removing.display_name}</strong> from this event? Any
                  unconfirmed pairs generated earlier will also be cleared so
                  you can generate fresh pairs.
                </DialogDescription>
              </DialogHeader>
              <div className="flex justify-end gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setRemoving(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={isPending}
                  onClick={handleConfirmRemove}
                >
                  Confirm Remove
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Activation / Password Setup Link Modal */}
      <Dialog
        open={Boolean(activationInfo)}
        onOpenChange={() => setActivationInfo(null)}
      >
        <DialogContent>
          {activationInfo ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  {activationInfo.isInitialActivation
                    ? "Participant Activation Link"
                    : "Password Reset Link"}
                </DialogTitle>
                <DialogDescription>
                  {activationInfo.isInitialActivation
                    ? `${activationInfo.name} has not set a password yet. Share this personal link so they can activate their account and set a password before signing in.`
                    : `Share this one-time link with ${activationInfo.name} so they can reset their password.`}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 pt-2">
                <div className="rounded-xl bg-[#F3F4F6] p-3 text-xs">
                  <span className="block font-semibold text-gray-500">
                    Email
                  </span>
                  <span className="font-medium text-[#101827] break-all">
                    {activationInfo.email}
                  </span>
                </div>

                <form
                  onSubmit={handleSetTempPassword}
                  className="space-y-2 rounded-xl border border-gray-200 p-3"
                >
                  <Label htmlFor="participant-temp-pw" className="text-xs">
                    Set Temporary Password (Instant /login)
                  </Label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="participant-temp-pw"
                      type="text"
                      value={tempPasswordInput}
                      onChange={(e) => setTempPasswordInput(e.target.value)}
                      placeholder="Min 8 chars, letter & number"
                      disabled={isPending}
                      required
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={isPending}
                      className="shrink-0"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Set Password
                    </Button>
                  </div>
                  <p className="text-[11px] text-[#4B5563]">
                    Sets a temporary password so {activationInfo.name} can sign
                    in immediately on <code className="font-mono">/login</code>{" "}
                    and choose a personal password on first sign-in.
                  </p>
                  {activationInfo.tempPassword ? (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-900">
                      Temporary password ready:{" "}
                      <code className="font-mono font-bold">
                        {activationInfo.tempPassword}
                      </code>{" "}
                      — included automatically in Mail &amp; WhatsApp Drafts below.
                    </div>
                  ) : null}
                </form>

                <div className="rounded-xl bg-[#F3F4F6] p-3 text-xs">
                  <span className="mb-1 block font-semibold text-gray-500">
                    Or Share One-Time Activation / Reset Link
                  </span>
                  <p className="break-all font-mono text-[11px] text-[#101827]">
                    {activationInfo.url}
                  </p>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCopyActivationUrl}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Link
                  </Button>
                  <Button asChild variant="outline">
                    <Link
                      href={buildDraftPageHref("whatsapp", {
                        to: activationInfo.email,
                        name: activationInfo.name,
                        activationUrl: activationInfo.tempPassword
                          ? undefined
                          : activationInfo.url,
                        defaultPassword: activationInfo.tempPassword,
                      })}
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-emerald-700" />
                      Open in WhatsApp Drafts
                    </Link>
                  </Button>
                  <Button asChild>
                    <Link
                      href={buildDraftPageHref("mail", {
                        to: activationInfo.email,
                        name: activationInfo.name,
                        activationUrl: activationInfo.tempPassword
                          ? undefined
                          : activationInfo.url,
                        defaultPassword: activationInfo.tempPassword,
                      })}
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Open in Mail Drafts
                    </Link>
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
