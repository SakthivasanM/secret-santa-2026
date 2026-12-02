import { Suspense } from "react";
import type { Metadata } from "next";
import { Trophy } from "lucide-react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AdminEventSwitcher } from "@/components/admin/AdminEventSwitcher";
import { ChallengesManager } from "@/components/admin/ChallengesManager";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import type {
  AdminChallengeSubmissionRow,
  Challenge,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Challenge Management",
};

async function AdminChallengesContent() {
  await requireAdminUser();
  const { selectedEvent: activeEvent, events } = await getAdminSelectedEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Trophy}
        title="No Active Event"
        description="Create an event first to manage its 5 daily challenges."
        actionLabel="Create Event"
        actionHref="/admin/events"
      />
    );
  }

  const supabase = await createClient();
  const [
    { data: challenges, error: challengesErr },
    { data: submissionsData, error: subsErr },
  ] = await Promise.all([
    supabase
      .from("challenges")
      .select("*")
      .eq("event_id", activeEvent.id)
      .order("day_number", { ascending: true })
      .returns<Challenge[]>(),
    supabase.rpc("admin_get_challenge_submissions", {
      p_event_id: activeEvent.id,
    }),
  ]);

  const queryError = challengesErr?.message || subsErr?.message;
  const submissions = (
    Array.isArray(submissionsData) ? submissionsData : []
  ) as AdminChallengeSubmissionRow[];

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Daily Challenge Management
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Manage daily missions and review participant submissions for{" "}
          <span className="font-semibold text-[#101827]">
            {activeEvent.name}
          </span>
          .
        </p>
      </div>

      <AdminEventSwitcher
        events={events}
        selectedEventId={activeEvent.id}
        label="Managing Challenges For"
      />

      {queryError ? (
        <QueryErrorAlert
          title="Unable to Load Challenges"
          message={queryError}
        />
      ) : null}

      <ChallengesManager
        key={activeEvent.id}
        eventId={activeEvent.id}
        challenges={challenges ?? []}
        submissions={submissions}
      />
    </div>
  );
}

export default function AdminChallengesPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminChallengesContent />
    </Suspense>
  );
}
