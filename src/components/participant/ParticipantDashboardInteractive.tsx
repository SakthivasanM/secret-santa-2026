"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import confetti from "canvas-confetti";
import {
  Gift as GiftIcon,
  Trophy,
  MessageSquareHeart,
  PackageCheck,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Send,
  Loader2,
  HeartHandshake,
  ChevronDown,
  ChevronUp,
  Inbox,
  Clock,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import {
  sendAnonymousMessageAction,
  updateGiftStatusAction,
} from "@/lib/actions/participant";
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
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatISTDateTime, getAvatarUrl, getInitials } from "@/lib/utils";
import type {
  Challenge,
  ChallengeSubmission,
  DareStatus,
  Gift,
  GiftStatus,
  MyAssignmentProfile,
  ReceivedSantaMessage,
} from "@/lib/types/database";

const GIFT_STEPS: Array<{
  value: GiftStatus;
  label: string;
  hint: string;
}> = [
  { value: "planning", label: "Planning", hint: "Picking the right gift" },
  { value: "purchased", label: "Purchased", hint: "Bought within budget" },
  { value: "wrapped", label: "Wrapped", hint: "Festive wrap ready" },
  { value: "delivered", label: "Delivered", hint: "Gifted to receiver" },
];

export function ParticipantDashboardInteractive({
  eventId,
  revealed,
  dareStatus = "not_assigned",
  totalPoints,
  recipientProfile,
  initialGift,
  challenges,
  submissions,
  receivedMessages,
}: {
  eventId: string;
  revealed: boolean;
  dareStatus?: DareStatus;
  totalPoints: number;
  recipientProfile: MyAssignmentProfile | null;
  initialGift: Gift | null;
  challenges: Challenge[];
  submissions: ChallengeSubmission[];
  receivedMessages: ReceivedSantaMessage[];
}) {
  const [hideMatch, setHideMatch] = useState(false);
  const [showWishlist, setShowWishlist] = useState(false);
  const [showQuickClue, setShowQuickClue] = useState(false);
  const [clueText, setClueText] = useState("");
  const [giftStatus, setGiftStatus] = useState<GiftStatus>(
    initialGift?.gift_status ?? "planning"
  );
  const [challengeFilter, setChallengeFilter] = useState<
    "all" | "todo" | "approved"
  >("all");
  const [expandedChallengeId, setExpandedChallengeId] = useState<string | null>(
    null
  );
  const [isGiftPending, startGiftTransition] = useTransition();
  const [isCluePending, startClueTransition] = useTransition();

  const submissionByChallenge = useMemo(
    () => new Map(submissions.map((s) => [s.challenge_id, s])),
    [submissions]
  );

  const totalChallenges = challenges.length;
  const completedCount = useMemo(
    () => submissions.filter((s) => s.status === "approved").length,
    [submissions]
  );
  const challengePct =
    totalChallenges > 0
      ? Math.round((completedCount / totalChallenges) * 100)
      : 0;

  const filteredChallenges = useMemo(() => {
    return challenges.filter((ch) => {
      const sub = submissionByChallenge.get(ch.id);
      if (challengeFilter === "approved") return sub?.status === "approved";
      if (challengeFilter === "todo") return sub?.status !== "approved";
      return true;
    });
  }, [challenges, submissionByChallenge, challengeFilter]);

  const currentGiftStepIndex = Math.max(
    0,
    GIFT_STEPS.findIndex((s) => s.value === giftStatus)
  );

  const giftStageUnlocked = revealed && dareStatus === "approved";

  function handleGiftStepClick(nextStatus: GiftStatus) {
    if (!recipientProfile) {
      toast.error("Gift status unlocks after Secret Santa pairings are drawn.");
      return;
    }
    if (!giftStageUnlocked) {
      toast.error(
        "The Gift stage remains locked until Secret Santas are revealed and your Receiver's Dare is verified."
      );
      return;
    }
    if (nextStatus === giftStatus) return;

    const previous = giftStatus;
    setGiftStatus(nextStatus);

    startGiftTransition(async () => {
      const fd = new FormData();
      fd.set("eventId", eventId);
      fd.set("giftStatus", nextStatus);
      fd.set("giftDescription", initialGift?.gift_description ?? "");
      fd.set("budgetConfirmed", "true");

      const res = await updateGiftStatusAction({ ok: false }, fd);
      if (res.ok) {
        toast.success(res.message || `Gift updated to ${nextStatus}.`);
        if (nextStatus === "delivered") {
          confetti({
            particleCount: 70,
            spread: 65,
            origin: { y: 0.65 },
            colors: ["#B91C31", "#D6A84B", "#FFFFFF", "#15803D"],
          });
        }
      } else {
        setGiftStatus(previous);
        toast.error(res.error || "Could not update gift status.");
      }
    });
  }

  function handleSendQuickClue(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = clueText.trim();
    if (!trimmed) {
      toast.error("Write a clue or festive note before sending.");
      return;
    }

    startClueTransition(async () => {
      const fd = new FormData();
      fd.set("eventId", eventId);
      fd.set("recipientRole", "receiver");
      fd.set("message", trimmed);

      const res = await sendAnonymousMessageAction({ ok: false }, fd);
      if (res.ok) {
        toast.success(res.message || "Anonymous clue sent!");
        setClueText("");
        setShowQuickClue(false);
      } else {
        toast.error(res.error || "Could not send anonymous message.");
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Interactive KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/challenges" className="group block">
          <Card className="overflow-hidden transition-all duration-200 group-hover:-translate-y-1 group-hover:shadow-md">
            <div className="h-1 w-full bg-gradient-to-r from-[#D6A84B] to-[#B91C31]" />
            <CardContent className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                  Total Points
                </p>
                <p className="mt-1.5 text-3xl font-bold tabular-nums text-[#B91C31]">
                  {totalPoints}
                </p>
                <p className="mt-1 text-[11px] font-medium text-[#4B5563] group-hover:text-[#B91C31]">
                  Earn more in challenges →
                </p>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#D6A84B]/20 text-[#926B1B] transition-transform group-hover:scale-110">
                <Trophy className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/challenges" className="group block">
          <Card className="overflow-hidden transition-all duration-200 group-hover:-translate-y-1 group-hover:shadow-md">
            <div className="h-1 w-full bg-gradient-to-r from-emerald-600 to-emerald-400" />
            <CardContent className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                  Challenges Approved
                </p>
                <p className="mt-1.5 text-3xl font-bold tabular-nums text-[#101827]">
                  {completedCount}/{totalChallenges}
                </p>
                <p className="mt-1 text-[11px] font-medium text-[#4B5563] group-hover:text-emerald-700">
                  {challengePct}% complete →
                </p>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 transition-transform group-hover:scale-110">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/gifts" className="group block">
          <Card className="overflow-hidden transition-all duration-200 group-hover:-translate-y-1 group-hover:shadow-md">
            <div className="h-1 w-full bg-gradient-to-r from-[#B91C31] to-rose-400" />
            <CardContent className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                  Gift Status
                </p>
                <p className="mt-1.5 text-xl font-bold capitalize text-[#101827]">
                  {giftStatus}
                </p>
                <p className="mt-1 text-[11px] font-medium text-[#4B5563] group-hover:text-[#B91C31]">
                  Step {currentGiftStepIndex + 1} of 4 →
                </p>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#B91C31]/10 text-[#B91C31] transition-transform group-hover:scale-110">
                <PackageCheck className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/reveal" className="group block">
          <Card className="overflow-hidden transition-all duration-200 group-hover:-translate-y-1 group-hover:shadow-md">
            <div className="h-1 w-full bg-gradient-to-r from-[#101827] to-[#D6A84B]" />
            <CardContent className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                  Who&apos;s My Santa?
                </p>
                <p className="mt-1.5 text-xl font-bold text-[#101827] truncate">
                  {revealed ? "Revealed!" : "Secret"}
                </p>
                <p className="mt-1 text-[11px] font-semibold text-[#B91C31]">
                  {revealed ? "Unwrap your Santa →" : "Unlocks after Challenge 1 →"}
                </p>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#101827]/[0.06] text-[#101827] transition-transform group-hover:scale-110">
                <Sparkles className="h-5 w-5 text-[#D6A84B]" />
              </div>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Main Interactive Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Secret Receiver + Quick Clue + Gift Pipeline */}
        <div className="space-y-6 lg:col-span-6">
          <Card className="border-[#D6A84B]/45 overflow-hidden">
            <div className="h-1.5 w-full bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <GiftIcon className="h-5 w-5 text-[#B91C31]" />
                  You Are Secret Santa For
                </CardTitle>
                <div className="flex items-center gap-2">
                  {recipientProfile ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setHideMatch((prev) => !prev)}
                      className="h-7 px-2.5 text-xs"
                    >
                      {hideMatch ? (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          Peek Match
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          Hide Screen
                        </>
                      )}
                    </Button>
                  ) : null}
                  <Badge variant="gold">Your Receiver</Badge>
                </div>
              </div>
              <CardDescription>
                Prepare a gift for this teammate. Who is gifting <strong>you</strong> stays hidden until Santa Reveal!
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {recipientProfile ? (
                <>
                  <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#101827]/5 bg-[#F3F4F6] p-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <Avatar
                        className={`h-14 w-14 transition-all duration-200 ${
                          hideMatch ? "blur-md select-none" : ""
                        }`}
                      >
                        <AvatarImage
                          src={getAvatarUrl(
                            recipientProfile.avatar_url,
                            recipientProfile.display_name
                          )}
                          alt={
                            hideMatch
                              ? "Hidden Secret Receiver"
                              : recipientProfile.display_name
                          }
                        />
                        <AvatarFallback className="text-base">
                          {getInitials(recipientProfile.display_name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p
                          className={`truncate text-lg font-bold text-[#101827] transition-all duration-200 ${
                            hideMatch ? "blur-sm select-none" : ""
                          }`}
                        >
                          {hideMatch
                            ? "Secret Match Hidden"
                            : recipientProfile.display_name}
                        </p>
                        <p className="truncate text-xs text-[#4B5563]">
                          {hideMatch
                            ? "Click Peek Match above to view"
                            : recipientProfile.department || "Engineering Team"}
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setShowWishlist((prev) => !prev)}
                      className="shrink-0 text-xs"
                    >
                      Wishlist
                      {showWishlist ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </div>

                  {showWishlist ? (
                    <div className="rounded-2xl border border-[#D6A84B]/30 bg-[#FFFBEB]/60 p-4 text-xs space-y-2 animate-fade-up">
                      <div>
                        <p className="font-bold text-[#101827] uppercase tracking-wider text-[10px]">
                          Wishlist Ideas
                        </p>
                        <p className="mt-0.5 text-[#4B5563] whitespace-pre-line">
                          {recipientProfile.wishlist?.trim() ||
                            "No wishlist added yet — send an anonymous question below!"}
                        </p>
                      </div>
                      {recipientProfile.gift_preferences?.trim() ? (
                        <div className="pt-1 border-t border-[#D6A84B]/20">
                          <p className="font-bold text-[#101827] uppercase tracking-wider text-[10px]">
                            Preferences &amp; Allergies
                          </p>
                          <p className="mt-0.5 text-[#4B5563] whitespace-pre-line">
                            {recipientProfile.gift_preferences}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-2.5">
                    <Button asChild size="sm">
                      <Link href="/my-secret-santa">
                        Full Details
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={showQuickClue ? "navy" : "outline"}
                      onClick={() => setShowQuickClue((prev) => !prev)}
                    >
                      <MessageSquareHeart className="h-3.5 w-3.5 text-[#B91C31]" />
                      {showQuickClue ? "Close Quick Clue" : "Quick Send Clue"}
                    </Button>
                  </div>

                  {showQuickClue ? (
                    <form
                      onSubmit={handleSendQuickClue}
                      className="space-y-2.5 rounded-2xl border border-[#101827]/10 bg-[#F3F4F6]/80 p-3.5 animate-fade-up"
                    >
                      <Textarea
                        value={clueText}
                        onChange={(e) => setClueText(e.target.value)}
                        placeholder="Drop an anonymous festive hint or ask about their wishlist..."
                        rows={2}
                        maxLength={1000}
                        disabled={isCluePending}
                        className="bg-white text-sm"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#4B5563]">
                          Sent 100% anonymously
                        </span>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={isCluePending || !clueText.trim()}
                        >
                          {isCluePending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          Send Clue
                        </Button>
                      </div>
                    </form>
                  ) : null}
                </>
              ) : (
                <div className="rounded-2xl bg-[#F3F4F6] p-5 text-sm text-[#4B5563] leading-relaxed">
                  Secret Santa pairings will appear once registration closes.
                  Make sure your wishlist is ready on your profile!
                </div>
              )}
            </CardContent>
          </Card>

          {/* Interactive 1-Click Gift Progress Pipeline */}
          <Card className="overflow-hidden">
            <div className="h-1.5 w-full bg-gradient-to-r from-[#B91C31] to-[#D6A84B]" />
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <HeartHandshake className="h-5 w-5 text-[#B91C31]" />
                  Interactive Gift Tracker
                </CardTitle>
                <Badge variant={giftStageUnlocked ? "outline" : "warning"} className="capitalize">
                  {giftStageUnlocked ? giftStatus : "Locked"}
                </Badge>
              </div>
              <CardDescription>
                {giftStageUnlocked
                  ? "Click any stage to update your gift progress instantly."
                  : "Locked until Secret Santa reveal and Dare verification."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!giftStageUnlocked ? (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                  <Lock className="h-4 w-4 shrink-0 text-amber-700" />
                  <span>
                    Gift delivery tracking unlocks once Secret Santas are
                    revealed and your Receiver&apos;s Dare is verified.
                  </span>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {GIFT_STEPS.map((step, index) => {
                  const isActive = step.value === giftStatus;
                  const isDone = index < currentGiftStepIndex;
                  return (
                    <button
                      key={step.value}
                      type="button"
                      disabled={isGiftPending || !recipientProfile || !giftStageUnlocked}
                      onClick={() => handleGiftStepClick(step.value)}
                      className={`group rounded-xl border p-3 text-left transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                        isActive
                          ? "border-[#B91C31] bg-[#B91C31]/10 shadow-xs"
                          : isDone
                          ? "border-emerald-300 bg-emerald-50/70 hover:bg-emerald-50"
                          : "border-gray-200 bg-white hover:border-[#D6A84B] hover:bg-[#FFFBEB]/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            isActive
                              ? "text-[#B91C31]"
                              : isDone
                              ? "text-emerald-700"
                              : "text-gray-400"
                          }`}
                        >
                          Step {index + 1}
                        </span>
                        {isDone || isActive ? (
                          <CheckCircle2
                            className={`h-3.5 w-3.5 ${
                              isActive ? "text-[#B91C31]" : "text-emerald-600"
                            }`}
                          />
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs font-bold text-[#101827]">
                        {step.label}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#4B5563] line-clamp-1">
                        {step.hint}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-xs text-[#4B5563] pt-1">
                <span>
                  {dareStatus !== "approved"
                    ? "Note: Gift stage unlocks after Dare approval."
                    : initialGift?.gift_description
                    ? `Note: ${initialGift.gift_description}`
                    : "Keep your gift between ₹300–₹500"}
                </span>
                <Link
                  href="/gifts"
                  className="font-semibold text-[#B91C31] hover:underline shrink-0"
                >
                  Add gift notes →
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Interactive Challenges + Incoming Santa Clues */}
        <div className="space-y-6 lg:col-span-6">
          <Card className="overflow-hidden">
            <div className="h-1.5 w-full bg-gradient-to-r from-[#101827] to-[#D6A84B]" />
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>5-Day Challenge Explorer</CardTitle>
                  <CardDescription>
                    Click any day to preview and jump into your challenges.
                  </CardDescription>
                </div>
                <Badge variant="outline" className="tabular-nums">
                  {challengePct}% Complete
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>
                    {completedCount} of {totalChallenges} Approved
                  </span>
                  <span className="text-[#B91C31] tabular-nums">
                    {challengePct}%
                  </span>
                </div>
                <Progress value={challengePct} />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: "all", label: `All (${challenges.length})` },
                    {
                      key: "todo",
                      label: `To Do (${Math.max(0, challenges.length - completedCount)})`,
                    },
                    { key: "approved", label: `Approved (${completedCount})` },
                  ] as const
                ).map((tab) => (
                  <Button
                    key={tab.key}
                    type="button"
                    size="sm"
                    variant={challengeFilter === tab.key ? "navy" : "outline"}
                    onClick={() => setChallengeFilter(tab.key)}
                    className="h-7 px-3 text-xs"
                  >
                    {tab.label}
                  </Button>
                ))}
              </div>

              {filteredChallenges.length === 0 ? (
                <div className="rounded-xl bg-[#F3F4F6] p-5 text-center text-xs text-[#4B5563]">
                  {challengeFilter === "todo"
                    ? "All active challenges are approved! Great job!"
                    : "No challenges match this filter."}
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredChallenges.map((ch) => {
                    const sub = submissionByChallenge.get(ch.id);
                    const isExpanded = expandedChallengeId === ch.id;
                    const statusBadge =
                      sub?.status === "approved" ? (
                        <Badge variant="success">
                          Approved +{sub.points_awarded || ch.points} pts
                        </Badge>
                      ) : sub?.status === "submitted" ? (
                        <Badge variant="warning">Pending Review</Badge>
                      ) : sub?.status === "rejected" ? (
                        <Badge variant="danger">Needs Retry</Badge>
                      ) : (
                        <Badge variant="outline">+{ch.points} pts</Badge>
                      );

                    return (
                      <div
                        key={ch.id}
                        className="rounded-xl border border-gray-200 bg-white transition-colors hover:border-[#D6A84B]"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedChallengeId(isExpanded ? null : ch.id)
                          }
                          className="flex w-full items-center justify-between gap-3 p-3 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#101827] text-[11px] font-bold text-[#D6A84B]">
                              D{ch.day_number}
                            </span>
                            <span className="truncate text-sm font-semibold text-[#101827]">
                              {ch.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {statusBadge}
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4 text-gray-400" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-gray-400" />
                            )}
                          </div>
                        </button>
                        {isExpanded ? (
                          <div className="border-t border-gray-100 bg-[#F9FAFB] px-3.5 py-3 text-xs text-[#4B5563] space-y-2.5">
                            <p className="leading-relaxed">
                              {ch.description ||
                                "Complete this festive challenge to earn leaderboard points."}
                            </p>
                            <Button asChild size="sm" variant="navy">
                              <Link href="/challenges">
                                {sub ? "View Submission" : "Complete Challenge"}
                                <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Clues From Your Secret Santa */}
          <Card className="overflow-hidden">
            <div className="h-1.5 w-full bg-gradient-to-r from-[#D6A84B] to-[#101827]" />
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Inbox className="h-5 w-5 text-[#D6A84B]" />
                  Clues From Your Secret Santa
                </CardTitle>
                <Badge variant="gold">{receivedMessages.length}</Badge>
              </div>
              <CardDescription>
                Anonymous hints and festive notes left for you.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {receivedMessages.length === 0 ? (
                <div className="rounded-xl bg-[#F3F4F6] p-4 text-xs text-[#4B5563]">
                  No clues received yet—your Secret Santa may drop one soon!
                </div>
              ) : (
                <div className="space-y-2.5">
                  {receivedMessages.slice(0, 3).map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-xl border border-[#D6A84B]/25 bg-[#FFFBEB]/40 p-3.5 text-sm text-[#101827]"
                    >
                      <p className="leading-relaxed">{msg.message}</p>
                      <p className="mt-1.5 flex items-center gap-1 text-[11px] text-gray-500">
                        <Clock className="h-3 w-3" />
                        {formatISTDateTime(msg.created_at)}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <Button asChild variant="outline" size="sm" className="w-full">
                <Link href="/messages">
                  Open Anonymous Inbox
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
