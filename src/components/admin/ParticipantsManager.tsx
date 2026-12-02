"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Search,
  Check,
  X,
  Eye,
  Loader2,
  Users,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import {
  bulkUpdateParticipantStatusAction,
  updateParticipantStatusAction,
} from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  const [filter, setFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [selected, setSelected] = useState<AdminParticipantRow | null>(null);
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
        (p.department ?? "").toLowerCase().includes(q)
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
    const ids = Array.from(selectedIdSet);
    if (ids.length === 0) return;
    startTransition(async () => {
      const res = await bulkUpdateParticipantStatusAction(ids, status);
      if (res.ok) {
        toast.success(res.message);
        setSelectedIds([]);
      } else {
        toast.error(res.error || "Bulk action failed.");
      }
    });
  }

  return (
    <div className="space-y-4">
      <LoadingModal
        open={isPending}
        title="Updating Participant Status..."
        description="Applying your approval decision securely."
      />
      {isLocked ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-medium text-amber-900">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            Secret Santa assignments have already been generated, so participant
            approvals are permanently locked.
          </span>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-gray-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or team..."
            className="pl-10"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(["all", "pending", "approved", "rejected"] as const).map((tab) => (
            <Button
              key={tab}
              size="sm"
              variant={filter === tab ? "navy" : "outline"}
              onClick={() => setFilter(tab)}
              className="capitalize"
            >
              {tab}
            </Button>
          ))}
        </div>
      </div>

      {!isLocked && filtered.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-xs">
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm font-medium text-[#101827] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
                disabled={isPending}
                aria-label="Select all visible participants"
                className="h-4 w-4 rounded border-gray-300 accent-[#B91C31] cursor-pointer disabled:cursor-not-allowed"
              />
              <span>Select all ({filtered.length})</span>
            </label>
            {selectedIdSet.size > 0 ? (
              <span className="text-xs font-medium text-[#4B5563]">
                {selectedIdSet.size} selected
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedIdSet.size > 0 ? (
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => setSelectedIds([])}
              >
                Clear
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="default"
              disabled={isPending || selectedIdSet.size === 0}
              onClick={() => handleBulkDecision("approved")}
            >
              {isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              Approve Selected ({selectedIdSet.size})
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="text-red-700 border-red-200 hover:bg-red-50"
              disabled={isPending || selectedIdSet.size === 0}
              onClick={() => handleBulkDecision("rejected")}
            >
              <X className="h-3.5 w-3.5" />
              Reject Selected ({selectedIdSet.size})
            </Button>
          </div>
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Users className="h-9 w-9 text-gray-400 mb-2" />
            <p className="font-semibold text-[#101827]">
              No matching participants found
            </p>
            <p className="text-xs text-[#4B5563] mt-1">
              Share invitation codes so team members can register and join.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {filtered.map((item) => (
            <Card key={item.id}>
              <CardContent className="p-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3.5 min-w-0">
                  {!isLocked ? (
                    <input
                      type="checkbox"
                      checked={selectedIdSet.has(item.id)}
                      onChange={() => toggleSelect(item.id)}
                      disabled={isPending}
                      aria-label={`Select ${item.display_name}`}
                      className="h-4 w-4 shrink-0 rounded border-gray-300 accent-[#B91C31] cursor-pointer disabled:cursor-not-allowed"
                    />
                  ) : null}
                  <Avatar className="h-11 w-11">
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
                      {item.department || "Engineering"} • Points: {item.total_points}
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
                      className="text-red-700 border-red-200 hover:bg-red-50"
                      disabled={isPending || isLocked}
                      onClick={() => handleDecision(item.id, "rejected")}
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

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
                <div className="rounded-xl bg-[#F3F4F6] p-3">
                  <span className="text-xs font-semibold text-gray-500 block">
                    Department / Team
                  </span>
                  <span className="font-medium text-[#101827]">
                    {selected.department || "Engineering"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-gray-500 pt-1">
                  <span>Points: {selected.total_points}</span>
                  <span>Joined: {formatISTDateTime(selected.joined_at)}</span>
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
