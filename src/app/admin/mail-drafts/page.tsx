import { Suspense } from "react";
import type { Metadata } from "next";
import { Mail } from "lucide-react";
import {
  loadAdminDraftStudioData,
  type AdminDraftSearchParams,
} from "@/lib/admin-drafts";
import { AdminEventSwitcher } from "@/components/admin/AdminEventSwitcher";
import { AdminMailDraftStudio } from "@/components/admin/AdminMailDraftStudio";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";

export const metadata: Metadata = {
  title: "Manual Mail Drafts",
};

async function AdminMailDraftsContent({
  searchParams,
}: {
  searchParams: Promise<AdminDraftSearchParams>;
}) {
  const data = await loadAdminDraftStudioData(searchParams);

  if (!data.activeEvent) {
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
          Edit recipients, subject, default password, and message templates
          interactively for{" "}
          <strong className="text-[#101827]">{data.activeEvent.name}</strong>,
          then copy formatted or plain text into your mail client.
        </p>
      </div>

      <SectionTabs
        tabs={[
          { href: "/admin/mail-drafts", label: "Mail Drafts" },
          { href: "/admin/whatsapp-drafts", label: "WhatsApp Drafts" },
        ]}
      />

      <AdminEventSwitcher
        events={data.events}
        selectedEventId={data.activeEvent.id}
        label="Drafting Mail For"
      />

      <AdminMailDraftStudio
        key={`mail-${data.activeEvent.id}`}
        channel="mail"
        eventName={data.activeEvent.name}
        budgetLabel={data.budgetLabel}
        revealDateLabel={data.revealDateLabel}
        defaultLoginUrl={data.defaultLoginUrl}
        participants={data.participants}
        activeInviteCodes={data.activeInviteCodes}
        initialTo={data.initialTo}
        initialName={data.initialName}
        initialInviteCode={data.initialInviteCode}
        initialActivationUrl={data.initialActivationUrl}
        initialDefaultPassword={data.initialDefaultPassword}
      />
    </div>
  );
}

export default function AdminMailDraftsPage({
  searchParams,
}: {
  searchParams: Promise<AdminDraftSearchParams>;
}) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminMailDraftsContent searchParams={searchParams} />
    </Suspense>
  );
}
