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
import type { AdminEventStats } from "@/lib/types/database";

export function AdminDashboardInteractive({
  eventId,
  stats,
  assignmentsGenerated,
  revealed,
  initialRegistrationLocked,
}: {
  eventId: string;
  stats: AdminEventStats;
  assignmentsGenerated: boolean;
  revealed: boolean;
  initialRegistrationLocked: boolean;
}) {
  const [registrationLocked, setRegistrationLocked] = useState(
    initialRegistrationLocked
  );
  const [selectedGiftStage, setSelectedGiftStage] = useState<
    "all" | "planning" | "purchased" | "wrapped" | "delivered"
  >("all");
  const [isPending, startTransition] = useTransition();

  const kpis = [
    {
      label: "Total Participants",
      value: stats.total_participants,
      hint: "Registered team members",
      href: "/admin/participants",
      icon: Users,
      tone: "text-[#101827] bg-[#101827]/[0.06]",
      accent: "from-[#101827] to-[#334155]",
    },
    {
      label: "Pending Approvals",
      value: stats.pending_participants,
      hint: "Awaiting organizer review",
      href: "/admin/participants",
      icon: Clock,
      tone: "text-amber-700 bg-amber-50",
      accent: "from-amber-500 to-[#D6A84B]",
    },
    {
      label: "Approved Elves",
      value: stats.approved_participants,
      hint: "Ready for Santa draw",
      href: "/admin/participants",
      icon: CheckCircle2,
      tone: "text-emerald-700 bg-emerald-50",
      accent: "from-emerald-600 to-emerald-400",
    },
    {
      label: "Rejected Requests",
      value: stats.rejected_participants,
      hint: "Declined registrations",
      href: "/admin/participants",
      icon: XCircle,
      tone: "text-red-700 bg-red-50",
      accent: "from-red-600 to-rose-400",
    },
    {
      label: "Gifts In Progress",
      value:
        stats.gifts_planning + stats.gifts_purchased + stats.gifts_wrapped,
      hint: `${stats.gifts_wrapped} wrapped & ready`,
      href: "/admin/gifts",
      icon: Package,
      tone: "text-[#B91C31] bg-[#B91C31]/10",
      accent: "from-[#B91C31] to-[#D6A84B]",
    },
    {
      label: "Gifts Delivered",
      value: stats.gifts_delivered,
      hint: "Completed gift exchanges",
      href: "/admin/gifts",
      icon: PackageCheck,
      tone: "text-emerald-700 bg-emerald-50",
      accent: "from-emerald-600 to-[#D6A84B]",
    },
  ];

  const totalGifts =
    stats.gifts_planning +
    stats.gifts_purchased +
    stats.gifts_wrapped +
    stats.gifts_delivered;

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
      barColor: "bg-[#D6A84B]",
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
      count: stats.gifts_delivered,
      barColor: "bg-emerald-600",
      badgeClass: "border-emerald-300 bg-emerald-50 text-emerald-900",
    },
  ];

  const completedMilestones = [
    stats.approved_participants >= 2,
    registrationLocked,
    assignmentsGenerated,
    revealed,
  ].filter(Boolean).length;
  const workflowPct = Math.round((completedMilestones / 4) * 100);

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
      {/* Interactive KPI Grid */}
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

      {/* Live Gift Readiness Pipeline */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <PackageCheck className="h-5 w-5 text-[#B91C31]" />
                Team Gift Readiness ({totalGifts} tracked)
              </CardTitle>
              <CardDescription>
                Click any stage to inspect its share of team gift progress.
              </CardDescription>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/gifts">
                Open Gift Monitor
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

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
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

      {/* Workflow Checklist & Quick Actions */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Game Workflow Checklist</CardTitle>
                <CardDescription>
                  Interactive organizer milestones from onboarding to reveal.
                </CardDescription>
              </div>
              <Badge variant="gold" className="tabular-nums">
                {completedMilestones}/4 Done
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <Progress value={workflowPct} />

            <Link
              href="/admin/participants"
              className="flex items-center justify-between rounded-xl bg-[#F3F4F6] px-4 py-3 hover:bg-gray-200/70 transition-colors"
            >
              <span className="font-medium">1. Approve Team Participants</span>
              <Badge
                variant={
                  stats.approved_participants >= 2 ? "success" : "warning"
                }
              >
                {stats.approved_participants} Approved
              </Badge>
            </Link>

            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F3F4F6] px-4 py-2.5">
              <span className="font-medium">2. Close Registration</span>
              <div className="flex items-center gap-2">
                <Badge variant={registrationLocked ? "success" : "outline"}>
                  {registrationLocked ? "Closed" : "Open"}
                </Badge>
                {!assignmentsGenerated ? (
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
                    {registrationLocked ? "Reopen" : "Lock"}
                  </Button>
                ) : null}
              </div>
            </div>

            <Link
              href="/admin/allocation"
              className="flex items-center justify-between rounded-xl bg-[#F3F4F6] px-4 py-3 hover:bg-gray-200/70 transition-colors"
            >
              <span className="font-medium">
                3. Secret Santa Draw &amp; Pairings
              </span>
              <Badge variant={assignmentsGenerated ? "success" : "warning"}>
                {assignmentsGenerated ? "Generated" : "Pending"}
              </Badge>
            </Link>

            <Link
              href="/admin/settings"
              className="flex items-center justify-between rounded-xl bg-[#F3F4F6] px-4 py-3 hover:bg-gray-200/70 transition-colors"
            >
              <span className="font-medium">
                4. Scheduled &amp; Backup IST Reveal
              </span>
              <Badge variant={revealed ? "success" : "gold"}>
                {revealed ? "Revealed" : "Scheduled"}
              </Badge>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quick Management Actions</CardTitle>
            <CardDescription>
              Jump directly to key organizer workflows.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2.5">
            {[
              {
                href: "/admin/allocation",
                label: assignmentsGenerated
                  ? "View & Change Santa Pairings"
                  : "Lock & Generate Assignments",
                meta: assignmentsGenerated
                  ? `${stats.assignments_count} pairs`
                  : "Draw step",
                icon: Shuffle,
              },
              {
                href: "/admin/challenges",
                label: "Manage 5-Day Challenges",
                meta: `${stats.total_submissions} submissions`,
                icon: Sparkles,
              },
              {
                href: "/admin/gifts",
                label: "Monitor Gift Readiness",
                meta: `${stats.gifts_wrapped + stats.gifts_delivered} wrapped/delivered`,
                icon: PackageCheck,
              },
              {
                href: "/admin/settings",
                label: "Configure Reveal Date & Time (IST)",
                meta: revealed ? "Completed" : "Schedule + backup",
                icon: Clock,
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
