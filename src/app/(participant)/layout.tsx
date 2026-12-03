import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getParticipantEventContext, requireAuthenticatedUser } from "@/lib/auth";
import { fetchMyNotifications } from "@/lib/notifications";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { isEventRevealed } from "@/lib/types/database";

async function ParticipantLayoutInner({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await requireAuthenticatedUser();
  if (auth.mustChangePassword) {
    redirect("/change-password");
  }
  const { activeEvent, participant, memberships, openEvents } =
    await getParticipantEventContext(auth.userId);
  const { notifications, unreadCount } = await fetchMyNotifications(
    memberships.length > 0 ? activeEvent?.id ?? null : null,
    15
  );

  const joinedEventIds = new Set(memberships.map((m) => m.event.id));
  const canJoinAnotherEvent = openEvents.some((ev) => !joinedEventIds.has(ev.id));

  return (
    <DashboardShell
      profile={auth.profile}
      email={auth.email}
      mode="participant"
      eventTitle={memberships.length > 0 ? activeEvent?.name ?? null : null}
      events={memberships.map((m) => ({
        id: m.event.id,
        name: m.event.name,
      }))}
      selectedEventId={memberships.length > 0 ? activeEvent?.id ?? null : null}
      participantStatus={participant?.approval_status ?? "none"}
      isRevealed={Boolean(activeEvent && isEventRevealed(activeEvent))}
      unreadNotifications={unreadCount}
      notifications={notifications}
      canJoinAnotherEvent={canJoinAnotherEvent}
    >
      {children}
    </DashboardShell>
  );
}

export default function ParticipantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F3F4F6] p-6 sm:p-10">
          <div className="mx-auto max-w-6xl">
            <DashboardSkeleton />
          </div>
        </div>
      }
    >
      <ParticipantLayoutInner>{children}</ParticipantLayoutInner>
    </Suspense>
  );
}
