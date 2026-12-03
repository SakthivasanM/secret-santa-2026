import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Ticket, Sparkles, Shuffle } from "lucide-react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import {
  fetchAdminChallenge1Progress,
  fetchAdminGameFlow,
} from "@/lib/game-flow";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AdminEventSwitcher } from "@/components/admin/AdminEventSwitcher";
import { AdminDashboardInteractive } from "@/components/admin/AdminDashboardInteractive";
import { AdminChallenge1Dashboard } from "@/components/admin/AdminChallenge1Dashboard";
import { AdminGameFlowPanel } from "@/components/admin/AdminGameFlowPanel";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import { ChristmasTreeIllustration } from "@/components/christmas/ChristmasIllustrations";
import { formatEventStatus, formatINR, formatISTDateTime } from "@/lib/utils";
import {
  hasEventAssignments,
  isAllocationLocked,
  isEventRevealed,
  type AdminEventStats,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Admin Dashboard",
};

async function AdminDashboardContent() {
  await requireAdminUser();
  const { selectedEvent: activeEvent, events } = await getAdminSelectedEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={CalendarDays}
        title="No Active Secret Santa Event"
        description="Create your first Secret Santa 2026 event to onboard participants, generate random pairs, and orchestrate the reveal."
        actionLabel="Create Event"
        actionHref="/admin/events"
      />
    );
  }

  const supabase = await createClient();
  const { data: statsRaw, error: statsError } = await supabase.rpc(
    "get_admin_event_stats",
    {
      p_event_id: activeEvent.id,
    }
  );

  const stats: AdminEventStats = (statsRaw as AdminEventStats) ?? {
    total_participants: 0,
    pending_participants: 0,
    approved_participants: 0,
    rejected_participants: 0,
    assignments_count: 0,
    gifts_planning: 0,
    gifts_purchased: 0,
    gifts_wrapped: 0,
    gifts_delivered: 0,
    total_challenges: 0,
    total_submissions: 0,
  };

  const assignmentsGenerated =
    stats.assignments_count > 0 || hasEventAssignments(activeEvent);
  const allocationLocked = isAllocationLocked(activeEvent);
  const revealed = isEventRevealed(activeEvent);
  const registrationLocked = !activeEvent.registration_open;
  const gameStage =
    activeEvent.game_stage ??
    (revealed
      ? "SANTA_REVEALED"
      : allocationLocked
        ? "ALLOCATION_LOCKED"
        : assignmentsGenerated
          ? "PAIRS_GENERATED"
          : "SETUP");

  const [gameFlowRes, ch1Res] = assignmentsGenerated
    ? await Promise.all([
        fetchAdminGameFlow(activeEvent.id),
        fetchAdminChallenge1Progress(activeEvent.id),
      ])
    : [
        { rows: [], migrationRequired: false, error: null },
        {
          rows: [],
          totalApproved: stats.approved_participants,
          completedCount: 0,
          pendingCount: stats.approved_participants,
          completionPct: 0,
          allCompleted: false,
          migrationRequired: false,
          error: null,
        },
      ];

  const dareApprovedCount = gameFlowRes.rows.filter(
    (r) => r.dare_status === "approved"
  ).length;
  const darePendingApprovalCount = gameFlowRes.rows.filter(
    (r) => r.dare_status === "submitted"
  ).length;
  const giftReceivedCount = gameFlowRes.rows.filter(
    (r) => r.gift_received
  ).length;

  return (
    <div className="space-y-7">
      <AdminEventSwitcher
        events={events}
        selectedEventId={activeEvent.id}
        label="Viewing Event Overview"
      />

      {/* Festive Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-[#D6A84B]/30 bg-gradient-to-br from-[#101827] via-[#172136] to-[#2B1220] p-6 text-white shadow-xl sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#B91C31]/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-[#D6A84B]/15 blur-3xl"
        />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="gold">
                <Sparkles className="h-3 w-3" />
                Admin Control Center
              </Badge>
              <Badge
                variant="outline"
                className="border-white/20 bg-white/10 text-white"
              >
                Stage: {gameStage}
              </Badge>
              <Badge
                variant="outline"
                className="border-white/20 bg-white/10 text-[#FDE68A]"
              >
                Budget: {formatINR(activeEvent.gift_budget_min ?? 300)}–
                {formatINR(activeEvent.gift_budget_max ?? 500)}
              </Badge>
            </div>
            <h1
              className="text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {activeEvent.name}
            </h1>
            <p className="text-sm text-gray-300 leading-relaxed">
              Target Reveal Ceremony:{" "}
              <span className="font-semibold text-[#D6A84B]">
                {formatISTDateTime(activeEvent.reveal_at)}
              </span>{" "}
              • Official Reveal is strictly Admin-triggered once 100% of
              approved participants complete Find Your Secret Santa. Current
              event status: {formatEventStatus(activeEvent.event_status)}.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <Button asChild variant="gold">
                <Link href="/admin/participants">
                  Manage Participants ({stats.approved_participants})
                </Link>
              </Button>
              <Button asChild variant="default">
                <Link href="/admin/allocation">
                  <Shuffle className="h-4 w-4" />
                  {assignmentsGenerated ? "Pairs & Lock" : "Generate Pairs"}
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="border-white/20 bg-white/10 text-white hover:bg-white/20"
              >
                <Link href="/admin/reveal">
                  <Sparkles className="h-4 w-4" />
                  Global Reveal
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="border-white/20 bg-white/10 text-white hover:bg-white/20"
              >
                <Link href="/admin/invitations">
                  <Ticket className="h-4 w-4" />
                  Invite Codes
                </Link>
              </Button>
            </div>
          </div>

          <div className="hidden xl:flex shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] p-3">
            <ChristmasTreeIllustration className="h-36 w-36" />
          </div>
        </div>
      </div>

      {statsError ? (
        <QueryErrorAlert
          title="Unable to Load Event Statistics"
          message={statsError.message}
        />
      ) : null}

      <AdminDashboardInteractive
        key={activeEvent.id}
        eventId={activeEvent.id}
        stats={stats}
        gameStage={gameStage}
        assignmentsGenerated={assignmentsGenerated}
        allocationLocked={allocationLocked}
        revealed={revealed}
        initialRegistrationLocked={registrationLocked}
        challenge1Completed={ch1Res.completedCount}
        challenge1Total={ch1Res.totalApproved}
        dareApprovedCount={dareApprovedCount}
        darePendingApprovalCount={darePendingApprovalCount}
        giftReceivedCount={giftReceivedCount}
      />

      {assignmentsGenerated ? (
        <AdminChallenge1Dashboard
          eventId={activeEvent.id}
          eventName={activeEvent.name}
          allocationLocked={allocationLocked}
          isRevealed={revealed}
          revealedAt={activeEvent.revealed_at}
          rows={ch1Res.rows}
          totalApproved={ch1Res.totalApproved}
          completedCount={ch1Res.completedCount}
          pendingCount={ch1Res.pendingCount}
          completionPct={ch1Res.completionPct}
          allCompleted={ch1Res.allCompleted}
          migrationRequired={ch1Res.migrationRequired}
        />
      ) : null}

      {assignmentsGenerated ? (
        <AdminGameFlowPanel
          eventId={activeEvent.id}
          rows={gameFlowRes.rows}
          migrationRequired={gameFlowRes.migrationRequired}
          title="Secret Santa Pairs & Live Game Flow"
        />
      ) : null}
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminDashboardContent />
    </Suspense>
  );
}
