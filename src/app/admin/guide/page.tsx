import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  BookOpen,
  CalendarCog,
  Users,
  Shuffle,
  Flame,
  Mail,
  ShieldCheck,
  Bell,
  ArrowRight,
  Lock,
  Sparkles,
} from "lucide-react";
import { getAdminSelectedEvent, requireAdminUser } from "@/lib/auth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";

export const metadata: Metadata = {
  title: "Admin Guide",
};

const ADMIN_PLAYBOOK_STEPS = [
  {
    phase: "Phase 1",
    badge: "Setup",
    title: "Create Event & Configure Schedule",
    description:
      "Create your Secret Santa event, set the gift budget (₹300–₹500), target reveal date/time (IST), and event status.",
    links: [
      { href: "/admin/events", label: "Event Management" },
      { href: "/admin/settings", label: "Schedule & Settings" },
    ],
    icon: CalendarCog,
  },
  {
    phase: "Phase 2",
    badge: "Onboarding",
    title: "Generate Invites & Approve Team",
    description:
      "Create HMAC-hashed invite codes, share registration links, and review/approve pending participants or bulk-create accounts.",
    links: [
      { href: "/admin/invitations", label: "Invite Codes" },
      { href: "/admin/participants", label: "Participants" },
    ],
    icon: Users,
  },
  {
    phase: "Phase 3",
    badge: "Pairing",
    title: "Close Registration & Lock Pairs",
    description:
      "Close registration to run the cryptographic derangement algorithm (zero self-matches) and lock Santa → Receiver pairs.",
    links: [{ href: "/admin/allocation", label: "Pairs & Lock" }],
    icon: Shuffle,
  },
  {
    phase: "Phase 4",
    badge: "100% Gated",
    title: "Monitor Challenge 1 & Trigger Reveal",
    description:
      "Track Challenge 1 guesses across all approved participants. Once 100% submit, trigger the Global Santa Reveal.",
    links: [
      { href: "/admin/find-your-santa", label: "Challenge 1 Progress" },
      { href: "/admin/reveal", label: "Global Reveal" },
    ],
    icon: Sparkles,
  },
  {
    phase: "Phase 5",
    badge: "Moderation",
    title: "Approve Dares & Track Gifts",
    description:
      "Review participant dare proofs and approve workplace-safe submissions to unlock the Gift Delivery stage and monitor receipt confirmations.",
    links: [
      { href: "/admin/dares", label: "Dare Management" },
      { href: "/admin/gifts", label: "Gift Progress" },
    ],
    icon: Flame,
  },
  {
    phase: "Phase 6",
    badge: "Comms",
    title: "Broadcasts, Mail & WhatsApp Drafts",
    description:
      "Send targeted in-app announcements, inspect audit logs, and copy ready-to-send email or WhatsApp templates for your team.",
    links: [
      { href: "/admin/notifications", label: "Broadcasts & Audit Logs" },
      { href: "/admin/mail-drafts", label: "Mail Drafts" },
      { href: "/admin/whatsapp-drafts", label: "WhatsApp Drafts" },
    ],
    icon: Mail,
  },
];

const ADMIN_SAFEGUARDS = [
  {
    icon: Lock,
    title: "Row-Level Security & Pair Privacy",
    description:
      "Participants can only see their own assignment state through gated RPCs. Secret Santa identities remain hidden until the global reveal.",
  },
  {
    icon: ShieldCheck,
    title: "Cryptographic Derangement",
    description:
      "Pairings guarantee no self-matches and can be reset and regenerated before Challenge 1 progresses if the roster changes.",
  },
  {
    icon: Bell,
    title: "Audit Logs & Live Notifications",
    description:
      "Every admin broadcast, dare approval, and reveal action is logged and pushes real-time notifications to participants.",
  },
];

async function AdminGuideContent() {
  await requireAdminUser();
  const { selectedEvent } = await getAdminSelectedEvent();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#101827]/10 px-3 py-1 text-xs font-semibold text-[#101827] mb-2">
            <BookOpen className="h-3.5 w-3.5 text-[#B91C31]" />
            <span>Organizer Playbook</span>
          </div>
          <h1
            className="text-2xl font-bold text-[#101827] sm:text-3xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Admin Guide
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Step-by-step operations manual for running{" "}
            <strong className="text-[#101827]">
              {selectedEvent?.name ?? "Secret Santa 2026"}
            </strong>{" "}
            smoothly from setup to final gift celebration.
          </p>
        </div>

        <Button asChild variant="default" size="sm" className="self-start">
          <Link href="/admin/dashboard">
            <span>Admin Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>

      {/* Operations Playbook */}
      <Card className="border-[#101827]/10">
        <CardHeader>
          <CardTitle className="text-lg">End-to-End Organizer Workflow</CardTitle>
          <CardDescription>
            Follow these six phases in order to run a seamless Secret Santa event.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {ADMIN_PLAYBOOK_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.phase}
                className="flex flex-col justify-between rounded-2xl border border-[#101827]/10 bg-white p-4 shadow-xs space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="navy">{item.phase}</Badge>
                    <Badge variant="gold">{item.badge}</Badge>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Icon className="h-4 w-4 shrink-0 text-[#B91C31]" />
                    <h3 className="font-semibold text-[#101827] leading-snug">
                      {item.title}
                    </h3>
                  </div>
                  <p className="text-xs leading-relaxed text-[#4B5563]">
                    {item.description}
                  </p>
                </div>

                <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
                  {item.links.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C31] hover:underline"
                    >
                      <span>{link.label}</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Security & Controls */}
      <Card className="border-[#101827]/10">
        <CardHeader>
          <CardTitle className="text-lg">Platform Safeguards &amp; Controls</CardTitle>
          <CardDescription>
            Built-in protections that keep pairings fair and identities secure.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {ADMIN_SAFEGUARDS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-3 rounded-2xl border border-[#101827]/10 bg-[#F9FAFB] p-4"
              >
                <div className="rounded-xl bg-[#101827] p-2 text-[#D6A84B] shrink-0">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#101827]">
                    {item.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#4B5563]">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

export default function AdminGuidePage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminGuideContent />
    </Suspense>
  );
}
