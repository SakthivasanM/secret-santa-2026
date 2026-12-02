import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Users,
  Clock,
  CheckCircle2,
  XCircle,
  Package,
  PackageCheck,
  ShieldAlert,
  ArrowRight,
  CalendarDays,
  Ticket,
  Sparkles,
} from "lucide-react";
import { getActiveEvent, requireAdminUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/layout/EmptyState";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";
import { QueryErrorAlert } from "@/components/layout/QueryErrorAlert";
import { ChristmasTreeIllustration } from "@/components/christmas/ChristmasIllustrations";
import { formatEventStatus, formatINR, formatISTDateTime } from "@/lib/utils";
import {
  hasEventAssignments,
  isEventRevealed,
  type AdminEventStats,
} from "@/lib/types/database";

export const metadata: Metadata = {
  title: "Admin Overview",
};

async function AdminDashboardContent() {
  await requireAdminUser();
  const activeEvent = await getActiveEvent();

  if (!activeEvent) {
    return (
      <EmptyState
        icon={CalendarDays}
        title="No Active Secret Santa Event"
        description="Create your first Secret Santa 2026 event to generate invitation codes, seed the 5 daily challenges, and onboard your team."
        actionLabel="Create Event"
        actionHref="/admin/events"
      />
    );
  }

  const supabase = await createClient();
  const { data: statsRaw, error: statsError } = await supabase.rpc(
    "get_admin_event_stats",
    {
      p_event_id: activeEvent.id,
    }
  );

  const stats: AdminEventStats = (statsRaw as AdminEventStats) ?? {
    total_participants: 0,
    pending_participants: 0,
    approved_participants: 0,
    rejected_participants: 0,
    assignments_count: 0,
    gifts_planning: 0,
    gifts_purchased: 0,
    gifts_wrapped: 0,
    gifts_delivered: 0,
    total_challenges: 0,
    total_submissions: 0,
  };

  const assignmentsGenerated =
    stats.assignments_count > 0 || hasEventAssignments(activeEvent);
  const revealed = isEventRevealed(activeEvent);
  const registrationLocked = !activeEvent.registration_open;

  const kpis = [
    {
      label: "Total Participants",
      value: stats.total_participants,
      hint: "Registered team members",
      icon: Users,
      tone: "text-[#101827] bg-[#101827]/[0.06]",
      accent: "from-[#101827] to-[#334155]",
    },
    {
      label: "Pending Approvals",
      value: stats.pending_participants,
      hint: "Awaiting organizer review",
      icon: Clock,
      tone: "text-amber-700 bg-amber-50",
      accent: "from-amber-500 to-[#D6A84B]",
    },
    {
      label: "Approved Elves",
      value: stats.approved_participants,
      hint: "Ready for Santa draw",
      icon: CheckCircle2,
      tone: "text-emerald-700 bg-emerald-50",
      accent: "from-emerald-600 to-emerald-400",
    },
    {
      label: "Rejected Requests",
      value: stats.rejected_participants,
      hint: "Declined registrations",
      icon: XCircle,
      tone: "text-red-700 bg-red-50",
      accent: "from-red-600 to-rose-400",
    },
    {
      label: "Gifts In Progress",
      value: stats.gifts_planning + stats.gifts_purchased + stats.gifts_wrapped,
      hint: `${stats.gifts_wrapped} wrapped & ready`,
      icon: Package,
      tone: "text-[#B91C31] bg-[#B91C31]/10",
      accent: "from-[#B91C31] to-[#D6A84B]",
    },
    {
      label: "Gifts Delivered",
      value: stats.gifts_delivered,
      hint: "Completed gift exchanges",
      icon: PackageCheck,
      tone: "text-emerald-700 bg-emerald-50",
      accent: "from-emerald-600 to-[#D6A84B]",
    },
  ];

  return (
    <div className="space-y-7">
      {/* Festive Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-[#D6A84B]/30 bg-gradient-to-br from-[#101827] via-[#172136] to-[#2B1220] p-6 text-white shadow-xl sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#B91C31]/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-[#D6A84B]/15 blur-3xl"
        />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="gold">
                <Sparkles className="h-3 w-3" />
                Admin Control Center
              </Badge>
              <Badge
                variant="outline"
                className="border-white/20 bg-white/10 text-white"
              >
                Status: {formatEventStatus(activeEvent.event_status)}
              </Badge>
              <Badge
                variant="outline"
                className="border-white/20 bg-white/10 text-[#FDE68A]"
              >
                Budget: {formatINR(activeEvent.gift_budget_min ?? 300)}–
                {formatINR(activeEvent.gift_budget_max ?? 500)}
              </Badge>
            </div>
            <h1
              className="text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {activeEvent.name}
            </h1>
            <p className="text-sm text-gray-300 leading-relaxed">
              Automatic reveal scheduled for{" "}
              <span className="font-semibold text-[#D6A84B]">
                {formatISTDateTime(activeEvent.reveal_at)}
              </span>
              . Manage invite codes, approvals, challenges, and gift readiness
              from one place.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <Button asChild variant="gold">
                <Link href="/admin/invitations">
                  <Ticket className="h-4 w-4" />
                  Create Invite Codes
                </Link>
              </Button>
              <Button asChild variant="default">
                <Link href="/admin/participants">
                  Review Requests ({stats.pending_participants})
                </Link>
              </Button>
            </div>
          </div>

          <div className="hidden xl:flex shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] p-3">
            <ChristmasTreeIllustration className="h-36 w-36" />
          </div>
        </div>
      </div>

      {statsError ? (
        <QueryErrorAlert
          title="Unable to Load Event Statistics"
          message={statsError.message}
        />
      ) : null}

      <div className="flex items-start gap-3.5 rounded-2xl border border-[#D6A84B]/40 bg-gradient-to-r from-[#D6A84B]/12 via-white to-white p-4 text-sm text-[#101827] shadow-xs">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#B91C31]/10 text-[#B91C31]">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <div>
          <p className="font-bold text-[#101827]">
            Zero-Knowledge Admin Blindness Enforced
          </p>
          <p className="text-xs text-[#4B5563] mt-0.5 leading-relaxed">
            Secret Santa assignments are protected by PostgreSQL Row Level
            Security. Neither this Admin Console nor database queries expose who
            is matched with whom before the reveal.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="overflow-hidden hover:-translate-y-0.5">
              <div className={`h-1 w-full bg-gradient-to-r ${item.accent}`} />
              <CardContent className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                    {item.label}
                  </p>
                  <p className="mt-1.5 text-3xl font-bold tabular-nums text-[#101827]">
                    {item.value}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">{item.hint}</p>
                </div>
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${item.tone}`}
                >
                  <Icon className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Game Workflow Checklist</CardTitle>
            <CardDescription>
              Follow these four milestones from team onboarding to Christmas
              reveal.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-[#F3F4F6] px-4 py-3">
              <span className="font-medium">1. Approve Team Participants</span>
              <Badge variant={stats.approved_participants >= 2 ? "success" : "warning"}>
                {stats.approved_participants} Approved
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-[#F3F4F6] px-4 py-3">
              <span className="font-medium">2. Close Registration</span>
              <Badge variant={registrationLocked ? "success" : "outline"}>
                {registrationLocked ? "Closed" : "Open"}
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-[#F3F4F6] px-4 py-3">
              <span className="font-medium">3. Atomic Secret Santa Draw</span>
              <Badge variant={assignmentsGenerated ? "success" : "warning"}>
                {assignmentsGenerated ? "Generated" : "Pending"}
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-[#F3F4F6] px-4 py-3">
              <span className="font-medium">4. Automatic &amp; Backup IST Reveal</span>
              <Badge variant={revealed ? "success" : "gold"}>
                {revealed ? "Revealed" : "Scheduled"}
              </Badge>
            </div>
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
                label: "Lock & Generate Assignments",
                meta: assignmentsGenerated ? "Completed" : "Draw step",
              },
              {
                href: "/admin/challenges",
                label: "Manage 5-Day Challenges",
                meta: `${stats.total_submissions} submissions`,
              },
              {
                href: "/admin/gifts",
                label: "Monitor Gift Readiness",
                meta: `${stats.gifts_wrapped + stats.gifts_delivered} wrapped/delivered`,
              },
              {
                href: "/admin/settings",
                label: "Configure Reveal Date & Time (IST)",
                meta: "Cron + backup trigger",
              },
            ].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="group flex items-center justify-between rounded-xl border border-[#101827]/10 px-4 py-3 text-sm font-semibold text-[#101827] hover:border-[#B91C31]/40 hover:bg-[#F3F4F6] transition-all"
              >
                <span className="flex items-center gap-2.5">
                  <span>{link.label}</span>
                  <span className="text-xs font-normal text-gray-500">
                    ({link.meta})
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 text-[#B91C31] transition-transform group-hover:translate-x-0.5" />
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminDashboardContent />
    </Suspense>
  );
}
