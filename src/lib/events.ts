import type { EventParticipant, SecretSantaEvent } from "@/lib/types/database";

export const ADMIN_EVENT_COOKIE = "ss_admin_event_id";
export const PARTICIPANT_EVENT_COOKIE = "ss_participant_event_id";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidEventUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

export function resolveSelectedEvent(
  events: SecretSantaEvent[],
  preferredEventId?: string | null
): SecretSantaEvent | null {
  if (events.length === 0) return null;
  if (isValidEventUuid(preferredEventId)) {
    const normalized = preferredEventId.trim();
    const matched = events.find((ev) => ev.id === normalized);
    if (matched) return matched;
  }
  return events[0] ?? null;
}

export interface ParticipantEventMembership {
  event: SecretSantaEvent;
  participant: EventParticipant;
}

const APPROVAL_PRIORITY: Record<EventParticipant["approval_status"], number> = {
  approved: 0,
  pending: 1,
  rejected: 2,
};

export function resolveParticipantMembership(
  memberships: ParticipantEventMembership[],
  preferredEventId?: string | null
): ParticipantEventMembership | null {
  if (memberships.length === 0) return null;

  if (isValidEventUuid(preferredEventId)) {
    const normalized = preferredEventId.trim();
    const matched = memberships.find((m) => m.event.id === normalized);
    if (matched) return matched;
  }

  const sorted = [...memberships].sort((a, b) => {
    const statusDiff =
      APPROVAL_PRIORITY[a.participant.approval_status] -
      APPROVAL_PRIORITY[b.participant.approval_status];
    if (statusDiff !== 0) return statusDiff;
    return (
      Date.parse(b.participant.joined_at) - Date.parse(a.participant.joined_at)
    );
  });

  return sorted[0] ?? null;
}
