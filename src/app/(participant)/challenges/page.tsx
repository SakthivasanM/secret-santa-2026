import { Suspense } from "react";
import type { Metadata } from "next";
import { Trophy, Lock } from "lucide-react";
import {
  getActiveEvent,
  getParticipantRecord,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ChallengesList } from "@/components/participant/ChallengesList";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import { Badge } from "@/components/ui/badge";
import type { Challenge, ChallengeSubmission } from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Daily Challenges",
};

async function ChallengesContent() {
  const auth = await requireAuthenticatedUser();
  const activeEvent = await getActiveEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Trophy}
        title="No Active Event"
        description="Challenges will appear once the organizer launches Secret Santa 2026."
      />
    );
  }

  const participant = await getParticipantRecord(activeEvent.id, auth.userId);
  if (!participant || participant.approval_status !== "approved") {
    return (
      <EmptyState
        icon={Lock}
        title="Approved Participants Only"
        description="Once your event registration is approved, you can complete the 5-day Christmas challenges."
        actionLabel="Join Event"
        actionHref="/join-event"
      />
    );
  }

  const supabase = await createClient();
  const [{ data: challenges, error: chErr }, { data: totalPointsData }] =
    await Promise.all([
      supabase
        .from("challenges")
        .select("*")
        .eq("event_id", activeEvent.id)
        .eq("is_active", true)
        .order("day_number", { ascending: true })
        .returns<Challenge[]>(),
      supabase.rpc("get_my_participant_points", { p_event_id: activeEvent.id }),
    ]);

  const challengeIds = (challenges ?? []).map((c) => c.id);
  const { data: submissions, error: subErr } =
    challengeIds.length > 0
      ? await supabase
          .from("challenge_submissions")
          .select("*")
          .in("challenge_id", challengeIds)
          .eq("user_id", auth.userId)
          .returns<ChallengeSubmission[]>()
      : { data: [] as ChallengeSubmission[], error: null };

  const queryError = chErr?.message || subErr?.message;
  const totalPoints = typeof totalPointsData === "number" ? totalPointsData : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1
            className="text-2xl font-bold text-[#101827] sm:text-3xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            5-Day Daily Challenges
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Complete daily tasks to earn festive points and keep the Christmas
            spirit alive!
          </p>
        </div>
        <Badge variant="gold" className="self-start text-sm px-3.5 py-1.5">
          Total Points: {totalPoints}
        </Badge>
      </div>

      {queryError ? (
        <QueryErrorAlert
          title="Unable to Load Challenges"
          message={queryError}
        />
      ) : null}

      {!challenges || challenges.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No Active Challenges"
          description="Your organizer hasn't activated any challenges yet."
        />
      ) : (
        <ChallengesList
          eventId={activeEvent.id}
          challenges={challenges}
          submissions={submissions ?? []}
        />
      )}
    </div>
  );
}

export default function ChallengesPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ChallengesContent />
    </Suspense>
  );
}
