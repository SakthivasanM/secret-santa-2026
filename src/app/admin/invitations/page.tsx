import { Suspense } from "react";
import type { Metadata } from "next";
import { Ticket } from "lucide-react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AdminEventSwitcher } from "@/components/admin/AdminEventSwitcher";
import { InvitationsManager } from "@/components/admin/InvitationsManager";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import type { InvitationCodeSummary } from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Invitation Codes",
};

async function AdminInvitationsContent() {
  await requireAdminUser();
  const { selectedEvent: activeEvent, events } = await getAdminSelectedEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Ticket}
        title="No Active Event"
        description="Create an event first before generating invitation codes."
        actionLabel="Create Event"
        actionHref="/admin/events"
      />
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_get_invitation_codes", {
    p_event_id: activeEvent.id,
  });

  const codes = (Array.isArray(data) ? data : []) as InvitationCodeSummary[];

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Invitation Code Management
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Generate and manage invite codes for{" "}
          <span className="font-semibold text-[#101827]">
            {activeEvent.name}
          </span>
          .
        </p>
      </div>

      <SectionTabs
        tabs={[
          { href: "/admin/participants", label: "Participants" },
          { href: "/admin/invitations", label: "Invite Codes" },
        ]}
      />

      <AdminEventSwitcher
        events={events}
        selectedEventId={activeEvent.id}
        label="Managing Invite Codes For"
      />

      {error ? (
        <QueryErrorAlert
          title="Unable to Load Invitation Codes"
          message={error.message}
        />
      ) : null}

      <InvitationsManager
        key={activeEvent.id}
        eventId={activeEvent.id}
        eventName={activeEvent.name}
        startAtIso={activeEvent.start_at}
        registrationOpen={
          activeEvent.registration_open &&
          activeEvent.event_status === "registration"
        }
        codes={codes}
      />
    </div>
  );
}

export default function AdminInvitationsPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminInvitationsContent />
    </Suspense>
  );
}
