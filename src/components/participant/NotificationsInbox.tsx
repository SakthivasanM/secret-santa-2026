"use client";

import { useTransition } from "react";
import Link from "next/link";
import { Bell, CheckCheck, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/lib/actions/game-flow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatISTDateTime, sanitizeNotificationMessage } from "@/lib/utils";
import type { NotificationItem } from "@/lib/types/database";

export function NotificationsInbox({
  eventId,
  notifications,
  unreadCount,
  migrationRequired,
}: {
  eventId: string | null;
  notifications: NotificationItem[];
  unreadCount: number;
  migrationRequired: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  function handleMarkAll() {
    startTransition(async () => {
      const res = await markAllNotificationsReadAction(eventId);
      if (res.ok) toast.success(res.message || "Marked all as read.");
      else toast.error(res.error || "Could not update notifications.");
    });
  }

  function handleMarkOne(id: string) {
    startTransition(async () => {
      await markNotificationReadAction(id);
    });
  }

  return (
    <div className="space-y-5">
      {migrationRequired ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Database migration <code>0014_secret_santa_redesign_workflow.sql</code>{" "}
          enables persistent in-app notifications.
        </div>
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-[#B91C31]" />
              Your Notification Inbox
              {unreadCount > 0 ? (
                <Badge variant="gold">{unreadCount} Unread</Badge>
              ) : null}
            </CardTitle>
            <CardDescription>
              Real-time alerts for approvals, Challenge 1 unlock, reveal, dares,
              and gift updates.
            </CardDescription>
          </div>
          {unreadCount > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isPending}
              onClick={handleMarkAll}
            >
              <CheckCheck className="h-4 w-4" />
              Mark All as Read
            </Button>
          ) : null}
        </CardHeader>

        <CardContent className="space-y-3">
          {notifications.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#4B5563]">
              You have no notifications yet. Check back as your event
              progresses!
            </p>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border p-4 transition-colors ${
                  item.is_read
                    ? "border-gray-200 bg-white"
                    : "border-[#D6A84B]/50 bg-[#FFFDF7]"
                }`}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[#101827]">
                        {item.title}
                      </span>
                      {!item.is_read ? <Badge variant="gold">New</Badge> : null}
                    </div>
                    <p className="text-sm text-[#4B5563]">
                      {sanitizeNotificationMessage(item.type, item.message)}
                    </p>
                    <p className="text-[11px] text-gray-500">
                      {formatISTDateTime(item.created_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!item.is_read ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isPending}
                        onClick={() => handleMarkOne(item.id)}
                      >
                        Mark Read
                      </Button>
                    ) : null}
                    {item.action_url ? (
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (!item.is_read) handleMarkOne(item.id);
                        }}
                      >
                        <Link href={item.action_url}>
                          Open
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
