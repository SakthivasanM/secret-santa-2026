import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  BookOpen,
  KeyRound,
  UserCheck,
  Sparkles,
  Flame,
  Gift,
  PartyPopper,
  MessageSquare,
  Bell,
  ShieldCheck,
  IndianRupee,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import {
  getParticipantEventContext,
  requireAuthenticatedUser,
} from "@/lib/auth";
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
  title: "Participant Guide",
};

const ONBOARDING_STEPS = [
  {
    step: "1",
    title: "Join an Event",
    description:
      "Use the invite code shared by your organizer on the Join Event page to request a spot in Secret Santa 2026.",
    href: "/join-event",
    cta: "Join Event",
    icon: KeyRound,
  },
  {
    step: "2",
    title: "Await Admin Approval",
    description:
      "Your organizer reviews and approves team memberships before registration closes and pairs are locked.",
    href: "/dashboard",
    cta: "Check Status",
    icon: UserCheck,
  },
  {
    step: "3",
    title: "Complete Profile & Wishlist",
    description:
      "Add your department, hobbies, and gift preferences (₹300–₹500) so your Secret Santa knows what will delight you.",
    href: "/profile",
    cta: "Edit Profile",
    icon: Gift,
  },
];

const GAME_STAGES = [
  {
    stage: "Stage 1",
    badge: "Challenge 1",
    title: "Find Your Secret Santa",
    description:
      "Once registration closes and pairs are locked, review the clues and submit your best guess for who your Secret Santa is.",
    href: "/find-your-santa",
    cta: "Open Challenge 1",
    icon: Sparkles,
  },
  {
    stage: "Stage 2",
    badge: "100% Gated",
    title: "Official Global Reveal",
    description:
      "When 100% of approved participants finish Challenge 1, the Admin triggers the global reveal so everyone discovers their Secret Santa.",
    href: "/my-secret-santa",
    cta: "View Secret Santa",
    icon: CheckCircle2,
  },
  {
    stage: "Stage 3",
    badge: "Challenge 2",
    title: "Dare & Admin Verification",
    description:
      "Complete the workplace-safe dare assigned by your Secret Santa and submit proof for Admin approval. You also assign a dare to your Receiver.",
    href: "/dare-challenge",
    cta: "Open Dare Challenge",
    icon: Flame,
  },
  {
    stage: "Stage 4",
    badge: "₹300–₹500",
    title: "Gift Prep & Delivery Tracker",
    description:
      "Prepare a thoughtful ₹300–₹500 gift for your Receiver anytime once pairs are matched, and update progress: Planning → Purchased → Wrapped → Delivered.",
    href: "/my-gift",
    cta: "Track My Gift",
    icon: Gift,
  },
  {
    stage: "Stage 5",
    badge: "Celebration",
    title: "Gift Received Board",
    description:
      "Confirm when your gift arrives and leave a festive thank-you note to celebrate with the team.",
    href: "/gift-received",
    cta: "Confirm Receipt",
    icon: PartyPopper,
  },
];

const FAIR_PLAY_RULES = [
  {
    icon: IndianRupee,
    title: "Gift Budget: ₹300–₹500",
    description:
      "Keep gifts thoughtful, personal, and within the ₹300–₹500 range. Check your Receiver's wishlist before shopping.",
  },
  {
    icon: ShieldCheck,
    title: "Keep It Secret Until Reveal",
    description:
      "Do not spoil your identity before the official Admin-triggered global reveal. Use Anonymous Clues to drop playful hints.",
  },
  {
    icon: MessageSquare,
    title: "Workplace-Safe Dares & Clues",
    description:
      "Keep all dares, proof uploads, and anonymous messages friendly, respectful, and appropriate for the workplace.",
  },
  {
    icon: Bell,
    title: "Watch Live Notifications",
    description:
      "Check the notification bell or Notifications inbox for pair locks, reveal alerts, dare reviews, and gift updates.",
  },
];

async function ParticipantGuideContent() {
  const auth = await requireAuthenticatedUser();
  const { activeEvent, participant } = await getParticipantEventContext(
    auth.userId
  );

  const isApproved = participant?.approval_status === "approved";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#B91C31]/10 px-3 py-1 text-xs font-semibold text-[#B91C31] mb-2">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Participant Handbook</span>
          </div>
          <h1
            className="text-2xl font-bold text-[#101827] sm:text-3xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Participant Guide
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Everything you need to know to play{" "}
            <strong className="text-[#101827]">
              {activeEvent?.name ?? "Secret Santa 2026"}
            </strong>{" "}
            from invite redemption to gift celebration.
          </p>
        </div>

        <Button asChild variant="default" size="sm" className="self-start">
          <Link href="/dashboard">
            <span>Go to Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>

      {/* Getting Started */}
      <Card className="border-[#101827]/10">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg">Getting Started</CardTitle>
              <CardDescription>
                Complete these onboarding steps before pairs are locked.
              </CardDescription>
            </div>
            <Badge variant={isApproved ? "gold" : "navy"}>
              {isApproved ? "Approved Member" : "Onboarding"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {ONBOARDING_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="flex flex-col justify-between rounded-2xl border border-[#101827]/10 bg-[#F9FAFB] p-4 space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#101827] text-xs font-bold text-white">
                      {item.step}
                    </span>
                    <Icon className="h-4 w-4 text-[#B91C31]" />
                  </div>
                  <h3 className="font-semibold text-[#101827]">{item.title}</h3>
                  <p className="text-xs leading-relaxed text-[#4B5563]">
                    {item.description}
                  </p>
                </div>
                <Link
                  href={item.href}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C31] hover:underline"
                >
                  <span>{item.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* 5-Stage Sequential Game Flow */}
      <Card className="border-[#101827]/10">
        <CardHeader>
          <CardTitle className="text-lg">5-Stage Sequential Game Flow</CardTitle>
          <CardDescription>
            Each stage unlocks in sequence as you and your teammates progress.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GAME_STAGES.map((stage) => {
            const Icon = stage.icon;
            return (
              <div
                key={stage.stage}
                className="flex flex-col justify-between rounded-2xl border border-[#101827]/10 bg-white p-4 shadow-xs space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="navy">{stage.stage}</Badge>
                    <Badge variant="gold">{stage.badge}</Badge>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Icon className="h-4 w-4 shrink-0 text-[#B91C31]" />
                    <h3 className="font-semibold text-[#101827] leading-snug">
                      {stage.title}
                    </h3>
                  </div>
                  <p className="text-xs leading-relaxed text-[#4B5563]">
                    {stage.description}
                  </p>
                </div>
                {isApproved ? (
                  <Link
                    href={stage.href}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C31] hover:underline"
                  >
                    <span>{stage.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <span className="text-[11px] font-medium text-[#6B7280]">
                    Unlocks after event approval
                  </span>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Rules, Clues & Fair Play */}
      <Card className="border-[#101827]/10">
        <CardHeader>
          <CardTitle className="text-lg">Fair Play, Clues &amp; Budget</CardTitle>
          <CardDescription>
            Quick guidelines to keep Secret Santa fun, fair, and festive.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {FAIR_PLAY_RULES.map((rule) => {
            const Icon = rule.icon;
            return (
              <div
                key={rule.title}
                className="flex items-start gap-3 rounded-2xl border border-[#101827]/10 bg-[#F9FAFB] p-4"
              >
                <div className="rounded-xl bg-[#101827] p-2 text-[#D6A84B] shrink-0">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#101827]">
                    {rule.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#4B5563]">
                    {rule.description}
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

export default function ParticipantGuidePage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ParticipantGuideContent />
    </Suspense>
  );
}
