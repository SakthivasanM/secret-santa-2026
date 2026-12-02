import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAuthenticatedUser } from "@/lib/auth";
import { AuthCardShell } from "@/components/auth/AuthCardShell";
import { ChangePasswordForm } from "@/components/auth/ChangePasswordForm";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Change Password",
};

async function ChangePasswordContent() {
  const auth = await requireAuthenticatedUser();
  if (!auth.mustChangePassword) {
    redirect(auth.profile.role === "admin" ? "/admin/dashboard" : "/dashboard");
  }

  return <ChangePasswordForm email={auth.email} />;
}

export default function ChangePasswordPage() {
  return (
    <AuthCardShell
      title="Set Your Password"
      subtitle="Replace your temporary password to secure your Secret Santa account."
    >
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <ChangePasswordContent />
      </Suspense>
    </AuthCardShell>
  );
}
