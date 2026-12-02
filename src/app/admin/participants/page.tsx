import { Suspense } from "react";
import type { Metadata } from "next";
import { Users } from "lucide-react";
import { getActiveEvent, requireAdminUser } from "@/lib/auth";
import { getSupabaseSecretKey } from "@/lib/env";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { ParticipantsManager } from "@/components/admin/ParticipantsManager";
import { CreateParticipantsCard } from "@/components/admin/CreateParticipantsCard";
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

  const rawParticipants = (Array.isArray(data) ? data : []) as AdminParticipantRow[];
  let participants = rawParticipants;

  if (
    rawParticipants.length > 0 &&
    rawParticipants.some((p) => !p.email) &&
    getSupabaseSecretKey()
  ) {
    try {
      const adminClient = createServiceRoleClient();
      const { data: usersData } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      const emailById = new Map(
        (usersData?.users ?? []).map((u) => [u.id, u.email ?? null])
      );
      participants = rawParticipants.map((participant) => ({
        ...participant,
        email: participant.email ?? emailById.get(participant.user_id) ?? null,
      }));
    } catch {
      // Non-fatal fallback; keep participant list usable even if admin user lookup fails.
    }
  }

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

      <CreateParticipantsCard
        eventId={activeEvent.id}
        eventName={activeEvent.name}
        registrationOpen={
          activeEvent.registration_open &&
          activeEvent.event_status === "registration"
        }
        isLocked={hasEventAssignments(activeEvent)}
      />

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
