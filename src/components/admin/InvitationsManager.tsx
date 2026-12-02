"use client";

import { useActionState, useEffect, useTransition } from "react";
import { Copy, Loader2, PlusCircle, Ticket, ShieldCheck, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import {
  createInvitationCodeAction,
  toggleInvitationCodeAction,
  type InviteCreateResult,
} from "@/lib/actions/invitations";
import { Button } from "@/components/ui/button";
import { DateTimePicker } from "@/components/ui/date-time-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { LoadingModal } from "@/components/ui/loading-modal";
import { formatISTDateTime } from "@/lib/utils";
import type { InvitationCodeSummary } from "@/lib/types/database";

const initialState: InviteCreateResult = { ok: false };

function toDefaultExpiryIST(startAtIso: string | null): string {
  const nowMs = Date.now();
  if (startAtIso) {
    const startMs = new Date(startAtIso).getTime();
    if (!Number.isNaN(startMs)) {
      const oneHourBefore = startMs - 60 * 60 * 1000;
      if (oneHourBefore > nowMs + 60_000) {
        const istMs = oneHourBefore + 5.5 * 60 * 60 * 1000;
        return new Date(istMs).toISOString().slice(0, 16);
      }
    }
  }
  const sevenDaysIstMs = nowMs + 7 * 24 * 60 * 60 * 1000 + 5.5 * 60 * 60 * 1000;
  return new Date(sevenDaysIstMs).toISOString().slice(0, 16);
}

export function InvitationsManager({
  eventId,
  startAtIso,
  registrationOpen,
  codes,
}: {
  eventId: string;
  startAtIso: string | null;
  registrationOpen: boolean;
  codes: InvitationCodeSummary[];
}) {
  const [state, formAction, isPending] = useActionState(
    createInvitationCodeAction,
    initialState
  );
  const [isToggling, startTransition] = useTransition();

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  function copyText(text: string, msg: string) {
    navigator.clipboard.writeText(text);
    toast.success(msg);
  }

  function handleToggle(id: string, nextVal: boolean) {
    startTransition(async () => {
      const res = await toggleInvitationCodeAction(id, nextVal);
      if (res.ok) {
        toast.success(nextVal ? "Invitation code enabled." : "Invitation code disabled.");
      } else {
        toast.error(res.error || "Unable to update code status.");
      }
    });
  }

  return (
    <div className="space-y-6">
      <LoadingModal
        open={isPending || isToggling}
        title={
          isPending
            ? "Generating Invitation Codes..."
            : "Updating Invitation Code..."
        }
        description={
          isPending
            ? "Creating single-use SHA-256 hashed invite codes inside PostgreSQL."
            : "Saving the updated invitation code status."
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>Generate Single-Use Invitation Codes</CardTitle>
          <CardDescription>
            Codes are generated atomically inside PostgreSQL via{" "}
            <code className="font-mono">generate_invitation_codes</code> and
            stored strictly as SHA-256 hashes. Expiration must be before event
            start.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {!registrationOpen ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Event registration must be open and in &ldquo;registration&rdquo;
                status to generate new invitation codes.
              </span>
            </div>
          ) : null}

          {state.ok && state.codes && state.codes.length > 0 ? (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800">
                  <ShieldCheck className="h-4 w-4" />
                  Copy Now — Shown Only Once ({state.codes.length})
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="navy"
                  onClick={() =>
                    copyText(
                      state.codes!.map((c) => c.invitation_code).join("\n"),
                      "All generated codes copied!"
                    )
                  }
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy All
                </Button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {state.codes.map((c) => (
                  <div
                    key={c.invitation_code}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 border border-emerald-200"
                  >
                    <code className="text-sm font-bold font-mono tracking-wider text-[#101827]">
                      {c.invitation_code}
                    </code>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        copyText(c.invitation_code, `Copied ${c.invitation_code}`)
                      }
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <form action={formAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="eventId" value={eventId} />

            <div className="space-y-1.5">
              <Label htmlFor="count">Number of Single-Use Codes (1–30)</Label>
              <Input
                id="count"
                name="count"
                type="number"
                defaultValue={10}
                min={1}
                max={30}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="expiresAt">Expiration Date &amp; Time (IST)</Label>
              <DateTimePicker
                id="expiresAt"
                name="expiresAt"
                defaultValue={toDefaultExpiryIST(startAtIso)}
                align="right"
                presets={[
                  { label: "08:00 AM", time24: "08:00" },
                  { label: "12:00 PM", time24: "12:00" },
                  { label: "06:00 PM", time24: "18:00" },
                  { label: "11:59 PM", time24: "23:59" },
                ]}
                required
              />
            </div>

            <div className="sm:col-span-2">
              <Button type="submit" disabled={isPending || !registrationOpen}>
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <PlusCircle className="h-4 w-4" />
                    Generate Invitation Codes
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h2 className="text-lg font-bold text-[#101827]">
          Issued Invitation Codes ({codes.length})
        </h2>

        {codes.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-[#4B5563]">
              No invitation codes generated yet.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">
            {codes.map((code, idx) => (
              <Card key={code.id}>
                <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Ticket className="h-4 w-4 text-[#B91C31]" />
                      <span className="font-bold text-[#101827] font-mono text-xs">
                        Invite #{codes.length - idx} ({code.id.slice(0, 8)})
                      </span>
                      <Badge variant={code.is_active ? "success" : "danger"}>
                        {code.is_active ? "Active" : "Disabled"}
                      </Badge>
                      <Badge variant={code.used_count >= code.max_uses ? "outline" : "gold"}>
                        {code.used_count >= code.max_uses ? "Redeemed" : "Available"}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#4B5563]">
                      Uses: <strong>{code.used_count}</strong> /{" "}
                      {code.max_uses} • Expires:{" "}
                      {code.expires_at
                        ? formatISTDateTime(code.expires_at)
                        : "No expiry"}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs font-medium text-[#4B5563]">
                      {code.is_active ? "Enabled" : "Disabled"}
                    </span>
                    <Switch
                      checked={code.is_active}
                      disabled={isToggling}
                      onCheckedChange={(val) => handleToggle(code.id, val)}
                    />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
