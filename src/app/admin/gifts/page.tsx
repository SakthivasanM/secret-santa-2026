import { Suspense } from "react";
import type { Metadata } from "next";
import { PackageCheck, Package, CheckCircle2, ShieldCheck, ShoppingBag } from "lucide-react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AdminEventSwitcher } from "@/components/admin/AdminEventSwitcher";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import { formatISTDateTime } from "@/lib/utils";
import type { AdminGiftProgressRow } from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Gift Tracking",
};

async function AdminGiftsContent() {
  await requireAdminUser();
  const { selectedEvent: activeEvent, events } = await getAdminSelectedEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={PackageCheck}
        title="No Active Event"
        description="Create an event first to monitor gift preparation progress."
        actionLabel="Create Event"
        actionHref="/admin/events"
      />
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_admin_gift_progress", {
    p_event_id: activeEvent.id,
  });

  const gifts = (Array.isArray(data) ? data : []) as AdminGiftProgressRow[];
  const planning = gifts.filter((g) => g.gift_status === "planning").length;
  const purchased = gifts.filter((g) => g.gift_status === "purchased").length;
  const wrapped = gifts.filter((g) => g.gift_status === "wrapped").length;
  const delivered = gifts.filter((g) => g.gift_status === "delivered").length;
  const total = gifts.length;
  const deliveredPct = total > 0 ? Math.round((delivered / total) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Gift Readiness &amp; Progress
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Monitor overall ₹{activeEvent.gift_budget_min ?? 300}–₹
          {activeEvent.gift_budget_max ?? 500} gift completion for{" "}
          <span className="font-semibold text-[#101827]">
            {activeEvent.name}
          </span>{" "}
          without exposing receiver mappings or private gift descriptions.
        </p>
      </div>

      <AdminEventSwitcher
        events={events}
        selectedEventId={activeEvent.id}
        label="Viewing Gift Progress For"
      />

      {error ? (
        <QueryErrorAlert
          title="Unable to Load Gift Progress"
          message={error.message}
        />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                Planning
              </p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-[#B91C31]">
                {planning}
              </p>
            </div>
            <Package className="h-8 w-8 text-[#B91C31]/70" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                Purchased
              </p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-amber-700">
                {purchased}
              </p>
            </div>
            <ShoppingBag className="h-8 w-8 text-amber-600" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                Wrapped
              </p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-[#D6A84B]">
                {wrapped}
              </p>
            </div>
            <PackageCheck className="h-8 w-8 text-[#D6A84B]" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                Delivered
              </p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-emerald-700">
                {delivered}
              </p>
            </div>
            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Overall Delivery Progress</CardTitle>
            <Badge variant="gold">{deliveredPct}% Delivered</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <Progress value={deliveredPct} />
          <p className="text-xs text-[#4B5563] flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Recipient identities and private gift descriptions are strictly
            hidden from this admin tracker.
          </p>
        </CardContent>
      </Card>

      {gifts.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[#4B5563]">
            Gift tracking cards initialize automatically once Secret Santa
            allocation is generated.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {gifts.map((gift) => (
            <Card key={gift.id}>
              <CardContent className="p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-bold text-[#101827]">{gift.santa_name}</p>
                  <p className="text-xs text-[#4B5563]">
                    {gift.santa_department ?? "Engineering"} •{" "}
                    {gift.delivered_at
                      ? `Delivered: ${formatISTDateTime(gift.delivered_at)}`
                      : gift.purchased_at
                      ? `Purchased: ${formatISTDateTime(gift.purchased_at)}`
                      : `Created: ${formatISTDateTime(gift.created_at)}`}
                  </p>
                </div>
                <Badge
                  variant={
                    gift.gift_status === "delivered"
                      ? "success"
                      : gift.gift_status === "wrapped"
                      ? "gold"
                      : "warning"
                  }
                  className="uppercase"
                >
                  {gift.gift_status}
                </Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdminGiftsPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminGiftsContent />
    </Suspense>
  );
}
