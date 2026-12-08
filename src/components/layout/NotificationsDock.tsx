"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  BellRing,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/lib/actions/game-flow";
import { createClient as createBrowserSupabaseClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn, formatISTDateTime, sanitizeNotificationMessage } from "@/lib/utils";
import type { NotificationItem } from "@/lib/types/database";

const DISMISSED_STORAGE_KEY = "ss26_dismissed_notif_cards_v1";
const DISMISSED_CHANGE_EVENT = "ss26_dismissed_notif_change";

function parseDismissedIds(raw: string): Set<string> {
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function subscribeDismissedStorage(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  window.addEventListener(DISMISSED_CHANGE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(DISMISSED_CHANGE_EVENT, handler);
  };
}

function getDismissedClientSnapshot(): string {
  if (typeof window === "undefined") return "SSR";
  try {
    return window.sessionStorage.getItem(DISMISSED_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function getDismissedServerSnapshot(): string {
  return "SSR";
}

function addDismissedId(id: string) {
  if (typeof window === "undefined") return;
  try {
    const current = parseDismissedIds(
      window.sessionStorage.getItem(DISMISSED_STORAGE_KEY) ?? ""
    );
    current.add(id);
    window.sessionStorage.setItem(
      DISMISSED_STORAGE_KEY,
      JSON.stringify(Array.from(current).slice(-100))
    );
    window.dispatchEvent(new Event(DISMISSED_CHANGE_EVENT));
  } catch {
    // Ignore storage errors (e.g., private mode restrictions)
  }
}

export function useLiveNotifications({
  initialNotifications,
  initialUnreadCount,
  eventId,
}: {
  initialNotifications: NotificationItem[];
  initialUnreadCount: number;
  eventId?: string | null;
}) {
  const router = useRouter();
  const [polledState, setPolledState] = useState<{
    serverRef: NotificationItem[];
    eventId: string | null;
    notifications: NotificationItem[];
    unreadCount: number;
  } | null>(null);
  const [optimisticReadIds, setOptimisticReadIds] = useState<Set<string>>(
    () => new Set()
  );
  const [optimisticAllReadRef, setOptimisticAllReadRef] = useState<
    NotificationItem[] | null
  >(null);
  const [isPending, startTransition] = useTransition();

  const baseNotifications =
    polledState &&
    polledState.serverRef === initialNotifications &&
    polledState.eventId === (eventId ?? null)
      ? polledState.notifications
      : initialNotifications;

  const baseUnreadCount =
    polledState &&
    polledState.serverRef === initialNotifications &&
    polledState.eventId === (eventId ?? null)
      ? polledState.unreadCount
      : initialUnreadCount;

  const allReadActive = optimisticAllReadRef === initialNotifications;

  const notifications = useMemo(
    () =>
      baseNotifications.map((n) =>
        allReadActive || optimisticReadIds.has(n.id)
          ? { ...n, is_read: true }
          : n
      ),
    [allReadActive, baseNotifications, optimisticReadIds]
  );

  const unreadCount = useMemo(() => {
    if (allReadActive) return 0;
    const optimisticHiddenCount = baseNotifications.filter(
      (n) => !n.is_read && optimisticReadIds.has(n.id)
    ).length;
    return Math.max(0, baseUnreadCount - optimisticHiddenCount);
  }, [allReadActive, baseNotifications, baseUnreadCount, optimisticReadIds]);

  const refreshFromClient = useCallback(async () => {
    try {
      const supabase = createBrowserSupabaseClient();
      const [
        { data: rows, error: listErr },
        { data: countData, error: countErr },
      ] = await Promise.all([
        supabase.rpc("get_my_notifications", {
          p_event_id: eventId ?? null,
          p_limit: 15,
        }),
        supabase.rpc("get_unread_notification_count", {
          p_event_id: eventId ?? null,
        }),
      ]);
      if (!listErr && Array.isArray(rows)) {
        setPolledState({
          serverRef: initialNotifications,
          eventId: eventId ?? null,
          notifications: rows as NotificationItem[],
          unreadCount:
            !countErr && typeof countData === "number"
              ? countData
              : (rows as NotificationItem[]).filter((r) => !r.is_read).length,
        });
      }
    } catch {
      // Skip polling if client credentials are not available
    }
  }, [eventId, initialNotifications]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void refreshFromClient();
    }, 25000);
    const onFocus = () => {
      void refreshFromClient();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshFromClient]);

  const markOneRead = useCallback(
    (notificationId: string) => {
      setOptimisticReadIds((prev) => {
        const next = new Set(prev);
        next.add(notificationId);
        return next;
      });

      startTransition(async () => {
        const res = await markNotificationReadAction(notificationId);
        if (!res.ok) {
          setOptimisticReadIds((prev) => {
            const next = new Set(prev);
            next.delete(notificationId);
            return next;
          });
          toast.error(res.error || "Could not mark notification as read.");
          return;
        }
        router.refresh();
      });
    },
    [router]
  );

  const markAllRead = useCallback(() => {
    setOptimisticAllReadRef(initialNotifications);

    startTransition(async () => {
      const res = await markAllNotificationsReadAction(eventId ?? null);
      if (!res.ok) {
        setOptimisticAllReadRef(null);
        toast.error(res.error || "Could not mark all notifications as read.");
        return;
      }
      toast.success(res.message || "All notifications marked as read.");
      router.refresh();
    });
  }, [eventId, initialNotifications, router]);

  return {
    notifications,
    unreadCount,
    isPending,
    markOneRead,
    markAllRead,
  };
}

export function HeaderNotificationBell({
  notifications,
  unreadCount,
  isPending,
  allNotificationsHref,
  onMarkOneRead,
  onMarkAllRead,
}: {
  notifications: NotificationItem[];
  unreadCount: number;
  isPending: boolean;
  allNotificationsHref: string;
  onMarkOneRead: (id: string) => void;
  onMarkAllRead: () => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const badgeLabel = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications"
        }
        className={cn(
          "relative flex h-9 w-9 items-center justify-center rounded-full border transition-colors",
          open
            ? "border-[#B91C31]/40 bg-[#B91C31]/10 text-[#B91C31]"
            : "border-[#101827]/12 bg-white text-[#101827] hover:bg-[#F3F4F6]"
        )}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B91C31] px-1 text-[10px] font-bold leading-none text-white shadow-sm ring-2 ring-white">
            {badgeLabel}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Recent notifications"
          className="fixed inset-x-3 top-[4.25rem] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 overflow-hidden rounded-2xl border border-[#101827]/12 bg-white shadow-2xl z-50 animate-fade-up"
        >
          <div className="h-1 w-full bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />

          <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <BellRing className="h-4 w-4 shrink-0 text-[#B91C31]" />
              <span className="text-sm font-bold text-[#101827]">
                Notifications
              </span>
              {unreadCount > 0 ? (
                <Badge variant="gold" className="text-[10px]">
                  {unreadCount} New
                </Badge>
              ) : null}
            </div>
            {unreadCount > 0 ? (
              <button
                type="button"
                disabled={isPending}
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#B91C31] hover:bg-[#B91C31]/10 transition-colors disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            ) : null}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-gray-100">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center space-y-1.5">
                <Sparkles className="mx-auto h-6 w-6 text-[#D6A84B]" />
                <p className="text-xs font-semibold text-[#101827]">
                  You&apos;re all caught up!
                </p>
                <p className="text-[11px] text-[#4B5563]">
                  New updates for guesses, reveals, dares, and gifts will appear
                  here.
                </p>
              </div>
            ) : (
              notifications.slice(0, 8).map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    "px-4 py-3 transition-colors",
                    !item.is_read ? "bg-[#FFFDF7]" : "bg-white hover:bg-gray-50/70"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        {!item.is_read ? (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#B91C31]" />
                        ) : null}
                        <p className="text-xs font-bold text-[#101827] leading-snug">
                          {item.title}
                        </p>
                      </div>
                      <p className="text-xs text-[#4B5563] leading-relaxed">
                        {sanitizeNotificationMessage(item.type, item.message)}
                      </p>
                      <p className="text-[10px] text-gray-400">
                        {formatISTDateTime(item.created_at)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-end gap-2">
                    {!item.is_read ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => onMarkOneRead(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#4B5563] hover:bg-gray-100 hover:text-[#101827] transition-colors"
                      >
                        <Check className="h-3 w-3" />
                        Mark read
                      </button>
                    ) : null}
                    {item.action_url ? (
                      <Link
                        href={item.action_url}
                        onClick={() => {
                          if (!item.is_read) onMarkOneRead(item.id);
                          setOpen(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#101827]/12 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#101827] hover:border-[#B91C31]/40 hover:text-[#B91C31] transition-colors"
                      >
                        Open
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-gray-100 bg-[#F9FAFB] px-4 py-2.5 text-center">
            <Link
              href={allNotificationsHref}
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C31] hover:underline"
            >
              View all notifications
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function BottomRightNotificationCard({
  notifications,
  isPending,
  onMarkOneRead,
}: {
  notifications: NotificationItem[];
  isPending: boolean;
  onMarkOneRead: (id: string) => void;
}) {
  const dismissedRaw = useSyncExternalStore(
    subscribeDismissedStorage,
    getDismissedClientSnapshot,
    getDismissedServerSnapshot
  );
  const [activeIndex, setActiveIndex] = useState(0);

  const dismissedIds = useMemo(
    () =>
      dismissedRaw === "SSR" ? new Set<string>() : parseDismissedIds(dismissedRaw),
    [dismissedRaw]
  );

  const visibleUnread = useMemo(
    () =>
      notifications.filter(
        (item) => !item.is_read && !dismissedIds.has(item.id)
      ),
    [notifications, dismissedIds]
  );

  if (dismissedRaw === "SSR" || visibleUnread.length === 0) {
    return null;
  }

  const safeIndex = activeIndex % visibleUnread.length;
  const current = visibleUnread[safeIndex];
  if (!current) return null;

  return (
    <aside
      aria-label="Latest notification"
      className="fixed bottom-4 right-4 z-40 w-[calc(100vw-2rem)] max-w-sm sm:bottom-6 sm:right-6 animate-fade-up"
    >
      <div className="overflow-hidden rounded-2xl border border-[#D6A84B]/50 bg-white shadow-[0_20px_50px_-12px_rgba(16,24,39,0.35)]">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />

        <div className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#B91C31]/10 text-[#B91C31]">
                <BellRing className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="gold" className="text-[10px]">
                    New Notification
                  </Badge>
                  {visibleUnread.length > 1 ? (
                    <span className="text-[11px] font-medium text-[#4B5563]">
                      {safeIndex + 1} of {visibleUnread.length}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => addDismissedId(current.id)}
              aria-label="Dismiss notification card"
              className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-[#101827] transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-1">
            <h3 className="text-sm font-bold text-[#101827] leading-snug">
              {current.title}
            </h3>
            <p className="text-xs text-[#4B5563] leading-relaxed">
              {sanitizeNotificationMessage(current.type, current.message)}
            </p>
            <p className="text-[11px] text-gray-400">
              {formatISTDateTime(current.created_at)}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            {visibleUnread.length > 1 ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex(
                      safeIndex === 0 ? visibleUnread.length - 1 : safeIndex - 1
                    )
                  }
                  aria-label="Previous notification"
                  className="rounded-lg border border-gray-200 p-1 text-[#4B5563] hover:bg-gray-100 hover:text-[#101827] transition-colors"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((safeIndex + 1) % visibleUnread.length)
                  }
                  aria-label="Next notification"
                  className="rounded-lg border border-gray-200 p-1 text-[#4B5563] hover:bg-gray-100 hover:text-[#101827] transition-colors"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isPending}
                onClick={() => onMarkOneRead(current.id)}
                className="h-8 px-2.5 text-xs"
              >
                <Check className="h-3.5 w-3.5" />
                Mark Read
              </Button>
              {current.action_url ? (
                <Button
                  asChild
                  size="sm"
                  variant="default"
                  className="h-8 px-3 text-xs"
                  onClick={() => onMarkOneRead(current.id)}
                >
                  <Link href={current.action_url}>
                    Open
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
