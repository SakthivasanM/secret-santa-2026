import Link from "next/link";
import {
  Gift,
  Lock,
  MessageSquareHeart,
  ShieldCheck,
  Sparkles,
  Trophy,
  CalendarDays,
  ArrowRight,
  IndianRupee,
  KeyRound,
  PartyPopper,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { Snowfall } from "@/components/christmas/Snowfall";
import {
  ChristmasTreeIllustration,
  FestiveDivider,
  GiftBoxIllustration,
} from "@/components/christmas/ChristmasIllustrations";
import { CountdownTimer } from "@/components/christmas/CountdownTimer";

const FIVE_DAY_JOURNEY = [
  {
    day: "Day 1",
    title: "Anonymous Welcome Note",
    points: "20 pts",
    description:
      "Receive your secret recipient match and drop an anonymous festive welcome greeting.",
  },
  {
    day: "Day 2",
    title: "Dev Team Compliment",
    points: "25 pts",
    description:
      "Brighten your receiver's sprint with a thoughtful anonymous compliment.",
  },
  {
    day: "Day 3",
    title: "Mystery Identity Clue",
    points: "25 pts",
    description:
      "Leave a clever clue about who you are without giving away the surprise.",
  },
  {
    day: "Day 4",
    title: "Prepare Your Gift",
    points: "30 pts",
    description:
      "Pick a thoughtful gift in the ₹200–₹500 range and mark it Ready in your portal.",
  },
  {
    day: "Day 5",
    title: "Exchange & Auto Reveal",
    points: "50 pts",
    description:
      "Deliver your gift, submit your Santa guess, and watch the automated live IST reveal!",
  },
];

const SECURITY_PILLARS = [
  {
    icon: ShieldCheck,
    title: "Zero-Knowledge Admin Blindness",
    description:
      "PostgreSQL Row Level Security prevents even admins from browsing Secret Santa pairings before reveal.",
  },
  {
    icon: KeyRound,
    title: "Hashed Invite Codes & Approvals",
    description:
      "Cryptographically random invitation codes are HMAC-hashed, rate-limited, and verified by admin approval.",
  },
  {
    icon: MessageSquareHeart,
    title: "Private Anonymous Messaging",
    description:
      "Send clues and compliments securely—sender IDs are stripped at the database boundary.",
  },
  {
    icon: PartyPopper,
    title: "Vercel Cron Automatic Reveal",
    description:
      "Scheduled in Asia/Kolkata (IST), an authenticated cron job unlocks Santa identities atomically.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F3F4F6] text-[#101827]">
      <Snowfall count={24} />
      <PublicNavbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-gradient-to-br from-[#101827] via-[#172136] to-[#2B1220] text-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 -right-28 h-96 w-96 rounded-full bg-[#B91C31]/25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-[#D6A84B]/15 blur-3xl"
          />

          <div className="relative z-20 mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-24">
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#D6A84B]/40 bg-[#D6A84B]/10 px-3.5 py-1.5 text-xs font-semibold text-[#D6A84B]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Development Team • Christmas 2026 Edition</span>
              </div>

              <h1
                className="text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.1]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Unwrap Joy, Mystery &amp;{" "}
                <span className="text-[#D6A84B]">Team Spirit</span>
              </h1>

              <p className="max-w-2xl text-base text-gray-300 sm:text-lg leading-relaxed">
                Our private 5-day Secret Santa portal built exclusively for the
                Engineering team. Join with your invite code, complete daily
                challenges, drop anonymous clues, exchange ₹200–₹500 gifts, and
                celebrate the live automated Santa reveal.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button asChild size="lg" variant="default">
                  <Link href="/register">
                    <span>Register with Invite Code</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="border-white/25 bg-white/5 text-white hover:bg-white/15 hover:text-white"
                >
                  <Link href="/login">Sign In to Portal</Link>
                </Button>
              </div>

              <div className="grid max-w-lg grid-cols-3 gap-3 pt-4">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
                  <div className="flex items-center gap-1.5 text-[#D6A84B] text-xs font-semibold">
                    <IndianRupee className="h-3.5 w-3.5" />
                    Budget
                  </div>
                  <p className="mt-1 text-lg font-bold">₹200–₹500</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
                  <div className="flex items-center gap-1.5 text-[#D6A84B] text-xs font-semibold">
                    <CalendarDays className="h-3.5 w-3.5" />
                    Duration
                  </div>
                  <p className="mt-1 text-lg font-bold">5 Days</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
                  <div className="flex items-center gap-1.5 text-[#D6A84B] text-xs font-semibold">
                    <Lock className="h-3.5 w-3.5" />
                    Privacy
                  </div>
                  <p className="mt-1 text-lg font-bold">100% RLS</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="relative rounded-3xl border border-[#D6A84B]/30 bg-white/10 p-6 backdrop-blur-md shadow-2xl">
                <div className="flex flex-col items-center text-center">
                  <ChristmasTreeIllustration className="h-52 w-52 animate-float-slow" />
                  <Badge variant="gold" className="mt-2">
                    Christmas Reveal Countdown (IST)
                  </Badge>
                  <div className="mt-4 w-full">
                    <CountdownTimer
                      targetIso="2026-12-25T18:00:00+05:30"
                      label="Countdown to Santa Reveal — 25 Dec, 6:00 PM IST"
                      completedText="Santa Reveal is Live!"
                      variant="dark"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5-Day Game Timeline */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <Badge variant="default" className="mb-3">
              <Trophy className="h-3.5 w-3.5" />
              5-Day Festive Roadmap
            </Badge>
            <h2
              className="text-3xl font-bold tracking-tight text-[#101827] sm:text-4xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Five Days of Challenges &amp; Clues
            </h2>
            <p className="mt-3 text-[#4B5563]">
              Every approved participant unlocks daily festive missions, earns
              points, and keeps the mystery alive until Christmas evening.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {FIVE_DAY_JOURNEY.map((step) => (
              <Card
                key={step.day}
                className="relative overflow-hidden border-[#101827]/10 hover:-translate-y-1 transition-all duration-200 hover:border-[#D6A84B]/60"
              >
                <div className="h-1.5 w-full bg-gradient-to-r from-[#B91C31] to-[#D6A84B]" />
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <Badge variant="navy">{step.day}</Badge>
                    <Badge variant="gold">{step.points}</Badge>
                  </div>
                  <h3 className="font-bold text-[#101827] leading-snug">
                    {step.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#4B5563]">
                    {step.description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <FestiveDivider label="Security & Fair Play" />
        </div>

        {/* Security & Rules */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <Card className="bg-gradient-to-br from-[#101827] to-[#1e293b] text-white border-[#D6A84B]/30">
                <CardContent className="p-8 flex flex-col items-center text-center space-y-4">
                  <GiftBoxIllustration className="h-36 w-36" />
                  <h3
                    className="text-2xl font-bold"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    Thoughtful Gifting: ₹200–₹500
                  </h3>
                  <p className="text-sm text-gray-300 leading-relaxed">
                    Keep gifts creative, personal, and within the ₹200–₹500
                    range. Check your Secret Receiver&apos;s wishlist in your
                    dashboard after admin approval and allocation.
                  </p>
                  <div className="w-full rounded-xl bg-white/10 p-4 text-left text-xs text-gray-200 space-y-1.5">
                    <p className="font-semibold text-[#D6A84B]">
                      How to Participate:
                    </p>
                    <p>1. Register &amp; verify your work email address.</p>
                    <p>2. Enter your team&apos;s Secret Santa invite code.</p>
                    <p>3. Wait for admin approval &amp; list lock.</p>
                    <p>4. Unwrap your Secret Receiver &amp; begin Day 1!</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="lg:col-span-7 grid gap-4 sm:grid-cols-2">
              {SECURITY_PILLARS.map((item) => {
                const Icon = item.icon;
                return (
                  <Card key={item.title} className="bg-white">
                    <CardContent className="p-6 space-y-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#B91C31]/10 text-[#B91C31]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <h3 className="font-bold text-[#101827]">{item.title}</h3>
                      <p className="text-sm text-[#4B5563] leading-relaxed">
                        {item.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#B91C31] px-6 py-10 text-white shadow-xl sm:px-12 flex flex-col items-center justify-between gap-6 md:flex-row">
            <div className="space-y-2 text-center md:text-left">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#FDE68A]">
                <Gift className="h-4 w-4" />
                Ready for Christmas 2026?
              </div>
              <h2
                className="text-2xl font-bold sm:text-3xl"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Claim your spot on the Nice List
              </h2>
              <p className="text-sm text-white/85">
                Sign up with your team email and redeem your invitation code
                before registrations lock.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" variant="gold">
                <Link href="/register">Get Started</Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="navy"
                className="border border-white/20"
              >
                <Link href="/login">Member Login</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#101827]/10 bg-white py-6 text-center text-xs text-[#4B5563]">
        <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>
            Secret Santa 2026 • Built for our Development Team with Next.js &amp;
            Supabase
          </p>
          <p className="text-[#B91C31] font-medium">
            Gift Budget: ₹200–₹500 • Timezone: Asia/Kolkata (IST)
          </p>
        </div>
      </footer>
    </div>
  );
}
