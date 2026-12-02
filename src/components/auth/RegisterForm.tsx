"use client";

import { useActionState, useEffect } from "react";
import Link from "next/link";
import { Loader2, UserPlus, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { registerAction, type ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingModal } from "@/components/ui/loading-modal";

const initialState: ActionState = { ok: false };

export function RegisterForm({
  supabaseConfigured,
}: {
  supabaseConfigured: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    registerAction,
    initialState
  );

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  if (state.ok) {
    return (
      <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
        <h2 className="text-lg font-bold text-emerald-900">
          Verify Your Email Address
        </h2>
        <p className="text-sm text-emerald-800 leading-relaxed">
          {state.message}
        </p>
        <p className="text-xs text-emerald-700">
          Once verified, sign in and enter your team invitation code to join the
          2026 Secret Santa event.
        </p>
        <Button asChild className="w-full mt-2">
          <Link href="/login">Go to Sign In</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <LoadingModal
        open={isPending}
        title="Creating Your Account..."
        description="Setting up your participant profile and preparing your portal."
      />
      {!supabaseConfigured && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 flex gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <p className="font-semibold">Registration Not Configured Yet</p>
            <p className="mt-0.5">
              Set authentication credentials in <code className="font-mono">.env.local</code>{" "}
              to activate participant registration.
            </p>
          </div>
        </div>
      )}

      {state.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs font-medium text-red-800">
          {state.error}
        </div>
      )}

      <form action={formAction} className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="fullName">Full Name</Label>
          <Input
            id="fullName"
            name="fullName"
            type="text"
            placeholder="Enter your full name"
            autoComplete="name"
            className="h-9"
            required
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="email">Work Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="Enter your work email"
            autoComplete="email"
            className="h-9"
            required
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            placeholder="Min 8 chars, include a number"
            autoComplete="new-password"
            className="h-9"
            required
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="confirmPassword">Confirm Password</Label>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            placeholder="Repeat your password"
            autoComplete="new-password"
            className="h-9"
            required
          />
        </div>

        <Button
          type="submit"
          className="w-full h-10"
          disabled={isPending || !supabaseConfigured}
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Creating account...
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" />
              Create Participant Account
            </>
          )}
        </Button>
      </form>

      <p className="text-center text-sm text-[#4B5563]">
        Already registered?{" "}
        <Link
          href="/login"
          className="font-semibold text-[#B91C31] hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
