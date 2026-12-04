import Link from "next/link";
import {
  Gift,
  Lock,
  ShieldCheck,
  Sparkles,
  Trophy,
  ArrowRight,
  IndianRupee,
  KeyRound,
  Flame,
  BellRing,
  Layers,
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

const FIVE_STAGE_JOURNEY = [
  {
    stage: "Stage 1",
    title: "Find Your Secret Santa",
    badge: "Challenge 1",
    description:
      "Once registration closes and pairs lock, inspect your clues and submit your Secret Santa guess.",
  },
  {
    stage: "Stage 2",
    title: "Global Santa Reveal",
    badge: "100% Gated",
    description:
      "When 100% of approved teammates finish Challenge 1, the Admin triggers the live global reveal.",
  },
  {
    stage: "Stage 3",
    title: "Dare & Verification",
    badge: "Challenge 2",
    description:
      "Your revealed Secret Santa assigns a fun, workplace-safe dare. Upload proof for Admin approval.",
  },
  {
    stage: "Stage 4",
    title: "Gift Prep & Delivery",
    badge: "₹300–₹500",
    description:
      "Once your Receiver's dare is approved, track your gift from Planning → Purchased → Wrapped → Delivered.",
  },
  {
    stage: "Stage 5",
    title: "Gift Received Board",
    badge: "Celebration",
    description:
      "Confirm receipt of your gift with a festive thank-you note and light up the team celebration board.",
  },
];

const GAME_PILLARS = [
  {
    icon: ShieldCheck,
    title: "100%-Gated Official Reveal",
    description:
      "Secret Santa identities stay hidden until every approved teammate submits Challenge 1 and the Admin triggers the reveal.",
  },
  {
    icon: KeyRound,
    title: "Hashed Invite Codes & Pair Lock",
    description:
      "HMAC-hashed team invitations, Admin approval, and cryptographic derangement ensure zero self-matches and fair pairings.",
  },
  {
    icon: Flame,
    title: "Dares & Gift Milestones",
    description:
      "Admin-verified dares unlock the gift tracker (Planning → Purchased → Wrapped → Delivered) and live receipt confirmation.",
  },
  {
    icon: BellRing,
    title: "Anonymous Clues & Live Alerts",
    description:
      "Send anonymous clues to your Receiver with sender IDs stripped at the database boundary, plus instant stage notifications.",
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

          <div className="relative z-20 mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-24">
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#D6A84B]/40 bg-[#D6A84B]/10 px-3.5 py-1.5 text-xs font-semibold text-[#D6A84B]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Kryptos • Christmas 2026 Edition</span>
              </div>

              <h1
                className="text-3xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.1]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Unwrap Joy, Mystery &amp;{" "}
                <span className="text-[#D6A84B]">Team Spirit</span>
              </h1>

              <p className="max-w-2xl text-base text-gray-300 sm:text-lg leading-relaxed">
                Our private Secret Santa portal built exclusively for the
                Kryptos team. Join with your invite code, guess your Secret
                Santa in Challenge 1, celebrate the Admin-gated global reveal,
                complete fun workplace dares, and exchange ₹300–₹500 gifts.
              </p>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
                <Button asChild size="lg" variant="default" className="w-full sm:w-auto">
                  <Link href="/register">
                    <span>Register with Invite Code</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto border-white/25 bg-white/5 text-white hover:bg-white/15 hover:text-white"
                >
                  <Link href="/login">Sign In to Portal</Link>
                </Button>
              </div>

              <div className="grid max-w-lg grid-cols-3 gap-2 sm:gap-3 pt-4">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-2.5 sm:p-3.5">
                  <div className="flex items-center gap-1 text-[#D6A84B] text-[11px] sm:text-xs font-semibold">
                    <IndianRupee className="h-3.5 w-3.5 shrink-0" />
                    Budget
                  </div>
                  <p className="mt-1 text-sm sm:text-lg font-bold">₹300–₹500</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-2.5 sm:p-3.5">
                  <div className="flex items-center gap-1 text-[#D6A84B] text-[11px] sm:text-xs font-semibold">
                    <Layers className="h-3.5 w-3.5 shrink-0" />
                    Game Flow
                  </div>
                  <p className="mt-1 text-sm sm:text-lg font-bold">5 Stages</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-2.5 sm:p-3.5">
                  <div className="flex items-center gap-1 text-[#D6A84B] text-[11px] sm:text-xs font-semibold">
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    Privacy
                  </div>
                  <p className="mt-1 text-sm sm:text-lg font-bold">RLS Gated</p>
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
                      targetIso="2026-12-25T05:30:00+05:30"
                      label="Target Santa Reveal — 25 Dec, 5:30 AM IST"
                      completedText="Ready for Official Santa Reveal!"
                      variant="dark"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5-Stage Sequential Game Timeline */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <Badge variant="default" className="mb-3">
              <Trophy className="h-3.5 w-3.5" />
              5-Stage Game Flow
            </Badge>
            <h2
              className="text-3xl font-bold tracking-tight text-[#101827] sm:text-4xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Five Stages of Mystery, Dares &amp; Gifts
            </h2>
            <p className="mt-3 text-[#4B5563]">
              Every approved participant progresses sequentially from Challenge 1
              through the Admin-controlled reveal, workplace dare, and gift
              confirmation.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {FIVE_STAGE_JOURNEY.map((step) => (
              <Card
                key={step.stage}
                className="relative overflow-hidden border-[#101827]/10 hover:-translate-y-1 transition-all duration-200 hover:border-[#D6A84B]/60"
              >
                <div className="h-1.5 w-full bg-gradient-to-r from-[#B91C31] to-[#D6A84B]" />
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <Badge variant="navy">{step.stage}</Badge>
                    <Badge variant="gold">{step.badge}</Badge>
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
          <FestiveDivider label="How It Works & Fair Play" />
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
                    Thoughtful Gifting: ₹300–₹500
                  </h3>
                  <p className="text-sm text-gray-300 leading-relaxed">
                    Keep gifts creative, personal, and within the ₹300–₹500
                    range. Check your Secret Receiver&apos;s wishlist in your
                    dashboard once registration closes and pairs are locked.
                  </p>
                  <div className="w-full rounded-xl bg-white/10 p-4 text-left text-xs text-gray-200 space-y-1.5">
                    <p className="font-semibold text-[#D6A84B]">
                      How to Participate:
                    </p>
                    <p>1. Register &amp; redeem your team invite code.</p>
                    <p>2. Wait for registration lock &amp; pair matching.</p>
                    <p>3. Guess your Santa, unlock reveal &amp; complete your dare.</p>
                    <p>4. Deliver your ₹300–₹500 gift &amp; confirm receipt!</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="lg:col-span-7 grid gap-4 sm:grid-cols-2">
              {GAME_PILLARS.map((item) => {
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
                Sign up with your work email and redeem your invitation code
                before registration closes.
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
            Kryptos Secret Santa 2026 • Built for the Kryptos Team
          </p>
          <p className="text-[#B91C31] font-medium">
            Gift Budget: ₹300–₹500 • Timezone: Asia/Kolkata (IST)
          </p>
        </div>
      </footer>
    </div>
  );
}
