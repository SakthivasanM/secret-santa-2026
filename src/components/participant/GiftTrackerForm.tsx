"use client";

import { useActionState, useEffect, useState } from "react";
import { Loader2, PackageCheck, IndianRupee, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { updateGiftStatusAction } from "@/lib/actions/participant";
import type { SimpleActionResult } from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import type { Gift, GiftStatus } from "@/lib/types/database";

const initialState: SimpleActionResult = { ok: false };

const GIFT_STEPS: { value: GiftStatus; label: string; desc: string }[] = [
  {
    value: "preparing",
    label: "Preparing",
    desc: "Shopping or brainstorming gift ideas",
  },
  {
    value: "ready",
    label: "Ready",
    desc: "Gift purchased, wrapped, and tagged",
  },
  {
    value: "delivered",
    label: "Delivered",
    desc: "Placed under the tree or handed over",
  },
];

export function GiftTrackerForm({
  eventId,
  minBudget,
  maxBudget,
  recipientName,
  gift,
}: {
  eventId: string;
  minBudget: number;
  maxBudget: number;
  recipientName: string;
  gift: Gift | null;
}) {
  const [status, setStatus] = useState<GiftStatus>(gift?.status ?? "preparing");
  const [budgetConfirmed, setBudgetConfirmed] = useState<boolean>(
    gift?.budget_confirmed ?? true
  );
  const [state, formAction, isPending] = useActionState(
    updateGiftStatusAction,
    initialState
  );

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Gift Status for {recipientName}</CardTitle>
            <CardDescription>
              Keep your progress updated so the team knows when everyone is
              ready for the exchange!
            </CardDescription>
          </div>
          <Badge variant="gold">
            <IndianRupee className="h-3 w-3" />₹{minBudget}–₹{maxBudget}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-5">
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="status" value={status} />
          <input
            type="hidden"
            name="budgetConfirmed"
            value={String(budgetConfirmed)}
          />

          <div className="grid gap-3 sm:grid-cols-3">
            {GIFT_STEPS.map((step) => {
              const selected = status === step.value;
              return (
                <button
                  key={step.value}
                  type="button"
                  onClick={() => setStatus(step.value)}
                  className={`rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                    selected
                      ? "border-[#B91C31] bg-[#B91C31]/5 ring-2 ring-[#B91C31]/20"
                      : "border-[#101827]/15 bg-white hover:bg-[#F3F4F6]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-[#101827]">
                      {step.label}
                    </span>
                    {selected ? (
                      <CheckCircle2 className="h-4 w-4 text-[#B91C31]" />
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-[#4B5563]">{step.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="giftTitle">Gift Idea / Label (Private to You)</Label>
            <Input
              id="giftTitle"
              name="giftTitle"
              defaultValue={gift?.gift_title ?? ""}
              placeholder="Pour-over coffee set / mechanical keycap pack"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Wrapping &amp; Delivery Notes (Private)</Label>
            <Textarea
              id="notes"
              name="notes"
              defaultValue={gift?.notes ?? ""}
              placeholder="Desk drop-off on Friday morning, wrapped in gold ribbon..."
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-[#101827] cursor-pointer">
            <input
              type="checkbox"
              checked={budgetConfirmed}
              onChange={(e) => setBudgetConfirmed(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 accent-[#B91C31]"
            />
            <span>
              I confirm this gift stays within the ₹{minBudget}–₹{maxBudget}{" "}
              team budget guideline.
            </span>
          </label>

          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Updating...
              </>
            ) : (
              <>
                <PackageCheck className="h-4 w-4" />
                Save Gift Progress
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
