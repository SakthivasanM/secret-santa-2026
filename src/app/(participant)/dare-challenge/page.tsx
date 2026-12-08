import { Suspense } from "react";
import type { Metadata } from "next";
import { Flame, Lock } from "lucide-react";
import {
  getParticipantEventContext,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { fetchParticipantGameFlowData } from "@/lib/game-flow";
import { DareChallengePanel } from "@/components/participant/DareChallengePanel";
import { ParticipantSectionTabs } from "@/components/participant/ParticipantSectionTabs";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";

export const metadata: Metadata = {
  title: "Dare Challenge",
};

async function DareChallengeContent() {
  const auth = await requireAuthenticatedUser();
  const { activeEvent, participant } = await getParticipantEventContext(
    auth.userId
  );

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Flame}
        title="No Active Event"
        description="Wait for the Secret Santa 2026 event to open."
      />
    );
  }

  if (!participant || participant.approval_status !== "approved") {
    return (
      <EmptyState
        icon={Lock}
        title="Approval Required"
        description="Your event membership must be approved before participating in Dare Challenge."
        actionLabel="Check Status"
        actionHref="/join-event"
      />
    );
  }

  const gameFlow = await fetchParticipantGameFlowData(activeEvent.id);

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Challenge 2: Dare Challenge
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Complete your Secret Santa&apos;s dare and assign a fun, safe dare to your
          Receiver in <strong>{activeEvent.name}</strong>.
        </p>
      </div>

      <ParticipantSectionTabs
        tabs={[
          { href: "/find-your-santa", label: "Challenge 1: Find Your Santa" },
          { href: "/dare-challenge", label: "Challenge 2: Dare Challenge" },
          { href: "/my-secret-santa", label: "Reveal & My Receiver" },
        ]}
      />

      {gameFlow.error ? (
        <QueryErrorAlert
          title="Unable to Load Dare Challenge"
          message={gameFlow.error}
        />
      ) : null}

      <DareChallengePanel
        key={activeEvent.id}
        eventId={activeEvent.id}
        eventName={activeEvent.name}
        receiverState={gameFlow.receiverState}
        santaDuty={
          Boolean(gameFlow.receiverState?.guessed_at)
            ? gameFlow.santaDuty
            : null
        }
        migrationRequired={gameFlow.migrationRequired}
      />
    </div>
  );
}

export default function DareChallengePage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DareChallengeContent />
    </Suspense>
  );
}
