import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCardShell } from "@/components/auth/AuthCardShell";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { isSupabaseConfigured } from "@/lib/env";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Reset Password",
};

async function ForgotPasswordContent({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const params = await searchParams;
  return (
    <ForgotPasswordForm
      isResetMode={params.mode === "reset"}
      supabaseConfigured={isSupabaseConfigured()}
    />
  );
}

export default function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  return (
    <AuthCardShell
      title="Password Recovery"
      subtitle="Request a secure password reset link or set a new password."
    >
      <Suspense fallback={<Skeleton className="h-52 w-full" />}>
        <ForgotPasswordContent searchParams={searchParams} />
      </Suspense>
    </AuthCardShell>
  );
}
