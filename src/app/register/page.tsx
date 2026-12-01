import type { Metadata } from "next";
import { AuthCardShell } from "@/components/auth/AuthCardShell";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = {
  title: "Register",
};

export default function RegisterPage() {
  return (
    <AuthCardShell
      title="Join Secret Santa 2026"
      subtitle="Create your account, verify your email, and redeem your team invite code."
    >
      <RegisterForm supabaseConfigured={isSupabaseConfigured()} />
    </AuthCardShell>
  );
}
