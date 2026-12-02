"use client";

import { useActionState, useEffect, useTransition } from "react";
import { Loader2, Save, Sparkles, Clock, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import {
  triggerManualRevealAction,
  updateRevealSettingsAction,
  type SimpleActionResult,
} from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatISTDateTime } from "@/lib/utils";
import type { SecretSantaEvent } from "@/lib/types/database";

const initialState: SimpleActionResult = { ok: false };

function toISTDatetimeLocal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "2026-12-25T05:30";
  // Convert UTC timestamp to +05:30 local representation
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 16);
}

function isAfterDailyCronWindowIST(iso: string): boolean {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  const istTime = toISTDatetimeLocal(iso).slice(11, 16);
  return istTime > "05:30";
}

export function RevealSettingsForm({ event }: { event: SecretSantaEvent }) {
  const [state, formAction, isPending] = useActionState(
    updateRevealSettingsAction,
    initialState
  );
  const [isRevealing, startTransition] = useTransition();

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  function handleReveal(force: boolean) {
    startTransition(async () => {
      const res = await triggerManualRevealAction(event.id, force);
      if (res.ok) toast.success(res.message);
      else toast.error(res.error || "Unable to reveal event.");
    });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Schedule &amp; Reveal Configuration (IST)</CardTitle>
              <CardDescription>
                Vercel Cron automatically checks this schedule and executes the
                reveal at the configured Asia/Kolkata time.
              </CardDescription>
            </div>
            <Badge variant={event.is_revealed ? "success" : "gold"}>
              {event.is_revealed ? "Revealed" : "Scheduled"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="eventId" value={event.id} />

            <div className="space-y-1.5">
              <Label htmlFor="startDate">Event Start Date</Label>
              <Input
                id="startDate"
                name="startDate"
                type="date"
                defaultValue={event.start_date ?? ""}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="endDate">Event End Date</Label>
              <Input
                id="endDate"
                name="endDate"
                type="date"
                defaultValue={event.end_date ?? ""}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="revealAt">Reveal Date &amp; Time (IST)</Label>
              <Input
                id="revealAt"
                name="revealAt"
                type="datetime-local"
                defaultValue={toISTDatetimeLocal(event.reveal_at)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="status">Event Status</Label>
              <select
                id="status"
                name="status"
                defaultValue={event.status ?? "registration_open"}
                className="flex h-10 w-full rounded-xl border border-[#101827]/15 bg-white px-3.5 py-2 text-sm text-[#101827] focus:outline-none focus:ring-2 focus:ring-[#D6A84B]"
              >
                <option value="draft">Draft</option>
                <option value="registration_open">Registration Open</option>
                <option value="locked">Locked</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving schedule...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Schedule Settings
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="border-[#D6A84B]/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#B91C31]" />
            Automatic &amp; Manual Reveal Status
          </CardTitle>
          <CardDescription>
            Current target reveal time:{" "}
            <strong>{formatISTDateTime(event.reveal_at)}</strong>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {event.is_revealed ? (
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <div>
                <p className="font-bold">Santa Reveal Completed!</p>
                <p className="text-xs">
                  Revealed at {formatISTDateTime(event.revealed_at)}. Every
                  approved participant can now view who their Secret Santa was.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl bg-[#F3F4F6] p-4 text-xs text-[#4B5563]">
                <Clock className="h-4 w-4 shrink-0 text-[#B91C31] mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-[#101827]">
                    Vercel Cron Endpoint: <code className="font-mono">/api/cron/reveal</code>
                  </p>
                  <p>
                    Runs automatically once daily at <code className="font-mono">0 0 * * *</code>{" "}
                    UTC (<strong>05:30 AM IST</strong>) via <code className="font-mono">vercel.json</code>{" "}
                    and validates <code className="font-mono">Authorization: Bearer CRON_SECRET</code>.
                  </p>
                  {isAfterDailyCronWindowIST(event.reveal_at) ? (
                    <p className="text-amber-800">
                      Heads up: your reveal time is after 05:30 AM IST, so the
                      daily cron will auto-reveal on the following day&apos;s
                      05:30 AM IST run unless set to 05:30 AM IST or earlier (or
                      triggered manually below).
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="navy"
                  disabled={isRevealing || !event.assignments_generated}
                  onClick={() => handleReveal(false)}
                >
                  {isRevealing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Clock className="h-4 w-4" />
                  )}
                  Run Reveal Check (Respect Schedule)
                </Button>

                <Button
                  type="button"
                  variant="default"
                  disabled={isRevealing || !event.assignments_generated}
                  onClick={() => handleReveal(true)}
                >
                  {isRevealing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Trigger Immediate Reveal
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
