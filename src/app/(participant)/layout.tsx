import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getActiveEvent, requireAuthenticatedUser } from "@/lib/auth";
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
  const activeEvent = await getActiveEvent();

  return (
    <DashboardShell
      profile={auth.profile}
      email={auth.email}
      mode="participant"
      eventTitle={activeEvent?.name ?? null}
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
