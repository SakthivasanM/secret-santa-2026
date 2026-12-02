"use client";

import { useActionState, useEffect } from "react";
import { CheckCircle2, Loader2, Send, Trophy, Clock, XCircle, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { submitChallengeAction } from "@/lib/actions/participant";
import type { SimpleActionResult } from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { LoadingModal } from "@/components/ui/loading-modal";
import { formatISTDateTime } from "@/lib/utils";
import type { Challenge, ChallengeSubmission } from "@/lib/types/database";

const initialState: SimpleActionResult = { ok: false };

function ChallengeItemCard({
  challenge,
  submission,
  eventId,
}: {
  challenge: Challenge;
  submission: ChallengeSubmission | null;
  eventId: string;
}) {
  const [state, formAction, isPending] = useActionState(
    submitChallengeAction,
    initialState
  );

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) {
      toast.success(state.message);
    }
  }, [state]);

  return (
    <Card
      className={
        submission?.status === "approved"
          ? "border-emerald-200 bg-white"
          : "border-[#101827]/10 bg-white"
      }
    >
      <LoadingModal
        open={isPending}
        title="Submitting Challenge..."
        description={`Sending your Day ${challenge.day_number} entry for organizer review.`}
      />
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="navy">Day {challenge.day_number}</Badge>
              <Badge variant="gold">
                <Trophy className="h-3 w-3" />
                {challenge.points} pts
              </Badge>
              {submission?.status === "approved" ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" />
                  Approved (+{submission.points_awarded} pts)
                </Badge>
              ) : submission?.status === "rejected" ? (
                <Badge variant="danger">
                  <XCircle className="h-3 w-3" />
                  Rejected
                </Badge>
              ) : submission?.status === "submitted" ? (
                <Badge variant="gold">
                  <Clock className="h-3 w-3" />
                  Submitted (Pending Review)
                </Badge>
              ) : (
                <Badge variant="warning">
                  <Clock className="h-3 w-3" />
                  Pending
                </Badge>
              )}
            </div>
            <CardTitle>{challenge.title}</CardTitle>
            <CardDescription>{challenge.description}</CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {submission ? (
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Your Submission
              </span>
              <span className="text-[11px] text-emerald-700">
                {formatISTDateTime(submission.submitted_at)}
              </span>
            </div>
            <p className="text-sm text-emerald-950">
              {submission.submission_text}
            </p>
            {submission.submission_url ? (
              <a
                href={submission.submission_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C31] hover:underline"
              >
                <ExternalLink className="h-3 w-3" />
                {submission.submission_url}
              </a>
            ) : null}
          </div>
        ) : (
          <form action={formAction} className="space-y-3">
            <input type="hidden" name="challengeId" value={challenge.id} />
            <input type="hidden" name="eventId" value={eventId} />

            <div className="space-y-1.5">
              <Label htmlFor={`sub-${challenge.id}`}>Your Response</Label>
              <Textarea
                id={`sub-${challenge.id}`}
                name="submissionText"
                placeholder="Write your challenge completion note, greeting, or Santa guess..."
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`url-${challenge.id}`}>
                Optional Link (Screenshot / Doc URL)
              </Label>
              <Input
                id={`url-${challenge.id}`}
                name="submissionUrl"
                type="url"
                placeholder="https://..."
              />
            </div>

            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Submit Challenge
                </>
              )}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export function ChallengesList({
  eventId,
  challenges,
  submissions,
}: {
  eventId: string;
  challenges: Challenge[];
  submissions: ChallengeSubmission[];
}) {
  const byChallengeId = new Map(submissions.map((s) => [s.challenge_id, s]));

  return (
    <div className="grid gap-4">
      {challenges.map((ch) => (
        <ChallengeItemCard
          key={ch.id}
          challenge={ch}
          submission={byChallengeId.get(ch.id) ?? null}
          eventId={eventId}
        />
      ))}
    </div>
  );
}
