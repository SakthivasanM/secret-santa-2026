import { Suspense } from "react";
import type { Metadata } from "next";
import { PackageCheck, Lock, Sparkles } from "lucide-react";
import {
  getActiveEvent,
  getParticipantRecord,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { GiftTrackerForm } from "@/components/participant/GiftTrackerForm";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import type { Gift, MyAssignmentProfile } from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Gift Tracker",
};

async function GiftsContent() {
  const auth = await requireAuthenticatedUser();
  const activeEvent = await getActiveEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={PackageCheck}
        title="No Active Event"
        description="Gift tracking starts once an active Secret Santa event is published."
      />
    );
  }

  const participant = await getParticipantRecord(activeEvent.id, auth.userId);
  if (!participant || participant.approval_status !== "approved") {
    return (
      <EmptyState
        icon={Lock}
        title="Approved Participants Only"
        description="Join and get approved by your organizer before tracking your gift."
        actionLabel="Join Event"
        actionHref="/join-event"
      />
    );
  }

  const supabase = await createClient();
  const [{ data: assignRows }, { data: gift }] = await Promise.all([
    supabase.rpc("get_my_assignment", { p_event_id: activeEvent.id }),
    supabase
      .from("gifts")
      .select("*")
      .eq("event_id", activeEvent.id)
      .eq("santa_id", auth.userId)
      .maybeSingle<Gift>(),
  ]);

  const assignment = (
    Array.isArray(assignRows) ? assignRows[0] : null
  ) as MyAssignmentProfile | null;

  if (!assignment?.receiver_id) {
    return (
      <EmptyState
        icon={Sparkles}
        title="Waiting for Secret Santa Draw"
        description="Once the admin closes registration and generates pairings, your gift tracker will unlock."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Gift Preparation Tracker
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Update your gift preparation status privately—only aggregate counts
          and readiness stages are visible to admins.
        </p>
      </div>

      <GiftTrackerForm
        eventId={activeEvent.id}
        minBudget={activeEvent.gift_budget_min ?? 300}
        maxBudget={activeEvent.gift_budget_max ?? 500}
        recipientName={assignment.display_name || "Your Secret Receiver"}
        gift={gift ?? null}
      />
    </div>
  );
}

export default function GiftsPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <GiftsContent />
    </Suspense>
  );
}
