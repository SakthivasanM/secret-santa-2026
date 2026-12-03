import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCardShell } from "@/components/auth/AuthCardShell";
import { AuthCompleteHandler } from "@/components/auth/AuthCompleteHandler";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Completing Sign In",
};

async function AuthCompleteContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  return <AuthCompleteHandler nextPath={params.next ?? "/dashboard"} />;
}

export default function AuthCompletePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <AuthCardShell
      title="Activating Your Account"
      subtitle="Completing your secure Secret Santa portal sign-in."
    >
      <Suspense fallback={<Skeleton className="h-28 w-full" />}>
        <AuthCompleteContent searchParams={searchParams} />
      </Suspense>
    </AuthCardShell>
  );
}
