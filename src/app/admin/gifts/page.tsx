import { Suspense } from "react";
import type { Metadata } from "next";
import {
  PackageCheck,
  Package,
  CheckCircle2,
  ShieldCheck,
  ShoppingBag,
  Gift,
} from "lucide-react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import { fetchEventGiftReceivedBoard } from "@/lib/game-flow";
import { createClient } from "@/lib/supabase/server";
import { AdminEventSwitcher } from "@/components/admin/AdminEventSwitcher";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import { formatISTDateTime, getAvatarUrl, getInitials } from "@/lib/utils";
import type { AdminGiftProgressRow } from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Gift Management",
};

async function AdminGiftsContent() {
  await requireAdminUser();
  const { selectedEvent: activeEvent, events } = await getAdminSelectedEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={PackageCheck}
        title="No Active Event"
        description="Create an event first to monitor gift preparation and delivery progress."
        actionLabel="Create Event"
        actionHref="/admin/events"
      />
    );
  }

  const supabase = await createClient();
  const [{ data, error }, boardRes] = await Promise.all([
    supabase.rpc("get_admin_gift_progress", {
      p_event_id: activeEvent.id,
    }),
    fetchEventGiftReceivedBoard(activeEvent.id),
  ]);

  const gifts = (Array.isArray(data) ? data : []) as AdminGiftProgressRow[];
  const receivedBoard = boardRes.rows;
  const planning = gifts.filter((g) => g.gift_status === "planning").length;
  const purchased = gifts.filter((g) => g.gift_status === "purchased").length;
  const wrapped = gifts.filter((g) => g.gift_status === "wrapped").length;
  const deliveredOnly = gifts.filter((g) => g.gift_status === "delivered").length;
  const receivedConfirmed = receivedBoard.filter((r) => r.gift_received).length;
  const deliveredTotal = deliveredOnly + receivedConfirmed;
  const total = gifts.length;
  const deliveredPct = total > 0 ? Math.round((deliveredTotal / total) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Gift Management
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Monitor ₹{activeEvent.gift_budget_min ?? 300}–₹
          {activeEvent.gift_budget_max ?? 500} gift progress and receipt
          confirmations for{" "}
          <span className="font-semibold text-[#101827]">
            {activeEvent.name}
          </span>{" "}
          without exposing private gift notes.
        </p>
      </div>

      <SectionTabs
        tabs={[
          { href: "/admin/dares", label: "Dare Management" },
          { href: "/admin/gifts", label: "Gift Progress" },
        ]}
      />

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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                Planning
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#B91C31]">
                {planning}
              </p>
            </div>
            <Package className="h-7 w-7 text-[#B91C31]/70" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                Purchased
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">
                {purchased}
              </p>
            </div>
            <ShoppingBag className="h-7 w-7 text-amber-600" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                Wrapped
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#D6A84B]">
                {wrapped}
              </p>
            </div>
            <PackageCheck className="h-7 w-7 text-[#D6A84B]" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                Delivered
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-sky-700">
                {deliveredTotal}
              </p>
            </div>
            <Gift className="h-7 w-7 text-sky-600" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                Received
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
                {receivedConfirmed}
              </p>
            </div>
            <CheckCircle2 className="h-7 w-7 text-emerald-600" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Overall Gift Delivery &amp; Receipt Progress</CardTitle>
            <Badge variant="gold">{deliveredPct}% Delivered</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <Progress value={deliveredPct} />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5563]">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Gift updates unlock automatically after Dare Approval; receivers
              confirm once marked Delivered.
            </span>
            <span>
              {receivedConfirmed}/{total || receivedBoard.length} gifts
              confirmed received
            </span>
          </div>
        </CardContent>
      </Card>

      {receivedBoard.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
              <span>Participant Gift Receipt Status</span>
              <Badge variant="success">
                {receivedConfirmed}/{receivedBoard.length} Received
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {receivedBoard.map((row) => (
              <div
                key={row.user_id}
                className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-[#F9FAFB] p-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar className="h-8 w-8 shrink-0">
                    <AvatarImage
                      src={getAvatarUrl(row.avatar_url, row.display_name)}
                      alt={row.display_name}
                    />
                    <AvatarFallback>
                      {getInitials(row.display_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#101827]">
                      {row.display_name}
                    </p>
                    <p className="truncate text-[11px] text-[#4B5563]">
                      {row.gift_received && row.gift_received_at
                        ? `Received ${formatISTDateTime(row.gift_received_at)}`
                        : row.dare_status === "approved"
                          ? "Dare approved • Gift stage open"
                          : row.dare_status === "submitted"
                            ? "Dare proof pending review"
                            : row.dare_status === "assigned"
                              ? "Dare assigned"
                              : row.dare_status === "change_requested"
                                ? "Dare change requested"
                                : row.dare_status === "rejected"
                                  ? "Dare rejected • Retry"
                                  : row.santa_revealed
                                    ? "Revealed • Waiting for dare"
                                    : row.guessed_at
                                      ? "Challenge 1 completed"
                                      : "Challenge 1 pending"}
                    </p>
                  </div>
                </div>
                <Badge variant={row.gift_received ? "success" : "outline"}>
                  {row.gift_received ? "Received" : "Waiting"}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {gifts.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[#4B5563]">
            Gift tracking cards initialize automatically once Secret Santa
            allocation is generated.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {gifts.map((gift, idx) => (
            <Card key={gift.id ?? `${gift.santa_name}-${idx}`}>
              <CardContent className="p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-bold text-[#101827]">{gift.santa_name}</p>
                  <p className="text-xs text-[#4B5563]">
                    {gift.santa_department ?? "Engineering"} •{" "}
                    {gift.received_at
                      ? `Received: ${formatISTDateTime(gift.received_at)}`
                      : gift.delivered_at
                        ? `Delivered: ${formatISTDateTime(gift.delivered_at)}`
                        : gift.wrapped_at
                          ? `Wrapped: ${formatISTDateTime(gift.wrapped_at)}`
                          : gift.purchased_at
                            ? `Purchased: ${formatISTDateTime(gift.purchased_at)}`
                            : gift.created_at
                              ? `Initialized: ${formatISTDateTime(gift.created_at)}`
                              : "Ready"}
                  </p>
                </div>
                <Badge
                  variant={
                    gift.gift_status === "delivered" ||
                    gift.gift_status === "received"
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
