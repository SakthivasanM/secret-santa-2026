"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import confetti from "canvas-confetti";
import {
  BellRing,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Gift,
  HelpCircle,
  Loader2,
  Lock,
  PackageCheck,
  Send,
  Sparkles,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  createSantaDareAction,
  markGiftReceivedAction,
  submitDareProofAction,
  submitSantaGuessAction,
} from "@/lib/actions/game-flow";
import type { SimpleActionResult } from "@/lib/actions/admin";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { LoadingModal } from "@/components/ui/loading-modal";
import { formatISTDateTime, getAvatarUrl, getInitials } from "@/lib/utils";
import {
  computeReceiverGameStage,
  type GiftReceivedBoardRow,
  type GuessCandidate,
  type ReceiverGameState,
  type SantaDutyState,
} from "@/lib/types/database";

const initialSimpleState: SimpleActionResult = { ok: false };

const DARE_PRESETS = [
  "Sing 2 lines of a Christmas carol on our next team call!",
  "Wear something red or festive & post a quick selfie in team chat!",
  "Speak only in rhymes for 10 minutes during standup!",
  "Share your funniest holiday or coding story with the team!",
];

function fireCelebrationConfetti() {
  confetti({
    particleCount: 85,
    spread: 70,
    origin: { y: 0.6 },
    colors: ["#B91C31", "#D6A84B", "#FFFFFF", "#15803D"],
  });
}

export function SecretSantaGameFlow({
  eventId,
  receiverState,
  santaDuty,
  candidates,
  giftBoard,
  migrationRequired = false,
  showBoard = true,
}: {
  eventId: string;
  receiverState: ReceiverGameState | null;
  santaDuty: SantaDutyState | null;
  candidates: GuessCandidate[];
  giftBoard: GiftReceivedBoardRow[];
  migrationRequired?: boolean;
  showBoard?: boolean;
}) {
  const router = useRouter();
  const [selectedGuessId, setSelectedGuessId] = useState("");
  const [dareDraft, setDareDraft] = useState("");

  const [guessState, guessAction, isGuessPending] = useActionState(
    submitSantaGuessAction,
    initialSimpleState
  );
  const [createDareState, createDareAction, isCreateDarePending] =
    useActionState(async (prev: SimpleActionResult, formData: FormData) => {
      const res = await createSantaDareAction(prev, formData);
      if (res.ok) {
        setDareDraft("");
      }
      return res;
    }, initialSimpleState);
  const [proofState, proofAction, isProofPending] = useActionState(
    submitDareProofAction,
    initialSimpleState
  );
  const [giftReceivedState, giftReceivedAction, isGiftReceivedPending] =
    useActionState(markGiftReceivedAction, initialSimpleState);

  useEffect(() => {
    if (guessState.error) toast.error(guessState.error);
    if (guessState.ok && guessState.message) {
      toast.success(guessState.message);
      router.refresh();
    }
  }, [guessState, router]);

  useEffect(() => {
    if (createDareState.error) toast.error(createDareState.error);
    if (createDareState.ok && createDareState.message) {
      toast.success(createDareState.message);
      router.refresh();
    }
  }, [createDareState, router]);

  useEffect(() => {
    if (proofState.error) toast.error(proofState.error);
    if (proofState.ok && proofState.message) {
      toast.success(proofState.message);
      router.refresh();
    }
  }, [proofState, router]);

  useEffect(() => {
    if (giftReceivedState.error) toast.error(giftReceivedState.error);
    if (giftReceivedState.ok && giftReceivedState.message) {
      toast.success(giftReceivedState.message);
      fireCelebrationConfetti();
      router.refresh();
    }
  }, [giftReceivedState, router]);

  const stage = computeReceiverGameStage(receiverState);
  const anyPending =
    isGuessPending ||
    isCreateDarePending ||
    isProofPending ||
    isGiftReceivedPending;

  const isRevealed = Boolean(receiverState?.santa_revealed);

  const steps = [
    {
      num: 1,
      label: "Find Your Secret Santa",
      done: Boolean(receiverState?.guessed_at),
      active: stage === "guess_pending",
    },
    {
      num: 2,
      label: "Admin Global Reveal",
      done: isRevealed,
      active: stage === "guess_submitted_waiting_reveal",
    },
    {
      num: 3,
      label: "Dare & Admin Approval",
      done: receiverState?.dare_status === "approved",
      active:
        stage === "waiting_dare_from_santa" ||
        stage === "dare_assigned" ||
        stage === "dare_submitted_pending_admin" ||
        stage === "dare_rejected",
    },
    {
      num: 4,
      label: "Gift Delivered & Received",
      done: stage === "gift_received",
      active:
        stage === "gift_in_progress" || stage === "ready_to_confirm_received",
    },
  ];

  const receivedCount = giftBoard.filter((row) => row.gift_received).length;
  const boardPct =
    giftBoard.length > 0
      ? Math.round((receivedCount / giftBoard.length) * 100)
      : 0;

  if (migrationRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50/70">
        <CardHeader>
          <CardTitle className="text-base text-amber-950">
            Secret Santa Game Flow Setup Pending
          </CardTitle>
          <CardDescription className="text-amber-900">
            Ask your event admin to apply{" "}
            <code className="font-mono font-semibold">
              supabase/migrations/0013_game_flow_guess_dare_gift_received.sql
            </code>{" "}
            in Supabase SQL Editor to enable Find Your Secret Santa, Admin
            Reveal, Dare Review, and Gift Receipt confirmation.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <LoadingModal
        open={anyPending}
        title="Updating Secret Santa Game Flow..."
        description="Syncing your challenge & gift milestone securely."
      />

      {/* In-app Notifications for Receiver */}
      {stage === "dare_assigned" && receiverState?.dare_text ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border-2 border-[#D6A84B] bg-[#FFFBEB] p-4 text-sm text-[#101827] shadow-sm"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#B91C31] text-white">
            <BellRing className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="font-bold">
              New Dare from Your Secret Santa ({receiverState.santa_name})!
            </p>
            <p className="text-xs text-[#4B5563]">
              Complete &ldquo;{receiverState.dare_text}&rdquo; and submit your
              proof below so the Admin can approve it and unlock your gift!
            </p>
          </div>
        </div>
      ) : null}

      {stage === "dare_rejected" ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-950"
        >
          <XCircle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">Dare Submission Needs Update</p>
            <p className="text-xs">
              {receiverState?.dare_review_note
                ? `Admin note: "${receiverState.dare_review_note}". `
                : ""}
              Please submit updated proof or confirmation below.
            </p>
          </div>
        </div>
      ) : null}

      {stage === "ready_to_confirm_received" ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 text-sm text-emerald-950 shadow-sm"
        >
          <PackageCheck className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
          <div>
            <p className="font-bold">
              Your Secret Santa Marked Your Gift as Delivered!
            </p>
            <p className="text-xs text-emerald-900">
              Once you have received your gift, click{" "}
              <strong>I Received My Gift</strong> below to confirm!
            </p>
          </div>
        </div>
      ) : null}

      {/* Step-by-step Game Flow Roadmap */}
      <Card className="border-[#D6A84B]/45 overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#B91C31]" />
                Secret Santa Game Flow
              </CardTitle>
              <CardDescription>
                Find Your Secret Santa → Admin Global Reveal → Dare &amp; Admin
                Approval → Gift Delivery &amp; Receipt Confirmation
              </CardDescription>
            </div>
            <Badge
              variant={stage === "gift_received" ? "success" : "gold"}
              className="uppercase"
            >
              {stage === "not_allocated" || stage === "awaiting_allocation_lock"
                ? "Awaiting Allocation Lock"
                : stage === "guess_pending"
                ? "Challenge 1 Active"
                : stage === "guess_submitted_waiting_reveal"
                ? "Waiting Admin Reveal"
                : stage === "waiting_dare_from_santa" ||
                  stage === "dare_assigned" ||
                  stage === "dare_submitted_pending_admin" ||
                  stage === "dare_rejected"
                ? "Challenge 2: Dare"
                : stage === "gift_in_progress"
                ? "Gift Stage Unlocked"
                : stage === "ready_to_confirm_received"
                ? "Gift Delivered!"
                : "Gift Received"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s) => (
              <div
                key={s.num}
                className={`rounded-xl border p-3 transition-colors ${
                  s.done
                    ? "border-emerald-300 bg-emerald-50/70"
                    : s.active
                    ? "border-[#B91C31] bg-[#B91C31]/5 ring-1 ring-[#B91C31]/30"
                    : "border-gray-200 bg-[#F9FAFB]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      s.done
                        ? "text-emerald-700"
                        : s.active
                        ? "text-[#B91C31]"
                        : "text-gray-400"
                    }`}
                  >
                    Step {s.num}
                  </span>
                  {s.done ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : s.active ? (
                    <Sparkles className="h-4 w-4 text-[#B91C31]" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 text-gray-400" />
                  )}
                </div>
                <p className="mt-1 text-xs font-bold text-[#101827]">
                  {s.label}
                </p>
              </div>
            ))}
          </div>

          {stage === "not_allocated" || stage === "awaiting_allocation_lock" ? (
            <div className="rounded-2xl bg-[#F3F4F6] p-5 text-sm text-[#4B5563]">
              Secret Santa pairs have not been confirmed and locked by the Admin
              yet. Once the Admin locks the allocation,{" "}
              <strong>Challenge 1: Find Your Secret Santa</strong> will open!
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* LEFT: YOUR RECEIVER QUEST (Challenge 1 -> Wait Admin Reveal -> Complete Dare -> Confirm Gift Received) */}
              <div className="rounded-2xl border border-[#101827]/10 bg-white p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#101827] flex items-center gap-2">
                    <HelpCircle className="h-4 w-4 text-[#B91C31]" />
                    Challenge 1 &amp; Your Secret Santa
                  </h3>
                  <Badge variant="outline">Your Receiver Quest</Badge>
                </div>

                {/* CHALLENGE 1: FIND YOUR SECRET SANTA */}
                {stage === "guess_pending" ? (
                  <form action={guessAction} className="space-y-4">
                    <input type="hidden" name="eventId" value={eventId} />
                    <div className="rounded-xl border border-[#D6A84B]/40 bg-[#FFFBEB]/60 p-3.5 space-y-1 text-xs text-[#101827]">
                      <p className="font-bold text-sm text-[#B91C31]">
                        Find Your Secret Santa
                      </p>
                      <p>
                        Guess who your Secret Santa might be and optionally add
                        a message or explanation. Your actual Secret Santa
                        remains hidden until the Admin triggers the official
                        global reveal!
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="guessedSantaId">
                        Who do you think is your Secret Santa?
                      </Label>
                      <select
                        id="guessedSantaId"
                        name="guessedSantaId"
                        value={selectedGuessId}
                        onChange={(e) => setSelectedGuessId(e.target.value)}
                        required
                        disabled={isGuessPending}
                        className="flex h-10 w-full rounded-xl border border-[#101827]/15 bg-white px-3 py-2 text-sm text-[#101827] focus:outline-none focus:ring-2 focus:ring-[#D6A84B]"
                      >
                        <option value="">Select a teammate...</option>
                        {candidates.map((c) => (
                          <option key={c.user_id} value={c.user_id}>
                            {c.display_name}
                            {c.department ? ` (${c.department})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="guessMessage">
                        Message or Explanation (Optional)
                      </Label>
                      <Textarea
                        id="guessMessage"
                        name="guessMessage"
                        rows={3}
                        maxLength={1000}
                        placeholder="Optional: explain why you think it's them..."
                        disabled={isGuessPending}
                      />
                    </div>

                    <Button
                      type="submit"
                      disabled={isGuessPending || !selectedGuessId}
                      className="w-full"
                    >
                      {isGuessPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      Submit Guess
                    </Button>
                  </form>
                ) : null}

                {/* CHALLENGE 1 SUBMITTED - WAITING FOR ADMIN GLOBAL REVEAL */}
                {stage === "guess_submitted_waiting_reveal" ? (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                          Find Your Secret Santa
                        </span>
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" />
                          Submitted
                        </Badge>
                      </div>
                      <p className="text-sm text-emerald-950">
                        Your guess:{" "}
                        <strong>
                          {receiverState?.guessed_santa_name ?? "Teammate"}
                        </strong>
                      </p>
                      {receiverState?.guess_message ? (
                        <p className="text-xs text-emerald-900 italic">
                          &ldquo;{receiverState.guess_message}&rdquo;
                        </p>
                      ) : null}
                      {receiverState?.guessed_at ? (
                        <p className="text-[11px] text-emerald-800">
                          Submitted: {formatISTDateTime(receiverState.guessed_at)}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-start gap-3 rounded-xl border border-[#D6A84B]/40 bg-[#FFFBEB] p-3.5 text-xs text-[#101827]">
                      <Lock className="h-4 w-4 shrink-0 text-[#B91C31] mt-0.5" />
                      <div>
                        <p className="font-bold">
                          Secret Santa Identity Locked Until Official Reveal
                        </p>
                        <p className="mt-0.5 text-[#4B5563]">
                          Once every approved participant completes Challenge 1,
                          the Admin will trigger the official reveal for
                          everyone simultaneously!
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* AFTER ADMIN GLOBAL REVEAL: SHOW REVEALED SANTA */}
                {isRevealed && receiverState?.santa_name ? (
                  <div className="rounded-2xl border border-[#D6A84B]/50 bg-gradient-to-br from-[#101827] via-[#182238] to-[#2B1220] p-4 text-white space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="gold">
                        <Sparkles className="h-3 w-3" />
                        Official Reveal: SANTA_REVEALED
                      </Badge>
                      {receiverState.guessed_at ? (
                        <Badge
                          variant={
                            receiverState.guess_is_correct
                              ? "success"
                              : "warning"
                          }
                        >
                          {receiverState.guess_is_correct
                            ? "You Guessed Right!"
                            : `You guessed ${receiverState.guessed_santa_name ?? "someone else"}`}
                        </Badge>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-3.5">
                      <Avatar className="h-12 w-12 border-2 border-[#D6A84B]">
                        <AvatarImage
                          src={getAvatarUrl(
                            receiverState.santa_avatar_url,
                            receiverState.santa_name
                          )}
                          alt={receiverState.santa_name}
                        />
                        <AvatarFallback>
                          {getInitials(receiverState.santa_name)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-xs text-gray-300">
                          Your Secret Santa is
                        </p>
                        <p className="text-lg font-bold text-white">
                          {receiverState.santa_name}
                        </p>
                        <p className="text-xs text-[#D6A84B]">
                          {receiverState.santa_department || "Engineering Team"}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* CHALLENGE 2: WAITING FOR SANTA TO CREATE DARE */}
                {stage === "waiting_dare_from_santa" ? (
                  <div className="rounded-xl border border-gray-200 bg-[#F3F4F6] p-4 text-xs text-[#4B5563] space-y-1">
                    <p className="font-bold text-[#101827]">
                      Challenge 2 — Give a Dare
                    </p>
                    <p>
                      Waiting for your Secret Santa (
                      <strong>{receiverState?.santa_name}</strong>) to create a
                      Dare for you. You will receive an in-app notification as
                      soon as it is ready!
                    </p>
                  </div>
                ) : null}

                {/* CHALLENGE 2: RECEIVER COMPLETES DARE & SUBMITS PROOF */}
                {(stage === "dare_assigned" || stage === "dare_rejected") &&
                receiverState?.dare_text ? (
                  <form action={proofAction} className="space-y-3">
                    <input type="hidden" name="eventId" value={eventId} />
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                          <Flame className="h-3.5 w-3.5" />
                          Your Dare from {receiverState.santa_name}
                        </span>
                        <Badge
                          variant={
                            stage === "dare_rejected" ? "danger" : "warning"
                          }
                        >
                          {stage === "dare_rejected" ? "Needs Retry" : "To Do"}
                        </Badge>
                      </div>
                      <p className="text-sm font-semibold text-[#101827]">
                        &ldquo;{receiverState.dare_text}&rdquo;
                      </p>
                      {stage === "dare_rejected" &&
                      receiverState.dare_review_note ? (
                        <p className="text-xs text-red-700">
                          Admin Note: {receiverState.dare_review_note}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="proofText">
                        Dare Completion Proof / Confirmation
                      </Label>
                      <Textarea
                        id="proofText"
                        name="proofText"
                        rows={2}
                        maxLength={1000}
                        placeholder="Describe how you completed the dare..."
                        required
                        disabled={isProofPending}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="proofUrl">
                        Optional Proof Link (Photo / Video / Chat URL)
                      </Label>
                      <Input
                        id="proofUrl"
                        name="proofUrl"
                        type="url"
                        placeholder="https://..."
                        disabled={isProofPending}
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="navy"
                      disabled={isProofPending}
                      className="w-full"
                    >
                      {isProofPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      Submit Dare Proof for Admin Review
                    </Button>
                  </form>
                ) : null}

                {/* CHALLENGE 2: DARE PROOF SUBMITTED — PENDING ADMIN APPROVAL */}
                {stage === "dare_submitted_pending_admin" ? (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-amber-950">
                          Dare Proof Submitted
                        </span>
                        <Badge variant="warning">Pending Admin Review</Badge>
                      </div>
                      <p className="text-[#101827]">
                        Dare: &ldquo;{receiverState?.dare_text}&rdquo;
                      </p>
                      <p className="text-[#4B5563]">
                        Your Proof: &ldquo;{receiverState?.dare_proof_text}&rdquo;
                      </p>
                      {receiverState?.dare_proof_url ? (
                        <a
                          href={receiverState.dare_proof_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#B91C31] hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          View proof link
                        </a>
                      ) : null}
                    </div>
                    <div className="flex items-start gap-2.5 rounded-xl bg-[#F3F4F6] p-3 text-xs text-[#4B5563]">
                      <Lock className="h-4 w-4 shrink-0 text-[#B91C31] mt-0.5" />
                      <span>
                        The Gift stage remains locked until the Admin approves
                        your Dare submission.
                      </span>
                    </div>
                  </div>
                ) : null}

                {/* GIFT STAGE UNLOCKED: WAITING FOR SANTA DELIVERY */}
                {stage === "gift_in_progress" ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        Dare Approved — Gift Stage Unlocked!
                      </span>
                      <Badge variant="gold" className="capitalize">
                        Gift: {receiverState?.gift_status ?? "planning"}
                      </Badge>
                    </div>
                    <p className="text-emerald-950">
                      <strong>{receiverState?.santa_name}</strong> is preparing
                      your gift (currently:{" "}
                      <strong className="capitalize">
                        {receiverState?.gift_status ?? "planning"}
                      </strong>
                      ). Once they mark it <strong>Delivered</strong>, the{" "}
                      <strong>I Received My Gift</strong> button unlocks here.
                    </p>
                  </div>
                ) : null}

                {/* GIFT DELIVERED -> RECEIVER CONFIRMS "I RECEIVED MY GIFT" */}
                {stage === "ready_to_confirm_received" ? (
                  <form action={giftReceivedAction} className="space-y-3">
                    <input type="hidden" name="eventId" value={eventId} />
                    <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-950 space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <Gift className="h-4 w-4 text-[#B91C31]" />
                        {receiverState?.santa_name} Marked Your Gift Delivered!
                      </p>
                      <p>
                        Click <strong>I Received My Gift</strong> once you have
                        your gift in hand.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="giftReceivedNote">
                        Thank-You / Gift Note (Optional)
                      </Label>
                      <Input
                        id="giftReceivedNote"
                        name="giftReceivedNote"
                        maxLength={500}
                        placeholder="Got my gift! Thank you so much!"
                        disabled={isGiftReceivedPending}
                      />
                    </div>

                    <Button
                      type="submit"
                      variant="default"
                      disabled={isGiftReceivedPending}
                      className="w-full"
                    >
                      {isGiftReceivedPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <PackageCheck className="h-4 w-4" />
                      )}
                      I Received My Gift
                    </Button>
                  </form>
                ) : null}

                {/* GIFT RECEIVED CONFIRMED */}
                {stage === "gift_received" ? (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-emerald-950 flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        Gift Receipt Confirmed!
                      </span>
                      <Badge variant="success">Completed</Badge>
                    </div>
                    {receiverState?.gift_received_at ? (
                      <p className="text-xs text-emerald-800">
                        Confirmed on{" "}
                        {formatISTDateTime(receiverState.gift_received_at)}
                      </p>
                    ) : null}
                    {receiverState?.gift_received_note ? (
                      <p className="text-xs text-emerald-950 italic">
                        &ldquo;{receiverState.gift_received_note}&rdquo;
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* RIGHT: YOUR SANTA DUTY (For Your Receiver: Give Dare after Reveal -> Deliver Gift after Admin Approval) */}
              <div className="rounded-2xl border border-[#101827]/10 bg-white p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#101827] flex items-center gap-2">
                    <Gift className="h-4 w-4 text-[#B91C31]" />
                    Challenge 2 &amp; Gift Duty (For{" "}
                    {santaDuty?.receiver_name ?? "Your Receiver"})
                  </h3>
                  <Badge variant="gold">Santa Side</Badge>
                </div>

                {!santaDuty ? (
                  <div className="rounded-xl bg-[#F3F4F6] p-4 text-xs text-[#4B5563]">
                    Your assigned Receiver details unlock once the Admin
                    confirms and locks allocation.
                  </div>
                ) : !isRevealed ? (
                  <div className="space-y-3">
                    <div className="flex items-start gap-3 rounded-xl border border-gray-200 bg-[#F9FAFB] p-4 text-xs text-[#4B5563]">
                      <Lock className="h-4 w-4 shrink-0 text-[#B91C31] mt-0.5" />
                      <div>
                        <p className="font-bold text-[#101827]">
                          Challenge 2 (Give a Dare) Unlocks After Global Reveal
                        </p>
                        <p className="mt-0.5">
                          Once every participant finishes Challenge 1 and the
                          Admin reveals all Secret Santas, you can create a fun
                          Dare for <strong>{santaDuty.receiver_name}</strong>{" "}
                          here!
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-gray-200 bg-[#F9FAFB] p-3.5 text-xs text-[#4B5563]">
                      <span className="font-semibold text-[#101827] block">
                        Gift Delivery Stage
                      </span>
                      Locked until Secret Santas are revealed and{" "}
                      {santaDuty.receiver_name}&apos;s Dare is approved by Admin.
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Challenge 2: Santa creates Dare for Receiver */}
                    <div className="rounded-xl border border-gray-200 bg-[#F9FAFB] p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#101827] flex items-center gap-1.5">
                          <Flame className="h-3.5 w-3.5 text-amber-600" />
                          Challenge 2: Dare for {santaDuty.receiver_name}
                        </span>
                        <Badge
                          variant={
                            santaDuty.dare_status === "approved"
                              ? "success"
                              : santaDuty.dare_status === "submitted"
                              ? "warning"
                              : santaDuty.dare_status === "rejected"
                              ? "danger"
                              : santaDuty.dare_status === "assigned"
                              ? "navy"
                              : "outline"
                          }
                        >
                          {santaDuty.dare_status === "not_assigned"
                            ? "Create Dare"
                            : santaDuty.dare_status}
                        </Badge>
                      </div>

                      {santaDuty.dare_status === "not_assigned" ? (
                        <form action={createDareAction} className="space-y-3">
                          <input type="hidden" name="eventId" value={eventId} />
                          <div className="flex flex-wrap gap-1.5">
                            {DARE_PRESETS.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setDareDraft(preset)}
                                className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] text-[#101827] hover:border-[#D6A84B] hover:bg-[#FFFBEB] transition-colors cursor-pointer text-left"
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                          <Textarea
                            name="dareText"
                            rows={2}
                            maxLength={600}
                            value={dareDraft}
                            onChange={(e) => setDareDraft(e.target.value)}
                            placeholder={`Write a fun dare for ${santaDuty.receiver_name}...`}
                            required
                            disabled={isCreateDarePending}
                            className="bg-white"
                          />
                          <Button
                            type="submit"
                            size="sm"
                            variant="navy"
                            disabled={isCreateDarePending || !dareDraft.trim()}
                            className="w-full"
                          >
                            {isCreateDarePending ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            Send Dare to {santaDuty.receiver_name}
                          </Button>
                        </form>
                      ) : (
                        <div className="space-y-1.5 text-xs">
                          <p className="font-semibold text-[#101827]">
                            Dare Sent: &ldquo;{santaDuty.dare_text}&rdquo;
                          </p>
                          {santaDuty.dare_proof_text ? (
                            <p className="text-[#4B5563]">
                              Receiver Proof: &ldquo;{santaDuty.dare_proof_text}
                              &rdquo;
                            </p>
                          ) : (
                            <p className="text-[#4B5563]">
                              Waiting for {santaDuty.receiver_name} to complete
                              and submit proof.
                            </p>
                          )}
                          {santaDuty.dare_status === "submitted" ? (
                            <p className="text-amber-700 font-semibold">
                              Submitted — awaiting Admin approval to unlock the
                              Gift stage.
                            </p>
                          ) : santaDuty.dare_status === "approved" ? (
                            <p className="text-emerald-700 font-semibold">
                              Approved by Admin! Gift stage is now unlocked.
                            </p>
                          ) : santaDuty.dare_status === "rejected" ? (
                            <p className="text-red-700">
                              Rejected by Admin — waiting for{" "}
                              {santaDuty.receiver_name} to resubmit proof.
                            </p>
                          ) : null}
                        </div>
                      )}
                    </div>

                    {/* Gift Delivery & Receipt Status */}
                    <div
                      className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                        santaDuty.gift_received
                          ? "border-emerald-200 bg-emerald-50 text-emerald-950"
                          : santaDuty.dare_status === "approved"
                          ? "border-[#D6A84B]/40 bg-[#FFFBEB]/60 text-[#101827]"
                          : "border-gray-200 bg-[#F9FAFB] text-[#4B5563]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#101827]">
                          Gift Stage (Budget ₹300–₹500)
                        </span>
                        <Badge
                          variant={
                            santaDuty.gift_received
                              ? "success"
                              : santaDuty.dare_status === "approved"
                              ? "gold"
                              : "outline"
                          }
                          className="capitalize"
                        >
                          {santaDuty.gift_received
                            ? "Gift Received"
                            : santaDuty.dare_status === "approved"
                            ? santaDuty.gift_status
                            : "Locked"}
                        </Badge>
                      </div>
                      {santaDuty.dare_status !== "approved" ? (
                        <p>
                          Locked until {santaDuty.receiver_name} completes the
                          Dare and Admin approves it.
                        </p>
                      ) : santaDuty.gift_received ? (
                        <p>
                          {santaDuty.receiver_name} confirmed{" "}
                          <strong>Gift Received</strong> on{" "}
                          {formatISTDateTime(santaDuty.gift_received_at)}
                          {santaDuty.gift_received_note
                            ? ` — "${santaDuty.gift_received_note}"`
                            : ""}
                          .
                        </p>
                      ) : santaDuty.gift_status === "delivered" ? (
                        <p>
                          You marked the gift Delivered! Waiting for{" "}
                          {santaDuty.receiver_name} to click{" "}
                          <strong>I Received My Gift</strong>.
                        </p>
                      ) : (
                        <p>
                          Dare approved! Update your gift progress (Planning →
                          Purchased → Wrapped → Delivered) in the Gift Tracker.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* SHARED TEAM GIFT RECEIVED BOARD */}
      {showBoard && giftBoard.length > 0 ? (
        <Card className="overflow-hidden">
          <div className="h-1 w-full bg-gradient-to-r from-emerald-600 to-[#D6A84B]" />
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-emerald-600" />
                  Gift Exchange Progress Board
                </CardTitle>
                <CardDescription>
                  Live completion milestones across all approved participants.
                </CardDescription>
              </div>
              <Badge variant="success" className="tabular-nums">
                {receivedCount}/{giftBoard.length} Gifts Received ({boardPct}%)
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Progress value={boardPct} />
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {giftBoard.map((member) => (
                <div
                  key={member.user_id}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3 ${
                    member.gift_received
                      ? "border-emerald-200 bg-emerald-50/70"
                      : "border-gray-200 bg-white"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar className="h-9 w-9 shrink-0">
                      <AvatarImage
                        src={getAvatarUrl(
                          member.avatar_url,
                          member.display_name
                        )}
                        alt={member.display_name}
                      />
                      <AvatarFallback>
                        {getInitials(member.display_name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#101827]">
                        {member.display_name}
                      </p>
                      <p className="truncate text-[11px] text-[#4B5563]">
                        {member.gift_received
                          ? member.gift_received_note ||
                            `Received ${formatISTDateTime(member.gift_received_at)}`
                          : member.dare_status === "approved"
                          ? "Dare approved • Gift stage open"
                          : member.dare_status === "submitted"
                          ? "Dare submitted • Pending review"
                          : member.dare_status === "assigned"
                          ? "Dare assigned"
                          : member.santa_revealed
                          ? "Revealed • Dare next"
                          : member.guessed_at
                          ? "Challenge 1 completed"
                          : "Challenge 1 pending"}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant={member.gift_received ? "success" : "outline"}
                    className="shrink-0"
                  >
                    {member.gift_received ? "Gift Received" : "Pending"}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
