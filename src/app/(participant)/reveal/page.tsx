import { Suspense } from "react";
import type { Metadata } from "next";
import { Sparkles, Lock } from "lucide-react";
import {
  getActiveEvent,
  getParticipantRecord,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { GiftBoxReveal } from "@/components/christmas/GiftBoxReveal";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import {
  isEventRevealed,
  type RevealedSantaIdentity,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Santa Reveal",
};

async function RevealContent() {
  const auth = await requireAuthenticatedUser();
  const activeEvent = await getActiveEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Sparkles}
        title="No Active Event"
        description="The Secret Santa reveal will appear here once an event is active."
      />
    );
  }

  const participant = await getParticipantRecord(activeEvent.id, auth.userId);
  if (!participant || participant.approval_status !== "approved") {
    return (
      <EmptyState
        icon={Lock}
        title="Approved Participants Only"
        description="Only approved participants can participate in the final Secret Santa reveal."
        actionLabel="Check Join Status"
        actionHref="/join-event"
      />
    );
  }

  const revealed = isEventRevealed(activeEvent);
  let santa: RevealedSantaIdentity | null = null;
  let revealQueryError: string | null = null;
  if (revealed) {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_my_santa_identity", {
      p_event_id: activeEvent.id,
    });
    if (error) {
      revealQueryError = error.message;
    } else {
      const rows = Array.isArray(data) ? data : [];
      santa = (rows[0] as RevealedSantaIdentity) ?? null;
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Grand Secret Santa Reveal
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Discover who secretly gifted and cheered you on over the last 5 days!
        </p>
      </div>

      {revealQueryError ? (
        <QueryErrorAlert
          title="Unable to Load Revealed Santa"
          message={revealQueryError}
        />
      ) : null}

      <GiftBoxReveal
        eventId={activeEvent.id}
        eventTitle={activeEvent.name}
        isRevealed={revealed}
        revealAtIso={activeEvent.reveal_at}
        receiverName={auth.profile.display_name}
        santa={santa}
      />
    </div>
  );
}

export default function RevealPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <RevealContent />
    </Suspense>
  );
}
