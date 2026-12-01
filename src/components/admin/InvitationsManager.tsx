"use client";

import { useActionState, useEffect, useTransition } from "react";
import { Copy, Loader2, PlusCircle, Ticket, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import {
  createInvitationCodeAction,
  toggleInvitationCodeAction,
  type InviteCreateResult,
} from "@/lib/actions/invitations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatISTDateTime } from "@/lib/utils";
import type { InvitationCode } from "@/lib/types/database";

const initialState: InviteCreateResult = { ok: false };

export function InvitationsManager({
  eventId,
  codes,
}: {
  eventId: string;
  codes: InvitationCode[];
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

  function copyCode(code: string) {
    navigator.clipboard.writeText(code);
    toast.success("Invitation code copied to clipboard!");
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
      <Card>
        <CardHeader>
          <CardTitle>Generate Cryptographic Invitation Code</CardTitle>
          <CardDescription>
            Plaintext codes are generated using Node CSPRNG and shown only once.
            Only the HMAC-SHA256 hash is persisted in PostgreSQL.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {state.ok && state.plainCode ? (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800">
                <ShieldCheck className="h-4 w-4" />
                Copy Now — Shown Only Once
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 border border-emerald-200">
                <code className="text-lg font-bold font-mono tracking-wider text-[#101827]">
                  {state.plainCode}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="navy"
                  onClick={() => copyCode(state.plainCode!)}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Code
                </Button>
              </div>
            </div>
          ) : null}

          <form action={formAction} className="grid gap-4 sm:grid-cols-3">
            <input type="hidden" name="eventId" value={eventId} />
            <div className="space-y-1.5">
              <Label htmlFor="label">Batch Label</Label>
              <Input
                id="label"
                name="label"
                placeholder="Engineering Team Batch 1"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="maxUses">Usage Limit</Label>
              <Input
                id="maxUses"
                name="maxUses"
                type="number"
                defaultValue={30}
                min={1}
                max={500}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="expiresAt">Expiration (IST, Optional)</Label>
              <Input id="expiresAt" name="expiresAt" type="datetime-local" />
            </div>

            <div className="sm:col-span-3">
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <PlusCircle className="h-4 w-4" />
                    Generate New Code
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
            {codes.map((code) => (
              <Card key={code.id}>
                <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Ticket className="h-4 w-4 text-[#B91C31]" />
                      <span className="font-bold text-[#101827]">
                        {code.label}
                      </span>
                      <Badge variant="outline" className="font-mono">
                        {code.code_prefix}••••
                      </Badge>
                      <Badge variant={code.is_enabled ? "success" : "danger"}>
                        {code.is_enabled ? "Active" : "Disabled"}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#4B5563]">
                      Uses: <strong>{code.current_uses}</strong> /{" "}
                      {code.max_uses} • Expires:{" "}
                      {code.expires_at
                        ? formatISTDateTime(code.expires_at)
                        : "No expiry"}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs font-medium text-[#4B5563]">
                      {code.is_enabled ? "Enabled" : "Disabled"}
                    </span>
                    <Switch
                      checked={code.is_enabled}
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
