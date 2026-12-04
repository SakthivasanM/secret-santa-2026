"use client";

import { useActionState, useEffect } from "react";
import {
  Gift,
  CheckCircle2,
  Lock,
  Loader2,
  Users,
  ShoppingBag,
  PackageCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { markGiftReceivedAction } from "@/lib/actions/game-flow";
import type { SimpleActionResult } from "@/lib/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoadingModal } from "@/components/ui/loading-modal";
import { formatISTDateTime, getAvatarUrl, getInitials } from "@/lib/utils";
import type {
  GiftReceivedBoardRow,
  ReceiverGameState,
} from "@/lib/types/database";

const initialState: SimpleActionResult = { ok: false };

const STATUS_LABELS: Record<string, string> = {
  planning: "Planning",
  purchased: "Purchased",
  wrapped: "Wrapped",
  delivered: "Delivered",
  received: "Received",
};

export function GiftReceivedPanel({
  eventId,
  eventName,
  receiverState,
  giftBoard,
  migrationRequired,
}: {
  eventId: string;
  eventName: string;
  receiverState: ReceiverGameState | null;
  giftBoard: GiftReceivedBoardRow[];
  migrationRequired: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    markGiftReceivedAction,
    initialState
  );

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  if (migrationRequired) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        Database migration <code>0014_secret_santa_redesign_workflow.sql</code>{" "}
        needs to be applied before Gift Received confirmation becomes active.
      </div>
    );
  }

  const dareApproved = receiverState?.dare_status === "approved";
  const revealed = Boolean(receiverState?.santa_revealed);
  const giftStatus = receiverState?.gift_status ?? "planning";
  const giftReceived = Boolean(receiverState?.gift_received);
  const canConfirm =
    revealed && dareApproved && giftStatus === "delivered" && !giftReceived;

  const receivedCount = giftBoard.filter((r) => r.gift_received).length;

  const steps = [
    { key: "planning", label: "Planning", icon: Sparkles },
    { key: "purchased", label: "Purchased", icon: ShoppingBag },
    { key: "wrapped", label: "Wrapped", icon: PackageCheck },
    { key: "delivered", label: "Delivered", icon: Gift },
    { key: "received", label: "Received", icon: CheckCircle2 },
  ];
  const currentIdx = giftReceived
    ? 4
    : Math.max(
        0,
        steps.findIndex((s) => s.key === giftStatus)
      );

  return (
    <div className="space-y-6">
      <LoadingModal
        open={isPending}
        title="Confirming Gift Received..."
        description="Saving confirmation timestamp and notifying your Secret Santa."
      />

      <Card className="border-[#D6A84B]/40 overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#166534]" />
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Gift className="h-5 w-5 text-[#B91C31]" />
                Your Incoming Gift ({eventName})
              </CardTitle>
              <CardDescription className="mt-1">
                From{" "}
                <strong>
                  {revealed
                    ? receiverState?.santa_name || "Your Secret Santa"
                    : "Your Secret Santa"}
                </strong>{" "}
                • Team Budget: ₹300–₹500
              </CardDescription>
            </div>
            <Badge
              variant={
                giftReceived
                  ? "success"
                  : giftStatus === "delivered"
                    ? "gold"
                    : "outline"
              }
            >
              {giftReceived
                ? "Received"
                : STATUS_LABELS[giftStatus] || giftStatus}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {!revealed || !dareApproved ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 flex items-start gap-2.5">
              <Lock className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
              <div>
                <p className="font-bold">Gift Stage Locked</p>
                <p className="text-xs mt-0.5">
                  {!revealed
                    ? "Complete Find Your Secret Santa and wait for the official reveal first."
                    : "Complete your Dare Challenge and get it verified to unlock your Secret Santa gift delivery!"}
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* 5-Stage Progress Indicator */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {steps.map((step, index) => {
                  const Icon = step.icon;
                  const completed = index <= currentIdx;
                  return (
                    <div
                      key={step.key}
                      className={`rounded-xl border p-3 text-center ${
                        completed
                          ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                          : "border-gray-200 bg-[#F9FAFB] text-gray-500"
                      }`}
                    >
                      <Icon className="mx-auto h-4 w-4 mb-1" />
                      <p className="text-xs font-bold">{step.label}</p>
                    </div>
                  );
                })}
              </div>

              {giftReceived ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 space-y-1.5">
                  <p className="font-bold text-emerald-900 flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                    Gift Received Confirmed!
                  </p>
                  {receiverState?.gift_received_at ? (
                    <p className="text-xs text-emerald-800">
                      Confirmed on{" "}
                      {formatISTDateTime(receiverState.gift_received_at)}
                    </p>
                  ) : null}
                  {receiverState?.gift_received_note ? (
                    <p className="text-xs text-[#101827] pt-1">
                      Your note: &ldquo;{receiverState.gift_received_note}&rdquo;
                    </p>
                  ) : null}
                </div>
              ) : canConfirm ? (
                <form action={formAction} className="space-y-3">
                  <input type="hidden" name="eventId" value={eventId} />
                  <div className="rounded-xl border border-[#D6A84B]/40 bg-[#FFFDF7] p-3.5 text-sm text-[#101827]">
                    <strong>{receiverState?.santa_name}</strong> marked your gift
                    as <strong>Delivered</strong>! Click below once you have
                    received it.
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="gift-received-note">
                      Thank-You Note (Optional)
                    </Label>
                    <Textarea
                      id="gift-received-note"
                      name="giftReceivedNote"
                      rows={2}
                      placeholder="Thank you so much for the thoughtful gift!"
                    />
                  </div>
                  <Button type="submit" disabled={isPending} size="lg">
                    {isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Confirming...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        I Received My Gift
                      </>
                    )}
                  </Button>
                </form>
              ) : (
                <div className="rounded-xl bg-[#F3F4F6] p-4 text-xs text-[#4B5563]">
                  Current gift progress: <strong>{STATUS_LABELS[giftStatus]}</strong>.
                  The <strong>&ldquo;I Received My Gift&rdquo;</strong> button
                  activates once your Secret Santa marks your gift as Delivered.
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Shared Team Gift Celebration Board */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-[#B91C31]" />
              Team Gift Celebration Board
            </CardTitle>
            <Badge variant="success">
              {receivedCount}/{giftBoard.length} Received
            </Badge>
          </div>
          <CardDescription>
            Real-time team celebration progress as gifts arrive (never exposes
            private Secret Santa pairs before official reveal).
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {giftBoard.map((row) => (
            <div
              key={row.user_id}
              className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-[#F9FAFB] p-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar className="h-8 w-8 shrink-0">
                  <AvatarImage
                    src={getAvatarUrl(row.avatar_url, row.display_name)}
                    alt={row.display_name}
                  />
                  <AvatarFallback>
                    {getInitials(row.display_name)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#101827]">
                    {row.display_name}
                  </p>
                  <p className="truncate text-[11px] text-[#4B5563]">
                    {row.gift_received && row.gift_received_at
                      ? `Received ${formatISTDateTime(row.gift_received_at)}`
                      : row.department || "Engineering"}
                  </p>
                </div>
              </div>
              <Badge variant={row.gift_received ? "success" : "outline"}>
                {row.gift_received ? "Received" : "Pending"}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
