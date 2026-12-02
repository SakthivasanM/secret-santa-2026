"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Loader2, PlusCircle, Trophy, CheckCircle2, XCircle, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import {
  reviewSubmissionAction,
  toggleChallengeActiveAction,
  upsertChallengeAction,
  type SimpleActionResult,
} from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { LoadingModal } from "@/components/ui/loading-modal";
import { formatISTDateTime } from "@/lib/utils";
import type {
  AdminChallengeSubmissionRow,
  Challenge,
} from "@/lib/types/database";

const initialState: SimpleActionResult = { ok: false };

export function ChallengesManager({
  eventId,
  challenges,
  submissions,
}: {
  eventId: string;
  challenges: Challenge[];
  submissions: AdminChallengeSubmissionRow[];
}) {
  const [editing, setEditing] = useState<Challenge | null>(null);
  const [state, formAction, isPending] = useActionState(
    async (prev: SimpleActionResult, formData: FormData) => {
      const res = await upsertChallengeAction(prev, formData);
      if (res.ok) {
        setEditing(null);
      }
      return res;
    },
    initialState
  );
  const [isMutating, startTransition] = useTransition();

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) {
      toast.success(state.message);
    }
  }, [state]);

  function handleToggle(id: string, nextVal: boolean) {
    startTransition(async () => {
      const res = await toggleChallengeActiveAction(id, nextVal);
      if (res.ok) toast.success(res.message);
      else toast.error(res.error || "Update failed.");
    });
  }

  function handleReview(
    submissionId: string,
    status: "approved" | "rejected",
    points: number
  ) {
    startTransition(async () => {
      const res = await reviewSubmissionAction(submissionId, status, points);
      if (res.ok) toast.success(res.message);
      else toast.error(res.error || "Review failed.");
    });
  }

  return (
    <div className="space-y-6">
      <LoadingModal
        open={isPending || isMutating}
        title={isPending ? "Saving Challenge..." : "Updating Challenge Review..."}
        description="Syncing challenge updates and participant points."
      />
      <Card>
        <CardHeader>
          <CardTitle>
            {editing
              ? `Edit Day ${editing.day_number} Challenge`
              : "Create / Update Daily Challenge"}
          </CardTitle>
          <CardDescription>
            Customize daily challenge descriptions and points (Days 1–5).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            key={editing?.id ?? "new"}
            action={formAction}
            className="grid gap-4 sm:grid-cols-2"
          >
            <input type="hidden" name="eventId" value={eventId} />
            {editing ? (
              <input type="hidden" name="challengeId" value={editing.id} />
            ) : null}
            <input type="hidden" name="isActive" value="true" />

            <div className="space-y-1.5">
              <Label htmlFor="dayNumber">Day Number (1–5)</Label>
              <Input
                id="dayNumber"
                name="dayNumber"
                type="number"
                min={1}
                max={5}
                defaultValue={editing?.day_number ?? Math.min(5, challenges.length + 1)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="points">Points</Label>
              <Input
                id="points"
                name="points"
                type="number"
                min={5}
                max={500}
                defaultValue={editing?.points ?? 25}
                required
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="title">Challenge Title</Label>
              <Input
                id="title"
                name="title"
                defaultValue={editing?.title ?? ""}
                placeholder="Day 3: Mystery Identity Clue"
                required
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                name="description"
                defaultValue={editing?.description ?? ""}
                placeholder="Describe what participants should complete..."
                required
              />
            </div>

            <div className="sm:col-span-2 flex flex-wrap gap-2">
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PlusCircle className="h-4 w-4" />
                )}
                <span>{editing ? "Save Changes" : "Save Challenge"}</span>
              </Button>
              {editing ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(null)}
                >
                  Cancel Edit
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h2 className="text-lg font-bold text-[#101827]">
          Configured Challenges ({challenges.length})
        </h2>
        <div className="grid gap-3">
          {challenges.map((ch) => (
            <Card key={ch.id}>
              <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="navy">Day {ch.day_number}</Badge>
                    <Badge variant="gold">{ch.points} pts</Badge>
                    <Badge variant={ch.is_active ? "success" : "outline"}>
                      {ch.is_active ? "Active" : "Inactive"}
                    </Badge>
                    <span className="font-bold text-[#101827]">{ch.title}</span>
                  </div>
                  <p className="text-xs text-[#4B5563]">{ch.description}</p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setEditing(ch)}
                  >
                    Edit
                  </Button>
                  <Switch
                    checked={ch.is_active}
                    disabled={isMutating}
                    onCheckedChange={(val) => handleToggle(ch.id, val)}
                  />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-bold text-[#101827]">
          Participant Submissions ({submissions.length})
        </h2>
        {submissions.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-[#4B5563]">
              No participant submissions yet.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">
            {submissions.map((sub) => (
              <Card key={sub.id}>
                <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Trophy className="h-4 w-4 text-[#D6A84B]" />
                      <span className="font-bold text-sm text-[#101827]">
                        {sub.display_name}
                      </span>
                      <Badge variant="outline">Day {sub.day_number}</Badge>
                      <Badge
                        variant={
                          sub.status === "approved"
                            ? "success"
                            : sub.status === "rejected"
                            ? "danger"
                            : "warning"
                        }
                      >
                        {sub.status} ({sub.points_awarded} pts)
                      </Badge>
                    </div>
                    <p className="text-sm text-[#101827]">
                      {sub.submission_text}
                    </p>
                    {sub.submission_url ? (
                      <a
                        href={sub.submission_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C31] hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        View attachment link
                      </a>
                    ) : null}
                    <p className="text-[11px] text-gray-500">
                      Submitted: {formatISTDateTime(sub.submitted_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isMutating}
                      onClick={() =>
                        handleReview(
                          sub.id,
                          "approved",
                          sub.challenge_points ?? 20
                        )
                      }
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isMutating}
                      onClick={() => handleReview(sub.id, "rejected", 0)}
                    >
                      <XCircle className="h-3.5 w-3.5 text-red-600" />
                      Reject
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
