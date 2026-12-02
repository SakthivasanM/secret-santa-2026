"use client";

import { useActionState, useEffect, useState } from "react";
import confetti from "canvas-confetti";
import { Sparkles, Gift, Send, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { sendAnonymousMessageAction } from "@/lib/actions/participant";
import type { SimpleActionResult } from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { LoadingModal } from "@/components/ui/loading-modal";
import { GiftBoxIllustration } from "@/components/christmas/ChristmasIllustrations";
import { CountdownTimer } from "@/components/christmas/CountdownTimer";
import { formatISTDateTime, getAvatarUrl, getInitials } from "@/lib/utils";
import type { RevealedSantaIdentity } from "@/lib/types/database";

const initialState: SimpleActionResult = { ok: false };

export function GiftBoxReveal({
  eventId,
  eventTitle,
  isRevealed,
  revealAtIso,
  receiverName,
  santa,
}: {
  eventId: string;
  eventTitle: string;
  isRevealed: boolean;
  revealAtIso: string | null;
  receiverName: string;
  santa: RevealedSantaIdentity | null;
}) {
  const [unwrapped, setUnwrapped] = useState(false);
  const [state, formAction, isPending] = useActionState(
    sendAnonymousMessageAction,
    initialState
  );

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  function triggerCelebration() {
    setUnwrapped(true);
    const colors = ["#B91C31", "#D6A84B", "#FFFFFF", "#15803D"];
    confetti({
      particleCount: 95,
      spread: 75,
      origin: { y: 0.55 },
      colors,
    });
    window.setTimeout(() => {
      confetti({
        particleCount: 65,
        angle: 60,
        spread: 60,
        origin: { x: 0.1, y: 0.65 },
        colors,
      });
      confetti({
        particleCount: 65,
        angle: 120,
        spread: 60,
        origin: { x: 0.9, y: 0.65 },
        colors,
      });
    }, 280);
  }

  if (!isRevealed) {
    return (
      <Card className="overflow-hidden border-[#D6A84B]/40 bg-gradient-to-br from-[#101827] via-[#172136] to-[#2B1220] text-white shadow-2xl">
        <CardContent className="p-8 sm:p-12 text-center space-y-6">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 text-[#D6A84B]">
            <Lock className="h-8 w-8" />
          </div>

          <div className="space-y-2">
            <Badge variant="gold">Your Santa Is Still Secret</Badge>
            <h2
              className="text-3xl font-bold sm:text-4xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Keep Guessing Until Reveal Night!
            </h2>
            <p className="mx-auto max-w-lg text-sm text-gray-300">
              You already see who you&apos;re gifting on your Dashboard—but who
              is secretly gifting <strong>you</strong> in {eventTitle} unlocks on{" "}
              <strong className="text-[#D6A84B]">
                {formatISTDateTime(revealAtIso)}
              </strong>
              .
            </p>
          </div>

          <div className="mx-auto max-w-md rounded-2xl border border-white/15 bg-white/5 p-5">
            <CountdownTimer
              targetIso={revealAtIso}
              label="Time Remaining Until Reveal (IST)"
              completedText="Reveal window reached — refresh shortly!"
              variant="dark"
            />
          </div>

          <div className="flex justify-center pt-2">
            <GiftBoxIllustration className="h-36 w-36 opacity-90 animate-float-slow" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!santa) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-sm text-[#4B5563]">
          The reveal is active, but no Santa pairing record was found for your
          account in this event.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <LoadingModal
        open={isPending}
        title="Sending Thank-You Note..."
        description="Delivering your appreciation message to your Secret Santa."
      />
      <Card className="relative overflow-hidden border-[#D6A84B]/50 bg-gradient-to-br from-[#101827] via-[#1b2438] to-[#2B1220] text-white shadow-2xl">
        <CardContent className="p-8 sm:p-12 text-center space-y-6">
          {!unwrapped ? (
            <div className="space-y-6">
              <Badge variant="gold" className="text-xs px-3 py-1">
                <Sparkles className="h-3.5 w-3.5" />
                The Big Reveal Is Ready!
              </Badge>
              <h2
                className="text-3xl font-bold sm:text-4xl"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Your Gift Box Is Ready to Unwrap
              </h2>
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={triggerCelebration}
                  className="group focus:outline-none cursor-pointer"
                  aria-label="Unwrap Secret Santa gift box"
                >
                  <GiftBoxIllustration className="h-44 w-44 animate-gift-wobble transition-transform group-hover:scale-105" />
                </button>
              </div>
              <Button
                type="button"
                variant="gold"
                size="lg"
                onClick={triggerCelebration}
              >
                <Gift className="h-5 w-5" />
                Unwrap My Secret Santa!
              </Button>
            </div>
          ) : (
            <div className="space-y-6 animate-in fade-in zoom-in-95 duration-500">
              <p className="text-2xl font-bold text-[#D6A84B]">
                Ho Ho Ho! 🎅
              </p>
              <p className="text-base text-gray-300">
                Your Secret Santa was...
              </p>

              <div className="mx-auto max-w-sm rounded-3xl border border-[#D6A84B]/50 bg-white/10 p-6 backdrop-blur-md space-y-4">
                <Avatar className="mx-auto h-20 w-20 border-2 border-[#D6A84B]">
                  <AvatarImage
                    src={getAvatarUrl(santa.avatar_url, santa.display_name)}
                    alt={santa.display_name}
                  />
                  <AvatarFallback className="text-xl bg-[#B91C31]">
                    {getInitials(santa.display_name)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <h3
                    className="text-3xl font-bold text-white"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {santa.display_name}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-[#D6A84B]">
                    {santa.department || "Development Team"}
                  </p>
                </div>
                <div className="rounded-xl bg-white/10 px-4 py-2 text-xs text-gray-200">
                  Secret Receiver: <strong>{receiverName}</strong>
                </div>
              </div>

              <p
                className="text-2xl font-bold text-white"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Merry Christmas! 🎄
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {unwrapped ? (
        <Card>
          <CardContent className="p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#101827]">
              Send a Final Thank-You Message to {santa.display_name}
            </h3>
            <form action={formAction} className="space-y-3">
              <input type="hidden" name="eventId" value={eventId} />
              <input type="hidden" name="recipientRole" value="santa" />
              <Textarea
                name="message"
                placeholder={`Thank you so much ${santa.display_name} for the awesome gift and clues! Merry Christmas!`}
                required
              />
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Send Thank-You Note
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
