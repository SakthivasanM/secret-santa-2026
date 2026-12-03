import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { SearchCheck, Shuffle, Sparkles } from "lucide-react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { fetchAdminChallenge1Progress } from "@/lib/game-flow";
import { AdminEventSwitcher } from "@/components/admin/AdminEventSwitcher";
import { AdminChallenge1Dashboard } from "@/components/admin/AdminChallenge1Dashboard";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import { Button } from "@/components/ui/button";
import {
  isAllocationLocked,
  isEventRevealed,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Find Your Santa Progress",
};

async function AdminFindYourSantaContent() {
  await requireAdminUser();
  const { selectedEvent: activeEvent, events } = await getAdminSelectedEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={SearchCheck}
        title="No Active Event"
        description="Create an event and lock Secret Santa pairs to monitor Challenge 1 progress."
        actionLabel="Go to Event Management"
        actionHref="/admin/events"
      />
    );
  }

  const ch1 = await fetchAdminChallenge1Progress(activeEvent.id);
  const allocationLocked = isAllocationLocked(activeEvent);
  const revealed = isEventRevealed(activeEvent);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1
            className="text-2xl font-bold text-[#101827] sm:text-3xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Find Your Santa Progress
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Monitor Challenge 1 submissions for{" "}
            <strong className="text-[#101827]">{activeEvent.name}</strong>.
            Global Reveal unlocks once completion hits 100%.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {!allocationLocked ? (
            <Button asChild variant="outline">
              <Link href="/admin/allocation">
                <Shuffle className="h-4 w-4" />
                Lock Pairs First
              </Link>
            </Button>
          ) : null}
          <Button asChild variant={ch1.allCompleted ? "gold" : "outline"}>
            <Link href="/admin/reveal">
              <Sparkles className="h-4 w-4" />
              Open Reveal Console
            </Link>
          </Button>
        </div>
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
        label="Monitoring Challenge 1 For"
      />

      {ch1.error ? (
        <QueryErrorAlert
          title="Unable to Load Challenge 1 Progress"
          message={ch1.error}
        />
      ) : null}

      <AdminChallenge1Dashboard
        eventId={activeEvent.id}
        eventName={activeEvent.name}
        allocationLocked={allocationLocked}
        isRevealed={revealed}
        revealedAt={activeEvent.revealed_at}
        rows={ch1.rows}
        totalApproved={ch1.totalApproved}
        completedCount={ch1.completedCount}
        pendingCount={ch1.pendingCount}
        completionPct={ch1.completionPct}
        allCompleted={ch1.allCompleted}
        migrationRequired={ch1.migrationRequired}
      />
    </div>
  );
}

export default function AdminFindYourSantaPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminFindYourSantaContent />
    </Suspense>
  );
}
