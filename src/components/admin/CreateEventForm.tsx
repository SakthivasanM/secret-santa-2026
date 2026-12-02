"use client";

import { useActionState, useEffect } from "react";
import { Loader2, PlusCircle } from "lucide-react";
import { toast } from "sonner";
import {
  createEventAction,
  type SimpleActionResult,
} from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

const initialState: SimpleActionResult = { ok: false };

export function CreateEventForm() {
  const [state, formAction, isPending] = useActionState(
    createEventAction,
    initialState
  );

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create Secret Santa Event</CardTitle>
        <CardDescription>
          Creating an event automatically seeds the 5 default daily challenges
          and configures Asia/Kolkata (IST) reveal timing.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="title">Event Title</Label>
            <Input
              id="title"
              name="title"
              defaultValue="Dev Team Secret Santa 2026"
              required
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              name="description"
              defaultValue="Five days of anonymous clues, daily challenges, and a ₹200–₹500 gift exchange for our Engineering Team."
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="minBudgetInr">Min Budget (₹)</Label>
            <Input
              id="minBudgetInr"
              name="minBudgetInr"
              type="number"
              defaultValue={200}
              min={50}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="maxBudgetInr">Max Budget (₹)</Label>
            <Input
              id="maxBudgetInr"
              name="maxBudgetInr"
              type="number"
              defaultValue={500}
              min={100}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="startDate">Start Date (Day 1)</Label>
            <Input
              id="startDate"
              name="startDate"
              type="date"
              defaultValue="2026-12-21"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="endDate">End Date (Day 5)</Label>
            <Input
              id="endDate"
              name="endDate"
              type="date"
              defaultValue="2026-12-25"
              required
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="revealAt">Automatic Reveal Date &amp; Time (IST)</Label>
            <Input
              id="revealAt"
              name="revealAt"
              type="datetime-local"
              defaultValue="2026-12-25T05:30"
              required
            />
            <p className="text-xs text-[#4B5563]">
              Daily Hobby cron runs at 05:30 AM IST (00:00 UTC). Set 05:30 AM IST
              or earlier on the final day for automatic same-day reveal.
            </p>
          </div>

          <div className="sm:col-span-2">
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating event...
                </>
              ) : (
                <>
                  <PlusCircle className="h-4 w-4" />
                  Create Event &amp; Seed Challenges
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
