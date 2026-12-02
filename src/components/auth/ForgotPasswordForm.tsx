"use client";

import { useActionState, useEffect } from "react";
import Link from "next/link";
import { Loader2, Mail, KeyRound, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import {
  forgotPasswordAction,
  resetPasswordAction,
  type ActionState,
} from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingModal } from "@/components/ui/loading-modal";

const initialState: ActionState = { ok: false };

export function ForgotPasswordForm({
  isResetMode,
  supabaseConfigured,
}: {
  isResetMode: boolean;
  supabaseConfigured: boolean;
}) {
  const [forgotState, forgotAction, forgotPending] = useActionState(
    forgotPasswordAction,
    initialState
  );
  const [resetState, resetAction, resetPending] = useActionState(
    resetPasswordAction,
    initialState
  );

  const activeState = isResetMode ? resetState : forgotState;

  useEffect(() => {
    if (activeState.error) toast.error(activeState.error);
    if (activeState.ok && activeState.message) toast.success(activeState.message);
  }, [activeState]);

  if (activeState.ok) {
    return (
      <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
        <p className="text-sm font-medium text-emerald-900">
          {activeState.message}
        </p>
        <Button asChild className="w-full">
          <Link href={isResetMode ? "/dashboard" : "/login"}>
            {isResetMode ? "Continue to Dashboard" : "Return to Sign In"}
          </Link>
        </Button>
      </div>
    );
  }

  if (isResetMode) {
    return (
      <form action={resetAction} className="space-y-4">
        <LoadingModal
          open={resetPending}
          title="Updating Password..."
          description="Securing your account with your new password."
        />
        {resetState.error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            {resetState.error}
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="password">New Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            placeholder="Minimum 8 characters"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">Confirm New Password</Label>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            placeholder="Repeat new password"
            required
          />
        </div>
        <Button
          type="submit"
          className="w-full"
          size="lg"
          disabled={resetPending || !supabaseConfigured}
        >
          {resetPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Updating password...
            </>
          ) : (
            <>
              <KeyRound className="h-4 w-4" />
              Update Password
            </>
          )}
        </Button>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <LoadingModal
        open={forgotPending}
        title="Sending Reset Link..."
        description="Please wait while we send a password reset email to your inbox."
      />
      {forgotState.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          {forgotState.error}
        </div>
      )}

      <form action={forgotAction} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Registered Work Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="Enter your work email"
            required
          />
        </div>

        <Button
          type="submit"
          className="w-full"
          size="lg"
          disabled={forgotPending || !supabaseConfigured}
        >
          {forgotPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Sending reset link...
            </>
          ) : (
            <>
              <Mail className="h-4 w-4" />
              Send Reset Link
            </>
          )}
        </Button>
      </form>

      <p className="text-center text-sm text-[#4B5563]">
        Remembered your password?{" "}
        <Link
          href="/login"
          className="font-semibold text-[#B91C31] hover:underline"
        >
          Back to Sign In
        </Link>
      </p>
    </div>
  );
}
