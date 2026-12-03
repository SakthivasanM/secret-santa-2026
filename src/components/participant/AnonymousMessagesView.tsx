"use client";

import { useActionState, useEffect } from "react";
import { Loader2, Send, MessageSquareHeart, ShieldCheck, Sparkles, Flame, HelpCircle } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { sendAnonymousMessageAction } from "@/lib/actions/participant";
import type { SimpleActionResult } from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LoadingModal } from "@/components/ui/loading-modal";
import { formatISTDateTime } from "@/lib/utils";
import type {
  ReceivedSantaMessage,
  SantaDutyState,
  SentSantaMessage,
} from "@/lib/types/database";

const initialState: SimpleActionResult = { ok: false };

export function AnonymousMessagesView({
  eventId,
  hasAssignment,
  recipientName,
  receivedMessages,
  sentMessages,
  santaDuty = null,
}: {
  eventId: string;
  hasAssignment: boolean;
  recipientName: string | null;
  receivedMessages: ReceivedSantaMessage[];
  sentMessages: SentSantaMessage[];
  santaDuty?: SantaDutyState | null;
}) {
  const [state, formAction, isPending] = useActionState(
    sendAnonymousMessageAction,
    initialState
  );

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  return (
    <Tabs defaultValue="from-santa" className="space-y-4">
      <LoadingModal
        open={isPending}
        title="Sending Anonymous Message..."
        description="Delivering your secret note securely without revealing your identity."
      />
      <TabsList>
        <TabsTrigger value="from-santa">
          From My Secret Santa ({receivedMessages.length})
        </TabsTrigger>
        <TabsTrigger value="to-receiver">
          To My Secret Receiver ({sentMessages.length})
        </TabsTrigger>
        <TabsTrigger value="from-receiver">
          From My Receiver (Guess &amp; Dare)
        </TabsTrigger>
      </TabsList>

      <TabsContent value="from-santa" className="space-y-4">
        <div className="flex items-center gap-2 rounded-2xl border border-[#D6A84B]/35 bg-[#D6A84B]/10 p-3.5 text-xs text-[#101827]">
          <ShieldCheck className="h-4 w-4 text-[#B91C31] shrink-0" />
          <span>
            Messages from your Secret Santa are fetched through a zero-sender
            database function—sender identities are never exposed until reveal.
          </span>
        </div>

        {receivedMessages.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center space-y-2">
              <Sparkles className="mx-auto h-8 w-8 text-[#D6A84B]" />
              <p className="font-semibold text-[#101827]">
                No clues from your Santa yet
              </p>
              <p className="text-xs text-[#4B5563]">
                Check back soon! Your Secret Santa can send you anonymous
                greetings, compliments, and clues here.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">
            {receivedMessages.map((msg) => (
              <Card key={msg.id} className="border-[#D6A84B]/30">
                <CardContent className="p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <Badge variant="gold">From Your Secret Santa</Badge>
                    <span className="text-xs text-gray-500">
                      {formatISTDateTime(msg.created_at)}
                    </span>
                  </div>
                  <p className="text-sm text-[#101827] leading-relaxed">
                    {msg.message}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </TabsContent>

      <TabsContent value="to-receiver" className="space-y-6">
        {!hasAssignment ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-[#4B5563]">
              You can send anonymous messages as soon as registration closes and
              Secret Santa matching is ready.
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageSquareHeart className="h-5 w-5 text-[#B91C31]" />
                  Message {recipientName ?? "Your Secret Receiver"} Anonymously
                </CardTitle>
                <CardDescription>
                  Your name will stay completely hidden from{" "}
                  {recipientName ?? "your receiver"}.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={formAction} className="space-y-4">
                  <input type="hidden" name="eventId" value={eventId} />
                  <input type="hidden" name="recipientRole" value="receiver" />

                  <div className="space-y-1.5">
                    <Label htmlFor="message">Anonymous Message</Label>
                    <Textarea
                      id="message"
                      name="message"
                      placeholder="Ho Ho Ho! Hint #1: We both worked on the same sprint this month..."
                      required
                    />
                  </div>

                  <Button type="submit" disabled={isPending}>
                    {isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Sending...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        Send Anonymously
                      </>
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <div className="space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#4B5563]">
                Sent Anonymous Notes ({sentMessages.length})
              </h3>
              {sentMessages.map((msg) => (
                <Card key={msg.id}>
                  <CardContent className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline">Sent to Receiver</Badge>
                      <span className="text-xs text-gray-500">
                        {formatISTDateTime(msg.created_at)}
                      </span>
                    </div>
                    <p className="text-sm text-[#101827]">{msg.message}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        )}
      </TabsContent>

      <TabsContent value="from-receiver" className="space-y-4">
        {!santaDuty ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-[#4B5563]">
              Receiver Dare updates will appear here once pairings are ready and
              Secret Santas are revealed.
            </CardContent>
          </Card>
        ) : santaDuty.game_stage !== "SANTA_REVEALED" &&
          santaDuty.game_stage !== "COMPLETED" ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-[#4B5563]">
              Guesses and Challenge 2 (Dares) stay hidden until everyone
              completes Challenge 1 and Secret Santas are officially revealed.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="border-[#D6A84B]/30">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-[#B91C31]" />
                  {santaDuty.receiver_name}&apos;s Challenge 1 Guess
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {santaDuty.guessed_at ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          santaDuty.guess_is_correct ? "success" : "gold"
                        }
                      >
                        {santaDuty.guess_is_correct
                          ? "Guessed You Correctly!"
                          : `Guessed: ${santaDuty.guessed_santa_name ?? "Teammate"}`}
                      </Badge>
                      <span className="text-xs text-gray-500">
                        {formatISTDateTime(santaDuty.guessed_at)}
                      </span>
                    </div>
                    {santaDuty.guess_message ? (
                      <p className="rounded-xl bg-[#F3F4F6] p-3 text-sm text-[#101827]">
                        &ldquo;{santaDuty.guess_message}&rdquo;
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p className="text-xs text-[#4B5563]">
                    No guess recorded.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="border-amber-200">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Flame className="h-4 w-4 text-amber-600" />
                  Dare for {santaDuty.receiver_name}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {santaDuty.dare_text ? (
                  <>
                    <Badge
                      variant={
                        santaDuty.dare_status === "approved"
                          ? "success"
                          : santaDuty.dare_status === "rejected"
                          ? "danger"
                          : "warning"
                      }
                    >
                      {santaDuty.dare_status}
                    </Badge>
                    <p className="rounded-xl bg-amber-50 p-3 text-sm font-medium text-[#101827]">
                      &ldquo;{santaDuty.dare_text}&rdquo;
                    </p>
                    {santaDuty.dare_proof_text ? (
                      <p className="text-xs text-[#4B5563]">
                        Receiver proof: &ldquo;{santaDuty.dare_proof_text}&rdquo;
                      </p>
                    ) : null}
                    <Button asChild size="sm" variant="navy">
                      <Link href="/dashboard">Open Game Flow</Link>
                    </Button>
                  </>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-[#4B5563]">
                      Secret Santas are revealed! Send a Dare to{" "}
                      {santaDuty.receiver_name} from the Dashboard.
                    </p>
                    <Button asChild size="sm" variant="navy">
                      <Link href="/dashboard">Give Dare on Dashboard</Link>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </TabsContent>
    </Tabs>
  );
}
