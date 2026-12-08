import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Gift, Lock, Sparkles } from "lucide-react";
import {
  getParticipantEventContext,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { fetchParticipantGameFlowData } from "@/lib/game-flow";
import { createClient } from "@/lib/supabase/server";
import { GiftTrackerForm } from "@/components/participant/GiftTrackerForm";
import { ParticipantSectionTabs } from "@/components/participant/ParticipantSectionTabs";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { Button } from "@/components/ui/button";
import type {
  Gift as GiftRecord,
  MyAssignmentProfile,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "My Gift Delivery",
};

async function MyGiftContent() {
  const auth = await requireAuthenticatedUser();
  const { activeEvent, participant } = await getParticipantEventContext(
    auth.userId
  );

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Gift}
        title="No Active Event"
        description="Wait for the Secret Santa 2026 event to launch."
      />
    );
  }

  if (!participant || participant.approval_status !== "approved") {
    return (
      <EmptyState
        icon={Lock}
        title="Approval Required"
        description="You must be an approved participant before preparing gifts."
        actionLabel="Join Event Status"
        actionHref="/join-event"
      />
    );
  }

  const supabase = await createClient();
  const [{ data: assignRows }, { data: gift }, gameFlow] = await Promise.all([
    supabase.rpc("get_my_assignment", { p_event_id: activeEvent.id }),
    supabase
      .from("gifts")
      .select("*")
      .eq("event_id", activeEvent.id)
      .eq("santa_id", auth.userId)
      .maybeSingle<GiftRecord>(),
    fetchParticipantGameFlowData(activeEvent.id),
  ]);

  const recipient = (
    Array.isArray(assignRows) ? assignRows[0] : null
  ) as MyAssignmentProfile | null;
  const challenge1Completed = Boolean(gameFlow.receiverState?.guessed_at);

  if (!recipient) {
    return (
      <div className="space-y-6">
        <ParticipantSectionTabs
          tabs={[
            { href: "/my-gift", label: "Gift I'm Giving" },
            { href: "/gift-received", label: "Gift Received & Board" },
          ]}
        />
        <EmptyState
          icon={Sparkles}
          title="Secret Santa Matching Pending"
          description="Once registration closes and Secret Santa pairings are matched, you can track gift delivery here."
          actionLabel="Back to Dashboard"
          actionHref="/dashboard"
        />
      </div>
    );
  }

  if (!challenge1Completed) {
    return (
      <div className="space-y-6">
        <ParticipantSectionTabs
          tabs={[
            { href: "/my-gift", label: "Gift I'm Giving" },
            { href: "/gift-received", label: "Gift Received & Board" },
          ]}
        />
        <EmptyState
          icon={Lock}
          title="Complete Challenge 1 First"
          description="Submit your Find Your Santa guess in Challenge 1 to reveal your assigned Receiver and manage gift delivery."
          actionLabel="Go to Challenge 1"
          actionHref="/find-your-santa"
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1
            className="text-2xl font-bold text-[#101827] sm:text-3xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            My Gift (For {recipient.display_name})
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Update your gift progress (Planning → Purchased → Wrapped →
            Delivered) for {recipient.display_name}.
          </p>
        </div>

        <Button asChild variant="outline" size="sm">
          <Link href="/dare-challenge">Check Dare Status</Link>
        </Button>
      </div>

      <ParticipantSectionTabs
        tabs={[
          { href: "/my-gift", label: "Gift I'm Giving" },
          { href: "/gift-received", label: "Gift Received & Board" },
        ]}
      />

      <GiftTrackerForm
        key={`${activeEvent.id}-${gift?.id ?? "new"}`}
        eventId={activeEvent.id}
        minBudget={activeEvent.gift_budget_min ?? 300}
        maxBudget={activeEvent.gift_budget_max ?? 500}
        recipientName={recipient.display_name}
        gift={gift ?? null}
      />
    </div>
  );
}

export default function MyGiftPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <MyGiftContent />
    </Suspense>
  );
}
