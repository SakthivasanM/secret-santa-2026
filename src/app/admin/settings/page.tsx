import { Suspense } from "react";
import type { Metadata } from "next";
import { SlidersHorizontal } from "lucide-react";
import { getActiveEvent, requireAdminUser } from "@/lib/auth";
import { RevealSettingsForm } from "@/components/admin/RevealSettingsForm";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";

export const metadata: Metadata = {
  title: "Reveal & Settings",
};

async function AdminSettingsContent() {
  await requireAdminUser();
  const activeEvent = await getActiveEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={SlidersHorizontal}
        title="No Active Event"
        description="Create an event first to configure reveal dates and automatic cron behavior."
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
          Reveal Management &amp; Settings
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Configure Asia/Kolkata reveal timing and run the secure admin reveal
          backup for <strong className="text-[#101827]">{activeEvent.name}</strong>.
        </p>
      </div>

      <RevealSettingsForm event={activeEvent} />
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminSettingsContent />
    </Suspense>
  );
}
