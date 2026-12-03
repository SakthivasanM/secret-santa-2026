import { Suspense } from "react";
import type { Metadata } from "next";
import { SlidersHorizontal } from "lucide-react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { fetchAdminChallenge1Progress } from "@/lib/game-flow";
import { AdminEventSwitcher } from "@/components/admin/AdminEventSwitcher";
import { RevealSettingsForm } from "@/components/admin/RevealSettingsForm";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { isAllocationLocked } from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Reveal & Settings",
};

async function AdminSettingsContent() {
  await requireAdminUser();
  const { selectedEvent: activeEvent, events } = await getAdminSelectedEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={SlidersHorizontal}
        title="No Active Event"
        description="Create an event first to configure reveal dates and event settings."
        actionLabel="Create Event"
        actionHref="/admin/events"
      />
    );
  }

  const ch1Res = await fetchAdminChallenge1Progress(activeEvent.id);

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Reveal Management &amp; Settings
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Configure Asia/Kolkata reveal timing and run the admin-controlled
          global reveal for{" "}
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
        label="Configuring Settings For"
      />

      <RevealSettingsForm
        key={activeEvent.id}
        event={activeEvent}
        allocationLocked={isAllocationLocked(activeEvent)}
        challenge1Completed={ch1Res.allCompleted}
        challenge1PendingCount={ch1Res.pendingCount}
        challenge1TotalCount={ch1Res.totalApproved}
      />
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminSettingsContent />
    </Suspense>
  );
}
