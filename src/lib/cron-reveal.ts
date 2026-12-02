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
      title: string;
      reason: string;
    }
  | {
      status: "skip";
      eventId: string;
      title: string;
      reason: string;
      todayIST: string;
      revealDateIST?: string;
    }
  | {
      status: "due";
      eventId: string;
      title: string;
      revealAtIso: string;
      todayIST: string;
      revealDateIST: string;
    };

/**
 * Evaluates an event row for automatic cron reveal using Asia/Kolkata dates
 * and strict reveal_at timestamp comparison, while guarding against missing/invalid data.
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
      title: "Unknown Event",
      reason: "Malformed event record.",
    };
  }

  const row = rawEvent as Record<string, unknown>;
  const title =
    typeof row.title === "string" && row.title.trim().length > 0
      ? row.title.trim()
      : "Untitled Event";

  if (!isValidUuid(row.id)) {
    return {
      status: "invalid",
      eventId: null,
      title,
      reason: "Missing or invalid event ID.",
    };
  }
  const eventId = row.id.trim();

  if (typeof row.is_active !== "boolean") {
    return {
      status: "invalid",
      eventId,
      title,
      reason: "Missing or invalid is_active flag.",
    };
  }

  if (!row.is_active) {
    return {
      status: "skip",
      eventId,
      title,
      reason: "Event is not active.",
      todayIST,
    };
  }

  if (typeof row.is_revealed !== "boolean") {
    return {
      status: "invalid",
      eventId,
      title,
      reason: "Missing or invalid is_revealed flag.",
    };
  }

  if (row.is_revealed) {
    return {
      status: "skip",
      eventId,
      title,
      reason: "Event has already been revealed.",
      todayIST,
    };
  }

  if (typeof row.assignments_generated !== "boolean") {
    return {
      status: "invalid",
      eventId,
      title,
      reason: "Missing or invalid assignments_generated flag.",
    };
  }

  if (!row.assignments_generated) {
    return {
      status: "skip",
      eventId,
      title,
      reason: "Assignments have not been generated yet.",
      todayIST,
    };
  }

  if (!isValidCalendarDate(row.start_date) || !isValidCalendarDate(row.end_date)) {
    return {
      status: "invalid",
      eventId,
      title,
      reason: "Missing or invalid event start_date or end_date.",
    };
  }

  const startDate = row.start_date.trim();
  const endDate = row.end_date.trim();
  if (endDate < startDate) {
    return {
      status: "invalid",
      eventId,
      title,
      reason: "Event end_date precedes start_date.",
    };
  }

  const revealAtDate = parseTimestampInIST(row.reveal_at);
  if (!revealAtDate) {
    return {
      status: "invalid",
      eventId,
      title,
      reason: "Missing or invalid reveal_at timestamp.",
    };
  }

  const revealDateIST = toISTDateString(revealAtDate);

  // Enforce both Asia/Kolkata date comparison and exact reveal_at instant check.
  if (todayIST < revealDateIST || now.getTime() < revealAtDate.getTime()) {
    return {
      status: "skip",
      eventId,
      title,
      reason: "Event reveal_at timestamp has not passed yet.",
      todayIST,
      revealDateIST,
    };
  }

  return {
    status: "due",
    eventId,
    title,
    revealAtIso: revealAtDate.toISOString(),
    todayIST,
    revealDateIST,
  };
}
