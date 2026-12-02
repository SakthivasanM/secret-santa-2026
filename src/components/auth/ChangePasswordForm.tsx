"use client";

import { useActionState, useEffect } from "react";
import { KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { changePasswordAction, type ActionState } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingModal } from "@/components/ui/loading-modal";

const initialState: ActionState = { ok: false };

export function ChangePasswordForm({ email }: { email: string }) {
  const [state, formAction, isPending] = useActionState(
    changePasswordAction,
    initialState
  );

  useEffect(() => {
    if (state.error) {
      toast.error(state.error);
    }
  }, [state.error]);

  return (
    <div className="space-y-4">
      <LoadingModal
        open={isPending}
        title="Updating Your Password..."
        description="Securing your account and taking you to the Secret Santa portal."
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-[#D6A84B]/40 bg-[#FFFBEB] p-3 text-xs text-[#101827]">
        <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[#B91C31]" />
        <div>
          <p className="font-semibold">First-Time Password Update Required</p>
          <p className="mt-0.5 text-[#4B5563]">
            Signed in as <span className="font-medium text-[#101827]">{email}</span>.
            Set a new personal password before entering your invite ticket.
          </p>
        </div>
      </div>

      {state.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
          {state.error}
        </div>
      ) : null}

      <form action={formAction} className="space-y-3.5">
        <div className="space-y-1">
          <Label htmlFor="password">New Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            placeholder="Min 8 chars, include a number"
            autoComplete="new-password"
            required
          />
        </div>

        <div className="space-y-1">
          <Label htmlFor="confirmPassword">Confirm New Password</Label>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            placeholder="Repeat your new password"
            autoComplete="new-password"
            required
          />
        </div>

        <Button type="submit" className="w-full" size="lg" disabled={isPending}>
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving password...
            </>
          ) : (
            <>
              <KeyRound className="h-4 w-4" />
              Update Password &amp; Continue
            </>
          )}
        </Button>
      </form>
    </div>
  );
}
