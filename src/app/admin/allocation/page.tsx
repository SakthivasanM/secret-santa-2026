import { Suspense } from "react";
import type { Metadata } from "next";
import { Shuffle } from "lucide-react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { fetchAdminAssignments } from "@/lib/admin-assignments";
import {
  fetchAdminChallenge1Progress,
  fetchAdminGameFlow,
} from "@/lib/game-flow";
import { createClient } from "@/lib/supabase/server";
import { AdminEventSwitcher } from "@/components/admin/AdminEventSwitcher";
import { AllocationControls } from "@/components/admin/AllocationControls";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import {
  isAllocationLocked,
  isEventRevealed,
  type AdminAssignmentRow,
  type AdminChallenge1Row,
  type AdminEventStats,
  type AdminGameFlowRow,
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

  const [res, ch1Res] = await Promise.all([
    fetchAdminAssignments(activeEvent.id),
    fetchAdminChallenge1Progress(activeEvent.id),
  ]);

  const assignments: AdminAssignmentRow[] = res.assignments;
  const assignmentsGenerated = assignments.length > 0;

  let gameFlowRows: AdminGameFlowRow[] = [];
  let assignmentsError: string | null = res.error || ch1Res.error;
  if (assignmentsGenerated) {
    const flowRes = await fetchAdminGameFlow(activeEvent.id);
    assignmentsError = assignmentsError || flowRes.error;
    gameFlowRows = flowRes.rows;
  }

  const challenge1Rows: AdminChallenge1Row[] = ch1Res.rows;
  const challenge1Stats = {
    totalApproved: ch1Res.totalApproved || stats.approved_participants || 0,
    completedCount: ch1Res.completedCount,
    pendingCount: ch1Res.pendingCount,
    completionPct: ch1Res.completionPct,
    allCompleted: ch1Res.allCompleted,
  };
  const migrationRequired = ch1Res.migrationRequired;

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

      <SectionTabs
        tabs={[
          { href: "/admin/allocation", label: "1. Pairs & Lock" },
          { href: "/admin/find-your-santa", label: "2. Challenge 1 Progress" },
          { href: "/admin/reveal", label: "3. Global Reveal" },
        ]}
      />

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
        key={`${activeEvent.id}-${assignments.length}-${activeEvent.allocation_version ?? 0}`}
        eventId={activeEvent.id}
        eventName={activeEvent.name}
        approvedCount={stats.approved_participants ?? 0}
        pendingCount={stats.pending_participants ?? 0}
        participantsLocked={!activeEvent.registration_open}
        assignmentsGenerated={assignmentsGenerated}
        allocationLocked={isAllocationLocked(activeEvent)}
        allocationVersion={activeEvent.allocation_version ?? 0}
        isRevealed={isEventRevealed(activeEvent)}
        revealedAt={activeEvent.revealed_at}
        assignments={assignments}
        gameFlowRows={gameFlowRows}
        challenge1Rows={challenge1Rows}
        challenge1Stats={challenge1Stats}
        migrationRequired={migrationRequired}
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
