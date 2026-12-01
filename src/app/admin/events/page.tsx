import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAdminUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CreateEventForm } from "@/components/admin/CreateEventForm";
import { EventStatusControls } from "@/components/admin/EventStatusControls";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  formatEventStatus,
  formatINR,
  formatISTDate,
  formatISTDateTime,
} from "@/lib/utils";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import type { SecretSantaEvent } from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Event Management",
};

async function AdminEventsContent() {
  await requireAdminUser();
  const supabase = await createClient();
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
          Manage your 5-day Secret Santa events, budget bounds, and IST reveal
          schedules.
        </p>
      </div>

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
            {events.map((ev) => (
              <Card key={ev.id}>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>{ev.title}</CardTitle>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={ev.is_active ? "success" : "outline"}>
                        {ev.is_active ? "Active" : "Inactive"}
                      </Badge>
                      <Badge variant={ev.is_revealed ? "success" : "gold"}>
                        {formatEventStatus(ev.status)}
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
                        {formatINR(ev.min_budget_inr ?? 200)} –{" "}
                        {formatINR(ev.max_budget_inr ?? 500)}
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#F3F4F6] p-2.5">
                      <span className="block text-gray-500">Window</span>
                      <span className="font-bold text-[#101827]">
                        {formatISTDate(ev.start_date)} →{" "}
                        {formatISTDate(ev.end_date)}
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
                  <div className="pt-1 flex justify-end">
                    <EventStatusControls
                      eventId={ev.id}
                      isActive={ev.is_active}
                    />
                  </div>
                </CardContent>
              </Card>
            ))}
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
