"use client";

import { useActionState, useEffect, useState } from "react";
import {
  SearchCheck,
  Lock,
  CheckCircle2,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { submitSantaGuessAction } from "@/lib/actions/game-flow";
import type { SimpleActionResult } from "@/lib/actions/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { TeammateGuessSelect } from "@/components/participant/TeammateGuessSelect";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatISTDateTime, getAvatarUrl, getInitials } from "@/lib/utils";
import type { GuessCandidate, ReceiverGameState } from "@/lib/types/database";

const initialState: SimpleActionResult = { ok: false };

export function FindYourSantaForm({
  eventId,
  eventName,
  receiverState,
  candidates,
  migrationRequired,
}: {
  eventId: string;
  eventName: string;
  receiverState: ReceiverGameState | null;
  candidates: GuessCandidate[];
  migrationRequired: boolean;
}) {
  const [selectedGuessId, setSelectedGuessId] = useState(
    receiverState?.guessed_santa_id ?? ""
  );
  const [state, formAction, isPending] = useActionState(
    submitSantaGuessAction,
    initialState
  );

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  if (migrationRequired) {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        Database migration <code>0014_secret_santa_redesign_workflow.sql</code>{" "}
        needs to be applied before Challenge 1 becomes available.
      </div>
    );
  }

  if (!receiverState || !receiverState.allocation_locked) {
    return (
      <Card>
        <CardContent className="p-8 text-center space-y-3">
          <Lock className="mx-auto h-10 w-10 text-amber-600" />
          <h2 className="text-lg font-bold text-[#101827]">
            Challenge 1 Opens Soon
          </h2>
          <p className="text-sm text-[#4B5563] max-w-md mx-auto">
            Find Your Secret Santa for <strong>{eventName}</strong> will open
            automatically as soon as registration closes and Secret Santa
            pairings are matched.
          </p>
        </CardContent>
      </Card>
    );
  }

  const alreadyGuessed = Boolean(receiverState.guessed_at);
  const revealed = Boolean(receiverState.santa_revealed);

  return (
    <Card className="border-[#D6A84B]/35 overflow-hidden">
      <LoadingModal
        open={isPending}
        title="Submitting Your Secret Santa Guess..."
        description="Recording your Challenge 1 submission securely."
      />
      <div className="h-1.5 bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-xl">
              <SearchCheck className="h-5 w-5 text-[#B91C31]" />
              Find Your Secret Santa
            </CardTitle>
            <CardDescription className="mt-1">
              Submit your single final guess for who is gifting you in{" "}
              <strong>{eventName}</strong>. Everyone must complete Challenge 1
              before the official reveal unlocks.
            </CardDescription>
          </div>
          <Badge variant={alreadyGuessed ? "success" : "gold"}>
            {alreadyGuessed ? "Completed" : "Open"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {alreadyGuessed ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-2">
              <div className="flex items-center gap-2 font-bold text-emerald-900">
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                Challenge 1 Completed!
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm text-[#101827]">
                <span>Your recorded guess:</span>
                <span className="inline-flex items-center gap-2 rounded-full bg-white px-2.5 py-1 border border-emerald-200 font-semibold">
                  <Avatar className="h-5 w-5 border border-[#D6A84B]/40">
                    <AvatarImage
                      src={getAvatarUrl(
                        candidates.find(
                          (c) => c.user_id === receiverState.guessed_santa_id
                        )?.avatar_url,
                        receiverState.guessed_santa_name || "Teammate"
                      )}
                      alt={receiverState.guessed_santa_name || "Teammate"}
                    />
                    <AvatarFallback className="text-[9px]">
                      {getInitials(receiverState.guessed_santa_name)}
                    </AvatarFallback>
                  </Avatar>
                  <span>{receiverState.guessed_santa_name || "Submitted"}</span>
                </span>
              </div>
              {receiverState.guess_message ? (
                <p className="text-xs text-[#4B5563]">
                  Your explanation: &ldquo;{receiverState.guess_message}&rdquo;
                </p>
              ) : null}
              <p className="text-xs text-gray-500">
                Submitted at: {formatISTDateTime(receiverState.guessed_at)}
              </p>
            </div>

            {revealed ? (
              <div className="rounded-2xl border border-[#D6A84B]/40 bg-[#D6A84B]/10 p-4 flex items-center justify-between gap-3">
                <div className="text-sm text-[#101827]">
                  <p className="font-bold flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-[#B91C31]" />
                    Official Reveal Is Live!
                  </p>
                  <p className="text-xs text-[#4B5563]">
                    {receiverState.guess_is_correct
                      ? `Spot on! ${receiverState.santa_name} really was your Secret Santa!`
                      : `Your real Secret Santa was ${receiverState.santa_name}.`}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                Your guess is locked in! Out of fairness, whether your guess is
                correct and your Secret Santa&apos;s identity stay hidden until the
                official reveal goes live.
              </div>
            )}
          </div>
        ) : (
          <form action={formAction} className="space-y-4">
            <input type="hidden" name="eventId" value={eventId} />

            <div className="space-y-1.5">
              <Label htmlFor="guessSelect">
                Who do you think your Secret Santa is?
              </Label>
              <TeammateGuessSelect
                id="guessSelect"
                name="guessedSantaId"
                value={selectedGuessId}
                onValueChange={setSelectedGuessId}
                candidates={candidates}
                disabled={isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="guessMessage">
                Message or Clue Explanation (Optional)
              </Label>
              <Textarea
                id="guessMessage"
                name="guessMessage"
                rows={3}
                placeholder="Share why you suspect this teammate — your Secret Santa will read it once revealed!"
                disabled={isPending}
              />
            </div>

            <div className="rounded-xl bg-[#F3F4F6] p-3 text-xs text-[#4B5563]">
              Note: Challenge 1 uses a single final submission and cannot be edited
              after submitting.
            </div>

            <Button
              type="submit"
              disabled={isPending || !selectedGuessId}
              className="w-full sm:w-auto"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Submitting Guess...
                </>
              ) : (
                <>
                  <SearchCheck className="h-4 w-4" />
                  Submit Secret Santa Guess
                </>
              )}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
