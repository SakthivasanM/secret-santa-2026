import { Suspense } from "react";
import type { Metadata } from "next";
import { Flame } from "lucide-react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { fetchAdminGameFlow } from "@/lib/game-flow";
import { AdminEventSwitcher } from "@/components/admin/AdminEventSwitcher";
import { AdminDaresConsole } from "@/components/admin/AdminDaresConsole";
import {
  isAllocationLocked,
  isChallenge2Unlocked,
} from "@/lib/types/database";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";

export const metadata: Metadata = {
  title: "Dare Management",
};

async function AdminDaresContent() {
  await requireAdminUser();
  const { selectedEvent: activeEvent, events } = await getAdminSelectedEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Flame}
        title="No Active Event"
        description="Create an event first before reviewing participant dare challenges."
        actionLabel="Go to Event Management"
        actionHref="/admin/events"
      />
    );
  }

  const gameFlowRes = await fetchAdminGameFlow(activeEvent.id);

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Dare Management
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Review dare assignments and participant completion proofs for{" "}
          <strong className="text-[#101827]">{activeEvent.name}</strong>.
          Approving a dare unlocks the Gift Delivery stage for that pair.
        </p>
      </div>

      <SectionTabs
        tabs={[
          { href: "/admin/dares", label: "Dare Management" },
          { href: "/admin/gifts", label: "Gift Progress" },
        ]}
      />

      <AdminEventSwitcher
        events={events}
        selectedEventId={activeEvent.id}
        label="Managing Dares For"
      />

      {gameFlowRes.error ? (
        <QueryErrorAlert
          title="Unable to Load Dare Records"
          message={gameFlowRes.error}
        />
      ) : null}

      <AdminDaresConsole
        eventId={activeEvent.id}
        allocationLocked={isAllocationLocked(activeEvent)}
        challenge2Unlocked={isChallenge2Unlocked(activeEvent)}
        challenge2UnlockedAt={activeEvent.challenge2_unlocked_at ?? null}
        rows={gameFlowRes.rows}
        migrationRequired={gameFlowRes.migrationRequired}
      />
    </div>
  );
}

export default function AdminDaresPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminDaresContent />
    </Suspense>
  );
}
