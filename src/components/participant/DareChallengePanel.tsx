"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Flame,
  Lock,
  CheckCircle2,
  XCircle,
  Loader2,
  Send,
  RefreshCw,
  ExternalLink,
  Clock,
} from "lucide-react";
import { toast } from "sonner";
import {
  createSantaDareAction,
  requestDifferentDareAction,
  submitDareProofAction,
} from "@/lib/actions/game-flow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoadingModal } from "@/components/ui/loading-modal";
import { formatISTDateTime } from "@/lib/utils";
import type { ReceiverGameState, SantaDutyState } from "@/lib/types/database";

const WORKPLACE_DARE_PRESETS = [
  {
    title: "Festive Standup Intro",
    text: "Start today's team standup with a cheerful 2-line rhyming holiday poem about shipping clean code.",
  },
  {
    title: "Appreciation Shoutout",
    text: "Post a genuine thank-you shoutout in the team channel appreciating two teammates who helped you this quarter.",
  },
  {
    title: "Desk / Avatar Festive Vibe",
    text: "Update your chat status or workspace background to something festive for the afternoon and share a quick snapshot.",
  },
  {
    title: "Two-Minute Tea/Coffee Quiz",
    text: "Share your funniest bug-fix story of 2026 in 3 sentences with the team.",
  },
];

export function DareChallengePanel({
  eventId,
  eventName,
  receiverState,
  santaDuty,
  migrationRequired,
}: {
  eventId: string;
  eventName: string;
  receiverState: ReceiverGameState | null;
  santaDuty: SantaDutyState | null;
  migrationRequired: boolean;
}) {
  const router = useRouter();
  const [dareTitle, setDareTitle] = useState("");
  const [dareText, setDareText] = useState("");
  const [showChangeForm, setShowChangeForm] = useState(false);

  const [isCreating, startCreate] = useTransition();
  const [isSubmittingProof, startProof] = useTransition();
  const [isRequestingChange, startChange] = useTransition();

  function handleCreateSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startCreate(async () => {
      const res = await createSantaDareAction({ ok: false }, fd);
      if (res.ok) {
        toast.success(res.message || "Dare sent to your Receiver!");
        setDareTitle("");
        setDareText("");
        router.refresh();
      } else {
        toast.error(res.error || "Could not send dare.");
      }
    });
  }

  function handleProofSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startProof(async () => {
      const res = await submitDareProofAction({ ok: false }, fd);
      if (res.ok) {
        toast.success(res.message || "Dare proof submitted!");
        router.refresh();
      } else {
        toast.error(res.error || "Could not submit dare proof.");
      }
    });
  }

  function handleChangeSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startChange(async () => {
      const res = await requestDifferentDareAction({ ok: false }, fd);
      if (res.ok) {
        toast.success(res.message || "Change request sent!");
        setShowChangeForm(false);
        router.refresh();
      } else {
        toast.error(res.error || "Could not request a different dare.");
      }
    });
  }

  if (migrationRequired) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        Database migration <code>0014_secret_santa_redesign_workflow.sql</code>{" "}
        needs to be applied before Challenge 2 unlocks.
      </div>
    );
  }

  const revealed = Boolean(receiverState?.santa_revealed);
  const challenge2Unlocked = receiverState?.challenge2_unlocked ?? revealed;

  if (!challenge2Unlocked) {
    return (
      <Card>
        <CardContent className="p-8 text-center space-y-3">
          <Lock className="mx-auto h-10 w-10 text-amber-600" />
          <h2 className="text-lg font-bold text-[#101827]">
            {revealed
              ? "Challenge 2 (Dare Challenge) Is Waiting for Admin Unlock"
              : "Challenge 2 (Dare Challenge) Is Locked"}
          </h2>
          <p className="text-sm text-[#4B5563] max-w-md mx-auto">
            {revealed ? (
              <>
                Secret Santas have been revealed for{" "}
                <strong>{eventName}</strong>! Challenge 2 will open as soon as
                the Admin unlocks it.
              </>
            ) : (
              <>
                Challenge 2 unlocks as soon as the Admin unlocks Dare Challenge
                for <strong>{eventName}</strong>.
              </>
            )}
          </p>
        </CardContent>
      </Card>
    );
  }

  const canReceiverSubmit =
    receiverState?.dare_status === "assigned" ||
    receiverState?.dare_status === "rejected";
  const canSantaCreateOrUpdate =
    santaDuty?.dare_status === "not_assigned" ||
    santaDuty?.dare_status === "change_requested" ||
    santaDuty?.dare_status === "rejected";

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <LoadingModal
        open={isCreating || isSubmittingProof || isRequestingChange}
        title="Updating Dare Challenge..."
        description="Saving your dare details and sending instant notifications."
      />

      {/* Panel 1: Your Dare (from your Secret Santa) */}
      <Card className="border-[#D6A84B]/35">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Flame className="h-5 w-5 text-[#B91C31]" />
                Your Dare From{" "}
                {receiverState?.santa_name || "Your Secret Santa"}
              </CardTitle>
              <CardDescription>
                Complete your dare and get it verified to unlock your Santa
                gift!
              </CardDescription>
            </div>
            <Badge
              variant={
                receiverState?.dare_status === "approved"
                  ? "success"
                  : receiverState?.dare_status === "submitted"
                    ? "warning"
                    : receiverState?.dare_status === "rejected"
                      ? "danger"
                      : "gold"
              }
            >
              {(receiverState?.dare_status ?? "not_assigned").replace(/_/g, " ")}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {receiverState?.dare_status === "not_assigned" ? (
            <div className="rounded-xl bg-[#F3F4F6] p-4 text-sm text-[#4B5563] flex items-center gap-2.5">
              <Clock className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                Waiting for{" "}
                <strong>{receiverState?.santa_name || "Your Secret Santa"}</strong>{" "}
                to assign your workplace-safe dare!
              </span>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#D6A84B]/30 bg-[#FFFDF7] p-4 space-y-1.5">
                <p className="text-sm font-bold text-[#101827]">
                  {receiverState?.dare_title || "Your Secret Santa Dare"}
                </p>
                <p className="text-sm text-[#374151]">
                  {receiverState?.dare_text}
                </p>
                {receiverState?.dare_given_at ? (
                  <p className="text-[11px] text-gray-500">
                    Assigned: {formatISTDateTime(receiverState.dare_given_at)}
                  </p>
                ) : null}
              </div>

              {receiverState?.dare_status === "change_requested" ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                  <strong>Change request sent:</strong> &ldquo;
                  {receiverState.dare_change_reason}&rdquo;. Waiting for{" "}
                  {receiverState?.santa_name || "Your Secret Santa"} to send a new dare.
                </div>
              ) : null}

              {receiverState?.dare_status === "rejected" ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900 flex items-start gap-2">
                  <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Review requested an update:{" "}
                    {receiverState.dare_review_note ||
                      "Please submit updated proof of completing your dare."}
                  </span>
                </div>
              ) : null}

              {receiverState?.dare_status === "submitted" ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <Clock className="h-4 w-4" />
                    Awaiting Verification
                  </p>
                  <p className="text-xs">
                    Your proof: {receiverState.dare_proof_text}
                  </p>
                </div>
              ) : null}

              {receiverState?.dare_status === "approved" ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    Dare Verified! Gift Stage Unlocked
                  </p>
                  {receiverState.dare_review_note ? (
                    <p className="text-xs">
                      Review note: {receiverState.dare_review_note}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {canReceiverSubmit ? (
                <div className="space-y-4">
                  <form onSubmit={handleProofSubmit} className="space-y-3">
                    <input type="hidden" name="eventId" value={eventId} />
                    <div className="space-y-1.5">
                      <Label htmlFor="dare-proof-text">
                        Describe How You Completed the Dare
                      </Label>
                      <Textarea
                        id="dare-proof-text"
                        name="proofText"
                        rows={3}
                        placeholder="Shared the holiday poem in morning standup and got cheers from the team!"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="dare-proof-url">
                        Optional Photo / Message Link
                      </Label>
                      <Input
                        id="dare-proof-url"
                        name="proofUrl"
                        type="url"
                        placeholder="https://..."
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="submit" disabled={isSubmittingProof}>
                        {isSubmittingProof ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Submitting Proof...
                          </>
                        ) : (
                          <>
                            <Send className="h-4 w-4" />
                            Submit Dare Completion
                          </>
                        )}
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setShowChangeForm((v) => !v)}
                      >
                        <RefreshCw className="h-4 w-4" />
                        Request Different Dare
                      </Button>
                    </div>
                  </form>

                  {showChangeForm ? (
                    <form
                      onSubmit={handleChangeSubmit}
                      className="rounded-xl border border-gray-200 bg-[#F9FAFB] p-3.5 space-y-2.5"
                    >
                      <input type="hidden" name="eventId" value={eventId} />
                      <Label htmlFor="dare-change-reason" className="text-xs">
                        Why do you need a different dare?
                      </Label>
                      <Textarea
                        id="dare-change-reason"
                        name="reason"
                        rows={2}
                        placeholder="I am traveling today and cannot take a desk photo — could you give a remote-friendly dare?"
                        required
                      />
                      <Button
                        type="submit"
                        size="sm"
                        variant="navy"
                        disabled={isRequestingChange}
                      >
                        Send Change Request to{" "}
                        {receiverState?.santa_name || "Your Secret Santa"}
                      </Button>
                    </form>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Panel 2: Give a Dare to Your Assigned Receiver */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>
                Give a Dare to {santaDuty?.receiver_name || "Your Receiver"}
              </CardTitle>
              <CardDescription>
                Pick a fun, workplace-safe dare for your receiver. Gift delivery
                unlocks once their proof is verified.
              </CardDescription>
            </div>
            {santaDuty ? (
              <Badge variant="outline">
                {santaDuty.dare_status.replace(/_/g, " ")}
              </Badge>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {!santaDuty ? (
            <p className="text-sm text-[#4B5563]">
              Receiver pairing not available yet.
            </p>
          ) : (
            <>
              {santaDuty.dare_status === "change_requested" &&
              santaDuty.dare_change_reason ? (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                  <strong>
                    {santaDuty.receiver_name} requested a different dare:
                  </strong>{" "}
                  &ldquo;{santaDuty.dare_change_reason}&rdquo;. Send an updated
                  dare below!
                </div>
              ) : null}

              {canSantaCreateOrUpdate ? (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs uppercase text-gray-500">
                      Quick Workplace-Safe Suggestions
                    </Label>
                    <div className="flex flex-wrap gap-1.5">
                      {WORKPLACE_DARE_PRESETS.map((preset) => (
                        <button
                          key={preset.title}
                          type="button"
                          onClick={() => {
                            setDareTitle(preset.title);
                            setDareText(preset.text);
                          }}
                          className="rounded-full border border-gray-200 bg-[#F9FAFB] px-3 py-1 text-xs font-medium text-[#101827] hover:border-[#B91C31]/40 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          {preset.title}
                        </button>
                      ))}
                    </div>
                  </div>

                  <form onSubmit={handleCreateSubmit} className="space-y-3">
                    <input type="hidden" name="eventId" value={eventId} />
                    <div className="space-y-1.5">
                      <Label htmlFor="create-dare-title">Dare Title</Label>
                      <Input
                        id="create-dare-title"
                        name="dareTitle"
                        value={dareTitle}
                        onChange={(e) => setDareTitle(e.target.value)}
                        placeholder="e.g., Festive Standup Intro"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="create-dare-text">
                        Dare Instructions (Workplace-Safe)
                      </Label>
                      <Textarea
                        id="create-dare-text"
                        name="dareText"
                        rows={3}
                        value={dareText}
                        onChange={(e) => setDareText(e.target.value)}
                        placeholder="Write clear instructions for your receiver..."
                        required
                      />
                    </div>
                    <Button type="submit" disabled={isCreating}>
                      {isCreating ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Sending Dare...
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" />
                          Send Dare to {santaDuty.receiver_name}
                        </>
                      )}
                    </Button>
                  </form>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl bg-[#F9FAFB] border border-gray-200 p-4 space-y-1">
                    <p className="text-xs font-semibold uppercase text-gray-500">
                      Dare Sent
                    </p>
                    <p className="text-sm font-bold text-[#101827]">
                      {santaDuty.dare_title || "Secret Santa Dare"}
                    </p>
                    <p className="text-sm text-[#374151]">
                      {santaDuty.dare_text}
                    </p>
                  </div>

                  {santaDuty.dare_proof_text ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs space-y-1">
                      <p className="font-bold text-emerald-900">
                        Receiver Submitted Proof:
                      </p>
                      <p className="text-[#101827]">
                        {santaDuty.dare_proof_text}
                      </p>
                      {santaDuty.dare_proof_url ? (
                        <a
                          href={santaDuty.dare_proof_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#B91C31] hover:underline"
                        >
                          Open Proof Link
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-xs text-[#4B5563]">
                      Waiting for {santaDuty.receiver_name} to complete the dare
                      and get it verified.
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
