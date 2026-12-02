"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, KeyRound, CheckCircle2, Clock, XCircle, PlusCircle } from "lucide-react";
import { toast } from "sonner";
import {
  redeemInvitationCodeAction,
  type RedeemResult,
} from "@/lib/actions/invitations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LoadingModal } from "@/components/ui/loading-modal";
import type { EventParticipant, SecretSantaEvent } from "@/lib/types/database";
import type { ParticipantEventMembership } from "@/lib/events";
import Link from "next/link";

const initialState: RedeemResult = { ok: false };

export function JoinEventForm({
  activeEvent,
  participant,
  memberships = [],
  openEvents = [],
}: {
  activeEvent: SecretSantaEvent | null;
  participant: EventParticipant | null;
  memberships?: ParticipantEventMembership[];
  openEvents?: SecretSantaEvent[];
}) {
  const router = useRouter();
  const [showAnotherCodeForm, setShowAnotherCodeForm] = useState(false);
  const [state, formAction, isPending] = useActionState(
    async (prev: RedeemResult, formData: FormData) => {
      const res = await redeemInvitationCodeAction(prev, formData);
      if (res.ok) {
        setShowAnotherCodeForm(false);
      }
      return res;
    },
    initialState
  );

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) {
      toast.success(state.message);
      router.refresh();
    }
  }, [state, router]);

  const joinedEventIds = new Set(memberships.map((m) => m.event.id));
  const unjoinedOpenEvents = openEvents.filter(
    (ev) => !joinedEventIds.has(ev.id)
  );
  const primaryMembership =
    memberships[0] ??
    (activeEvent && participant ? { event: activeEvent, participant } : null);

  if (primaryMembership && !showAnotherCodeForm) {
    const activeStatus = primaryMembership.participant.approval_status;
    const statusMap = {
      pending: {
        icon: Clock,
        badge: <Badge variant="warning">Pending Admin Approval</Badge>,
        title: "Your Spot Request Is Under Review",
        description: `You have redeemed your invitation code for ${primaryMembership.event.name}! An admin will review and approve your registration shortly.`,
      },
      approved: {
        icon: CheckCircle2,
        badge: <Badge variant="success">Approved Participant</Badge>,
        title: `You Are In ${primaryMembership.event.name}!`,
        description:
          "Your registration is approved. Head to your dashboard to check your assignment, daily challenges, and gift status.",
      },
      rejected: {
        icon: XCircle,
        badge: <Badge variant="danger">Registration Declined</Badge>,
        title: "Registration Was Not Approved",
        description:
          "Please reach out to your team's Secret Santa organizer if you believe this was a mistake.",
      },
    }[activeStatus];

    const StatusIcon = statusMap.icon;

    return (
      <div className="space-y-4 max-w-xl mx-auto">
        <Card>
          <CardContent className="p-8 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#101827]/5 text-[#B91C31]">
              <StatusIcon className="h-7 w-7" />
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Badge variant="gold">{primaryMembership.event.name}</Badge>
              {statusMap.badge}
            </div>
            <h2 className="text-xl font-bold text-[#101827]">
              {statusMap.title}
            </h2>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              {statusMap.description}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <Button asChild>
                <Link href="/dashboard">Go to Dashboard</Link>
              </Button>
              {unjoinedOpenEvents.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAnotherCodeForm(true)}
                >
                  <PlusCircle className="h-4 w-4" />
                  Join Another Event
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {memberships.length > 1 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Your Joined Events ({memberships.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {memberships.map((m) => (
                <div
                  key={m.event.id}
                  className="flex items-center justify-between rounded-xl bg-[#F3F4F6] px-3.5 py-2.5 text-sm"
                >
                  <span className="font-semibold text-[#101827]">
                    {m.event.name}
                  </span>
                  <Badge
                    variant={
                      m.participant.approval_status === "approved"
                        ? "success"
                        : m.participant.approval_status === "rejected"
                        ? "danger"
                        : "warning"
                    }
                  >
                    {m.participant.approval_status}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        ) : null}
      </div>
    );
  }

  return (
    <Card className="max-w-xl mx-auto">
      <LoadingModal
        open={isPending}
        title="Joining Secret Santa 2026..."
        description="Validating your invitation code and submitting your registration request."
      />
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>Redeem Team Invitation Code</CardTitle>
          {openEvents.length === 1 && activeEvent ? (
            <Badge variant="gold">
              ₹{activeEvent.gift_budget_min ?? 300}–₹
              {activeEvent.gift_budget_max ?? 500}
            </Badge>
          ) : openEvents.length > 1 ? (
            <Badge variant="gold">{openEvents.length} Open Events</Badge>
          ) : null}
        </div>
        <CardDescription>
          {openEvents.length > 1
            ? "Enter the invite code shared by your organizer — your code automatically enrolls you in your team's event."
            : activeEvent
            ? `Join "${activeEvent.name}" using the invite code shared by your admin.`
            : "Enter the Secret Santa invitation code shared by your organizer."}
        </CardDescription>
        {openEvents.length > 1 ? (
          <div className="flex flex-wrap gap-1.5 pt-2">
            {openEvents.map((ev) => (
              <Badge key={ev.id} variant="outline" className="text-xs">
                {ev.name}
              </Badge>
            ))}
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {state.error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
            {state.error}
          </div>
        )}

        {state.ok && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900">
            {state.message}
          </div>
        )}

        <form action={formAction} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="code">Invitation Code</Label>
            <Input
              id="code"
              name="code"
              type="text"
              placeholder="SS26-XXXXXXXXXXXX"
              className="font-mono uppercase tracking-wider"
              required
            />
            <p className="text-xs text-[#4B5563]">
              Codes are verified securely against hashed records and rate-limited
              for protection.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            {showAnotherCodeForm ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowAnotherCodeForm(false)}
                disabled={isPending}
              >
                Back
              </Button>
            ) : null}
            <Button type="submit" className="w-full" size="lg" disabled={isPending}>
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Validating code...
                </>
              ) : (
                <>
                  <KeyRound className="h-4 w-4" />
                  Join Event
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
