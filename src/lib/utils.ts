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
  avatarUrl: string | null | undefined,
  fullName: string | null | undefined
): string {
  const trimmed = avatarUrl?.trim();
  if (trimmed) return trimmed;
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
