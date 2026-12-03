"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, LogIn, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { loginAction, type ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingModal } from "@/components/ui/loading-modal";

const initialState: ActionState = { ok: false };

export function LoginForm({
  nextPath,
  supabaseConfigured,
  initialError,
}: {
  nextPath?: string;
  supabaseConfigured: boolean;
  initialError?: string;
}) {
  const [email, setEmail] = useState("");
  const [state, formAction, isPending] = useActionState(
    loginAction,
    initialState
  );

  useEffect(() => {
    if (state.error) {
      toast.error(state.error);
    }
  }, [state.error]);

  return (
    <div className="space-y-5">
      <LoadingModal
        open={isPending}
        title="Signing You In..."
        description="Verifying your credentials and loading your Secret Santa portal."
      />
      {!supabaseConfigured && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 flex gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <p className="font-semibold">Portal Authentication Not Configured Yet</p>
            <p className="mt-0.5">
              Configure the required authentication API URL and public key in{" "}
              <code className="font-mono">.env.local</code> to activate sign-in.
            </p>
          </div>
        </div>
      )}

      {initialError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          {initialError === "auth_callback_failed"
            ? "Authentication link expired or invalid. Please sign in again."
            : initialError === "profile_unavailable"
            ? "Your account authenticated, but your profile record could not be loaded from public.profiles. Ensure the database SQL migrations and table GRANT permissions have been applied."
            : initialError === "supabase_unconfigured"
            ? "Authentication API URL or public key is missing/invalid in environment configuration."
            : initialError}
        </div>
      )}

      {state.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 space-y-1">
          <p className="font-medium">{state.error}</p>
          {state.error.toLowerCase().includes("invalid") ? (
            <p className="text-[11px] text-red-700/90">
              Added by an admin? Sign in with the temporary password your admin
              set, open your personal Activation Link, or use{" "}
              <Link
                href="/forgot-password"
                className="font-semibold underline"
              >
                Forgot password?
              </Link>
              .
            </p>
          ) : null}
        </div>
      )}

      <form action={formAction} className="space-y-4">
        {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}

        <div className="space-y-1.5">
          <Label htmlFor="email">Work Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your work email"
            autoComplete="email"
            required
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-[#B91C31] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            id="password"
            name="password"
            type="password"
            placeholder="••••••••"
            autoComplete="current-password"
            required
          />
        </div>

        <Button
          type="submit"
          className="w-full"
          size="lg"
          disabled={isPending || !supabaseConfigured}
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Signing in...
            </>
          ) : (
            <>
              <LogIn className="h-4 w-4" />
              Sign In
            </>
          )}
        </Button>
      </form>

      <p className="text-center text-sm text-[#4B5563]">
        New to the Secret Santa game?{" "}
        <Link
          href="/register"
          className="font-semibold text-[#B91C31] hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
