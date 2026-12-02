import { Suspense } from "react";
import type { Metadata } from "next";
import { Users } from "lucide-react";
import { getActiveEvent, requireAdminUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ParticipantsManager } from "@/components/admin/ParticipantsManager";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import {
  hasEventAssignments,
  type AdminParticipantRow,
} from "@/lib/types/database";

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
  const { data, error } = await supabase.rpc("admin_get_participants", {
    p_event_id: activeEvent.id,
  });

  const participants = (Array.isArray(data) ? data : []) as AdminParticipantRow[];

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
            {activeEvent.name}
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
        isLocked={hasEventAssignments(activeEvent)}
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
