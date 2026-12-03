import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCardShell } from "@/components/auth/AuthCardShell";
import { LoginForm } from "@/components/auth/LoginForm";
import { isSupabaseConfigured } from "@/lib/env";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Sign In",
};

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  return (
    <LoginForm
      nextPath={params.next}
      initialError={params.error}
      supabaseConfigured={isSupabaseConfigured()}
    />
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  return (
    <AuthCardShell
      title="Welcome Back, Elf"
      subtitle="Sign in to follow your Secret Santa journey, dares, and gift status."
    >
      <Suspense fallback={<Skeleton className="h-72 w-full" />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </AuthCardShell>
  );
}
