import "server-only";

export const EVENT_TIMEZONE = "Asia/Kolkata";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CALENDAR_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_REGEX =
  /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?(Z|[+-]\d{2}(?::?\d{2})?)?$/i;

/**
 * Formats an instant into YYYY-MM-DD in Asia/Kolkata (IST).
 */
export function toISTDateString(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid Date passed to toISTDateString.");
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: EVENT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;

  if (!year || !month || !day) {
    throw new Error("Unable to format Asia/Kolkata date parts.");
  }
  return `${year}-${month}-${day}`;
}

/**
 * Validates a strict YYYY-MM-DD calendar date without silent month/day rollover.
 */
export function isValidCalendarDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  const match = CALENDAR_DATE_REGEX.exec(trimmed);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));

  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

/**
 * Parses a timestamp safely. Any timestamp without an explicit timezone offset
 * is interpreted in Asia/Kolkata (+05:30). Rejects calendar rollovers and invalid values.
 */
export function parseTimestampInIST(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (isValidCalendarDate(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00+05:30`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const match = ISO_DATETIME_REGEX.exec(trimmed);
  if (!match) return null;

  const [, datePart, hourStr, minuteStr, secondStr = "00", fracStr, tzRaw] =
    match;
  if (!isValidCalendarDate(datePart)) return null;

  const hour = Number(hourStr);
  const minute = Number(minuteStr);
  const second = Number(secondStr);
  if (hour > 23 || minute > 59 || second > 59) return null;

  let tz = "+05:30";
  if (tzRaw) {
    if (tzRaw.toUpperCase() === "Z") {
      tz = "Z";
    } else if (/^[+-]\d{2}$/.test(tzRaw)) {
      tz = `${tzRaw}:00`;
    } else if (/^[+-]\d{4}$/.test(tzRaw)) {
      tz = `${tzRaw.slice(0, 3)}:${tzRaw.slice(3)}`;
    } else {
      tz = tzRaw;
    }

    if (tz !== "Z") {
      const tzHours = Number(tz.slice(1, 3));
      const tzMins = Number(tz.slice(4, 6));
      if (tzHours > 23 || tzMins > 59) return null;
    }
  }

  const frac = fracStr ? `.${fracStr.slice(0, 3)}` : "";
  const isoString = `${datePart}T${hourStr}:${minuteStr}:${secondStr}${frac}${tz}`;
  const parsed = new Date(isoString);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

export type EventRevealEvaluation =
  | {
      status: "invalid";
      eventId: string | null;
      name: string;
      reason: string;
    }
  | {
      status: "skip";
      eventId: string;
      name: string;
      reason: string;
      todayIST: string;
      revealDateIST?: string;
    }
  | {
      status: "due";
      eventId: string;
      name: string;
      revealAtIso: string;
      todayIST: string;
      revealDateIST: string;
    };

/**
 * Evaluates a live `public.events` row for automatic cron reveal using Asia/Kolkata
 * date comparisons and strict reveal_at validation, guarding against missing/invalid data.
 */
export function evaluateEventForReveal(
  rawEvent: unknown,
  now: Date = new Date()
): EventRevealEvaluation {
  if (Number.isNaN(now.getTime())) {
    throw new Error("Invalid reference timestamp provided.");
  }

  const todayIST = toISTDateString(now);

  if (!rawEvent || typeof rawEvent !== "object" || Array.isArray(rawEvent)) {
    return {
      status: "invalid",
      eventId: null,
      name: "Unknown Event",
      reason: "Malformed event record.",
    };
  }

  const row = rawEvent as Record<string, unknown>;
  const name =
    typeof row.name === "string" && row.name.trim().length > 0
      ? row.name.trim()
      : "Untitled Event";

  if (!isValidUuid(row.id)) {
    return {
      status: "invalid",
      eventId: null,
      name,
      reason: "Missing or invalid event ID.",
    };
  }
  const eventId = row.id.trim();

  if (typeof row.event_status !== "string" || !row.event_status.trim()) {
    return {
      status: "invalid",
      eventId,
      name,
      reason: "Missing or invalid event_status.",
    };
  }

  const eventStatus = row.event_status.trim();

  if (
    eventStatus === "revealed" ||
    eventStatus === "completed" ||
    (row.revealed_at !== null && row.revealed_at !== undefined)
  ) {
    return {
      status: "skip",
      eventId,
      name,
      reason: "Event has already been revealed.",
      todayIST,
    };
  }

  if (eventStatus === "cancelled") {
    return {
      status: "skip",
      eventId,
      name,
      reason: "Event is cancelled.",
      todayIST,
    };
  }

  if (eventStatus !== "active") {
    return {
      status: "skip",
      eventId,
      name,
      reason: "Assignments have not been finalized yet.",
      todayIST,
    };
  }

  let startAtDate: Date | null = null;
  if (row.start_at !== null && row.start_at !== undefined) {
    startAtDate = parseTimestampInIST(row.start_at);
    if (!startAtDate) {
      return {
        status: "invalid",
        eventId,
        name,
        reason: "Invalid event start_at timestamp.",
      };
    }
  }

  const revealAtDate = parseTimestampInIST(row.reveal_at);
  if (!revealAtDate) {
    return {
      status: "invalid",
      eventId,
      name,
      reason: "Missing or invalid reveal_at timestamp.",
    };
  }

  if (startAtDate && revealAtDate.getTime() < startAtDate.getTime()) {
    return {
      status: "invalid",
      eventId,
      name,
      reason: "Event reveal_at precedes start_at.",
    };
  }

  const revealDateIST = toISTDateString(revealAtDate);

  if (todayIST < revealDateIST || now.getTime() < revealAtDate.getTime()) {
    return {
      status: "skip",
      eventId,
      name,
      reason: "Event reveal_at timestamp has not passed yet.",
      todayIST,
      revealDateIST,
    };
  }

  return {
    status: "due",
    eventId,
    name,
    revealAtIso: revealAtDate.toISOString(),
    todayIST,
    revealDateIST,
  };
}
