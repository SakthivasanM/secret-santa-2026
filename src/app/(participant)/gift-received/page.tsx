import { Suspense } from "react";
import type { Metadata } from "next";
import { CheckCircle2, Lock } from "lucide-react";
import {
  getParticipantEventContext,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { fetchParticipantGameFlowData } from "@/lib/game-flow";
import { GiftReceivedPanel } from "@/components/participant/GiftReceivedPanel";
import { ParticipantSectionTabs } from "@/components/participant/ParticipantSectionTabs";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";

export const metadata: Metadata = {
  title: "Gift Received",
};

async function GiftReceivedContent() {
  const auth = await requireAuthenticatedUser();
  const { activeEvent, participant } = await getParticipantEventContext(
    auth.userId
  );

  if (!activeEvent) {
    return (
      <EmptyState
        icon={CheckCircle2}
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
        description="You must be an approved participant to confirm gift receipt."
        actionLabel="Join Event Status"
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
          Gift Delivery &amp; Received Confirmation
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Track your incoming gift and confirm receipt once delivered.
        </p>
      </div>

      <ParticipantSectionTabs
        tabs={[
          { href: "/my-gift", label: "Gift I'm Giving" },
          { href: "/gift-received", label: "Gift Received & Board" },
        ]}
      />

      <GiftReceivedPanel
        key={activeEvent.id}
        eventId={activeEvent.id}
        eventName={activeEvent.name}
        receiverState={gameFlow.receiverState}
        giftBoard={gameFlow.giftBoard}
        migrationRequired={gameFlow.migrationRequired}
      />
    </div>
  );
}

export default function GiftReceivedPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <GiftReceivedContent />
    </Suspense>
  );
}
