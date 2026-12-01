"use client";

import { useActionState, useEffect } from "react";
import { Loader2, Send, MessageSquareHeart, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { sendAnonymousMessageAction } from "@/lib/actions/participant";
import type { SimpleActionResult } from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatISTDateTime } from "@/lib/utils";
import type {
  ReceivedAnonymousMessage,
  SentAnonymousMessage,
} from "@/lib/types/database";

const initialState: SimpleActionResult = { ok: false };

export function AnonymousMessagesView({
  eventId,
  hasAssignment,
  recipientName,
  receivedMessages,
  sentMessages,
}: {
  eventId: string;
  hasAssignment: boolean;
  recipientName: string | null;
  receivedMessages: ReceivedAnonymousMessage[];
  sentMessages: SentAnonymousMessage[];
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
      <TabsList>
        <TabsTrigger value="from-santa">
          From My Secret Santa ({receivedMessages.length})
        </TabsTrigger>
        <TabsTrigger value="to-receiver">
          To My Secret Receiver ({sentMessages.length})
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
                    <Badge variant="gold" className="capitalize">
                      {msg.message_type.replace("_", " ")}
                    </Badge>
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
              You can send anonymous messages as soon as the admin runs the
              Secret Santa assignment draw.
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

                  <div className="space-y-1.5">
                    <Label htmlFor="messageType">Message Category</Label>
                    <select
                      id="messageType"
                      name="messageType"
                      defaultValue="clue"
                      className="flex h-10 w-full rounded-xl border border-[#101827]/15 bg-white px-3.5 py-2 text-sm text-[#101827] focus:outline-none focus:ring-2 focus:ring-[#D6A84B]"
                    >
                      <option value="welcome">Day 1: Welcome Note</option>
                      <option value="compliment">Day 2: Dev Compliment</option>
                      <option value="clue">Day 3: Mystery Clue</option>
                      <option value="general">General Note / Gift Question</option>
                    </select>
                  </div>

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
                      <Badge variant="outline" className="capitalize">
                        {msg.message_type.replace("_", " ")}
                      </Badge>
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
    </Tabs>
  );
}
