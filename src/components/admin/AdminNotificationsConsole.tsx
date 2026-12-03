"use client";

import { useActionState, useEffect, useState } from "react";
import { Bell, Send, ShieldCheck, Loader2, ScrollText } from "lucide-react";
import { toast } from "sonner";
import { adminSendNotificationAction } from "@/lib/actions/game-flow";
import type { SimpleActionResult } from "@/lib/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatISTDateTime } from "@/lib/utils";
import type {
  AdminNotificationOverviewRow,
  AdminParticipantRow,
  GameAuditLogRow,
} from "@/lib/types/database";

const initialState: SimpleActionResult = { ok: false };

export function AdminNotificationsConsole({
  eventId,
  eventName,
  participants,
  notifications,
  auditLogs,
  migrationRequired,
}: {
  eventId: string;
  eventName: string;
  participants: AdminParticipantRow[];
  notifications: AdminNotificationOverviewRow[];
  auditLogs: GameAuditLogRow[];
  migrationRequired: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    adminSendNotificationAction,
    initialState
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const approvedParticipants = participants.filter(
    (p) => p.approval_status === "approved"
  );

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) {
      toast.success(state.message);
    }
  }, [state]);

  function toggleRecipient(userId: string) {
    setSelectedIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  }

  return (
    <div className="space-y-6">
      {migrationRequired ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Run migration <code>0014_secret_santa_redesign_workflow.sql</code> in
          Supabase SQL Editor to activate persistent notifications &amp; audit
          logging.
        </div>
      ) : null}

      {/* Announcement Composer */}
      <Card className="border-[#D6A84B]/35">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Send className="h-5 w-5 text-[#B91C31]" />
            Send In-App Notification
          </CardTitle>
          <CardDescription>
            Send an announcement to all approved participants in{" "}
            <strong>{eventName}</strong>, or pick specific members below.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="space-y-4">
            <input type="hidden" name="eventId" value={eventId} />
            <input type="hidden" name="actionUrl" value="/dashboard" />
            {selectedIds.map((id) => (
              <input key={id} type="hidden" name="recipientIds" value={id} />
            ))}

            <div className="space-y-1.5">
              <Label htmlFor="notif-title">Notification Title</Label>
              <Input
                id="notif-title"
                name="title"
                placeholder="e.g., Reminder: Submit Find Your Secret Santa by 3 PM IST!"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="notif-msg">Message</Label>
              <Textarea
                id="notif-msg"
                name="message"
                rows={3}
                placeholder="Write a helpful reminder or ceremony update..."
                required
              />
            </div>

            {approvedParticipants.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs uppercase text-gray-500">
                    Recipients (
                    {selectedIds.length === 0
                      ? `All ${approvedParticipants.length} approved`
                      : `${selectedIds.length} selected`}
                    )
                  </Label>
                  {selectedIds.length > 0 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setSelectedIds([])}
                    >
                      Select All
                    </Button>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {approvedParticipants.map((p) => {
                    const checked = selectedIds.includes(p.user_id);
                    return (
                      <button
                        key={p.user_id}
                        type="button"
                        onClick={() => toggleRecipient(p.user_id)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          checked
                            ? "border-[#B91C31] bg-[#B91C31] text-white"
                            : "border-gray-200 bg-[#F9FAFB] text-[#101827] hover:bg-gray-100"
                        }`}
                      >
                        {p.display_name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Send Notification
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Notifications Feed */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="h-4 w-4 text-[#B91C31]" />
              Dispatched Notifications ({notifications.length})
            </CardTitle>
            <CardDescription>
              Real-time game alerts and organizer announcements.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-[520px] overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="text-sm text-[#4B5563]">
                No notifications dispatched for this event yet.
              </p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-gray-200 bg-[#F9FAFB] p-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#101827]">{n.title}</span>
                    <Badge variant={n.is_read ? "outline" : "gold"}>
                      {n.is_read ? "Read" : "Unread"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-[#4B5563]">{n.message}</p>
                  <p className="mt-1.5 text-[11px] text-gray-500">
                    To: {n.recipient_name || "Participant"} •{" "}
                    {formatISTDateTime(n.created_at)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Game Audit Trail */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ScrollText className="h-4 w-4 text-[#B91C31]" />
              Game &amp; Security Audit Log ({auditLogs.length})
            </CardTitle>
            <CardDescription>
              Authoritative history of pair locks, resets, global reveal, dare
              decisions, and confirmations.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-[520px] overflow-y-auto">
            {auditLogs.length === 0 ? (
              <p className="text-sm text-[#4B5563]">
                No audit events recorded yet.
              </p>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-gray-200 bg-white p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#101827] uppercase tracking-wide">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      {log.action.replace(/_/g, " ")}
                    </span>
                    <span className="text-[11px] text-gray-500">
                      {formatISTDateTime(log.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-[#4B5563]">
                    Actor: {log.actor_name || "System"}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
