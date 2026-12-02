"use server";

import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminUser } from "@/lib/auth";
import { parseTimestampInIST } from "@/lib/cron-reveal";
import { getSupabaseSecretKey } from "@/lib/env";
import { getServerAppUrl } from "@/lib/server-url";
import { ADMIN_EVENT_COOKIE } from "@/lib/events";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import {
  reshuffleAdminAssignments,
  saveAdminAssignments,
} from "@/lib/admin-assignments";
import {
  getSmtpConfig,
  sendParticipantWelcomeEmailDetailed,
} from "@/lib/email";
import {
  computeInviteCodeExpiry,
  deriveFirstNameFromEmail,
} from "@/lib/utils";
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
const bulkParticipantDecisionSchema = z.object({
  participantIds: z.array(uuidSchema).min(1, "Select at least one participant.").max(200),
  status: z.enum(["approved", "rejected"]),
});
const reviewSubmissionSchema = z.object({
  submissionId: uuidSchema,
  status: z.enum(["approved", "rejected"]),
  pointsAwarded: z.number().int().min(0).max(500),
});
const updateAssignmentsSchema = z.object({
  eventId: uuidSchema,
  pairs: z
    .array(
      z.object({
        santaId: uuidSchema,
        recipientId: uuidSchema,
      })
    )
    .min(2, "At least 2 pairings are required."),
});

const adminCreateParticipantsSchema = z.object({
  eventId: uuidSchema,
  defaultPassword: z
    .string()
    .min(8, "Default password must be at least 8 characters.")
    .regex(/[0-9]/, "Default password must include at least one number."),
  generateInviteTickets: z.boolean().optional(),
  inviteMode: z.enum(["unique", "shared", "none"]).optional(),
  sharedInviteCode: z
    .string()
    .trim()
    .max(40, "Invalid shared invite code format.")
    .optional(),
  entries: z
    .array(
      z.object({
        email: z.string().trim().email("Enter a valid email address."),
        fullName: z.string().trim().max(80).optional(),
      })
    )
    .min(1, "Add at least one participant email.")
    .max(30, "Create at most 30 participants per batch."),
});

export interface CreatedParticipantEntry {
  email: string;
  fullName: string;
  password: string;
  inviteCode: string | null;
  existingAccount?: boolean;
  mailSent: boolean;
  mailError?: string;
  ok: boolean;
  error?: string;
}

export interface CreateParticipantsResult {
  ok: boolean;
  error?: string;
  warning?: string;
  message?: string;
  loginUrl?: string;
  eventName?: string;
  results?: CreatedParticipantEntry[];
}

export interface SimpleActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

export async function selectAdminEventAction(
  eventId: string
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  const supabase = await createClient();
  const { data: ev, error } = await supabase
    .from("events")
    .select("id")
    .eq("id", parsedId.data)
    .neq("event_status", "cancelled")
    .maybeSingle<{ id: string }>();

  if (error || !ev) {
    return { ok: false, error: error?.message || "Event not found." };
  }

  const cookieStore = await cookies();
  cookieStore.set(ADMIN_EVENT_COOKIE, ev.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath("/admin", "layout");
  return { ok: true };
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
  const { data: createdEvent, error } = await supabase
    .from("events")
    .insert({
      name: parsed.data.name,
      description: parsed.data.description || null,
      gift_budget_min: parsed.data.minBudgetInr,
      gift_budget_max: parsed.data.maxBudgetInr,
      registration_open: true,
      event_status: "registration",
      start_at: startDate.toISOString(),
      reveal_at: revealDate.toISOString(),
      timezone: "Asia/Kolkata",
    })
    .select("id")
    .single<{ id: string }>();

  if (error) {
    return { ok: false, error: error.message };
  }

  if (createdEvent?.id) {
    const cookieStore = await cookies();
    cookieStore.set(ADMIN_EVENT_COOKIE, createdEvent.id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }

  revalidatePath("/admin", "layout");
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

function revalidateParticipantViews() {
  revalidatePath("/admin/participants");
  revalidatePath("/admin/allocation");
  revalidatePath("/admin/dashboard");
  revalidatePath("/dashboard");
}

async function applyParticipantStatus(
  supabase: Awaited<ReturnType<typeof createClient>>,
  participantId: string,
  status: "approved" | "rejected"
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await supabase.rpc("admin_update_participant_status", {
    p_participant_id: participantId,
    p_status: status,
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

  return { ok: true };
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
  const outcome = await applyParticipantStatus(
    supabase,
    parsed.data.participantId,
    parsed.data.status
  );

  if (!outcome.ok) {
    return { ok: false, error: outcome.error };
  }

  revalidateParticipantViews();
  return {
    ok: true,
    message: `Participant ${parsed.data.status}.`,
  };
}

export async function bulkUpdateParticipantStatusAction(
  participantIds: string[],
  status: "approved" | "rejected"
): Promise<SimpleActionResult> {
  await requireAdminUser();

  const uniqueIds = Array.from(new Set(participantIds));
  const parsed = bulkParticipantDecisionSchema.safeParse({
    participantIds: uniqueIds,
    status,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid bulk participant decision.",
    };
  }

  const supabase = await createClient();
  const outcomes = await Promise.all(
    parsed.data.participantIds.map((id) =>
      applyParticipantStatus(supabase, id, parsed.data.status)
    )
  );

  const succeeded = outcomes.filter((o) => o.ok).length;
  const failed = outcomes.filter((o) => !o.ok);

  if (succeeded === 0) {
    return {
      ok: false,
      error: failed[0]?.error || "Failed to update selected participants.",
    };
  }

  revalidateParticipantViews();
  const label = succeeded === 1 ? "participant" : "participants";
  return {
    ok: true,
    message:
      failed.length > 0
        ? `${succeeded} ${label} ${parsed.data.status}; ${failed.length} failed.`
        : `${succeeded} ${label} ${parsed.data.status}.`,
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

function revalidateAssignmentViews() {
  revalidatePath("/admin/allocation");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/events");
  revalidatePath("/dashboard");
  revalidatePath("/my-secret-santa");
  revalidatePath("/gifts");
  revalidatePath("/messages");
  revalidatePath("/reveal");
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

  revalidateAssignmentViews();
  return {
    ok: true,
    message: result.message || "Secret Santa assignments generated!",
  };
}

export async function updateAssignmentsAction(
  eventId: string,
  pairs: Array<{ santaId: string; recipientId: string }>
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsed = updateAssignmentsSchema.safeParse({ eventId, pairs });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid Secret Santa pairings.",
    };
  }

  const result = await saveAdminAssignments(
    parsed.data.eventId,
    parsed.data.pairs
  );
  if (!result.ok) {
    return {
      ok: false,
      error: result.error || "Failed to update Secret Santa pairings.",
    };
  }

  revalidateAssignmentViews();
  return {
    ok: true,
    message: result.message || "Secret Santa pairings updated.",
  };
}

export async function reshuffleAssignmentsAction(
  eventId: string
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  const result = await reshuffleAdminAssignments(parsedId.data);
  if (!result.ok) {
    return {
      ok: false,
      error: result.error || "Failed to reshuffle Secret Santa pairings.",
    };
  }

  revalidateAssignmentViews();
  return {
    ok: true,
    message: result.message || "Secret Santa pairings reshuffled.",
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

export async function adminCreateParticipantsAction(input: {
  eventId: string;
  defaultPassword: string;
  generateInviteTickets?: boolean;
  inviteMode?: "unique" | "shared" | "none";
  sharedInviteCode?: string;
  entries: Array<{ email: string; fullName?: string }>;
}): Promise<CreateParticipantsResult> {
  await requireAdminUser();

  if (!getSupabaseSecretKey()) {
    return {
      ok: false,
      error: "Server service key is not configured for creating user accounts.",
    };
  }

  const dedupedMap = new Map<string, { email: string; fullName?: string }>();
  for (const item of input.entries) {
    const normalizedEmail = item.email.trim().toLowerCase();
    if (!normalizedEmail) continue;
    if (!dedupedMap.has(normalizedEmail)) {
      dedupedMap.set(normalizedEmail, {
        email: normalizedEmail,
        fullName: item.fullName?.trim() || undefined,
      });
    }
  }

  const resolvedMode: "unique" | "shared" | "none" =
    input.inviteMode ??
    (input.generateInviteTickets === false ? "none" : "unique");

  const parsed = adminCreateParticipantsSchema.safeParse({
    eventId: input.eventId,
    defaultPassword: input.defaultPassword,
    generateInviteTickets: input.generateInviteTickets,
    inviteMode: resolvedMode,
    sharedInviteCode: input.sharedInviteCode,
    entries: Array.from(dedupedMap.values()),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid participant details.",
    };
  }

  const supabase = await createClient();
  const { data: eventRow, error: eventErr } = await supabase
    .from("events")
    .select("id, name, start_at, registration_open, event_status")
    .eq("id", parsed.data.eventId)
    .single<{
      id: string;
      name: string;
      start_at: string | null;
      registration_open: boolean;
      event_status: EventStatus;
    }>();

  if (eventErr || !eventRow) {
    return {
      ok: false,
      error: eventErr?.message || "Selected event not found.",
    };
  }

  let inviteCodes: string[] = [];
  let sharedCodeNormalized: string | null = null;
  let warning: string | undefined;

  if (resolvedMode === "shared") {
    if (!eventRow.registration_open || eventRow.event_status !== "registration") {
      return {
        ok: false,
        error:
          "Event registration is closed, so invite tickets cannot be redeemed for this event right now.",
      };
    }

    const rawShared = (parsed.data.sharedInviteCode ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9-]{8,40}$/.test(rawShared)) {
      return {
        ok: false,
        error:
          "Enter a valid team invite code (8–40 letters, numbers, or hyphens) for this event.",
      };
    }

    const codeHash = createHash("sha256").update(rawShared, "utf8").digest("hex");
    const { data: matchedCode, error: codeCheckErr } = await supabase
      .from("invitation_codes")
      .select("id, event_id, is_active, max_uses, used_count, expires_at")
      .eq("code_hash", codeHash)
      .maybeSingle<{
        id: string;
        event_id: string;
        is_active: boolean;
        max_uses: number;
        used_count: number;
        expires_at: string | null;
      }>();

    if (codeCheckErr) {
      return {
        ok: false,
        error: `Unable to verify team invite code (${codeCheckErr.message}).`,
      };
    }

    if (!matchedCode) {
      return {
        ok: false,
        error: `Invite code "${rawShared}" was not found. Generate a Shared Team Invite Code on Invitation Codes first and paste that generated code here—or select "Unique ticket per user" to auto-generate codes automatically.`,
      };
    }

    if (matchedCode.event_id !== parsed.data.eventId) {
      return {
        ok: false,
        error: `That invite code belongs to a different event, not "${eventRow.name}". Select the matching Target Event above or generate a code for "${eventRow.name}" on Invitation Codes.`,
      };
    }

    if (!matchedCode.is_active) {
      return {
        ok: false,
        error: "That team invite code is currently disabled.",
      };
    }

    if (
      matchedCode.expires_at &&
      new Date(matchedCode.expires_at).getTime() <= Date.now()
    ) {
      return {
        ok: false,
        error: "That team invite code has expired.",
      };
    }

    const remainingUses = matchedCode.max_uses - matchedCode.used_count;
    if (remainingUses < parsed.data.entries.length) {
      return {
        ok: false,
        error: `That invite code only has ${Math.max(0, remainingUses)} remaining use(s), but you entered ${parsed.data.entries.length} participant(s). Generate a shared team code with higher max uses on Invitation Codes.`,
      };
    }

    sharedCodeNormalized = rawShared;
  } else if (resolvedMode === "unique") {
    if (!eventRow.registration_open || eventRow.event_status !== "registration") {
      return {
        ok: false,
        error:
          "Event registration is closed, so invite tickets cannot be generated. Open registration in Event Management (or select 'No invite ticket') and try again.",
      };
    }

    const expiresAtIso = computeInviteCodeExpiry(eventRow.start_at);
    const { data: codeRows, error: codeErr } = await supabase.rpc(
      "generate_invitation_codes",
      {
        p_event_id: parsed.data.eventId,
        p_count: parsed.data.entries.length,
        p_expires_at: expiresAtIso,
      }
    );

    if (codeErr) {
      const msg = codeErr.message || "Unknown RPC error";
      const isPastStartErr =
        msg.toLowerCase().includes("invalid invitation expiry date") &&
        Boolean(eventRow.start_at) &&
        new Date(eventRow.start_at as string).getTime() <= Date.now();

      return {
        ok: false,
        error: isPastStartErr
          ? "Invite tickets could not be generated because the event Start Date & Time has already passed. Update Start Date & Time to a future date in Event Management (or run migration 0011_allow_invite_codes_after_start_when_open.sql in Supabase) and try again."
          : `Invite tickets could not be generated (${msg}). No accounts were created and no emails were sent.`,
      };
    }

    inviteCodes = Array.isArray(codeRows)
      ? codeRows
          .map((row: { invitation_code?: string | null }) =>
            typeof row?.invitation_code === "string"
              ? row.invitation_code.trim()
              : ""
          )
          .filter((code) => code.length > 0)
      : [];

    if (inviteCodes.length < parsed.data.entries.length) {
      return {
        ok: false,
        error:
          "Invite tickets could not be generated for every participant. No accounts were created and no emails were sent.",
      };
    }
  }

  const adminClient = createServiceRoleClient();
  const loginUrl = `${await getServerAppUrl()}/join-event`;
  const results: CreatedParticipantEntry[] = new Array(parsed.data.entries.length);
  const smtpConfig = getSmtpConfig();
  let existingUsersByEmail: Map<string, string> | null = null;

  async function findExistingUserIdByEmail(email: string): Promise<string | null> {
    if (!existingUsersByEmail) {
      existingUsersByEmail = new Map<string, string>();
      const { data: usersData } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      for (const u of usersData?.users ?? []) {
        if (u.email) {
          existingUsersByEmail.set(u.email.trim().toLowerCase(), u.id);
        }
      }
    }
    return existingUsersByEmail.get(email.toLowerCase()) ?? null;
  }

  const pendingMails: Array<{
    resultIndex: number;
    fullName: string;
    email: string;
    password: string;
    inviteCode: string | null;
    existingAccount: boolean;
  }> = [];

  for (let i = 0; i < parsed.data.entries.length; i++) {
    const entry = parsed.data.entries[i];
    const fullName =
      entry.fullName && entry.fullName.length >= 2
        ? entry.fullName
        : deriveFirstNameFromEmail(entry.email);
    const inviteCode =
      resolvedMode === "shared"
        ? sharedCodeNormalized
        : resolvedMode === "unique"
        ? inviteCodes[i] ?? null
        : null;

    const { data: created, error: createErr } =
      await adminClient.auth.admin.createUser({
        email: entry.email,
        password: parsed.data.defaultPassword,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          display_name: fullName,
          must_change_password: true,
        },
      });

    let existingAccount = false;
    if (createErr || !created.user) {
      const errMsg = createErr?.message?.toLowerCase() ?? "";
      const looksLikeAlreadyExists =
        errMsg.includes("already") || errMsg.includes("registered");
      const existingUserId = looksLikeAlreadyExists
        ? await findExistingUserIdByEmail(entry.email)
        : null;

      if (!existingUserId) {
        results[i] = {
          email: entry.email,
          fullName,
          password: parsed.data.defaultPassword,
          inviteCode,
          mailSent: false,
          ok: false,
          error: createErr?.message || "Failed to create account.",
        };
        continue;
      }
      existingAccount = true;
    } else {
      await adminClient
        .from("profiles")
        .update({ display_name: fullName })
        .eq("id", created.user.id);
    }

    pendingMails.push({
      resultIndex: i,
      fullName,
      email: entry.email,
      password: existingAccount ? "" : parsed.data.defaultPassword,
      inviteCode,
      existingAccount,
    });
  }

  // Send invite emails in small concurrent chunks so production batches finish well inside serverless timeouts.
  const MAIL_CONCURRENCY = 4;
  for (let start = 0; start < pendingMails.length; start += MAIL_CONCURRENCY) {
    const chunk = pendingMails.slice(start, start + MAIL_CONCURRENCY);
    await Promise.all(
      chunk.map(async (item) => {
        const mailOutcome = await sendParticipantWelcomeEmailDetailed(
          {
            toEmail: item.email,
            fullName: item.fullName,
            defaultPassword: item.password,
            inviteCode: item.inviteCode,
            loginUrl,
            eventName: eventRow.name,
            existingAccount: item.existingAccount,
          },
          { config: smtpConfig }
        );

        results[item.resultIndex] = {
          email: item.email,
          fullName: item.fullName,
          password: item.password,
          inviteCode: item.inviteCode,
          existingAccount: item.existingAccount,
          mailSent: mailOutcome.ok,
          mailError: mailOutcome.error,
          ok: true,
        };
      })
    );
  }

  const createdCount = results.filter((r) => r.ok).length;
  const failedCount = results.length - createdCount;
  const unsentEntry = results.find((r) => r.ok && !r.mailSent);

  if (unsentEntry) {
    warning = !smtpConfig
      ? "Accounts were prepared, but automatic email is disabled because SMTP_USER and SMTP_PASS are not set on this server. Use 'Send Mail' or 'Copy Mail' below."
      : `Accounts were prepared, but automatic email delivery failed (${unsentEntry.mailError || "SMTP error"}). Check your SMTP_USER / Gmail App Password (16 chars) and use 'Send Mail' or 'Copy Mail' below.`;
  }

  revalidatePath("/admin/participants");
  revalidatePath("/admin/invitations");
  revalidatePath("/admin/dashboard");

  if (createdCount === 0) {
    return {
      ok: false,
      error: results[0]?.error || "Could not create any participant accounts.",
      warning,
      results,
    };
  }

  const label = createdCount === 1 ? "participant" : "participants";
  const inviteSuffix =
    resolvedMode === "shared"
      ? " and shared team invite code"
      : inviteCodes.length > 0
      ? " and unique invite tickets"
      : "";
  return {
    ok: true,
    warning,
    loginUrl,
    eventName: eventRow.name,
    results,
    message:
      failedCount > 0
        ? `Prepared ${createdCount} ${label} for ${eventRow.name}; ${failedCount} failed.`
        : `Prepared ${createdCount} ${label} for ${eventRow.name}${inviteSuffix}.`,
  };
}

const resendInviteSchema = z.object({
  toEmail: z.string().trim().email("Enter a valid recipient email."),
  fullName: z.string().trim().min(1).max(80),
  defaultPassword: z.string().max(128),
  inviteCode: z.string().trim().max(40).nullable(),
  eventName: z.string().trim().min(1).max(120),
  existingAccount: z.boolean().optional(),
});

export async function adminResendParticipantInviteAction(input: {
  toEmail: string;
  fullName: string;
  defaultPassword: string;
  inviteCode: string | null;
  eventName: string;
  existingAccount?: boolean;
}): Promise<{ ok: boolean; error?: string; message?: string }> {
  await requireAdminUser();

  const parsed = resendInviteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid email details.",
    };
  }

  const loginUrl = `${await getServerAppUrl()}/join-event`;
  const outcome = await sendParticipantWelcomeEmailDetailed({
    toEmail: parsed.data.toEmail,
    fullName: parsed.data.fullName,
    defaultPassword: parsed.data.defaultPassword,
    inviteCode: parsed.data.inviteCode,
    loginUrl,
    eventName: parsed.data.eventName,
    existingAccount: parsed.data.existingAccount,
  });

  if (!outcome.ok) {
    return {
      ok: false,
      error: outcome.error || "Could not send invite email.",
    };
  }

  return {
    ok: true,
    message: outcome.via
      ? `Invite email sent to ${parsed.data.toEmail} from ${outcome.via}.`
      : `Invite email sent to ${parsed.data.toEmail}.`,
  };
}
