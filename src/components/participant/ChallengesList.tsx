"use client";

import { useActionState, useEffect, useState } from "react";
import { CheckCircle2, Loader2, Send, Trophy, Clock } from "lucide-react";
import { toast } from "sonner";
import { submitChallengeAction } from "@/lib/actions/participant";
import type { SimpleActionResult } from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatISTDate } from "@/lib/utils";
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
  const [expanded, setExpanded] = useState(!submission);
  const [state, formAction, isPending] = useActionState(
    async (prev: SimpleActionResult, formData: FormData) => {
      const res = await submitChallengeAction(prev, formData);
      if (res.ok) {
        setExpanded(false);
      }
      return res;
    },
    initialState
  );

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) {
      toast.success(state.message);
    }
  }, [state]);

  const completed = submission?.status === "approved";

  return (
    <Card
      className={
        completed
          ? "border-emerald-200 bg-white"
          : "border-[#101827]/10 bg-white"
      }
    >
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="navy">Day {challenge.day_number}</Badge>
              <Badge variant="gold">
                <Trophy className="h-3 w-3" />
                {challenge.points} pts
              </Badge>
              {completed ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" />
                  Completed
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

          <div className="text-xs font-medium text-[#4B5563] shrink-0">
            Due: {formatISTDate(challenge.due_date)}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {submission && !expanded ? (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Your Submission
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setExpanded(true)}
              >
                Edit Entry
              </Button>
            </div>
            <p className="text-sm text-emerald-950">
              {submission.submission_text}
            </p>
            {submission.clue_text ? (
              <p className="text-xs text-emerald-800">
                Clue: {submission.clue_text}
              </p>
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
                defaultValue={submission?.submission_text ?? ""}
                placeholder="Write your challenge completion note, greeting, or Santa guess..."
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={`clue-${challenge.id}`}>
                Optional Mystery Clue
              </Label>
              <Input
                id={`clue-${challenge.id}`}
                name="clueText"
                defaultValue={submission?.clue_text ?? ""}
                placeholder="E.g., I love dark mode and espresso..."
              />
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    {submission ? "Update Submission" : "Complete Challenge"}
                  </>
                )}
              </Button>
              {submission ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setExpanded(false)}
                >
                  Cancel
                </Button>
              ) : null}
            </div>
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
