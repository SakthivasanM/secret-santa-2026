import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Gift,
  Trophy,
  MessageSquareHeart,
  PackageCheck,
  Sparkles,
  Clock,
  KeyRound,
  ArrowRight,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  BellRing,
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
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { CountdownTimer } from "@/components/christmas/CountdownTimer";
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
  type Gift as GiftRecord,
  type MyAssignmentProfile,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Participant Dashboard",
};

async function ParticipantDashboardContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const auth = await requireAuthenticatedUser();
  const activeEvent = await getActiveEvent();

  const forbiddenBanner =
    params.error === "forbidden" ? (
      <div className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs font-medium text-amber-950">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
        <span>
          Admin Console access is restricted to event organizers. You are signed
          in with a participant account.
        </span>
      </div>
    ) : null;

  if (!activeEvent) {
    return (
      <div className="space-y-6">
        {forbiddenBanner}
        <EmptyState
          icon={Sparkles}
          title="Secret Santa 2026 Starts Soon"
          description="No active Secret Santa event has been published yet. Check back shortly or contact your team organizer."
        />
      </div>
    );
  }

  const participant = await getParticipantRecord(activeEvent.id, auth.userId);

  if (!participant) {
    return (
      <div className="space-y-6">
        {forbiddenBanner}
        <div className="relative overflow-hidden rounded-3xl border border-[#D6A84B]/30 bg-gradient-to-br from-[#101827] via-[#172136] to-[#2B1220] p-6 text-white shadow-xl sm:p-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#B91C31]/25 blur-3xl"
          />
          <div className="relative z-10 max-w-xl space-y-4">
            <Badge variant="gold">Welcome, {auth.profile.display_name}</Badge>
            <h1
              className="text-3xl font-bold sm:text-4xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {activeEvent.name}
            </h1>
            <p className="text-sm text-gray-300 leading-relaxed">
              Redeem your team invitation code to join the 5-day Christmas
              Secret Santa exchange and unlock your Secret Receiver!
            </p>
            <Button asChild variant="gold" size="lg" className="mt-2">
              <Link href="/join-event">
                <KeyRound className="h-4 w-4" />
                Enter Invitation Code
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (participant.approval_status === "pending") {
    return (
      <div className="space-y-6">
        {forbiddenBanner}
        <Card className="border-amber-200 bg-white">
          <CardContent className="p-8 sm:p-12 text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 border border-amber-200">
              <Clock className="h-8 w-8" />
            </div>
            <Badge variant="warning">Pending Admin Approval</Badge>
            <h1
              className="text-2xl font-bold text-[#101827] sm:text-3xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Hold Tight, {auth.profile.display_name}!
            </h1>
            <p className="mx-auto max-w-md text-sm text-[#4B5563] leading-relaxed">
              Your invitation code for <strong>{activeEvent.name}</strong> has
              been redeemed. Once the organizer approves your registration and
              runs the Secret Santa draw, your dashboard will unlock!
            </p>
            <Button asChild variant="outline" className="mt-2">
              <Link href="/profile">Update Your Wishlist Meanwhile</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (participant.approval_status === "rejected") {
    return (
      <div className="space-y-6">
        {forbiddenBanner}
        <Card className="border-red-200 bg-white">
          <CardContent className="p-8 sm:p-12 text-center space-y-3">
            <XCircle className="mx-auto h-12 w-12 text-red-600" />
            <Badge variant="danger">Registration Declined</Badge>
            <h1 className="text-xl font-bold text-[#101827]">
              Unable to Join This Event
            </h1>
            <p className="text-sm text-[#4B5563]">
              Please contact your team Secret Santa organizer for help.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const supabase = await createClient();
  const revealed = isEventRevealed(activeEvent);

  const [
    { data: assignmentRows },
    { data: challenges },
    { data: gift },
    { data: totalPointsData },
  ] = await Promise.all([
    supabase.rpc("get_my_assignment", { p_event_id: activeEvent.id }),
    supabase
      .from("challenges")
      .select("id")
      .eq("event_id", activeEvent.id)
      .eq("is_active", true),
    supabase
      .from("gifts")
      .select("*")
      .eq("event_id", activeEvent.id)
      .eq("santa_id", auth.userId)
      .maybeSingle<GiftRecord>(),
    supabase.rpc("get_my_participant_points", { p_event_id: activeEvent.id }),
  ]);

  const challengeIds = (challenges ?? []).map((c: { id: string }) => c.id);
  const { data: submissions } =
    challengeIds.length > 0
      ? await supabase
          .from("challenge_submissions")
          .select("id, status")
          .in("challenge_id", challengeIds)
          .eq("user_id", auth.userId)
      : { data: [] as Array<{ id: string; status: string }> };

  const recipientProfile = (
    Array.isArray(assignmentRows) ? assignmentRows[0] : null
  ) as MyAssignmentProfile | null;

  const totalPoints = typeof totalPointsData === "number" ? totalPointsData : 0;
  const totalChallenges = challenges?.length ?? 5;
  const completedCount =
    submissions?.filter((s) => s.status === "approved").length ?? 0;
  const challengePct =
    totalChallenges > 0
      ? Math.round((completedCount / totalChallenges) * 100)
      : 0;

  const revealAlertBanner = revealed ? (
    <div
      role="alert"
      className="flex flex-col gap-4 rounded-2xl border-2 border-[#D6A84B] bg-gradient-to-r from-[#FFFBEB] via-[#FEF3C7]/60 to-[#FFF1F2] p-4 shadow-md sm:flex-row sm:items-center sm:justify-between sm:p-5"
    >
      <div className="flex items-start gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#B91C31] text-white shadow-sm">
          <BellRing className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold text-[#101827] sm:text-base">
              Your Secret Santa Is Ready to Reveal!
            </p>
            <Badge variant="gold">Reveal Live</Badge>
          </div>
          <p className="text-xs text-[#4B5563] sm:text-sm">
            The big reveal is unlocked. Open your gift box on the Santa Reveal
            page to discover who your Secret Santa was!
          </p>
        </div>
      </div>
      <Button asChild size="lg" className="shrink-0 shadow-sm">
        <Link href="/reveal">
          <Gift className="h-4 w-4" />
          Reveal My Santa
          <ArrowRight className="h-4 w-4" />
        </Link>
      </Button>
    </div>
  ) : null;

  return (
    <div className="space-y-7">
      {forbiddenBanner}
      {revealAlertBanner}

      {/* Festive Welcome Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-[#D6A84B]/30 bg-gradient-to-br from-[#101827] via-[#172136] to-[#2B1220] p-6 text-white shadow-xl sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#B91C31]/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-1/4 h-56 w-56 rounded-full bg-[#D6A84B]/15 blur-3xl"
        />

        <div className="relative z-10 grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="gold">
                <Sparkles className="h-3 w-3" />
                Approved Elf
              </Badge>
              <Badge
                variant="outline"
                className="border-white/20 bg-white/10 text-white"
              >
                Budget: {formatINR(activeEvent.gift_budget_min ?? 300)}–
                {formatINR(activeEvent.gift_budget_max ?? 500)}
              </Badge>
            </div>
            <h1
              className="text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Merry Christmas, {auth.profile.display_name}! 🎄
            </h1>
            <p className="text-sm text-gray-300 leading-relaxed">
              {revealed
                ? "The big Secret Santa reveal is LIVE! Visit the Reveal page to see who your Santa was."
                : `Welcome to ${activeEvent.name}. Complete your 5-day challenges, drop clues, and prepare your gift before ${formatISTDateTime(activeEvent.reveal_at)}.`}
            </p>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-[#D6A84B]/30 bg-white/[0.08] p-4 backdrop-blur-xs">
            {revealed ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:flex-col lg:items-start">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#D6A84B]">
                    <Sparkles className="h-4 w-4" />
                    <span>Santa Reveal is Live!</span>
                  </div>
                  <p className="text-xs text-gray-200">
                    Your gift box is unlocked and waiting to be unwrapped.
                  </p>
                </div>
                <Button asChild variant="gold" size="sm" className="w-full sm:w-auto lg:w-full">
                  <Link href="/reveal">
                    Unwrap My Secret Santa
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            ) : (
              <CountdownTimer
                targetIso={activeEvent.reveal_at}
                label="Reveal Countdown (IST)"
                completedText="Santa Reveal is Live!"
                variant="dark"
              />
            )}
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="overflow-hidden hover:-translate-y-0.5">
          <div className="h-1 w-full bg-gradient-to-r from-[#D6A84B] to-[#B91C31]" />
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                Total Points
              </p>
              <p className="mt-1.5 text-3xl font-bold tabular-nums text-[#B91C31]">
                {totalPoints}
              </p>
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#D6A84B]/20 text-[#926B1B]">
              <Trophy className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden hover:-translate-y-0.5">
          <div className="h-1 w-full bg-gradient-to-r from-emerald-600 to-emerald-400" />
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                Challenges Approved
              </p>
              <p className="mt-1.5 text-3xl font-bold tabular-nums text-[#101827]">
                {completedCount}/{totalChallenges}
              </p>
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden hover:-translate-y-0.5">
          <div className="h-1 w-full bg-gradient-to-r from-[#B91C31] to-rose-400" />
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                Gift Status
              </p>
              <p className="mt-1.5 text-xl font-bold capitalize text-[#101827]">
                {gift?.gift_status ?? "Planning"}
              </p>
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#B91C31]/10 text-[#B91C31]">
              <PackageCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden hover:-translate-y-0.5">
          <div className="h-1 w-full bg-gradient-to-r from-[#101827] to-[#D6A84B]" />
          <CardContent className="p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                Reveal Status
              </p>
              <p className="mt-1.5 text-xl font-bold text-[#101827]">
                {revealed ? "Revealed!" : "Locked"}
              </p>
              {revealed ? (
                <Link
                  href="/reveal"
                  className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#B91C31] hover:underline"
                >
                  Open Reveal
                  <ArrowRight className="h-3 w-3" />
                </Link>
              ) : null}
            </div>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#101827]/[0.06] text-[#101827]">
              <Sparkles className="h-5 w-5 text-[#D6A84B]" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Split: Secret Receiver + Progress */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6 border-[#D6A84B]/45 overflow-hidden">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <Gift className="h-5 w-5 text-[#B91C31]" />
                Your Secret Receiver
              </CardTitle>
              <Badge variant="gold">Private Match</Badge>
            </div>
            <CardDescription>
              Only you can see this assignment. Keep it a complete secret!
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recipientProfile ? (
              <div className="space-y-4">
                <div className="flex items-center gap-4 rounded-2xl border border-[#101827]/5 bg-[#F3F4F6] p-4">
                  <Avatar className="h-14 w-14">
                    <AvatarImage
                      src={getAvatarUrl(
                        recipientProfile.avatar_url,
                        recipientProfile.display_name
                      )}
                      alt={recipientProfile.display_name}
                    />
                    <AvatarFallback className="text-base">
                      {getInitials(recipientProfile.display_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="truncate text-lg font-bold text-[#101827]">
                      {recipientProfile.display_name}
                    </p>
                    <p className="truncate text-xs text-[#4B5563]">
                      {recipientProfile.department || "Engineering Team"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <Button asChild>
                    <Link href="/my-secret-santa">
                      Open Recipient Details
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/messages">
                      <MessageSquareHeart className="h-4 w-4 text-[#B91C31]" />
                      Send Anonymous Clue
                    </Link>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#F3F4F6] p-5 text-sm text-[#4B5563] leading-relaxed">
                Secret Santa pairings have not been drawn by the admin yet. Make
                sure your wishlist is ready on your profile!
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6 overflow-hidden">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#101827] to-[#D6A84B]" />
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>5-Day Challenge Progress</CardTitle>
              <Badge variant="outline" className="tabular-nums">
                {challengePct}% Complete
              </Badge>
            </div>
            <CardDescription>
              Complete all daily challenges to earn points and unlock reveal
              day celebrations.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span>
                  {completedCount} of {totalChallenges} Approved
                </span>
                <span className="text-[#B91C31] tabular-nums">
                  {challengePct}%
                </span>
              </div>
              <Progress value={challengePct} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <Button asChild variant="navy">
                <Link href="/challenges">View Daily Challenges</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/gifts">Update Gift Status</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function ParticipantDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ParticipantDashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
