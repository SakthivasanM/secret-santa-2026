import { Suspense } from "react";
import type { Metadata } from "next";
import { Shuffle } from "lucide-react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { fetchAdminAssignments } from "@/lib/admin-assignments";
import { createClient } from "@/lib/supabase/server";
import { AdminEventSwitcher } from "@/components/admin/AdminEventSwitcher";
import { AllocationControls } from "@/components/admin/AllocationControls";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import {
  hasEventAssignments,
  isEventRevealed,
  type AdminAssignmentRow,
  type AdminEventStats,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Secret Santa Allocation",
};

async function AdminAllocationContent() {
  await requireAdminUser();
  const { selectedEvent: activeEvent, events } = await getAdminSelectedEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Shuffle}
        title="No Active Event"
        description="Create an event first before allocating Secret Santa pairs."
        actionLabel="Create Event"
        actionHref="/admin/events"
      />
    );
  }

  const supabase = await createClient();
  const { data: statsRaw, error } = await supabase.rpc(
    "get_admin_event_stats",
    {
      p_event_id: activeEvent.id,
    }
  );

  const stats = (statsRaw as AdminEventStats) ?? {
    approved_participants: 0,
    pending_participants: 0,
    assignments_count: 0,
  };

  const assignmentsGenerated =
    (stats.assignments_count ?? 0) > 0 || hasEventAssignments(activeEvent);

  let assignments: AdminAssignmentRow[] = [];
  let assignmentsError: string | null = null;
  if (assignmentsGenerated) {
    const res = await fetchAdminAssignments(activeEvent.id);
    assignments = res.assignments;
    assignmentsError = res.error;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Secret Santa Allocation
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Manage pairings and execute the Secret Santa draw for{" "}
          <span className="font-semibold text-[#101827]">
            {activeEvent.name}
          </span>
          .
        </p>
      </div>

      <AdminEventSwitcher
        events={events}
        selectedEventId={activeEvent.id}
        label="Managing Allocation For"
      />

      {error || assignmentsError ? (
        <QueryErrorAlert
          title="Unable to Load Allocation Data"
          message={error?.message || assignmentsError || "Unknown error"}
        />
      ) : null}

      <AllocationControls
        key={activeEvent.id}
        eventId={activeEvent.id}
        approvedCount={stats.approved_participants ?? 0}
        pendingCount={stats.pending_participants ?? 0}
        participantsLocked={!activeEvent.registration_open}
        assignmentsGenerated={assignmentsGenerated}
        isRevealed={isEventRevealed(activeEvent)}
        assignments={assignments}
      />
    </div>
  );
}

export default function AdminAllocationPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminAllocationContent />
    </Suspense>
  );
}
