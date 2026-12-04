"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import {
  Copy,
  Loader2,
  PlusCircle,
  Ticket,
  ShieldCheck,
  AlertCircle,
  Users,
} from "lucide-react";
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
  eventName,
  startAtIso,
  registrationOpen,
  codes,
}: {
  eventId: string;
  eventName: string;
  startAtIso: string | null;
  registrationOpen: boolean;
  codes: InvitationCodeSummary[];
}) {
  const [state, formAction, isPending] = useActionState(
    createInvitationCodeAction,
    initialState
  );
  const [codeMode, setCodeMode] = useState<"single" | "shared">("single");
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
          <CardTitle>Generate Invitation Codes for {eventName}</CardTitle>
          <CardDescription>
            Generate either individual single-use tickets or one shared team
            invite code for <strong>{eventName}</strong>. Codes are stored
            strictly as SHA-256 hashes inside PostgreSQL.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {!registrationOpen ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Event registration must be open and in &ldquo;registration&rdquo;
                status to generate new invitation codes for{" "}
                <strong>{eventName}</strong>.
              </span>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={codeMode === "single" ? "navy" : "outline"}
              onClick={() => setCodeMode("single")}
              className="max-w-full h-auto min-h-8 py-1.5 whitespace-normal text-left"
            >
              <Ticket className="h-3.5 w-3.5 shrink-0" />
              <span>Single-Use Tickets (1 use each)</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={codeMode === "shared" ? "navy" : "outline"}
              onClick={() => setCodeMode("shared")}
              className="max-w-full h-auto min-h-8 py-1.5 whitespace-normal text-left"
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span>Shared Team Invite Code (multi-use)</span>
            </Button>
          </div>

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

          <form action={formAction} className="grid gap-4 sm:grid-cols-2 min-w-0">
            <input type="hidden" name="eventId" value={eventId} />

            {codeMode === "single" ? (
              <>
                <input type="hidden" name="maxUses" value={1} />
                <div className="space-y-1.5 min-w-0">
                  <Label htmlFor="count">
                    Number of Single-Use Codes (1–30)
                  </Label>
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
              </>
            ) : (
              <>
                <input type="hidden" name="count" value={1} />
                <div className="space-y-1.5 min-w-0">
                  <Label htmlFor="maxUses">
                    Team Invite Code Max Uses (2–500)
                  </Label>
                  <Input
                    id="maxUses"
                    name="maxUses"
                    type="number"
                    defaultValue={30}
                    min={2}
                    max={500}
                    required
                  />
                  <p className="text-xs text-[#4B5563]">
                    Creates 1 reusable code for <strong>{eventName}</strong>{" "}
                    that up to this many team members can redeem once each.
                  </p>
                </div>
              </>
            )}

            <div className="space-y-1.5 min-w-0">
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

            <div className="sm:col-span-2 min-w-0">
              <Button
                type="submit"
                disabled={isPending || !registrationOpen}
                className="w-full sm:w-auto max-w-full h-auto min-h-10 py-2.5 whitespace-normal text-center"
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    <span>Generating...</span>
                  </>
                ) : (
                  <>
                    <PlusCircle className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 break-words">
                      {codeMode === "shared"
                        ? `Generate Team Invite Code for ${eventName}`
                        : `Generate Invitation Codes for ${eventName}`}
                    </span>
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
                      {code.max_uses > 1 ? (
                        <Badge variant="navy">
                          Team Code ({code.max_uses} uses)
                        </Badge>
                      ) : null}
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
