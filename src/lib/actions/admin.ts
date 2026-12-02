"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminUser } from "@/lib/auth";
import { parseTimestampInIST } from "@/lib/cron-reveal";
import { createClient } from "@/lib/supabase/server";
import {
  createEventSchema,
  updateRevealSettingsSchema,
} from "@/lib/validations/event";
import { challengeFormSchema } from "@/lib/validations/challenge";
import type { EventStatus } from "@/lib/types/database";

const uuidSchema = z.string().uuid("Invalid identifier format.");
const participantDecisionSchema = z.object({
  participantId: uuidSchema,
  status: z.enum(["approved", "rejected"]),
});
const reviewSubmissionSchema = z.object({
  submissionId: uuidSchema,
  status: z.enum(["approved", "rejected"]),
  pointsAwarded: z.number().int().min(0).max(500),
});

export interface SimpleActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

export async function createEventAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  await requireAdminUser();

  const parsed = createEventSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    minBudgetInr: formData.get("minBudgetInr"),
    maxBudgetInr: formData.get("maxBudgetInr"),
    startAt: formData.get("startAt"),
    revealAt: formData.get("revealAt"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid event fields.",
    };
  }

  const startDate = parseTimestampInIST(parsed.data.startAt);
  const revealDate = parseTimestampInIST(parsed.data.revealAt);
  if (!startDate || !revealDate) {
    return {
      ok: false,
      error: "Invalid start or reveal date and time.",
    };
  }

  if (revealDate.getTime() <= startDate.getTime()) {
    return {
      ok: false,
      error: "Reveal time must be after the event start time.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("events").insert({
    name: parsed.data.name,
    description: parsed.data.description || null,
    gift_budget_min: parsed.data.minBudgetInr,
    gift_budget_max: parsed.data.maxBudgetInr,
    registration_open: true,
    event_status: "registration",
    start_at: startDate.toISOString(),
    reveal_at: revealDate.toISOString(),
    timezone: "Asia/Kolkata",
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/events");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/challenges");
  return {
    ok: true,
    message: "Event created and 5 default daily challenges seeded!",
  };
}

export async function updateEventRegistrationAction(
  eventId: string,
  registrationOpen: boolean,
  nextStatus?: EventStatus
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  const supabase = await createClient();
  const updatePayload: {
    registration_open: boolean;
    event_status?: EventStatus;
  } = {
    registration_open: registrationOpen,
  };
  if (nextStatus) {
    updatePayload.event_status = nextStatus;
  }

  const { error } = await supabase
    .from("events")
    .update(updatePayload)
    .eq("id", parsedId.data);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/events");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/allocation");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: registrationOpen
      ? "Event registration opened."
      : "Event registration closed.",
  };
}

export async function updateParticipantStatusAction(
  participantId: string,
  status: "approved" | "rejected"
): Promise<SimpleActionResult> {
  await requireAdminUser();

  const parsed = participantDecisionSchema.safeParse({
    participantId,
    status,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid participant decision.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_update_participant_status", {
    p_participant_id: parsed.data.participantId,
    p_status: parsed.data.status,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const result = data as { ok?: boolean; error?: string } | null;
  if (!result?.ok) {
    return {
      ok: false,
      error: result?.error || "Failed to update participant status.",
    };
  }

  revalidatePath("/admin/participants");
  revalidatePath("/admin/allocation");
  revalidatePath("/admin/dashboard");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `Participant ${parsed.data.status}.`,
  };
}

export async function toggleParticipantsLockAction(
  eventId: string,
  locked: boolean
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  const supabase = await createClient();
  const { data: eventRow, error: fetchErr } = await supabase
    .from("events")
    .select("event_status")
    .eq("id", parsedId.data)
    .single<{ event_status: EventStatus }>();

  if (fetchErr) {
    return { ok: false, error: fetchErr.message };
  }

  if (
    eventRow?.event_status === "active" ||
    eventRow?.event_status === "revealed" ||
    eventRow?.event_status === "completed"
  ) {
    return {
      ok: false,
      error: "Cannot unlock registration after Secret Santa assignments are generated.",
    };
  }

  const { error } = await supabase
    .from("events")
    .update({
      registration_open: !locked,
      event_status: locked ? "allocation" : "registration",
    })
    .eq("id", parsedId.data);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/allocation");
  revalidatePath("/admin/events");
  revalidatePath("/admin/participants");
  revalidatePath("/admin/dashboard");
  return {
    ok: true,
    message: locked
      ? "Registration locked. Ready for Secret Santa allocation."
      : "Registration reopened for team members.",
  };
}

export async function generateAssignmentsAction(
  eventId: string
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    "generate_secret_santa_assignments",
    { p_event_id: parsedId.data }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  const result = data as {
    ok: boolean;
    error?: string;
    message?: string;
  };

  if (!result?.ok) {
    return {
      ok: false,
      error: result?.error || "Failed to generate Secret Santa assignments.",
    };
  }

  revalidatePath("/admin/allocation");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/events");
  revalidatePath("/dashboard");
  revalidatePath("/my-secret-santa");
  return {
    ok: true,
    message:
      result.message ||
      "Secret Santa assignments generated! Pairings remain strictly hidden.",
  };
}

export async function upsertChallengeAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  await requireAdminUser();

  const challengeId = formData.get("challengeId") as string | null;
  const parsed = challengeFormSchema.safeParse({
    eventId: formData.get("eventId"),
    dayNumber: formData.get("dayNumber"),
    title: formData.get("title"),
    description: formData.get("description"),
    points: formData.get("points"),
    isActive: formData.get("isActive") === "true",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid challenge details.",
    };
  }

  const supabase = await createClient();
  const payload = {
    event_id: parsed.data.eventId,
    day_number: parsed.data.dayNumber,
    title: parsed.data.title,
    description: parsed.data.description,
    points: parsed.data.points,
    is_active: parsed.data.isActive,
  };

  const { error } = challengeId
    ? await supabase.from("challenges").update(payload).eq("id", challengeId)
    : await supabase.from("challenges").insert(payload);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/challenges");
  revalidatePath("/challenges");
  return {
    ok: true,
    message: challengeId ? "Challenge updated." : "Challenge created.",
  };
}

export async function toggleChallengeActiveAction(
  challengeId: string,
  isActive: boolean
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(challengeId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid challenge ID." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("challenges")
    .update({ is_active: isActive })
    .eq("id", parsedId.data);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/challenges");
  revalidatePath("/challenges");
  return {
    ok: true,
    message: isActive ? "Challenge activated." : "Challenge deactivated.",
  };
}

export async function reviewSubmissionAction(
  submissionId: string,
  status: "approved" | "rejected",
  pointsAwarded: number
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsed = reviewSubmissionSchema.safeParse({
    submissionId,
    status,
    pointsAwarded,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid review payload.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("challenge_submissions")
    .update({
      status: parsed.data.status,
      points_awarded:
        parsed.data.status === "approved" ? parsed.data.pointsAwarded : 0,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.submissionId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/challenges");
  revalidatePath("/challenges");
  revalidatePath("/dashboard");
  return { ok: true, message: `Submission marked as ${status}.` };
}

export async function updateRevealSettingsAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  await requireAdminUser();

  const parsed = updateRevealSettingsSchema.safeParse({
    eventId: formData.get("eventId"),
    startAt: formData.get("startAt"),
    revealAt: formData.get("revealAt"),
    registrationOpen: formData.get("registrationOpen") === "true",
    eventStatus: formData.get("eventStatus"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid settings.",
    };
  }

  const startDate = parseTimestampInIST(parsed.data.startAt);
  const revealDate = parseTimestampInIST(parsed.data.revealAt);
  if (!startDate || !revealDate) {
    return {
      ok: false,
      error: "Invalid start or reveal date and time.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("events")
    .update({
      start_at: startDate.toISOString(),
      reveal_at: revealDate.toISOString(),
      registration_open: parsed.data.registrationOpen,
      event_status: parsed.data.eventStatus,
    })
    .eq("id", parsed.data.eventId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/settings");
  revalidatePath("/admin/events");
  revalidatePath("/reveal");
  revalidatePath("/dashboard");
  return { ok: true, message: "Event schedule and reveal time updated (IST)." };
}

export async function triggerManualRevealAction(
  eventId: string,
  force: boolean
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reveal_event_santa", {
    p_event_id: parsedId.data,
    p_force: Boolean(force),
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const res = data as { ok: boolean; error?: string; already_revealed?: boolean };
  if (!res?.ok) {
    return { ok: false, error: res?.error || "Reveal could not be triggered." };
  }

  revalidatePath("/admin/settings");
  revalidatePath("/admin/dashboard");
  revalidatePath("/reveal");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: res.already_revealed
      ? "Event was already revealed."
      : "Secret Santa reveal is now LIVE for all participants!",
  };
}
