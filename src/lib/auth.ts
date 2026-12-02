import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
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

export async function getActiveEvent(): Promise<SecretSantaEvent | null> {
  await connection();
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .select("*")
    .neq("event_status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<SecretSantaEvent>();

  if (error) {
    console.error("getActiveEvent failed:", error.message);
    return null;
  }

  return data ?? null;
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
