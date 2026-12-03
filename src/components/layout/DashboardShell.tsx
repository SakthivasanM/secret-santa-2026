"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  KeyRound,
  Gift,
  Flame,
  Bell,
  Sparkles,
  UserCircle,
  CalendarCog,
  Users,
  Ticket,
  Shuffle,
  SearchCheck,
  SlidersHorizontal,
  PackageCheck,
  CheckCircle2,
  LogOut,
  Menu,
  X,
  Shield,
  ArrowLeftRight,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { cn, getAvatarUrl, getInitials } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SantaCrestLogo } from "@/components/christmas/ChristmasIllustrations";
import { Snowfall } from "@/components/christmas/Snowfall";
import { FormPendingModal } from "@/components/ui/loading-modal";
import { logoutAction } from "@/lib/actions/auth";
import { selectAdminEventAction } from "@/lib/actions/admin";
import { selectParticipantEventAction } from "@/lib/actions/participant";
import type { Profile } from "@/lib/types/database";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: string;
}

const PARTICIPANT_ROUTE_TITLES: Array<{ href: string; label: string }> = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/join-event", label: "Join Event" },
  { href: "/profile", label: "My Profile" },
  { href: "/find-your-santa", label: "Find Your Santa" },
  { href: "/my-secret-santa", label: "My Secret Santa" },
  { href: "/dare-challenge", label: "Dare Challenge" },
  { href: "/my-gift", label: "My Gift" },
  { href: "/gift-received", label: "Gift Received" },
  { href: "/notifications", label: "Notifications" },
];

function getParticipantNavItems(options: {
  participantStatus: "none" | "pending" | "approved" | "rejected";
  isRevealed: boolean;
  unreadNotifications: number;
}): NavItem[] {
  const notifBadge =
    options.unreadNotifications > 0
      ? String(options.unreadNotifications)
      : undefined;

  if (options.participantStatus !== "approved") {
    return [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      {
        href: "/join-event",
        label: "Join Event",
        icon: KeyRound,
        badge: options.participantStatus === "pending" ? "Pending" : undefined,
      },
      { href: "/profile", label: "My Profile", icon: UserCircle },
      {
        href: "/notifications",
        label: "Notifications",
        icon: Bell,
        badge: notifBadge,
      },
    ];
  }

  return [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/profile", label: "My Profile", icon: UserCircle },
    { href: "/find-your-santa", label: "Find Your Santa", icon: SearchCheck },
    {
      href: "/my-secret-santa",
      label: "My Secret Santa",
      icon: Sparkles,
      badge: options.isRevealed ? "Live" : undefined,
    },
    { href: "/dare-challenge", label: "Dare Challenge", icon: Flame },
    { href: "/my-gift", label: "My Gift", icon: Gift },
    { href: "/gift-received", label: "Gift Received", icon: CheckCircle2 },
    {
      href: "/notifications",
      label: "Notifications",
      icon: Bell,
      badge: notifBadge,
    },
  ];
}

function getAdminNavItems(unreadNotifications: number): NavItem[] {
  const notifBadge =
    unreadNotifications > 0 ? String(unreadNotifications) : undefined;
  return [
    { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/admin/events", label: "Event Management", icon: CalendarCog },
    { href: "/admin/participants", label: "Participants", icon: Users },
    { href: "/admin/invitations", label: "Invitation Management", icon: Ticket },
    {
      href: "/admin/allocation",
      label: "Secret Santa Allocation",
      icon: Shuffle,
    },
    {
      href: "/admin/find-your-santa",
      label: "Find Your Santa Progress",
      icon: SearchCheck,
    },
    {
      href: "/admin/reveal",
      label: "Secret Santa Reveal",
      icon: Sparkles,
    },
    { href: "/admin/dares", label: "Dare Management", icon: Flame },
    { href: "/admin/gifts", label: "Gift Management", icon: PackageCheck },
    {
      href: "/admin/notifications",
      label: "Notifications",
      icon: Bell,
      badge: notifBadge,
    },
    { href: "/admin/settings", label: "Settings", icon: SlidersHorizontal },
  ];
}

export interface ShellEventOption {
  id: string;
  name: string;
}

interface DashboardShellProps {
  profile: Profile;
  email?: string | null;
  mode: "participant" | "admin";
  eventTitle?: string | null;
  events?: ShellEventOption[];
  selectedEventId?: string | null;
  participantStatus?: "none" | "pending" | "approved" | "rejected";
  isRevealed?: boolean;
  unreadNotifications?: number;
  canJoinAnotherEvent?: boolean;
  children: React.ReactNode;
}

export function DashboardShell({
  profile,
  email,
  mode,
  eventTitle,
  events = [],
  selectedEventId,
  participantStatus = "approved",
  isRevealed = false,
  unreadNotifications = 0,
  canJoinAnotherEvent = false,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isSwitchingEvent, startSwitchTransition] = useTransition();

  function handleSwitchEvent(nextEventId: string) {
    if (!nextEventId || nextEventId === selectedEventId) return;
    startSwitchTransition(async () => {
      const res =
        mode === "admin"
          ? await selectAdminEventAction(nextEventId)
          : await selectParticipantEventAction(nextEventId);
      if (res.ok) {
        router.refresh();
      } else {
        toast.error(res.error || "Unable to switch event.");
      }
    });
  }

  const navItems =
    mode === "admin"
      ? getAdminNavItems(unreadNotifications)
      : getParticipantNavItems({
          participantStatus,
          isRevealed,
          unreadNotifications,
        });

  const titleLookup = mode === "admin" ? navItems : PARTICIPANT_ROUTE_TITLES;
  const activeNavItem =
    titleLookup.find(
      (item) =>
        pathname === item.href ||
        (item.href !== "/dashboard" &&
          item.href !== "/admin/dashboard" &&
          pathname.startsWith(item.href))
    ) ?? navItems[0];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#101827] via-[#111b2d] to-[#1a1322] text-white border-r border-white/10">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <Link href="/" className="flex items-center gap-3 group">
          <SantaCrestLogo className="h-9 w-9 transition-transform duration-200 group-hover:scale-105" />
          <div>
            <p className="text-sm font-bold tracking-tight leading-tight text-white">
              Secret Santa
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#D6A84B]">
              {mode === "admin" ? "Admin Console" : "2026 Portal"}
            </p>
          </div>
        </Link>
        <button
          type="button"
          className="lg:hidden rounded-lg p-1.5 text-gray-400 hover:bg-white/10 hover:text-white transition-colors"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Active Event Card / Switcher */}
      {events.length > 1 && selectedEventId ? (
        <div className="mx-4 mt-4 rounded-2xl border border-[#D6A84B]/30 bg-white/[0.06] px-3.5 py-3 shadow-inner space-y-2">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <p className="text-[10px] font-semibold uppercase tracking-widest text-[#D6A84B]">
                Active Event ({events.length})
              </p>
            </div>
          </div>
          <Select
            value={selectedEventId}
            onValueChange={handleSwitchEvent}
            disabled={isSwitchingEvent}
          >
            <SelectTrigger
              aria-label="Select active event"
              className="h-8 rounded-lg border-white/15 bg-white/10 px-2.5 text-xs font-semibold text-white focus:ring-[#D6A84B]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {events.map((ev) => (
                <SelectItem key={ev.id} value={ev.id}>
                  {ev.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {mode === "participant" && canJoinAnotherEvent ? (
            <Link
              href="/join-event"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#FDE68A] hover:underline pt-0.5"
            >
              <KeyRound className="h-3 w-3" />
              Join another event
            </Link>
          ) : null}
        </div>
      ) : eventTitle ? (
        <div className="mx-4 mt-4 rounded-2xl border border-[#D6A84B]/30 bg-white/[0.06] px-3.5 py-3 shadow-inner">
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[#D6A84B]">
              Active Event
            </p>
          </div>
          <p className="mt-1 truncate text-xs font-semibold text-white">
            {eventTitle}
          </p>
          {mode === "participant" && canJoinAnotherEvent ? (
            <Link
              href="/join-event"
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#FDE68A] hover:underline"
            >
              <KeyRound className="h-3 w-3" />
              Join another event
            </Link>
          ) : null}
        </div>
      ) : null}

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" &&
              item.href !== "/admin/dashboard" &&
              pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "group relative flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150",
                active
                  ? "bg-gradient-to-r from-[#B91C31] to-[#9e1628] text-white shadow-[0_4px_14px_-4px_rgba(185,28,49,0.65)]"
                  : "text-gray-300 hover:bg-white/[0.08] hover:text-white"
              )}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-transform duration-150",
                    active
                      ? "text-[#FDE68A]"
                      : "text-gray-400 group-hover:text-white group-hover:scale-105"
                  )}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge ? (
                <span className="rounded-full bg-[#D6A84B]/20 px-2 py-0.5 text-[10px] font-semibold text-[#FDE68A]">
                  {item.badge}
                </span>
              ) : active ? (
                <span className="h-1.5 w-1.5 rounded-full bg-[#D6A84B]" />
              ) : null}
            </Link>
          );
        })}
      </nav>

      {/* Bottom User & Switcher */}
      <div className="border-t border-white/10 p-4 space-y-3 bg-black/15">
        {profile.role === "admin" ? (
          <Button
            asChild
            variant="gold"
            size="sm"
            className="w-full justify-between font-semibold shadow-sm"
          >
            <Link
              href={mode === "admin" ? "/dashboard" : "/admin/dashboard"}
              onClick={() => setMobileOpen(false)}
            >
              <span className="flex items-center gap-2">
                <ArrowLeftRight className="h-3.5 w-3.5" />
                {mode === "admin" ? "Participant Portal" : "Admin Console"}
              </span>
              <Shield className="h-3.5 w-3.5" />
            </Link>
          </Button>
        ) : null}

        <Link
          href="/profile"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 rounded-xl bg-white/[0.06] p-2.5 hover:bg-white/[0.1] transition-colors"
        >
          <Avatar className="h-9 w-9">
            <AvatarImage
              src={getAvatarUrl(profile.avatar_url, profile.display_name)}
              alt={profile.display_name}
            />
            <AvatarFallback>{getInitials(profile.display_name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">
              {profile.display_name}
            </p>
            <p className="truncate text-[11px] text-gray-400">
              {mode === "participant"
                ? "Profile & Wishlist"
                : email || profile.department || "Engineering"}
            </p>
          </div>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-gray-400" />
        </Link>

        <form action={logoutAction}>
          <FormPendingModal
            title="Signing Out..."
            description="Ending your Secret Santa 2026 session securely."
          />
          <Button
            type="submit"
            variant="ghost"
            size="sm"
            className="w-full justify-start text-gray-300 hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </Button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F3F4F6] text-[#101827]">
      <Snowfall count={12} />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-[272px] lg:shrink-0">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#101827]/65 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="relative z-20 flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-[#101827]/10 bg-white/92 backdrop-blur-md">
          <div className="h-0.5 w-full bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />
          <div className="flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-xl border border-[#101827]/15 p-2 text-[#101827] hover:bg-[#F3F4F6] transition-colors lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="flex items-center gap-2 min-w-0">
                <span className="hidden sm:inline text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                  {mode === "admin" ? "Admin" : "Portal"}
                </span>
                <ChevronRight className="hidden sm:inline h-3.5 w-3.5 text-gray-400" />
                <span className="truncate text-sm font-bold text-[#101827] sm:text-base">
                  {activeNavItem?.label ?? "Secret Santa 2026"}
                </span>
                <Badge
                  variant={mode === "admin" ? "navy" : "gold"}
                  className="hidden md:inline-flex"
                >
                  {mode === "admin" ? "Organizer" : "Budget ₹300–₹500"}
                </Badge>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-[#101827]/5 px-3 py-1 text-xs font-medium text-[#4B5563]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#D6A84B]" />
                Asia/Kolkata (IST)
              </span>
              <Link
                href="/profile"
                className="flex items-center gap-2.5 rounded-full p-1 pr-2 hover:bg-[#F3F4F6] transition-colors"
                title="Open profile & wishlist"
              >
                <Avatar className="h-8 w-8">
                  <AvatarImage
                    src={getAvatarUrl(profile.avatar_url, profile.display_name)}
                    alt={profile.display_name}
                  />
                  <AvatarFallback>
                    {getInitials(profile.display_name)}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden sm:inline text-xs font-semibold text-[#101827] max-w-[120px] truncate">
                  {profile.display_name}
                </span>
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="mx-auto max-w-6xl animate-fade-up">{children}</div>
        </main>
      </div>
    </div>
  );
}
