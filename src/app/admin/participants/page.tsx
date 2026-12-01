import { Suspense } from "react";
import type { Metadata } from "next";
import { Users } from "lucide-react";
import { getActiveEvent, requireAdminUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  ParticipantsManager,
  type ParticipantWithProfile,
} from "@/components/admin/ParticipantsManager";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";

export const metadata: Metadata = {
  title: "Participant Management",
};

async function AdminParticipantsContent() {
  await requireAdminUser();
  const activeEvent = await getActiveEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Users}
        title="No Active Event Found"
        description="Create a Secret Santa event before managing participant registrations."
        actionLabel="Create Event"
        actionHref="/admin/events"
      />
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("event_participants")
    .select("*, profiles!event_participants_user_id_fkey(*)")
    .eq("event_id", activeEvent.id)
    .order("created_at", { ascending: false });

  const participants = (data ?? []) as unknown as ParticipantWithProfile[];

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Participant Management
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Review, approve, or reject registration requests for{" "}
          <span className="font-semibold text-[#101827]">
            {activeEvent.title}
          </span>
          .
        </p>
      </div>

      {error ? (
        <QueryErrorAlert
          title="Unable to Load Participants"
          message={error.message}
        />
      ) : null}

      <ParticipantsManager
        participants={participants}
        isLocked={
          activeEvent.participants_locked || activeEvent.assignments_generated
        }
      />
    </div>
  );
}

export default function AdminParticipantsPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminParticipantsContent />
    </Suspense>
  );
}
