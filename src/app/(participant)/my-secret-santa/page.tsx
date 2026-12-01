import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Gift,
  MessageSquareHeart,
  PackageCheck,
  Sparkles,
  IndianRupee,
  Lock,
} from "lucide-react";
import {
  getActiveEvent,
  getParticipantRecord,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { formatINR, getInitials } from "@/lib/utils";
import type { Profile } from "@/lib/types/database";

export const metadata: Metadata = {
  title: "My Secret Receiver",
};

async function MySecretSantaContent() {
  const auth = await requireAuthenticatedUser();
  const activeEvent = await getActiveEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Gift}
        title="No Active Event"
        description="Wait for an active Secret Santa event to be created."
      />
    );
  }

  const participant = await getParticipantRecord(activeEvent.id, auth.userId);
  if (!participant || participant.status !== "approved") {
    return (
      <EmptyState
        icon={Lock}
        title="Approval Required"
        description="You must be an approved participant before viewing your Secret Receiver."
        actionLabel="Check Join Status"
        actionHref="/join-event"
      />
    );
  }

  const supabase = await createClient();
  const { data: assignment } = await supabase
    .from("santa_assignments")
    .select("recipient_id")
    .eq("event_id", activeEvent.id)
    .eq("santa_id", auth.userId)
    .maybeSingle<{ recipient_id: string }>();

  if (!assignment?.recipient_id) {
    return (
      <EmptyState
        icon={Sparkles}
        title="Allocation Pending"
        description="The organizer has not generated Secret Santa pairings yet. Check back once the participant list is locked and drawn!"
        actionLabel="Back to Dashboard"
        actionHref="/dashboard"
      />
    );
  }

  const { data: recipient } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", assignment.recipient_id)
    .maybeSingle<Profile>();

  if (!recipient) {
    return (
      <EmptyState
        icon={Sparkles}
        title="Recipient Profile Unavailable"
        description="Unable to load your assigned Secret Receiver right now. Please try refreshing."
        actionLabel="Back to Dashboard"
        actionHref="/dashboard"
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Your Secret Receiver
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Visible strictly to you via Supabase Row Level Security. Keep this a
          festive secret!
        </p>
      </div>

      <Card className="border-[#D6A84B]/40 overflow-hidden">
        <div className="h-2 bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16">
                {recipient.avatar_url ? (
                  <AvatarImage
                    src={recipient.avatar_url}
                    alt={recipient.full_name}
                  />
                ) : null}
                <AvatarFallback className="text-lg">
                  {getInitials(recipient.full_name)}
                </AvatarFallback>
              </Avatar>
              <div>
                <Badge variant="gold" className="mb-1">
                  Assigned Receiver
                </Badge>
                <CardTitle className="text-2xl">
                  {recipient.full_name}
                </CardTitle>
                <CardDescription>
                  {recipient.department || "Development Team"} •{" "}
                  {recipient.email}
                </CardDescription>
              </div>
            </div>

            <div className="rounded-2xl bg-[#101827] px-4 py-3 text-white text-center">
              <div className="flex items-center justify-center gap-1 text-xs text-[#D6A84B] font-semibold">
                <IndianRupee className="h-3.5 w-3.5" />
                Gift Budget
              </div>
              <p className="text-lg font-bold">
                {formatINR(activeEvent.min_budget_inr)}–
                {formatINR(activeEvent.max_budget_inr)}
              </p>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl bg-[#F3F4F6] p-4 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#B91C31]">
                Wishlist &amp; Gift Ideas
              </p>
              <p className="text-sm text-[#101827] leading-relaxed">
                {recipient.wishlist ||
                  "They haven't added wishlist items yet. Send them an anonymous message asking for hints!"}
              </p>
            </div>

            <div className="rounded-2xl bg-[#F3F4F6] p-4 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#101827]">
                Interests, Snacks &amp; Preferences
              </p>
              <p className="text-sm text-[#101827] leading-relaxed">
                {recipient.gift_preferences ||
                  "No specific preferences listed yet."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild>
              <Link href="/messages">
                <MessageSquareHeart className="h-4 w-4" />
                Send Anonymous Message / Clue
              </Link>
            </Button>
            <Button asChild variant="navy">
              <Link href="/gifts">
                <PackageCheck className="h-4 w-4" />
                Update Gift Status
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function MySecretSantaPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <MySecretSantaContent />
    </Suspense>
  );
}
