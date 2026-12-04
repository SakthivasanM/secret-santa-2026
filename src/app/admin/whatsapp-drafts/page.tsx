import { Suspense } from "react";
import type { Metadata } from "next";
import { MessageCircle } from "lucide-react";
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
  title: "WhatsApp Drafts",
};

async function AdminWhatsAppDraftsContent({
  searchParams,
}: {
  searchParams: Promise<AdminDraftSearchParams>;
}) {
  const data = await loadAdminDraftStudioData(searchParams);

  if (!data.activeEvent) {
    return (
      <EmptyState
        icon={MessageCircle}
        title="No Active Event"
        description="Create an event first before composing WhatsApp drafts."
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
          WhatsApp Drafts
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Prepare formatted WhatsApp invites and reminders with default
          passwords for{" "}
          <strong className="text-[#101827]">{data.activeEvent.name}</strong>,
          then copy or open directly in WhatsApp.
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
        label="Drafting WhatsApp For"
      />

      <AdminMailDraftStudio
        key={`whatsapp-${data.activeEvent.id}`}
        channel="whatsapp"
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

export default function AdminWhatsAppDraftsPage({
  searchParams,
}: {
  searchParams: Promise<AdminDraftSearchParams>;
}) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminWhatsAppDraftsContent searchParams={searchParams} />
    </Suspense>
  );
}
