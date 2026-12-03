import { Suspense } from "react";
import type { Metadata } from "next";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CreateEventForm } from "@/components/admin/CreateEventForm";
import { EditEventButton } from "@/components/admin/EditEventCard";
import {
  DeleteEventButton,
  EventStatusControls,
} from "@/components/admin/EventStatusControls";
import { SelectEventButton } from "@/components/admin/AdminEventSwitcher";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  formatEventStatus,
  formatINR,
  formatISTDateTime,
} from "@/lib/utils";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import {
  isAllocationLocked,
  isEventRevealed,
  type SecretSantaEvent,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Event Management",
};

async function AdminEventsContent() {
  await requireAdminUser();
  const [{ selectedEvent }, supabase] = await Promise.all([
    getAdminSelectedEvent(),
    createClient(),
  ]);
  const { data: events, error } = await supabase
    .from("events")
    .select("*")
    .order("created_at", { ascending: false })
    .returns<SecretSantaEvent[]>();

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Event Management
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Create and edit Secret Santa events, ₹300–₹500 budget bounds,
          registration dates, and Asia/Kolkata (IST) schedules.
        </p>
      </div>

      <SectionTabs
        tabs={[
          { href: "/admin/events", label: "Events" },
          { href: "/admin/settings", label: "Schedule & Settings" },
          { href: "/admin/notifications", label: "Broadcasts & Logs" },
        ]}
      />

      {error ? (
        <QueryErrorAlert
          title="Unable to Load Events"
          message={error.message}
        />
      ) : null}

      <CreateEventForm />

      <div className="space-y-4">
        <h2 className="text-lg font-bold text-[#101827]">
          Configured Events ({events?.length ?? 0})
        </h2>
        {!events || events.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-[#4B5563]">
              No events created yet. Use the form above to launch Secret Santa
              2026.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {events.map((ev) => {
              const revealed = isEventRevealed(ev);
              const locked = isAllocationLocked(ev);
              return (
                <Card key={ev.id}>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle>{ev.name}</CardTitle>
                      <div className="flex items-center gap-1.5">
                        <Badge variant={ev.registration_open ? "success" : "outline"}>
                          {ev.registration_open ? "Reg Open" : "Reg Closed"}
                        </Badge>
                        <Badge variant={revealed ? "success" : "gold"}>
                          {formatEventStatus(ev.event_status)}
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm text-[#4B5563]">
                    {ev.description ? <p>{ev.description}</p> : null}
                    <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                      <div className="rounded-xl bg-[#F3F4F6] p-2.5">
                        <span className="block text-gray-500">Budget</span>
                        <span className="font-bold text-[#101827]">
                          {formatINR(ev.gift_budget_min ?? 300)} –{" "}
                          {formatINR(ev.gift_budget_max ?? 500)}
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#F3F4F6] p-2.5">
                        <span className="block text-gray-500">Starts (IST)</span>
                        <span className="font-bold text-[#101827]">
                          {formatISTDateTime(ev.start_at)}
                        </span>
                      </div>
                      <div className="col-span-2 rounded-xl bg-[#F3F4F6] p-2.5">
                        <span className="block text-gray-500">
                          Reveal Scheduled ({ev.timezone ?? "Asia/Kolkata"})
                        </span>
                        <span className="font-bold text-[#B91C31]">
                          {formatISTDateTime(ev.reveal_at)}
                        </span>
                      </div>
                    </div>
                    <div className="pt-1 flex flex-wrap justify-end gap-2">
                      {ev.event_status !== "cancelled" ? (
                        <>
                          <EditEventButton event={ev} />
                          <SelectEventButton
                            eventId={ev.id}
                            eventName={ev.name}
                            isSelected={selectedEvent?.id === ev.id}
                          />
                        </>
                      ) : null}
                      <EventStatusControls
                        eventId={ev.id}
                        registrationOpen={ev.registration_open}
                        disabled={locked || ev.event_status === "cancelled"}
                      />
                      <DeleteEventButton eventId={ev.id} eventName={ev.name} />
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function AdminEventsPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminEventsContent />
    </Suspense>
  );
}
