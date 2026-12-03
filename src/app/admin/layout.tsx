import { Suspense } from "react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { fetchMyNotifications } from "@/lib/notifications";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";

async function AdminLayoutInner({ children }: { children: React.ReactNode }) {
  const admin = await requireAdminUser();
  const { selectedEvent, events } = await getAdminSelectedEvent();
  const { notifications, unreadCount } = await fetchMyNotifications(
    selectedEvent?.id ?? null,
    15
  );

  return (
    <DashboardShell
      profile={admin.profile}
      email={admin.email}
      mode="admin"
      eventTitle={selectedEvent?.name ?? null}
      events={events.map((ev) => ({ id: ev.id, name: ev.name }))}
      selectedEventId={selectedEvent?.id ?? null}
      unreadNotifications={unreadCount}
      notifications={notifications}
    >
      {children}
    </DashboardShell>
  );
}

export default function AdminLayout({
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
      <AdminLayoutInner>{children}</AdminLayoutInner>
    </Suspense>
  );
}
