import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number | null | undefined): string {
  const safe = typeof amount === "number" && !Number.isNaN(amount) ? amount : 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatISTDateTime(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return "Not scheduled";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "Invalid date";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date) + " IST";
}

export function formatISTDate(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return "TBA";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "Invalid date";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function getInitials(name: string | null | undefined): string {
  if (!name) return "SS";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function getDefaultAvatarUrl(
  fullName: string | null | undefined
): string {
  const seed = fullName?.trim() || "Secret Santa";
  return `https://api.dicebear.com/11.x/bears/svg?seed=${encodeURIComponent(seed)}`;
}

export function getAvatarUrl(
  _avatarUrl: string | null | undefined,
  fullName: string | null | undefined
): string {
  return getDefaultAvatarUrl(fullName);
}

export function sanitizeRedirectPath(path: string | null | undefined): string {
  if (!path || !path.startsWith("/") || path.startsWith("//")) {
    return "/dashboard";
  }
  return path;
}

export function formatEventStatus(status: string | null | undefined): string {
  if (!status) return "REGISTRATION OPEN";
  return status.replace(/_/g, " ").toUpperCase();
}

export function deriveFirstNameFromEmail(email: string): string {
  const localPart = email.trim().toLowerCase().split("@")[0] ?? "";
  const firstSegment =
    localPart.split(/[._-]+/).find((segment) => segment.length > 0) ?? "";
  const cleaned = firstSegment.replace(/[^a-z0-9]/gi, "");
  if (cleaned.length >= 2) {
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  const fallback = localPart.replace(/[^a-z0-9]/gi, "");
  if (fallback.length >= 2) {
    return fallback.charAt(0).toUpperCase() + fallback.slice(1);
  }
  return "Participant";
}

export function buildParticipantInviteEmailText(params: {
  fullName: string;
  email: string;
  password: string;
  inviteCode: string | null;
  loginUrl: string;
  eventName: string;
  existingAccount?: boolean;
}): string {
  const credentialLines = params.existingAccount
    ? [
        `Email: ${params.email}`,
        "Password: Use your existing portal password (or Forgot Password to reset)",
      ]
    : [
        `Email: ${params.email}`,
        `Temporary Password: ${params.password}`,
      ];

  const steps = params.existingAccount
    ? [
        "1. Sign in using your email and existing portal password.",
        ...(params.inviteCode
          ? ["2. Enter your Invite Ticket on the Join Event page."]
          : []),
      ]
    : [
        "1. Sign in using your email and temporary password above.",
        "2. You will be prompted to set your own new password after login.",
        ...(params.inviteCode
          ? ["3. Enter your Invite Ticket on the Join Event page."]
          : []),
      ];

  return [
    `Hi ${params.fullName},`,
    "",
    `You have been invited to join ${params.eventName}!`,
    "",
    `Portal Login URL: ${params.loginUrl}`,
    ...credentialLines,
    ...(params.inviteCode ? [`Invite Ticket: ${params.inviteCode}`] : []),
    "",
    "Steps to get started:",
    ...steps,
  ].join("\n");
}

/**
 * Computes a valid ISO expiration timestamp for auto-generated invite tickets.
 * When `startAt` is still in the future, clamps expiry just before event start;
 * otherwise defaults to 7 days from `nowMs`.
 */
export function computeInviteCodeExpiry(
  startAt: string | null | undefined,
  nowMs: number = Date.now()
): string {
  const sevenDaysMs = nowMs + 7 * 24 * 60 * 60 * 1000;
  const startMs = startAt ? new Date(startAt).getTime() : Number.NaN;

  if (!Number.isNaN(startMs) && startMs > nowMs + 10_000) {
    const bufferMs = startMs > nowMs + 120_000 ? 60_000 : 5_000;
    return new Date(Math.min(sevenDaysMs, startMs - bufferMs)).toISOString();
  }

  return new Date(sevenDaysMs).toISOString();
}
