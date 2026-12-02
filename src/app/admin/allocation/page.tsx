import { Suspense } from "react";
import type { Metadata } from "next";
import { Shuffle } from "lucide-react";
import { getActiveEvent, requireAdminUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AllocationControls } from "@/components/admin/AllocationControls";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import {
  hasEventAssignments,
  type AdminEventStats,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Secret Santa Allocation",
};

async function AdminAllocationContent() {
  await requireAdminUser();
  const activeEvent = await getActiveEvent();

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
          Close registrations and execute the atomic server-side pairing for{" "}
          <span className="font-semibold text-[#101827]">
            {activeEvent.name}
          </span>
          .
        </p>
      </div>

      {error ? (
        <QueryErrorAlert
          title="Unable to Load Allocation Counts"
          message={error.message}
        />
      ) : null}

      <AllocationControls
        eventId={activeEvent.id}
        approvedCount={stats.approved_participants ?? 0}
        pendingCount={stats.pending_participants ?? 0}
        participantsLocked={!activeEvent.registration_open}
        assignmentsGenerated={assignmentsGenerated}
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
