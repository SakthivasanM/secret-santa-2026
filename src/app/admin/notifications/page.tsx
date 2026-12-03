import { Suspense } from "react";
import type { Metadata } from "next";
import { Bell } from "lucide-react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { fetchAdminNotificationsAndAudit } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";
import { AdminEventSwitcher } from "@/components/admin/AdminEventSwitcher";
import { AdminNotificationsConsole } from "@/components/admin/AdminNotificationsConsole";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import type { AdminParticipantRow } from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Admin Notifications",
};

async function AdminNotificationsContent() {
  await requireAdminUser();
  const [{ selectedEvent: activeEvent, events }, supabase] = await Promise.all([
    getAdminSelectedEvent(),
    createClient(),
  ]);

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Bell}
        title="No Active Event"
        description="Create an event first to send notifications and view audit logs."
        actionLabel="Create Event"
        actionHref="/admin/events"
      />
    );
  }

  const [{ notifications, auditLogs, migrationRequired }, { data: partRows }] =
    await Promise.all([
      fetchAdminNotificationsAndAudit(activeEvent.id),
      supabase.rpc("admin_get_participants", { p_event_id: activeEvent.id }),
    ]);

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Notifications &amp; Audit Logs
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Broadcast reminders, inspect participant notifications, and track
          workflow audit logs for{" "}
          <strong className="text-[#101827]">{activeEvent.name}</strong>.
        </p>
      </div>

      <SectionTabs
        tabs={[
          { href: "/admin/events", label: "Events" },
          { href: "/admin/settings", label: "Schedule & Settings" },
          { href: "/admin/notifications", label: "Broadcasts & Logs" },
        ]}
      />

      <AdminEventSwitcher
        events={events}
        selectedEventId={activeEvent.id}
        label="Notifications For"
      />

      <AdminNotificationsConsole
        eventId={activeEvent.id}
        eventName={activeEvent.name}
        participants={(Array.isArray(partRows)
          ? partRows
          : []) as AdminParticipantRow[]}
        notifications={notifications}
        auditLogs={auditLogs}
        migrationRequired={migrationRequired}
      />
    </div>
  );
}

export default function AdminNotificationsPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminNotificationsContent />
    </Suspense>
  );
}
