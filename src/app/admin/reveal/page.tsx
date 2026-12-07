import { Suspense } from "react";
import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { fetchAdminChallenge1Progress } from "@/lib/game-flow";
import { createClient } from "@/lib/supabase/server";
import { AdminEventSwitcher } from "@/components/admin/AdminEventSwitcher";
import { AdminRevealConsole } from "@/components/admin/AdminRevealConsole";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import {
  isAllocationLocked,
  isChallenge2Unlocked,
  isEventRevealed,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Secret Santa Reveal",
};

async function AdminRevealContent() {
  await requireAdminUser();
  const [{ selectedEvent: activeEvent, events }, supabase] = await Promise.all([
    getAdminSelectedEvent(),
    createClient(),
  ]);

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Sparkles}
        title="No Active Event"
        description="Create an event first before managing the global Secret Santa reveal."
        actionLabel="Create Event"
        actionHref="/admin/events"
      />
    );
  }

  const ch1 = await fetchAdminChallenge1Progress(activeEvent.id);

  let revealedByLabel: string | null = null;
  if (activeEvent.revealed_by) {
    const { data: revProfile } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", activeEvent.revealed_by)
      .maybeSingle<{ display_name: string }>();
    revealedByLabel = revProfile?.display_name ?? null;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Secret Santa Reveal
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Initiate the simultaneous official Secret Santa reveal for{" "}
          <strong className="text-[#101827]">{activeEvent.name}</strong> anytime
          after pairs are locked — with or without Challenge 1 completed.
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
        label="Managing Reveal For"
      />

      <AdminRevealConsole
        eventId={activeEvent.id}
        eventName={activeEvent.name}
        allocationLocked={isAllocationLocked(activeEvent)}
        isRevealed={isEventRevealed(activeEvent)}
        revealedAt={activeEvent.revealed_at}
        revealedByLabel={revealedByLabel}
        challenge2Unlocked={isChallenge2Unlocked(activeEvent)}
        challenge2UnlockedAt={activeEvent.challenge2_unlocked_at ?? null}
        totalApproved={ch1.totalApproved}
        completedCount={ch1.completedCount}
        pendingCount={ch1.pendingCount}
        completionPct={ch1.completionPct}
        allCompleted={ch1.allCompleted}
        rows={ch1.rows}
      />
    </div>
  );
}

export default function AdminRevealPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminRevealContent />
    </Suspense>
  );
}
