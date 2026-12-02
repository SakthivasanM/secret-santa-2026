import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import {
  ADMIN_EVENT_COOKIE,
  PARTICIPANT_EVENT_COOKIE,
  resolveParticipantMembership,
  resolveSelectedEvent,
  type ParticipantEventMembership,
} from "@/lib/events";
import type {
  EventParticipant,
  Profile,
  SecretSantaEvent,
} from "@/lib/types/database";

export interface SessionContext {
  configured: boolean;
  userId: string | null;
  email: string | null;
  mustChangePassword: boolean;
  profile: Profile | null;
  profileError: string | null;
}

export async function getSessionContext(): Promise<SessionContext> {
  await connection();
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      userId: null,
      email: null,
      mustChangePassword: false,
      profile: null,
      profileError: null,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      configured: true,
      userId: null,
      email: null,
      mustChangePassword: false,
      profile: null,
      profileError: null,
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle<Profile>();

  return {
    configured: true,
    userId: user.id,
    email: user.email ?? null,
    mustChangePassword: user.user_metadata?.must_change_password === true,
    profile: profile ?? null,
    profileError: profileError?.message ?? null,
  };
}

export async function requireAuthenticatedUser(): Promise<{
  userId: string;
  email: string;
  mustChangePassword: boolean;
  profile: Profile;
}> {
  const ctx = await getSessionContext();
  if (!ctx.configured) {
    redirect("/login?error=supabase_unconfigured");
  }
  if (!ctx.userId) {
    redirect("/login");
  }
  if (!ctx.profile) {
    redirect("/login?error=profile_unavailable");
  }
  return {
    userId: ctx.userId,
    email: ctx.email ?? "",
    mustChangePassword: ctx.mustChangePassword,
    profile: ctx.profile,
  };
}

export async function requireAdminUser(): Promise<{
  userId: string;
  email: string;
  profile: Profile;
}> {
  const auth = await requireAuthenticatedUser();
  if (auth.profile.role !== "admin") {
    redirect("/dashboard?error=forbidden");
  }
  return auth;
}

export async function getAllActiveEvents(): Promise<SecretSantaEvent[]> {
  await connection();
  if (!isSupabaseConfigured()) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .neq("event_status", "cancelled")
    .order("created_at", { ascending: false })
    .returns<SecretSantaEvent[]>();

  if (error) {
    console.error("getAllActiveEvents failed:", error.message);
    return [];
  }

  return data ?? [];
}

export async function getActiveEvent(): Promise<SecretSantaEvent | null> {
  const events = await getAllActiveEvents();
  return events[0] ?? null;
}

export async function getAdminSelectedEvent(
  preferredEventId?: string | null
): Promise<{
  selectedEvent: SecretSantaEvent | null;
  events: SecretSantaEvent[];
}> {
  const events = await getAllActiveEvents();
  let targetId = preferredEventId ?? null;
  if (!targetId) {
    const cookieStore = await cookies();
    targetId = cookieStore.get(ADMIN_EVENT_COOKIE)?.value ?? null;
  }
  return {
    selectedEvent: resolveSelectedEvent(events, targetId),
    events,
  };
}

export async function getParticipantEventContext(
  userId: string,
  preferredEventId?: string | null
): Promise<{
  activeEvent: SecretSantaEvent | null;
  participant: EventParticipant | null;
  memberships: ParticipantEventMembership[];
  openEvents: SecretSantaEvent[];
}> {
  const events = await getAllActiveEvents();
  const openEvents = events.filter(
    (ev) => ev.registration_open && ev.event_status === "registration"
  );

  if (events.length === 0) {
    return {
      activeEvent: null,
      participant: null,
      memberships: [],
      openEvents: [],
    };
  }

  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("event_participants")
    .select("*")
    .eq("user_id", userId)
    .returns<EventParticipant[]>();

  if (error) {
    console.error("getParticipantEventContext failed:", error.message);
  }

  const eventById = new Map(events.map((ev) => [ev.id, ev]));
  const memberships: ParticipantEventMembership[] = [];
  for (const row of rows ?? []) {
    const event = eventById.get(row.event_id);
    if (event) {
      memberships.push({ event, participant: row });
    }
  }

  let targetId = preferredEventId ?? null;
  if (!targetId) {
    const cookieStore = await cookies();
    targetId = cookieStore.get(PARTICIPANT_EVENT_COOKIE)?.value ?? null;
  }

  const resolved = resolveParticipantMembership(memberships, targetId);
  if (resolved) {
    return {
      activeEvent: resolved.event,
      participant: resolved.participant,
      memberships,
      openEvents,
    };
  }

  return {
    activeEvent: resolveSelectedEvent(openEvents, targetId) ?? events[0] ?? null,
    participant: null,
    memberships,
    openEvents,
  };
}

export async function getParticipantRecord(
  eventId: string,
  userId: string
): Promise<EventParticipant | null> {
  await connection();
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("event_participants")
    .select("*")
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .maybeSingle<EventParticipant>();

  if (error) {
    console.error("getParticipantRecord failed:", error.message);
    return null;
  }

  return data ?? null;
}
