import { Suspense } from "react";
import type { Metadata } from "next";
import { MessageSquareHeart, Lock } from "lucide-react";
import {
  getActiveEvent,
  getParticipantRecord,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AnonymousMessagesView } from "@/components/participant/AnonymousMessagesView";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import type {
  ReceivedAnonymousMessage,
  SentAnonymousMessage,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Anonymous Messages",
};

async function MessagesContent() {
  const auth = await requireAuthenticatedUser();
  const activeEvent = await getActiveEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={MessageSquareHeart}
        title="No Active Event"
        description="Anonymous messaging opens once an active event is created."
      />
    );
  }

  const participant = await getParticipantRecord(activeEvent.id, auth.userId);
  if (!participant || participant.status !== "approved") {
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
    { data: assignment, error: assignErr },
    { data: received, error: recErr },
    { data: sent, error: sentErr },
  ] = await Promise.all([
    supabase
      .from("santa_assignments")
      .select("recipient_id")
      .eq("event_id", activeEvent.id)
      .eq("santa_id", auth.userId)
      .maybeSingle<{ recipient_id: string }>(),
    supabase.rpc("get_received_anonymous_messages", {
      p_event_id: activeEvent.id,
    }),
    supabase
      .from("anonymous_messages")
      .select("id, event_id, receiver_id, message_type, message, created_at")
      .eq("event_id", activeEvent.id)
      .eq("sender_id", auth.userId)
      .order("created_at", { ascending: false })
      .returns<SentAnonymousMessage[]>(),
  ]);

  const queryError = assignErr?.message || recErr?.message || sentErr?.message;

  let recipientName: string | null = null;
  if (assignment?.recipient_id) {
    const { data: rec } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", assignment.recipient_id)
      .maybeSingle<{ full_name: string }>();
    recipientName = rec?.full_name ?? null;
  }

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
        eventId={activeEvent.id}
        hasAssignment={Boolean(assignment?.recipient_id)}
        recipientName={recipientName}
        receivedMessages={(received ?? []) as ReceivedAnonymousMessage[]}
        sentMessages={sent ?? []}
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
