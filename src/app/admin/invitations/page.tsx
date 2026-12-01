import { Suspense } from "react";
import type { Metadata } from "next";
import { Ticket } from "lucide-react";
import { getActiveEvent, requireAdminUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { InvitationsManager } from "@/components/admin/InvitationsManager";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import type { InvitationCode } from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Invitation Codes",
};

async function AdminInvitationsContent() {
  await requireAdminUser();
  const activeEvent = await getActiveEvent();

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
  const { data: codes, error } = await supabase
    .from("invitation_codes")
    .select(
      "id, event_id, label, code_prefix, max_uses, current_uses, expires_at, is_enabled, created_by, created_at, updated_at"
    )
    .eq("event_id", activeEvent.id)
    .order("created_at", { ascending: false })
    .returns<InvitationCode[]>();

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
            {activeEvent.title}
          </span>
          .
        </p>
      </div>

      {error ? (
        <QueryErrorAlert
          title="Unable to Load Invitation Codes"
          message={error.message}
        />
      ) : null}

      <InvitationsManager eventId={activeEvent.id} codes={codes ?? []} />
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
