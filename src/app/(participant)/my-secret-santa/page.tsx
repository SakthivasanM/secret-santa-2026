import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Gift,
  Flame,
  PackageCheck,
  Sparkles,
  IndianRupee,
  Lock,
  CheckCircle2,
  SearchCheck,
} from "lucide-react";
import {
  getParticipantEventContext,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { fetchParticipantGameFlowData } from "@/lib/game-flow";
import { createClient } from "@/lib/supabase/server";
import { GiftBoxReveal } from "@/components/christmas/GiftBoxReveal";
import { ParticipantSectionTabs } from "@/components/participant/ParticipantSectionTabs";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import {
  formatINR,
  formatISTDateTime,
  getAvatarUrl,
  getInitials,
} from "@/lib/utils";
import {
  isEventRevealed,
  type MyAssignmentProfile,
  type RevealedSantaIdentity,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "My Secret Santa",
};

async function MySecretSantaContent() {
  const auth = await requireAuthenticatedUser();
  const { activeEvent, participant } = await getParticipantEventContext(
    auth.userId
  );

  if (!activeEvent) {
    return (
      <EmptyState
        icon={Gift}
        title="No Active Event"
        description="Wait for an active Secret Santa event to be created."
      />
    );
  }

  if (!participant || participant.approval_status !== "approved") {
    return (
      <EmptyState
        icon={Lock}
        title="Approval Required"
        description="You must be an approved participant before viewing your Secret Santa status."
        actionLabel="Check Join Status"
        actionHref="/join-event"
      />
    );
  }

  const supabase = await createClient();
  const revealed = isEventRevealed(activeEvent);

  const [{ data: assignRows }, gameFlow, santaRpc] = await Promise.all([
    supabase.rpc("get_my_assignment", { p_event_id: activeEvent.id }),
    fetchParticipantGameFlowData(activeEvent.id),
    revealed
      ? supabase.rpc("get_my_santa_identity", { p_event_id: activeEvent.id })
      : Promise.resolve({ data: null }),
  ]);

  const recipient = (
    Array.isArray(assignRows) ? assignRows[0] : null
  ) as MyAssignmentProfile | null;

  const revealedSanta = (
    Array.isArray(santaRpc.data) ? santaRpc.data[0] : null
  ) as RevealedSantaIdentity | null;

  const recState = gameFlow.receiverState;
  const guessSubmitted = Boolean(recState?.guessed_at);

  return (
    <div className="space-y-7">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          My Secret Santa &amp; Receiver
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Discover who your Secret Santa is once the official reveal goes live,
          and manage your assigned Receiver&apos;s gift preferences.
        </p>
      </div>

      <ParticipantSectionTabs
        tabs={[
          { href: "/find-your-santa", label: "Challenge 1: Find Your Santa" },
          { href: "/dare-challenge", label: "Challenge 2: Dare Challenge" },
          { href: "/my-secret-santa", label: "Reveal & My Receiver" },
        ]}
      />

      {/* Section A: Who Your Secret Santa Is */}
      {revealed && revealedSanta ? (
        <div className="space-y-4">
          <GiftBoxReveal
            eventId={activeEvent.id}
            eventTitle={activeEvent.name}
            isRevealed={revealed}
            revealAtIso={activeEvent.reveal_at}
            receiverName={auth.profile.display_name}
            santa={revealedSanta}
          />
          {recState?.guessed_santa_name ? (
            <Card className="border-emerald-200 bg-emerald-50/60">
              <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm text-[#101827]">
                  <p className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    Challenge 1 Guess Result:{" "}
                    {recState.guess_is_correct
                      ? "Correct Guess!"
                      : `You guessed ${recState.guessed_santa_name}`}
                  </p>
                  {recState.guess_message ? (
                    <p className="text-xs text-[#4B5563] mt-0.5">
                      Your message: &ldquo;{recState.guess_message}&rdquo;
                    </p>
                  ) : null}
                </div>
                <Button asChild size="sm">
                  <Link href="/dare-challenge">
                    <Flame className="h-4 w-4" />
                    Open Dare Challenge
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : (
        <Card className="border-[#D6A84B]/35">
          <CardContent className="p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                <Lock className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-bold text-base text-[#101827]">
                    Your Secret Santa Is Still Under Wraps
                  </h2>
                  <Badge variant="gold">
                    {guessSubmitted ? "Guess Submitted" : "Challenge 1 Required"}
                  </Badge>
                </div>
                <p className="text-xs text-[#4B5563]">
                  {guessSubmitted
                    ? `You guessed ${recState?.guessed_santa_name ?? "a teammate"}. Identities unlock simultaneously once every teammate submits Challenge 1 and the official reveal goes live (targeted around ${formatISTDateTime(activeEvent.reveal_at)}).`
                    : "Submit your Find Your Secret Santa guess first! The official reveal unlocks once 100% of team members finish Challenge 1."}
                </p>
              </div>
            </div>

            {!guessSubmitted ? (
              <Button asChild size="sm" className="shrink-0">
                <Link href="/find-your-santa">
                  <SearchCheck className="h-4 w-4" />
                  Submit Guess
                </Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      )}

      {/* Section B: Who You Are Secret Santa For */}
      {!recipient ? (
        <Card>
          <CardContent className="p-6 text-center space-y-2">
            <Sparkles className="mx-auto h-8 w-8 text-[#D6A84B]" />
            <p className="font-bold text-[#101827]">
              Receiver Assignment Pending
            </p>
            <p className="text-xs text-[#4B5563]">
              Your randomly matched Receiver will appear automatically once
              registration closes.
            </p>
          </CardContent>
        </Card>
      ) : !Boolean(gameFlow.receiverState?.guessed_at) ? (
        <Card className="border-amber-200 bg-amber-50/40">
          <CardContent className="p-6 text-center space-y-3">
            <Lock className="mx-auto h-8 w-8 text-[#B91C31]" />
            <p className="font-bold text-[#101827]">
              Complete Challenge 1 to Unlock Your Receiver
            </p>
            <p className="text-xs text-[#4B5563] max-w-md mx-auto">
              Submit your Find Your Santa guess in Challenge 1 first. Once
              completed, your assigned Receiver and their wishlist will appear
              here.
            </p>
            <Button asChild size="sm">
              <Link href="/find-your-santa">
                <SearchCheck className="h-4 w-4" />
                Go to Challenge 1
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-[#D6A84B]/40 overflow-hidden">
          <div className="h-2 bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />
          <CardHeader>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <Avatar className="h-16 w-16">
                  <AvatarImage
                    src={getAvatarUrl(
                      recipient.avatar_url,
                      recipient.display_name
                    )}
                    alt={recipient.display_name}
                  />
                  <AvatarFallback className="text-lg">
                    {getInitials(recipient.display_name)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <Badge variant="gold" className="mb-1">
                    Assigned Receiver (Keep Private!)
                  </Badge>
                  <CardTitle className="text-2xl">
                    {recipient.display_name}
                  </CardTitle>
                  <CardDescription>
                    {recipient.department || "Kryptos"}
                    {recipient.designation ? ` • ${recipient.designation}` : ""}
                  </CardDescription>
                </div>
              </div>

              <div className="rounded-2xl bg-[#101827] px-4 py-3 text-white text-center">
                <div className="flex items-center justify-center gap-1 text-xs text-[#D6A84B] font-semibold">
                  <IndianRupee className="h-3.5 w-3.5" />
                  Gift Budget
                </div>
                <p className="text-lg font-bold">
                  {formatINR(activeEvent.gift_budget_min ?? 300)}–
                  {formatINR(activeEvent.gift_budget_max ?? 500)}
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
                    "They haven't added wishlist items yet."}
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
                <Link href="/dare-challenge">
                  <Flame className="h-4 w-4" />
                  {(() => {
                    const status = gameFlow.santaDuty?.dare_status ?? "not_assigned";
                    if (status === "approved") return "Dare Verified";
                    if (status === "change_requested" || status === "rejected") {
                      return "Update Dare";
                    }
                    if (status === "assigned" || status === "submitted") {
                      return "Check Dare Status";
                    }
                    return "Give Dare";
                  })()}
                </Link>
              </Button>
              <Button asChild variant="navy">
                <Link href="/my-gift">
                  <PackageCheck className="h-4 w-4" />
                  Update Gift Progress
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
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
