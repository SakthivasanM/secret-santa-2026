import { Suspense } from "react";
import type { Metadata } from "next";
import { Trophy } from "lucide-react";
import { getActiveEvent, requireAdminUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  ChallengesManager,
  type SubmissionWithUser,
} from "@/components/admin/ChallengesManager";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import type { Challenge } from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Challenge Management",
};

async function AdminChallengesContent() {
  await requireAdminUser();
  const activeEvent = await getActiveEvent();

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
    { data: submissions, error: subsErr },
  ] = await Promise.all([
    supabase
      .from("challenges")
      .select("*")
      .eq("event_id", activeEvent.id)
      .order("day_number", { ascending: true })
      .returns<Challenge[]>(),
    supabase
      .from("challenge_submissions")
      .select(
        "*, profiles!challenge_submissions_user_id_fkey(full_name, email), challenges(day_number, title, points)"
      )
      .eq("event_id", activeEvent.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const queryError = challengesErr?.message || subsErr?.message;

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
          Manage daily missions and review participant submissions.
        </p>
      </div>

      {queryError ? (
        <QueryErrorAlert
          title="Unable to Load Challenges"
          message={queryError}
        />
      ) : null}

      <ChallengesManager
        eventId={activeEvent.id}
        challenges={challenges ?? []}
        submissions={(submissions ?? []) as unknown as SubmissionWithUser[]}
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
