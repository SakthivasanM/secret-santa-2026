import { Suspense } from "react";
import type { Metadata } from "next";
import {
  getParticipantEventContext,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { JoinEventForm } from "@/components/participant/JoinEventForm";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Join Event",
};

async function JoinEventContent() {
  const auth = await requireAuthenticatedUser();
  const { activeEvent, participant, memberships, openEvents } =
    await getParticipantEventContext(auth.userId);

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Join Secret Santa 2026
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Redeem your team invitation code and wait for admin approval.
        </p>
      </div>
      <JoinEventForm
        activeEvent={activeEvent}
        participant={participant}
        memberships={memberships}
        openEvents={openEvents}
      />
    </div>
  );
}

export default function JoinEventPage() {
  return (
    <Suspense fallback={<Skeleton className="h-72 w-full rounded-2xl" />}>
      <JoinEventContent />
    </Suspense>
  );
}
