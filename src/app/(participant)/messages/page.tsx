import { Suspense } from "react";
import type { Metadata } from "next";
import { MessageSquareHeart, Lock } from "lucide-react";
import {
  getParticipantEventContext,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { fetchParticipantGameFlowData } from "@/lib/game-flow";
import { createClient } from "@/lib/supabase/server";
import { AnonymousMessagesView } from "@/components/participant/AnonymousMessagesView";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import type {
  MyAssignmentProfile,
  ReceivedSantaMessage,
  SentSantaMessage,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Anonymous Messages",
};

async function MessagesContent() {
  const auth = await requireAuthenticatedUser();
  const { activeEvent, participant } = await getParticipantEventContext(
    auth.userId
  );

  if (!activeEvent) {
    return (
      <EmptyState
        icon={MessageSquareHeart}
        title="No Active Event"
        description="Anonymous messaging opens once an active event is created."
      />
    );
  }

  if (!participant || participant.approval_status !== "approved") {
    return (
      <EmptyState
        icon={Lock}
        title="Approved Participants Only"
        description="Only approved participants can send and receive anonymous Secret Santa messages."
        actionLabel="Check Join Status"
        actionHref="/join-event"
      />
    );
  }

  const supabase = await createClient();
  const [
    { data: assignRows, error: assignErr },
    { data: received, error: recErr },
    { data: sent, error: sentErr },
    gameFlowData,
  ] = await Promise.all([
    supabase.rpc("get_my_assignment", { p_event_id: activeEvent.id }),
    supabase.rpc("get_received_santa_messages", {
      p_event_id: activeEvent.id,
    }),
    supabase
      .from("santa_messages")
      .select("id, event_id, receiver_id, message, created_at")
      .eq("event_id", activeEvent.id)
      .eq("sender_id", auth.userId)
      .order("created_at", { ascending: false })
      .returns<SentSantaMessage[]>(),
    fetchParticipantGameFlowData(activeEvent.id),
  ]);

  const queryError = assignErr?.message || recErr?.message || sentErr?.message;
  const assignment = (
    Array.isArray(assignRows) ? assignRows[0] : null
  ) as MyAssignmentProfile | null;

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Anonymous Santa Messages
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Send clues and compliments anonymously, and read notes from your
          Secret Santa.
        </p>
      </div>

      {queryError ? (
        <QueryErrorAlert
          title="Unable to Load Anonymous Messages"
          message={queryError}
        />
      ) : null}

      <AnonymousMessagesView
        key={activeEvent.id}
        eventId={activeEvent.id}
        hasAssignment={
          Boolean(gameFlowData.receiverState?.guessed_at) &&
          Boolean(assignment?.receiver_id)
        }
        recipientName={
          Boolean(gameFlowData.receiverState?.guessed_at)
            ? (assignment?.display_name ?? null)
            : null
        }
        receivedMessages={(received ?? []) as ReceivedSantaMessage[]}
        sentMessages={sent ?? []}
        santaDuty={
          Boolean(gameFlowData.receiverState?.guessed_at)
            ? gameFlowData.santaDuty
            : null
        }
      />
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <MessagesContent />
    </Suspense>
  );
}
