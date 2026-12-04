"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  Package,
  PackageCheck,
  ArrowRight,
  Lock,
  Unlock,
  Loader2,
  Shuffle,
  Sparkles,
  Flame,
  SearchCheck,
  Gift,
  ShoppingBag,
} from "lucide-react";
import { toast } from "sonner";
import { toggleParticipantsLockAction } from "@/lib/actions/admin";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { AdminEventStats, GameStage } from "@/lib/types/database";

export function AdminDashboardInteractive({
  eventId,
  stats,
  gameStage,
  assignmentsGenerated,
  allocationLocked,
  revealed,
  initialRegistrationLocked,
  challenge1Completed,
  challenge1Total,
  dareApprovedCount,
  darePendingApprovalCount,
  giftReceivedCount,
}: {
  eventId: string;
  stats: AdminEventStats;
  gameStage: GameStage;
  assignmentsGenerated: boolean;
  allocationLocked: boolean;
  revealed: boolean;
  initialRegistrationLocked: boolean;
  challenge1Completed: number;
  challenge1Total: number;
  dareApprovedCount: number;
  darePendingApprovalCount: number;
  giftReceivedCount: number;
}) {
  const [registrationLocked, setRegistrationLocked] = useState(
    initialRegistrationLocked
  );
  const [selectedGiftStage, setSelectedGiftStage] = useState<
    "all" | "planning" | "purchased" | "wrapped" | "delivered" | "received"
  >("all");
  const [isPending, startTransition] = useTransition();

  const ch1Pct =
    challenge1Total > 0
      ? Math.round((challenge1Completed / challenge1Total) * 100)
      : 0;
  const darePct =
    stats.assignments_count > 0
      ? Math.round((dareApprovedCount / stats.assignments_count) * 100)
      : 0;
  const receivedPct =
    stats.assignments_count > 0
      ? Math.round((giftReceivedCount / stats.assignments_count) * 100)
      : 0;

  const kpis = [
    {
      label: "Total Participants",
      value: stats.total_participants,
      hint: `${stats.approved_participants} approved • ${stats.pending_participants} pending • ${stats.rejected_participants} rejected`,
      href: "/admin/participants",
      icon: Users,
      tone: "text-[#101827] bg-[#101827]/[0.06]",
      accent: "from-[#101827] to-[#334155]",
    },
    {
      label: "Approved Team",
      value: stats.approved_participants,
      hint: `${stats.pending_participants} pending • ${stats.rejected_participants} rejected`,
      href: "/admin/participants",
      icon: CheckCircle2,
      tone: "text-emerald-700 bg-emerald-50",
      accent: "from-emerald-600 to-emerald-400",
    },
    {
      label: "Find Your Santa",
      value: `${challenge1Completed}/${challenge1Total}`,
      hint: `${ch1Pct}% guesses submitted`,
      href: "/admin/find-your-santa",
      icon: SearchCheck,
      tone: "text-sky-700 bg-sky-50",
      accent: "from-sky-600 to-indigo-500",
    },
    {
      label: "Santa Reveal",
      value: revealed ? "Revealed" : "Locked",
      hint: revealed
        ? "All Santas revealed"
        : allocationLocked
          ? ch1Pct === 100 && challenge1Total >= 2
            ? "Ready for Admin Reveal"
            : "Admin can reveal anytime"
          : "Lock pairs first",
      href: "/admin/reveal",
      icon: Sparkles,
      tone: "text-[#B91C31] bg-[#B91C31]/10",
      accent: "from-[#B91C31] to-[#D6A84B]",
    },
    {
      label: "Dare Progress",
      value: `${dareApprovedCount}/${stats.assignments_count}`,
      hint: `${darePendingApprovalCount} pending Admin review`,
      href: "/admin/dares",
      icon: Flame,
      tone: "text-amber-700 bg-amber-50",
      accent: "from-amber-500 to-[#D6A84B]",
    },
    {
      label: "Gifts Received",
      value: `${giftReceivedCount}/${stats.assignments_count}`,
      hint: `${stats.gifts_delivered + giftReceivedCount} delivered • ${receivedPct}% confirmed`,
      href: "/admin/gifts",
      icon: Gift,
      tone: "text-emerald-700 bg-emerald-50",
      accent: "from-emerald-600 to-[#D6A84B]",
    },
  ];

  const deliveredNotYetConfirmed = Math.max(
    0,
    stats.gifts_delivered - giftReceivedCount
  );
  const giftStages = [
    {
      key: "planning" as const,
      label: "Planning",
      count: stats.gifts_planning,
      barColor: "bg-gray-400",
      badgeClass: "border-gray-300 bg-gray-100 text-gray-800",
    },
    {
      key: "purchased" as const,
      label: "Purchased",
      count: stats.gifts_purchased,
      barColor: "bg-amber-500",
      badgeClass: "border-amber-300 bg-amber-50 text-amber-900",
    },
    {
      key: "wrapped" as const,
      label: "Wrapped",
      count: stats.gifts_wrapped,
      barColor: "bg-[#B91C31]",
      badgeClass: "border-rose-300 bg-rose-50 text-rose-900",
    },
    {
      key: "delivered" as const,
      label: "Delivered",
      count: deliveredNotYetConfirmed,
      barColor: "bg-sky-600",
      badgeClass: "border-sky-300 bg-sky-50 text-sky-900",
    },
    {
      key: "received" as const,
      label: "Received",
      count: giftReceivedCount,
      barColor: "bg-emerald-600",
      badgeClass: "border-emerald-300 bg-emerald-50 text-emerald-900",
    },
  ];
  const totalGifts = giftStages.reduce((acc, s) => acc + s.count, 0);

  const completedMilestones = [
    stats.approved_participants >= 2,
    assignmentsGenerated,
    allocationLocked,
    challenge1Total >= 2 && challenge1Completed === challenge1Total,
    revealed,
    stats.assignments_count > 0 && dareApprovedCount === stats.assignments_count,
    stats.assignments_count > 0 && giftReceivedCount === stats.assignments_count,
  ].filter(Boolean).length;
  const workflowPct = Math.round((completedMilestones / 7) * 100);

  function handleToggleRegistration() {
    const nextLocked = !registrationLocked;
    startTransition(async () => {
      const res = await toggleParticipantsLockAction(eventId, nextLocked);
      if (res.ok) {
        setRegistrationLocked(nextLocked);
        toast.success(res.message);
      } else {
        toast.error(res.error || "Could not update registration lock.");
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.label} href={item.href} className="group block">
              <Card className="overflow-hidden transition-all duration-200 group-hover:-translate-y-1 group-hover:shadow-md">
                <div className={`h-1 w-full bg-gradient-to-r ${item.accent}`} />
                <CardContent className="p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                      {item.label}
                    </p>
                    <p className="mt-1.5 text-3xl font-bold tabular-nums text-[#101827]">
                      {item.value}
                    </p>
                    <p className="mt-1 text-xs text-gray-500 group-hover:text-[#B91C31]">
                      {item.hint} →
                    </p>
                  </div>
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-transform group-hover:scale-110 ${item.tone}`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Participant Status Breakdown */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase text-gray-500">
                Pending Approvals
              </p>
              <p className="text-2xl font-bold text-amber-700 tabular-nums">
                {stats.pending_participants}
              </p>
            </div>
            <Clock className="h-6 w-6 text-amber-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase text-gray-500">
                Rejected Participants
              </p>
              <p className="text-2xl font-bold text-red-700 tabular-nums">
                {stats.rejected_participants}
              </p>
            </div>
            <XCircle className="h-6 w-6 text-red-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase text-gray-500">
                Current Game Stage
              </p>
              <p className="text-lg font-bold text-[#101827]">{gameStage}</p>
            </div>
            <ShoppingBag className="h-6 w-6 text-[#B91C31]" />
          </CardContent>
        </Card>
      </div>

      {/* Team Completion Progress Bars */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#4B5563]">Challenge 1: Find Santa</span>
              <span className="text-[#101827] tabular-nums">{ch1Pct}%</span>
            </div>
            <Progress value={ch1Pct} />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#4B5563]">Challenge 2: Dares Approved</span>
              <span className="text-[#101827] tabular-nums">{darePct}%</span>
            </div>
            <Progress value={darePct} />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#4B5563]">Gifts Received Confirmed</span>
              <span className="text-[#101827] tabular-nums">{receivedPct}%</span>
            </div>
            <Progress value={receivedPct} />
          </CardContent>
        </Card>
      </div>

      {/* Live Gift Readiness Pipeline */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <PackageCheck className="h-5 w-5 text-[#B91C31]" />
                Gift Lifecycle Progress ({totalGifts} pairs)
              </CardTitle>
              <CardDescription>
                Planning → Purchased → Wrapped → Delivered → Received (₹300–₹500
                budget).
              </CardDescription>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/gifts">
                Open Gift Management
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-gray-100">
            {totalGifts > 0 ? (
              giftStages.map((stage) => {
                const pct = (stage.count / totalGifts) * 100;
                if (pct <= 0) return null;
                const dimmed =
                  selectedGiftStage !== "all" &&
                  selectedGiftStage !== stage.key;
                return (
                  <div
                    key={stage.key}
                    style={{ width: `${pct}%` }}
                    className={`${stage.barColor} transition-opacity duration-200 ${
                      dimmed ? "opacity-25" : "opacity-100"
                    }`}
                    title={`${stage.label}: ${stage.count}`}
                  />
                );
              })
            ) : (
              <div className="h-full w-full bg-gray-200" />
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {giftStages.map((stage) => {
              const pct =
                totalGifts > 0
                  ? Math.round((stage.count / totalGifts) * 100)
                  : 0;
              const active = selectedGiftStage === stage.key;
              return (
                <button
                  key={stage.key}
                  type="button"
                  onClick={() =>
                    setSelectedGiftStage(active ? "all" : stage.key)
                  }
                  className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    active
                      ? `${stage.badgeClass} ring-2 ring-[#D6A84B]`
                      : "border-gray-200 bg-white hover:bg-[#F9FAFB]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#4B5563]">
                      {stage.label}
                    </span>
                    <span className="text-[11px] font-bold text-gray-500 tabular-nums">
                      {pct}%
                    </span>
                  </div>
                  <p className="mt-1 text-xl font-bold tabular-nums text-[#101827]">
                    {stage.count}
                  </p>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Authoritative Sequential Workflow Checklist & Quick Actions */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Sequential Game Checklist</CardTitle>
                <CardDescription>
                  Authoritative organizer progression from setup to completion.
                </CardDescription>
              </div>
              <Badge variant="gold" className="tabular-nums">
                {completedMilestones}/7 Done
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <Progress value={workflowPct} />

            <Link
              href="/admin/participants"
              className="flex items-center justify-between rounded-xl bg-[#F3F4F6] px-4 py-2.5 hover:bg-gray-200/70 transition-colors"
            >
              <span className="font-medium">
                1. Approve Team Participants
              </span>
              <Badge
                variant={
                  stats.approved_participants >= 2 ? "success" : "warning"
                }
              >
                {stats.approved_participants} Approved
              </Badge>
            </Link>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F3F4F6] px-4 py-2">
              <span className="font-medium">2. Registration Window</span>
              <div className="flex items-center gap-2">
                <Badge variant={registrationLocked ? "success" : "outline"}>
                  {registrationLocked ? "Closed" : "Open"}
                </Badge>
                {!allocationLocked ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={handleToggleRegistration}
                    className="h-7 px-2.5 text-xs"
                  >
                    {isPending ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : registrationLocked ? (
                      <Unlock className="h-3 w-3" />
                    ) : (
                      <Lock className="h-3 w-3" />
                    )}
                    {registrationLocked ? "Reopen" : "Close"}
                  </Button>
                ) : null}
              </div>
            </div>

            <Link
              href="/admin/allocation"
              className="flex items-center justify-between rounded-xl bg-[#F3F4F6] px-4 py-2.5 hover:bg-gray-200/70 transition-colors"
            >
              <span className="font-medium">
                3. Generate, Edit &amp; Lock Pairs
              </span>
              <Badge
                variant={
                  allocationLocked
                    ? "success"
                    : assignmentsGenerated
                      ? "gold"
                      : "warning"
                }
              >
                {allocationLocked
                  ? "Locked"
                  : assignmentsGenerated
                    ? "Ready to Lock"
                    : "Pending"}
              </Badge>
            </Link>

            <Link
              href="/admin/find-your-santa"
              className="flex items-center justify-between rounded-xl bg-[#F3F4F6] px-4 py-2.5 hover:bg-gray-200/70 transition-colors"
            >
              <span className="font-medium">
                4. Monitor Challenge 1 (Find Your Santa)
              </span>
              <Badge variant={ch1Pct === 100 && challenge1Total >= 2 ? "success" : "gold"}>
                {challenge1Completed}/{challenge1Total}
              </Badge>
            </Link>

            <Link
              href="/admin/reveal"
              className="flex items-center justify-between rounded-xl bg-[#F3F4F6] px-4 py-2.5 hover:bg-gray-200/70 transition-colors"
            >
              <span className="font-medium">
                5. Admin Global Reveal
              </span>
              <Badge variant={revealed ? "success" : "gold"}>
                {revealed
                  ? "Revealed"
                  : allocationLocked
                    ? "Ready to Reveal"
                    : "Lock Pairs First"}
              </Badge>
            </Link>

            <Link
              href="/admin/dares"
              className="flex items-center justify-between rounded-xl bg-[#F3F4F6] px-4 py-2.5 hover:bg-gray-200/70 transition-colors"
            >
              <span className="font-medium">
                6. Approve Challenge 2 Dares
              </span>
              <Badge variant={darePendingApprovalCount > 0 ? "warning" : "success"}>
                {dareApprovedCount}/{stats.assignments_count} Approved
              </Badge>
            </Link>

            <Link
              href="/admin/gifts"
              className="flex items-center justify-between rounded-xl bg-[#F3F4F6] px-4 py-2.5 hover:bg-gray-200/70 transition-colors"
            >
              <span className="font-medium">
                7. Gift Delivery &amp; Receipt Completion
              </span>
              <Badge variant={receivedPct === 100 && stats.assignments_count > 0 ? "success" : "outline"}>
                {giftReceivedCount}/{stats.assignments_count} Received
              </Badge>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quick Console Shortcuts</CardTitle>
            <CardDescription>
              Jump directly to key organizer modules.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2.5">
            {[
              {
                href: "/admin/allocation",
                label: "Secret Santa Allocation & Swap",
                meta: allocationLocked
                  ? "Locked"
                  : assignmentsGenerated
                    ? `${stats.assignments_count} pairs`
                    : "Generate pairs",
                icon: Shuffle,
              },
              {
                href: "/admin/find-your-santa",
                label: "Find Your Santa Progress",
                meta: `${ch1Pct}% complete`,
                icon: SearchCheck,
              },
              {
                href: "/admin/reveal",
                label: "Secret Santa Reveal Controls",
                meta: revealed
                  ? "Revealed"
                  : ch1Pct === 100 && challenge1Total >= 2
                    ? "Ready to reveal!"
                    : "Waiting 100% guesses",
                icon: Sparkles,
              },
              {
                href: "/admin/dares",
                label: "Dare Management & Approvals",
                meta: `${darePendingApprovalCount} pending review`,
                icon: Flame,
              },
              {
                href: "/admin/gifts",
                label: "Gift Management (₹300–₹500)",
                meta: `${giftReceivedCount}/${stats.assignments_count} received`,
                icon: Package,
              },
            ].map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className="group flex items-center justify-between rounded-xl border border-[#101827]/10 px-4 py-3 text-sm font-semibold text-[#101827] hover:border-[#B91C31]/40 hover:bg-[#F3F4F6] transition-all"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 text-[#B91C31]" />
                    <span>{link.label}</span>
                    <span className="text-xs font-normal text-gray-500">
                      ({link.meta})
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#B91C31] transition-transform group-hover:translate-x-0.5" />
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
