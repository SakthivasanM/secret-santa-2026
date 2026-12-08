import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Gift,
  Sparkles,
  Clock,
  KeyRound,
  ArrowRight,
  XCircle,
  ShieldAlert,
  Lock,
  CheckCircle2,
  Flame,
  Bell,
  SearchCheck,
  UserCircle,
} from "lucide-react";
import {
  getParticipantEventContext,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { fetchParticipantGameFlowData } from "@/lib/game-flow";
import { fetchUnreadNotificationCount } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { formatINR, formatISTDateTime } from "@/lib/utils";
import {
  computeParticipantJourneyTimeline,
  isEventRevealed,
  type JourneyStageState,
  type MyAssignmentProfile,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Participant Dashboard",
};

const STAGE_BADGE: Record<
  JourneyStageState,
  { label: string; variant: "outline" | "gold" | "warning" | "success" }
> = {
  locked: { label: "Locked", variant: "outline" },
  available: { label: "Available Now", variant: "gold" },
  in_progress: { label: "In Progress", variant: "warning" },
  pending_approval: { label: "Pending", variant: "warning" },
  completed: { label: "Completed", variant: "success" },
};

async function ParticipantDashboardContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const auth = await requireAuthenticatedUser();
  const { activeEvent, participant, openEvents } =
    await getParticipantEventContext(auth.userId);

  const forbiddenBanner =
    params.error === "forbidden" ? (
      <div className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs font-medium text-amber-950">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
        <span>
          That organizer section is restricted. You are signed in with a
          participant account.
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

  if (!participant) {
    const multipleOpen = openEvents.length > 1;
    const bannerTitle = multipleOpen ? "Secret Santa 2026" : activeEvent.name;
    return (
      <div className="space-y-6">
        {forbiddenBanner}
        <div className="relative overflow-hidden rounded-3xl border border-[#D6A84B]/30 bg-gradient-to-br from-[#101827] via-[#172136] to-[#2B1220] p-6 text-white shadow-xl sm:p-10">
          <div className="relative z-10 max-w-xl space-y-4">
            <Badge variant="gold">Welcome, {auth.profile.display_name}</Badge>
            <h1
              className="text-3xl font-bold sm:text-4xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {bannerTitle}
            </h1>
            <p className="text-sm text-gray-300 leading-relaxed">
              Redeem your team invitation code to join Secret Santa 2026 and
              participate in the Secret Santa challenge &amp; gift exchange!
            </p>
            <Button asChild variant="gold" size="lg">
              <Link href="/join-event">
                <KeyRound className="h-4 w-4" />
                Join Event With Invite Code
                <ArrowRight className="h-4 w-4" />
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
        <Card className="border-amber-200">
          <CardContent className="p-8 text-center space-y-3">
            <Clock className="mx-auto h-10 w-10 text-amber-600" />
            <h2 className="text-xl font-bold text-[#101827]">
              Approval Pending for {activeEvent.name}
            </h2>
            <p className="text-sm text-[#4B5563] max-w-md mx-auto">
              Your registration is under review and will be approved shortly. You
              can fill in your wishlist and preferences on your profile while
              waiting.
            </p>
            <Button asChild variant="outline">
              <Link href="/profile">Update My Profile &amp; Wishlist</Link>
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
        <EmptyState
          icon={XCircle}
          title="Registration Not Approved"
          description="Your registration request was declined. Contact your event coordinator if this was unexpected."
        />
      </div>
    );
  }

  const supabase = await createClient();
  const [gameFlow, assignRes, unreadCount] = await Promise.all([
    fetchParticipantGameFlowData(activeEvent.id),
    supabase.rpc("get_my_assignment", { p_event_id: activeEvent.id }),
    fetchUnreadNotificationCount(activeEvent.id),
  ]);

  const recipient = (
    Array.isArray(assignRes.data) ? assignRes.data[0] : null
  ) as MyAssignmentProfile | null;

  const revealed = isEventRevealed(activeEvent);
  const challenge1Completed = Boolean(gameFlow.receiverState?.guessed_at);
  const timeline = computeParticipantJourneyTimeline(gameFlow.receiverState);
  const completedStages = timeline.filter(
    (s) => s.state === "completed"
  ).length;
  const journeyPct = Math.round((completedStages / timeline.length) * 100);
  const nextStage =
    timeline.find((s) => s.state !== "completed" && s.state !== "locked") ??
    timeline[0];

  return (
    <div className="space-y-7">
      {forbiddenBanner}

      {/* Festive Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-[#D6A84B]/30 bg-gradient-to-br from-[#101827] via-[#172136] to-[#2B1220] p-6 text-white shadow-xl sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#B91C31]/25 blur-3xl"
        />
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="gold">
                <Sparkles className="h-3 w-3" />
                {activeEvent.name}
              </Badge>
              <Badge
                variant="outline"
                className="border-white/20 bg-white/10 text-white"
              >
                Budget: {formatINR(activeEvent.gift_budget_min ?? 300)}–
                {formatINR(activeEvent.gift_budget_max ?? 500)}
              </Badge>
              {unreadCount > 0 ? (
                <Badge variant="gold">
                  <Bell className="h-3 w-3" />
                  {unreadCount} New Notification{unreadCount === 1 ? "" : "s"}
                </Badge>
              ) : null}
            </div>
            <h1
              className="text-2xl font-bold tracking-tight sm:text-3xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Merry Christmas, {auth.profile.display_name}!
            </h1>
            <p className="text-sm text-gray-300 leading-relaxed">
              {revealed
                ? "Secret Santas have been revealed! Complete your Dare Challenge and track gift delivery below."
                : `Target reveal ceremony: ${formatISTDateTime(activeEvent.reveal_at)}. Identities unlock automatically once everyone finishes Challenge 1 and the official reveal goes live.`}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Button asChild variant="gold">
              <Link href={nextStage.href}>
                Go to {nextStage.title}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
            >
              <Link href="/notifications">
                <Bell className="h-4 w-4" />
                Inbox {unreadCount > 0 ? `(${unreadCount})` : ""}
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* 5-Stage Sequential Game Journey Timeline */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Your 5-Stage Secret Santa Journey</CardTitle>
              <CardDescription>
                Follow each stage sequentially from Find Your Santa through Gift
                Received.
              </CardDescription>
            </div>
            <Badge variant="gold" className="tabular-nums">
              {completedStages}/5 Completed ({journeyPct}%)
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Progress value={journeyPct} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {timeline.map((stage) => {
              const badge = STAGE_BADGE[stage.state];
              const isLocked = stage.state === "locked";
              return (
                <Link
                  key={stage.key}
                  href={stage.href}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                    stage.state === "completed"
                      ? "border-emerald-300 bg-emerald-50/70"
                      : stage.state === "available"
                        ? "border-[#B91C31]/40 bg-[#FFFDF7] shadow-xs hover:shadow-md"
                        : "border-gray-200 bg-white hover:bg-[#F9FAFB]"
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#B91C31]">
                        Stage {stage.step}
                      </span>
                      {stage.state === "completed" ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : isLocked ? (
                        <Lock className="h-3.5 w-3.5 text-gray-400" />
                      ) : (
                        <SearchCheck className="h-4 w-4 text-[#B91C31]" />
                      )}
                    </div>
                    <p className="font-bold text-sm text-[#101827]">
                      {stage.title}
                    </p>
                    <p className="text-xs text-[#4B5563] leading-relaxed">
                      {stage.summary}
                    </p>
                  </div>
                  <div className="pt-3">
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </div>
                </Link>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Two-column role cards: Your Receiver Duty + Quick Actions */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Gift className="h-5 w-5 text-[#B91C31]" />
              Your Secret Santa Duty
            </CardTitle>
            <CardDescription>
              {recipient
                ? challenge1Completed
                  ? `You are Secret Santa for ${recipient.display_name}`
                  : "Complete Challenge 1 (Find Your Santa) to reveal your assigned Receiver."
                : "Your assigned receiver will appear once pairs are locked."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {recipient && challenge1Completed ? (
              <>
                <div className="rounded-xl bg-[#F3F4F6] p-3.5 text-xs space-y-1">
                  <p className="font-bold text-[#101827]">
                    {recipient.display_name} •{" "}
                    {recipient.department || "Engineering"}
                    {recipient.designation ? ` (${recipient.designation})` : ""}
                  </p>
                  <p className="text-[#4B5563]">
                    Wishlist:{" "}
                    {recipient.wishlist || "Ask / check wishlist on profile"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm">
                    <Link href="/dare-challenge">
                      <Flame className="h-4 w-4" />
                      {(() => {
                        const status =
                          gameFlow.santaDuty?.dare_status ?? "not_assigned";
                        if (status === "approved") return "Dare Verified";
                        if (
                          status === "change_requested" ||
                          status === "rejected"
                        ) {
                          return "Update Dare";
                        }
                        if (status === "assigned" || status === "submitted") {
                          return "Check Dare Status";
                        }
                        return "Give Dare";
                      })()}
                    </Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/my-gift">
                      <Gift className="h-4 w-4" />
                      Update Gift Progress
                    </Link>
                  </Button>
                </div>
              </>
            ) : recipient ? (
              <div className="space-y-3">
                <p className="text-xs text-[#4B5563]">
                  Your Receiver is matched! Submit your Challenge 1 guess first
                  to unlock who you are gifting to.
                </p>
                <Button asChild size="sm">
                  <Link href="/find-your-santa">
                    <SearchCheck className="h-4 w-4" />
                    Complete Challenge 1
                  </Link>
                </Button>
              </div>
            ) : (
              <p className="text-xs text-[#4B5563]">
                Your randomly matched Receiver will appear here once registration
                closes and Secret Santa matching begins.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <UserCircle className="h-5 w-5 text-[#B91C31]" />
              Quick Portal Links
            </CardTitle>
            <CardDescription>
              Keep your wishlist updated so your Secret Santa knows what you
              like within ₹300–₹500.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2">
            {[
              {
                href: "/profile",
                label: "Update My Profile & Wishlist",
              },
              {
                href: "/find-your-santa",
                label: "Challenge 1: Find Your Santa",
              },
              {
                href: "/my-secret-santa",
                label: "My Secret Santa & Receiver",
              },
              {
                href: "/gift-received",
                label: "Confirm Gift Received",
              },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center justify-between rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm font-medium text-[#101827] hover:border-[#B91C31]/40 hover:bg-[#F9FAFB] transition-colors"
              >
                <span>{item.label}</span>
                <ArrowRight className="h-4 w-4 text-[#B91C31]" />
              </Link>
            ))}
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
