"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { selectAdminEventAction } from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { formatEventStatus } from "@/lib/utils";
import type { SecretSantaEvent } from "@/lib/types/database";

export function AdminEventSwitcher({
  events,
  selectedEventId,
  label = "Managing Event",
}: {
  events: SecretSantaEvent[];
  selectedEventId: string;
  label?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  if (events.length <= 1) {
    return null;
  }

  function handleChange(nextId: string) {
    if (!nextId || nextId === selectedEventId) return;
    startTransition(async () => {
      const res = await selectAdminEventAction(nextId);
      if (res.ok) {
        router.refresh();
      } else {
        toast.error(res.error || "Unable to switch event.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-[#D6A84B]/35 bg-white px-4 py-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
        <CalendarDays className="h-4 w-4 text-[#B91C31]" />
        <span>{label}</span>
        <Badge variant="outline" className="text-[10px]">
          {events.length} Events
        </Badge>
      </div>

      <div className="flex items-center gap-2 sm:min-w-[280px]">
        {isPending ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#B91C31]" />
        ) : null}
        <Select
          value={selectedEventId}
          onValueChange={handleChange}
          disabled={isPending}
        >
          <SelectTrigger aria-label={label}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {events.map((ev) => (
              <SelectItem key={ev.id} value={ev.id}>
                {ev.name} ({formatEventStatus(ev.event_status)})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

export function SelectEventButton({
  eventId,
  eventName,
  isSelected,
}: {
  eventId: string;
  eventName: string;
  isSelected: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleSelect() {
    startTransition(async () => {
      const res = await selectAdminEventAction(eventId);
      if (res.ok) {
        toast.success(`Switched active admin event to "${eventName}".`);
        router.push("/admin/participants");
        router.refresh();
      } else {
        toast.error(res.error || "Unable to select event.");
      }
    });
  }

  return (
    <Button
      type="button"
      size="sm"
      variant={isSelected ? "gold" : "default"}
      disabled={isPending}
      onClick={handleSelect}
    >
      {isPending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : isSelected ? (
        <CheckCircle2 className="h-3.5 w-3.5" />
      ) : (
        <ArrowRight className="h-3.5 w-3.5" />
      )}
      <span>{isSelected ? "Active — Open Participants" : "Manage Event"}</span>
    </Button>
  );
}
