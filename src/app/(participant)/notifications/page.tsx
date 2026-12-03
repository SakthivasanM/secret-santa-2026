import { Suspense } from "react";
import type { Metadata } from "next";
import {
  getParticipantEventContext,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { fetchMyNotifications } from "@/lib/notifications";
import { NotificationsInbox } from "@/components/participant/NotificationsInbox";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";

export const metadata: Metadata = {
  title: "Notifications",
};

async function ParticipantNotificationsContent() {
  const auth = await requireAuthenticatedUser();
  const { activeEvent } = await getParticipantEventContext(auth.userId);
  const { notifications, unreadCount, migrationRequired, error } =
    await fetchMyNotifications(activeEvent?.id ?? null);

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Notifications
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Stay up to date across every stage of Secret Santa 2026.
        </p>
      </div>

      {error ? (
        <QueryErrorAlert title="Unable to Load Notifications" message={error} />
      ) : null}

      <NotificationsInbox
        eventId={activeEvent?.id ?? null}
        notifications={notifications}
        unreadCount={unreadCount}
        migrationRequired={migrationRequired}
      />
    </div>
  );
}

export default function ParticipantNotificationsPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ParticipantNotificationsContent />
    </Suspense>
  );
}
