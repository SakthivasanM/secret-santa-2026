import { Suspense } from "react";
import type { Metadata } from "next";
import { Mail } from "lucide-react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { getSupabaseSecretKey } from "@/lib/env";
import { getServerAppUrl } from "@/lib/server-url";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { AdminEventSwitcher } from "@/components/admin/AdminEventSwitcher";
import { AdminMailDraftStudio } from "@/components/admin/AdminMailDraftStudio";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { formatINR, formatISTDateTime } from "@/lib/utils";
import type {
  AdminParticipantRow,
  InvitationCodeSummary,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Manual Mail Drafts",
};

async function AdminMailDraftsContent({
  searchParams,
}: {
  searchParams: Promise<{
    to?: string;
    name?: string;
    inviteCode?: string;
    activationUrl?: string;
  }>;
}) {
  await requireAdminUser();
  const [{ selectedEvent: activeEvent, events }, params, baseAppUrl] =
    await Promise.all([
      getAdminSelectedEvent(),
      searchParams,
      getServerAppUrl(),
    ]);

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Mail}
        title="No Active Event"
        description="Create an event first before composing manual mail drafts."
        actionLabel="Create Event"
        actionHref="/admin/events"
      />
    );
  }

  const supabase = await createClient();
  const [{ data: partRows }, { data: codeRows }] = await Promise.all([
    supabase.rpc("admin_get_participants", { p_event_id: activeEvent.id }),
    supabase.rpc("admin_get_invitation_codes", { p_event_id: activeEvent.id }),
  ]);

  const rawParticipants = (
    Array.isArray(partRows) ? partRows : []
  ) as AdminParticipantRow[];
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
      // Non-fatal fallback
    }
  }

  const activeCodes = (
    (Array.isArray(codeRows) ? codeRows : []) as InvitationCodeSummary[]
  ).filter((c) => c.is_active);

  const budgetLabel = `${formatINR(activeEvent.gift_budget_min ?? 300)}–${formatINR(
    activeEvent.gift_budget_max ?? 500
  )}`;
  const revealDateLabel = formatISTDateTime(activeEvent.reveal_at);

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Manual Mail Drafts
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Edit recipients, subject, and message templates interactively for{" "}
          <strong className="text-[#101827]">{activeEvent.name}</strong>, then
          copy formatted or plain text into your mail client.
        </p>
      </div>

      <AdminEventSwitcher
        events={events}
        selectedEventId={activeEvent.id}
        label="Drafting Mail For"
      />

      <AdminMailDraftStudio
        key={activeEvent.id}
        eventName={activeEvent.name}
        budgetLabel={budgetLabel}
        revealDateLabel={revealDateLabel}
        defaultLoginUrl={`${baseAppUrl}/login`}
        participants={participants}
        activeInviteCodes={activeCodes}
        initialTo={params.to ?? ""}
        initialName={params.name ?? ""}
        initialInviteCode={params.inviteCode ?? ""}
        initialActivationUrl={params.activationUrl ?? ""}
      />
    </div>
  );
}

export default function AdminMailDraftsPage({
  searchParams,
}: {
  searchParams: Promise<{
    to?: string;
    name?: string;
    inviteCode?: string;
    activationUrl?: string;
  }>;
}) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminMailDraftsContent searchParams={searchParams} />
    </Suspense>
  );
}
