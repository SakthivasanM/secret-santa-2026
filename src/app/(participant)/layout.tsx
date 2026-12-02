import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getParticipantEventContext, requireAuthenticatedUser } from "@/lib/auth";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";

async function ParticipantLayoutInner({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await requireAuthenticatedUser();
  if (auth.mustChangePassword) {
    redirect("/change-password");
  }
  const { activeEvent, memberships } = await getParticipantEventContext(
    auth.userId
  );

  return (
    <DashboardShell
      profile={auth.profile}
      email={auth.email}
      mode="participant"
      eventTitle={memberships.length > 0 ? activeEvent?.name ?? null : null}
      events={memberships.map((m) => ({
        id: m.event.id,
        name: m.event.name,
      }))}
      selectedEventId={memberships.length > 0 ? activeEvent?.id ?? null : null}
    >
      {children}
    </DashboardShell>
  );
}

export default function ParticipantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F3F4F6] p-6 sm:p-10">
          <div className="mx-auto max-w-6xl">
            <DashboardSkeleton />
          </div>
        </div>
      }
    >
      <ParticipantLayoutInner>{children}</ParticipantLayoutInner>
    </Suspense>
  );
}
