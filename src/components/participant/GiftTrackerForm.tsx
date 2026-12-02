"use client";

import { useActionState, useEffect, useState } from "react";
import { Loader2, PackageCheck, IndianRupee, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { updateGiftStatusAction } from "@/lib/actions/participant";
import type { SimpleActionResult } from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { LoadingModal } from "@/components/ui/loading-modal";
import type { Gift, GiftStatus } from "@/lib/types/database";

const initialState: SimpleActionResult = { ok: false };

const GIFT_STEPS: { value: GiftStatus; label: string; desc: string }[] = [
  {
    value: "planning",
    label: "Planning",
    desc: "Brainstorming gift ideas from wishlist",
  },
  {
    value: "purchased",
    label: "Purchased",
    desc: "Gift bought within budget",
  },
  {
    value: "wrapped",
    label: "Wrapped",
    desc: "Festively wrapped & tagged",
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
  const [giftStatus, setGiftStatus] = useState<GiftStatus>(
    gift?.gift_status ?? "planning"
  );
  const [budgetConfirmed, setBudgetConfirmed] = useState<boolean>(true);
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
      <LoadingModal
        open={isPending}
        title="Updating Gift Status..."
        description="Saving your private gift preparation milestone."
      />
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
          <input type="hidden" name="giftStatus" value={giftStatus} />
          <input
            type="hidden"
            name="budgetConfirmed"
            value={String(budgetConfirmed)}
          />

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {GIFT_STEPS.map((step) => {
              const selected = giftStatus === step.value;
              return (
                <button
                  key={step.value}
                  type="button"
                  onClick={() => setGiftStatus(step.value)}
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
            <Label htmlFor="giftDescription">
              Gift Description &amp; Notes (Private to You)
            </Label>
            <Textarea
              id="giftDescription"
              name="giftDescription"
              defaultValue={gift?.gift_description ?? ""}
              placeholder="Pour-over coffee set / mechanical keycap pack wrapped in gold ribbon..."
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
