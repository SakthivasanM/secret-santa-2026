import "server-only";
import { createClient } from "@/lib/supabase/server";
import { sanitizeNotificationMessage } from "@/lib/utils";
import type {
  AdminNotificationOverviewRow,
  GameAuditLogRow,
  NotificationItem,
} from "@/lib/types/database";

function isMissingNotificationRpc(
  error: { code?: string; message?: string } | null
): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  return (
    code === "PGRST202" ||
    code === "42883" ||
    code === "42P01" ||
    msg.includes("could not find the function") ||
    msg.includes("does not exist")
  );
}

export async function fetchMyNotifications(
  eventId?: string | null,
  limit: number = 60
): Promise<{
  notifications: NotificationItem[];
  unreadCount: number;
  migrationRequired: boolean;
  error: string | null;
}> {
  const supabase = await createClient();
  const [
    { data: rows, error: listErr },
    { data: unreadCount, error: countErr },
  ] = await Promise.all([
    supabase.rpc("get_my_notifications", {
      p_event_id: eventId ?? null,
      p_limit: limit,
    }),
    supabase.rpc("get_unread_notification_count", {
      p_event_id: eventId ?? null,
    }),
  ]);

  const anyErr = listErr || countErr;
  if (anyErr && isMissingNotificationRpc(anyErr)) {
    return {
      notifications: [],
      unreadCount: 0,
      migrationRequired: true,
      error: null,
    };
  }

  const notifications = (
    (Array.isArray(rows) ? rows : []) as NotificationItem[]
  ).map((item) => ({
    ...item,
    message: sanitizeNotificationMessage(item.type, item.message),
  }));

  return {
    notifications,
    unreadCount: typeof unreadCount === "number" ? unreadCount : 0,
    migrationRequired: false,
    error: anyErr?.message ?? null,
  };
}

export async function fetchUnreadNotificationCount(
  eventId?: string | null
): Promise<number> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc(
      "get_unread_notification_count",
      { p_event_id: eventId ?? null }
    );
    if (error || typeof data !== "number") return 0;
    return data;
  } catch {
    return 0;
  }
}

export async function fetchAdminNotificationsAndAudit(
  eventId: string,
  limit: number = 100
): Promise<{
  notifications: AdminNotificationOverviewRow[];
  auditLogs: GameAuditLogRow[];
  migrationRequired: boolean;
  error: string | null;
}> {
  const supabase = await createClient();
  const [
    { data: notifRows, error: notifErr },
    { data: logRows, error: logErr },
  ] = await Promise.all([
    supabase.rpc("admin_get_notification_overview", {
      p_event_id: eventId,
      p_limit: limit,
    }),
    supabase.rpc("admin_get_audit_logs", {
      p_event_id: eventId,
      p_limit: limit,
    }),
  ]);

  const anyErr = notifErr || logErr;
  if (anyErr && isMissingNotificationRpc(anyErr)) {
    return {
      notifications: [],
      auditLogs: [],
      migrationRequired: true,
      error: null,
    };
  }

  return {
    notifications: (Array.isArray(notifRows)
      ? notifRows
      : []) as AdminNotificationOverviewRow[],
    auditLogs: (Array.isArray(logRows) ? logRows : []) as GameAuditLogRow[],
    migrationRequired: false,
    error: anyErr?.message ?? null,
  };
}
