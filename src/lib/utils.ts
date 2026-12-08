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

export function sanitizeNotificationMessage(
  type: string,
  message: string
): string {
  if (type === "dare_assigned") {
    return message.replace(
      /^.+?\s+assigned you\s+/i,
      "Your Secret Santa assigned you "
    );
  }
  return message;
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
  password?: string | null;
  activationUrl?: string | null;
  inviteCode: string | null;
  loginUrl: string;
  eventName: string;
  existingAccount?: boolean;
}): string {
  const credentialLines = params.existingAccount
    ? [
        `Email: ${params.email}`,
        "Password: Use your existing portal password",
      ]
    : params.activationUrl
      ? [
          `Email: ${params.email}`,
          `Activation Link (Set Your Password): ${params.activationUrl}`,
        ]
      : [
          `Email: ${params.email}`,
          ...(params.password ? [`Temp Password: ${params.password}`] : []),
        ];

  const steps = params.existingAccount
    ? [
        "1. Open the portal link above to explore the landing page, then click Sign In to Portal with your email and password.",
        ...(params.inviteCode
          ? ["2. Paste your Invite Code on the Join Event page."]
          : []),
      ]
    : params.activationUrl
      ? [
          "1. Open the portal link above to explore the landing page, or use your personal Activation Link above to verify your email and set your password.",
          ...(params.inviteCode
            ? ["2. Paste your Invite Code on the Join Event page."]
            : ["2. Open your Secret Santa dashboard."]),
        ]
      : [
          "1. Open the portal link above to explore the landing page, then click Sign In to Portal with your email and temp password.",
          "2. Set your own password when prompted.",
          ...(params.inviteCode
            ? ["3. Paste your Invite Code on the Join Event page."]
            : []),
        ];

  return [
    `Hi ${params.fullName},`,
    "",
    `You're invited to ${params.eventName}!`,
    "",
    `Portal Link: ${params.loginUrl}`,
    ...credentialLines,
    ...(params.inviteCode ? [`Invite Code: ${params.inviteCode}`] : []),
    "",
    "Steps:",
    ...steps,
  ].join("\n");
}

export function buildParticipantInviteWhatsAppText(params: {
  fullName: string;
  email: string;
  password?: string | null;
  activationUrl?: string | null;
  inviteCode: string | null;
  loginUrl: string;
  eventName: string;
  existingAccount?: boolean;
}): string {
  const credentialLines = params.existingAccount
    ? [
        `📧 *Email:* ${params.email}`,
        "🔑 *Password:* Use your existing portal password",
      ]
    : params.activationUrl
      ? [
          `📧 *Email:* ${params.email}`,
          `🔐 *Activation Link (Set Password):* ${params.activationUrl}`,
        ]
      : [
          `📧 *Email:* ${params.email}`,
          ...(params.password
            ? [`🔑 *Default Password:* ${params.password}`]
            : []),
        ];

  const steps = params.existingAccount
    ? [
        "1. Open the portal link above to explore the landing page, then click Sign In to Portal with your email and password.",
        ...(params.inviteCode
          ? ["2. Paste your Invite Code on the Join Event page."]
          : []),
      ]
    : params.activationUrl
      ? [
          "1. Open the portal link above to explore the landing page, or use your personal Activation Link above to verify your email and set your password.",
          ...(params.inviteCode
            ? ["2. Paste your Invite Code on the Join Event page."]
            : ["2. Open your Secret Santa dashboard."]),
        ]
      : [
          "1. Open the portal link above to explore the landing page, then click Sign In to Portal with your email and default password.",
          "2. Set your own personal password when prompted.",
          ...(params.inviteCode
            ? ["3. Paste your Invite Code on the Join Event page."]
            : []),
        ];

  return [
    `🎄 *${params.eventName} — Secret Santa Invite!*`,
    "",
    `Hi ${params.fullName}, you're invited to *${params.eventName}*!`,
    "",
    `🔗 *Portal:* ${params.loginUrl}`,
    ...credentialLines,
    ...(params.inviteCode ? [`🎟️ *Invite Code:* ${params.inviteCode}`] : []),
    "",
    "*Steps:*",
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
