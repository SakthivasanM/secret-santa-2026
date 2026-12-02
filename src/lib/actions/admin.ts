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

const uuidSchema = z.string().uuid("Invalid identifier format.");
const participantDecisionSchema = z.object({
  participantId: uuidSchema,
  status: z.enum(["approved", "rejected"]),
  rejectedReason: z.string().trim().max(300).optional(),
});
const reviewSubmissionSchema = z.object({
  submissionId: uuidSchema,
  status: z.enum(["approved", "flagged"]),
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
  const admin = await requireAdminUser();

  const parsed = createEventSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    minBudgetInr: formData.get("minBudgetInr"),
    maxBudgetInr: formData.get("maxBudgetInr"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    revealAt: formData.get("revealAt"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid event fields.",
    };
  }

  // Interpret revealAt datetime-local in Asia/Kolkata (+05:30)
  const revealDate = parseTimestampInIST(parsed.data.revealAt);
  if (!revealDate) {
    return {
      ok: false,
      error: "Invalid reveal date and time.",
    };
  }
  const revealIso = revealDate.toISOString();

  const supabase = await createClient();
  const { error } = await supabase.from("events").insert({
    title: parsed.data.title,
    description: parsed.data.description || null,
    min_budget_inr: parsed.data.minBudgetInr,
    max_budget_inr: parsed.data.maxBudgetInr,
    start_date: parsed.data.startDate,
    end_date: parsed.data.endDate,
    reveal_at: revealIso,
    timezone: "Asia/Kolkata",
    status: "registration_open",
    is_active: true,
    created_by: admin.userId,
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

export async function setEventActiveAction(
  eventId: string,
  isActive: boolean
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  const supabase = await createClient();
  if (isActive) {
    // Ensure one active event at a time when switching active event
    await supabase
      .from("events")
      .update({ is_active: false })
      .neq("id", parsedId.data);
  }

  const { error } = await supabase
    .from("events")
    .update({ is_active: isActive })
    .eq("id", parsedId.data);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/events");
  revalidatePath("/admin/dashboard");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: isActive ? "Event set as active." : "Event deactivated.",
  };
}

export async function updateParticipantStatusAction(
  participantId: string,
  status: "approved" | "rejected",
  rejectedReason?: string
): Promise<SimpleActionResult> {
  const admin = await requireAdminUser();

  const parsed = participantDecisionSchema.safeParse({
    participantId,
    status,
    rejectedReason,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid participant decision.",
    };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("event_participants")
    .update({
      status: parsed.data.status,
      approved_by: admin.userId,
      approved_at:
        parsed.data.status === "approved" ? new Date().toISOString() : null,
      rejected_reason:
        parsed.data.status === "rejected"
          ? parsed.data.rejectedReason ?? null
          : null,
    })
    .eq("id", parsed.data.participantId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/participants");
  revalidatePath("/admin/allocation");
  revalidatePath("/admin/dashboard");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `Participant ${parsed.data.status === "approved" ? "approved" : "rejected"}.`,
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
    .select("assignments_generated")
    .eq("id", parsedId.data)
    .single<{ assignments_generated: boolean }>();

  if (fetchErr) {
    return { ok: false, error: fetchErr.message };
  }

  if (eventRow?.assignments_generated) {
    return {
      ok: false,
      error: "Cannot unlock participants after assignments are generated.",
    };
  }

  const { error } = await supabase
    .from("events")
    .update({
      participants_locked: locked,
      status: locked ? "locked" : "registration_open",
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
      ? "Participant list locked. Ready for Secret Santa allocation."
      : "Participant list unlocked for registrations.",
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
    dueDate: formData.get("dueDate") || null,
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
    due_date: parsed.data.dueDate || null,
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
  status: "approved" | "flagged",
  pointsAwarded: number
): Promise<SimpleActionResult> {
  const admin = await requireAdminUser();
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
      reviewed_by: admin.userId,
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
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    revealAt: formData.get("revealAt"),
    status: formData.get("status"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid settings.",
    };
  }

  const revealDate = parseTimestampInIST(parsed.data.revealAt);
  if (!revealDate) {
    return {
      ok: false,
      error: "Invalid reveal date and time.",
    };
  }
  const revealIso = revealDate.toISOString();
  const supabase = await createClient();

  const { error } = await supabase
    .from("events")
    .update({
      start_date: parsed.data.startDate,
      end_date: parsed.data.endDate,
      reveal_at: revealIso,
      status: parsed.data.status,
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
