"use client";

import { useActionState, useEffect } from "react";
import { Loader2, PlusCircle } from "lucide-react";
import { toast } from "sonner";
import {
  createEventAction,
  type SimpleActionResult,
} from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { DateTimePicker } from "@/components/ui/date-time-picker";
import { Input } from "@/components/ui/input";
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
      <LoadingModal
        open={isPending}
        title="Creating Secret Santa Event..."
        description="Configuring event details, ₹300–₹500 gift budget, and Asia/Kolkata (IST) schedule."
      />
      <CardHeader>
        <CardTitle>Create Secret Santa Event</CardTitle>
        <CardDescription>
          Launch a Secret Santa event with ₹300–₹500 gift budget and
          Asia/Kolkata (IST) schedule. Global Reveal remains strictly under
          Admin control after 100% Challenge 1 completion.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="name">Event Name</Label>
            <Input
              id="name"
              name="name"
              defaultValue="Development Team Secret Santa 2026"
              required
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              name="description"
              defaultValue="Development Team Secret Santa 2026 — guess your Secret Santa, celebrate the Admin-controlled reveal, complete a workplace dare, and exchange a ₹300–₹500 gift!"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="minBudgetInr">Min Budget (₹)</Label>
            <Input
              id="minBudgetInr"
              name="minBudgetInr"
              type="number"
              defaultValue={300}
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
            <Label htmlFor="registrationStartAt">
              Registration Opens (IST, Optional)
            </Label>
            <DateTimePicker
              id="registrationStartAt"
              name="registrationStartAt"
              defaultValue="2026-12-15T09:00"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="registrationEndAt">
              Registration Closes (IST, Optional)
            </Label>
            <DateTimePicker
              id="registrationEndAt"
              name="registrationEndAt"
              defaultValue="2026-12-20T20:00"
              align="right"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="startAt">Event Start Date &amp; Time (IST)</Label>
            <DateTimePicker
              id="startAt"
              name="startAt"
              defaultValue="2026-12-21T09:00"
              presets={[
                { label: "09:00 AM", time24: "09:00" },
                { label: "10:00 AM", time24: "10:00" },
                { label: "12:00 PM", time24: "12:00" },
                { label: "06:00 PM", time24: "18:00" },
              ]}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="revealAt">Target Reveal Date &amp; Time (IST)</Label>
            <DateTimePicker
              id="revealAt"
              name="revealAt"
              defaultValue="2026-12-25T16:00"
              align="right"
              presets={[
                { label: "11:00 AM", time24: "11:00" },
                { label: "04:00 PM", time24: "16:00" },
                { label: "06:00 PM", time24: "18:00" },
                { label: "08:00 PM", time24: "20:00" },
              ]}
              required
            />
            <p className="text-xs text-[#4B5563]">
              Displayed as target ceremony time; Admin triggers the official
              reveal once 100% of team members submit Challenge 1.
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
                  Create Secret Santa Event
                </>
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
