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
  computeInviteCodeExpiry,
  deriveFirstNameFromEmail,
} from "@/lib/utils";
import {
  createEventSchema,
  updateEventDetailsSchema,
  updateRevealSettingsSchema,
} from "@/lib/validations/event";
import { adminUpdateParticipantProfileSchema } from "@/lib/validations/gift";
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
    .max(72, "Default password must be under 72 characters.")
    .regex(/[A-Za-z]/, "Default password must include at least one letter.")
    .regex(/[0-9]/, "Default password must include at least one number.")
    .optional(),
  enrollDirectly: z.boolean().optional(),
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
        department: z.string().trim().max(80).optional(),
        designation: z.string().trim().max(80).optional(),
      })
    )
    .min(1, "Add at least one participant email.")
    .max(30, "Create at most 30 participants per batch."),
});

export interface CreatedParticipantEntry {
  email: string;
  fullName: string;
  department?: string;
  designation?: string;
  password?: string | null;
  activationUrl?: string | null;
  inviteCode: string | null;
  enrolledDirectly?: boolean;
  existingAccount?: boolean;
  ok: boolean;
  error?: string;
}

export interface CreateParticipantsResult {
  ok: boolean;
  error?: string;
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

export interface GenerateActivationLinkResult {
  ok: boolean;
  error?: string;
  email?: string;
  activationUrl?: string;
  isInitialActivation?: boolean;
}

function buildActivationCallbackUrl(
  baseAppUrl: string,
  redirectNext: string,
  properties?: {
    action_link?: string | null;
    hashed_token?: string | null;
    verification_type?: string | null;
  } | null
): string | null {
  const hashedToken = properties?.hashed_token?.trim();
  const verificationType = properties?.verification_type?.trim();
  if (hashedToken && verificationType) {
    return `${baseAppUrl}/auth/callback?token_hash=${encodeURIComponent(
      hashedToken
    )}&type=${encodeURIComponent(verificationType)}&next=${encodeURIComponent(
      redirectNext
    )}`;
  }
  return properties?.action_link ?? null;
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
    registrationStartAt: formData.get("registrationStartAt") ?? "",
    registrationEndAt: formData.get("registrationEndAt") ?? "",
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
  const regStartDate = parsed.data.registrationStartAt
    ? parseTimestampInIST(parsed.data.registrationStartAt)
    : null;
  const regEndDate = parsed.data.registrationEndAt
    ? parseTimestampInIST(parsed.data.registrationEndAt)
    : null;

  if (!startDate || !revealDate) {
    return {
      ok: false,
      error: "Invalid start or reveal date and time.",
    };
  }

  if (
    regStartDate &&
    regEndDate &&
    regEndDate.getTime() < regStartDate.getTime()
  ) {
    return {
      ok: false,
      error: "Registration close time must be after registration open time.",
    };
  }

  if (revealDate.getTime() <= startDate.getTime()) {
    return {
      ok: false,
      error: "Reveal time must be after the event start time.",
    };
  }

  const supabase = await createClient();
  const basePayload = {
    name: parsed.data.name,
    description: parsed.data.description || null,
    gift_budget_min: parsed.data.minBudgetInr,
    gift_budget_max: parsed.data.maxBudgetInr,
    registration_open: true,
    event_status: "registration" as const,
    start_at: startDate.toISOString(),
    reveal_at: revealDate.toISOString(),
    timezone: "Asia/Kolkata",
  };

  let createdEvent: { id: string } | null = null;
  let errorMsg: string | null = null;

  const { data: evWithReg, error: regColErr } = await supabase
    .from("events")
    .insert({
      ...basePayload,
      ...(regStartDate ? { registration_start_at: regStartDate.toISOString() } : {}),
      ...(regEndDate ? { registration_end_at: regEndDate.toISOString() } : {}),
    })
    .select("id")
    .single<{ id: string }>();

  if (regColErr && regColErr.message?.toLowerCase().includes("column")) {
    const { data: evFallback, error: fbErr } = await supabase
      .from("events")
      .insert(basePayload)
      .select("id")
      .single<{ id: string }>();
    createdEvent = evFallback;
    errorMsg = fbErr?.message ?? null;
  } else {
    createdEvent = evWithReg;
    errorMsg = regColErr?.message ?? null;
  }

  if (errorMsg) {
    return { ok: false, error: errorMsg };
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
  return {
    ok: true,
    message: "Event created! Next step: add or approve participants.",
  };
}

export async function updateEventDetailsAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  await requireAdminUser();

  const parsed = updateEventDetailsSchema.safeParse({
    eventId: formData.get("eventId"),
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    minBudgetInr: formData.get("minBudgetInr"),
    maxBudgetInr: formData.get("maxBudgetInr"),
    registrationStartAt: formData.get("registrationStartAt") ?? "",
    registrationEndAt: formData.get("registrationEndAt") ?? "",
    startAt: formData.get("startAt"),
    revealAt: formData.get("revealAt"),
    registrationOpen: formData.get("registrationOpen") === "true",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid event fields.",
    };
  }

  const startDate = parseTimestampInIST(parsed.data.startAt);
  const revealDate = parseTimestampInIST(parsed.data.revealAt);
  const regStartDate = parsed.data.registrationStartAt
    ? parseTimestampInIST(parsed.data.registrationStartAt)
    : null;
  const regEndDate = parsed.data.registrationEndAt
    ? parseTimestampInIST(parsed.data.registrationEndAt)
    : null;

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
  const { data, error } = await supabase.rpc("admin_update_event", {
    p_event_id: parsed.data.eventId,
    p_name: parsed.data.name,
    p_description: parsed.data.description || null,
    p_gift_budget_min: parsed.data.minBudgetInr,
    p_gift_budget_max: parsed.data.maxBudgetInr,
    p_registration_start_at: regStartDate ? regStartDate.toISOString() : null,
    p_registration_end_at: regEndDate ? regEndDate.toISOString() : null,
    p_start_at: startDate.toISOString(),
    p_reveal_at: revealDate.toISOString(),
    p_registration_open: parsed.data.registrationOpen,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const res = data as { ok?: boolean; error?: string; message?: string } | null;
  if (!res?.ok) {
    return { ok: false, error: res?.error || "Could not update event details." };
  }

  revalidatePath("/admin", "layout");
  revalidatePath("/admin/events");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/settings");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: res.message || "Event details updated.",
  };
}

function isMissingFunctionRpcError(
  error: { code?: string; message?: string } | null
): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  return (
    code === "PGRST202" ||
    code === "42883" ||
    msg.includes("could not find the function") ||
    msg.includes("does not exist")
  );
}

export async function updateEventRegistrationAction(
  eventId: string,
  registrationOpen: boolean
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  const supabase = await createClient();
  const rpcName = registrationOpen
    ? "admin_reopen_registration"
    : "admin_close_registration_and_allocate";
  const { data, error } = await supabase.rpc(rpcName, {
    p_event_id: parsedId.data,
  });

  if (error) {
    if (isMissingFunctionRpcError(error)) {
      if (!registrationOpen) {
        const pairRes = await reshuffleAdminAssignments(parsedId.data);
        if (!pairRes.ok) {
          return {
            ok: false,
            error: pairRes.error || "At least 2 approved participants are required before closing registration.",
          };
        }
      }
      const { error: evErr } = await supabase
        .from("events")
        .update({
          registration_open: registrationOpen,
          event_status: registrationOpen ? "registration" : "allocation",
        })
        .eq("id", parsedId.data);
      if (evErr) {
        return { ok: false, error: evErr.message };
      }
      revalidateAssignmentViews();
      revalidatePath("/admin/events");
      revalidatePath("/admin/participants");
      return {
        ok: true,
        message: registrationOpen
          ? "Registration reopened."
          : "Registration closed and final random pairs generated!",
      };
    }
    return { ok: false, error: error.message };
  }

  const res = data as { ok?: boolean; error?: string; message?: string } | null;
  if (!res?.ok) {
    return {
      ok: false,
      error:
        res?.error ||
        (registrationOpen
          ? "Could not reopen registration."
          : "Could not close registration and generate final pairs."),
    };
  }

  revalidateAssignmentViews();
  revalidatePath("/admin/events");
  revalidatePath("/admin/participants");
  revalidatePath("/admin/notifications");
  return {
    ok: true,
    message:
      res.message ||
      (registrationOpen
        ? "Registration reopened and previous unstarted pairs invalidated."
        : "Registration closed and final random pairs generated for review."),
  };
}

function revalidateParticipantViews() {
  revalidatePath("/admin/participants");
  revalidatePath("/admin/allocation");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/notifications");
  revalidatePath("/dashboard");
}

async function applyParticipantStatus(
  supabase: Awaited<ReturnType<typeof createClient>>,
  participantId: string,
  status: "approved" | "rejected"
): Promise<{
  ok: true;
  regenerated?: boolean;
  assignedCount?: number;
} | { ok: false; error: string }> {
  const { data, error } = await supabase.rpc("admin_update_participant_status", {
    p_participant_id: participantId,
    p_status: status,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  if (data === null || data === undefined) {
    return { ok: true };
  }

  const result = data as {
    ok?: boolean;
    error?: string;
    regenerated?: boolean;
    assigned_count?: number;
  };
  if (result.ok === false) {
    return {
      ok: false,
      error: result.error || "Failed to update participant status.",
    };
  }

  return {
    ok: true,
    regenerated: Boolean(result.regenerated),
    assignedCount:
      typeof result.assigned_count === "number"
        ? result.assigned_count
        : undefined,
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
    message: outcome.regenerated
      ? `Participant ${parsed.data.status} and random pairs updated for ${outcome.assignedCount} eligible participants.`
      : `Participant ${parsed.data.status}.`,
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
  return updateEventRegistrationAction(eventId, !locked);
}

export async function closeRegistrationAndAllocateAction(
  eventId: string
): Promise<SimpleActionResult> {
  return updateEventRegistrationAction(eventId, false);
}

export async function reopenRegistrationAction(
  eventId: string
): Promise<SimpleActionResult> {
  return updateEventRegistrationAction(eventId, true);
}

export async function resetAndRegeneratePairsAction(
  eventId: string
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    "admin_reset_and_regenerate_pairs",
    { p_event_id: parsedId.data }
  );

  if (error) {
    if (isMissingFunctionRpcError(error)) {
      const fallbackRes = await reshuffleAdminAssignments(parsedId.data);
      if (!fallbackRes.ok) {
        return {
          ok: false,
          error: fallbackRes.error || "Could not regenerate Secret Santa pairs.",
        };
      }
      revalidateAssignmentViews();
      revalidatePath("/admin/notifications");
      return {
        ok: true,
        message: fallbackRes.message || "Secret Santa pairs regenerated!",
      };
    }
    return { ok: false, error: error.message };
  }

  const result = data as {
    ok?: boolean;
    error?: string;
    message?: string;
  } | null;

  if (!result?.ok) {
    return {
      ok: false,
      error: result?.error || "Could not reset and regenerate pairs.",
    };
  }

  revalidateAssignmentViews();
  revalidatePath("/admin/notifications");
  return {
    ok: true,
    message:
      result.message || "Secret Santa pairs reset and regenerated successfully!",
  };
}

function revalidateAssignmentViews() {
  revalidatePath("/admin/allocation");
  revalidatePath("/admin/find-your-santa");
  revalidatePath("/admin/reveal");
  revalidatePath("/admin/dares");
  revalidatePath("/admin/gifts");
  revalidatePath("/admin/notifications");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/events");
  revalidatePath("/dashboard");
  revalidatePath("/find-your-santa");
  revalidatePath("/my-secret-santa");
  revalidatePath("/dare-challenge");
  revalidatePath("/my-gift");
  revalidatePath("/gift-received");
  revalidatePath("/notifications");
  revalidatePath("/messages");
}

export async function adminUpdateParticipantProfileAction(input: {
  eventId: string;
  userId: string;
  displayName: string;
  department?: string;
  designation?: string;
}): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsed = adminUpdateParticipantProfileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid participant details.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    "admin_update_participant_profile",
    {
      p_event_id: parsed.data.eventId,
      p_user_id: parsed.data.userId,
      p_display_name: parsed.data.displayName,
      p_department: parsed.data.department || null,
      p_designation: parsed.data.designation || null,
    }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  const res = data as { ok?: boolean; error?: string; message?: string } | null;
  if (!res?.ok) {
    return {
      ok: false,
      error: res?.error || "Could not update participant profile.",
    };
  }

  revalidatePath("/admin/participants");
  revalidatePath("/admin/allocation");
  revalidatePath("/admin/find-your-santa");
  revalidatePath("/admin/dashboard");
  return {
    ok: true,
    message: res.message || "Participant profile updated.",
  };
}

export async function adminRemoveParticipantAction(input: {
  eventId: string;
  userId: string;
}): Promise<SimpleActionResult> {
  await requireAdminUser();
  const evParsed = uuidSchema.safeParse(input.eventId);
  const userParsed = uuidSchema.safeParse(input.userId);
  if (!evParsed.success || !userParsed.success) {
    return { ok: false, error: "Invalid participant or event ID." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_remove_participant", {
    p_event_id: evParsed.data,
    p_user_id: userParsed.data,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const res = data as { ok?: boolean; error?: string; message?: string } | null;
  if (!res?.ok) {
    return {
      ok: false,
      error: res?.error || "Could not remove participant.",
    };
  }

  revalidateAssignmentViews();
  revalidatePath("/admin/participants");
  return {
    ok: true,
    message: res.message || "Participant removed from event.",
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
    if (isMissingFunctionRpcError(error)) {
      const fallbackRes = await reshuffleAdminAssignments(parsedId.data);
      if (!fallbackRes.ok) {
        return {
          ok: false,
          error: fallbackRes.error || "Failed to generate Secret Santa assignments.",
        };
      }
      revalidateAssignmentViews();
      return {
        ok: true,
        message: fallbackRes.message || "Secret Santa assignments generated!",
      };
    }
    return { ok: false, error: error.message };
  }

  const result = data as {
    ok: boolean;
    error?: string;
    message?: string;
  };

  if (!result?.ok) {
    if (
      (result?.error ?? "")
        .toLowerCase()
        .includes("close registration before generating")
    ) {
      const fallbackRes = await reshuffleAdminAssignments(parsedId.data);
      if (fallbackRes.ok) {
        revalidateAssignmentViews();
        return {
          ok: true,
          message: fallbackRes.message || "Secret Santa assignments generated!",
        };
      }
    }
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

  const supabase = await createClient();
  const { data: rpcRes, error: rpcErr } = await supabase.rpc(
    "admin_reset_and_regenerate_pairs",
    { p_event_id: parsedId.data }
  );

  if (!rpcErr) {
    const parsedRes = rpcRes as {
      ok?: boolean;
      error?: string;
      message?: string;
    } | null;
    if (!parsedRes?.ok) {
      return {
        ok: false,
        error: parsedRes?.error || "Could not regenerate Secret Santa pairs.",
      };
    }
    revalidateAssignmentViews();
    return {
      ok: true,
      message: parsedRes.message || "Secret Santa pairings regenerated.",
    };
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

export async function lockAllocationAction(
  eventId: string
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_lock_allocation", {
    p_event_id: parsedId.data,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const result = data as { ok?: boolean; error?: string; message?: string } | null;
  if (!result?.ok) {
    return {
      ok: false,
      error: result?.error || "Could not lock Secret Santa allocation.",
    };
  }

  revalidateAssignmentViews();
  return {
    ok: true,
    message:
      result.message ||
      "Allocation locked! Challenge 1 (Find Your Secret Santa) is now active.",
  };
}

export async function resetAllocationLockAction(
  eventId: string,
  confirm: boolean
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  if (!confirm) {
    return {
      ok: false,
      error: "Please confirm resetting Challenge 1 before unlocking pairs.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_reset_allocation_lock", {
    p_event_id: parsedId.data,
    p_confirm: true,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const result = data as { ok?: boolean; error?: string; message?: string } | null;
  if (!result?.ok) {
    return {
      ok: false,
      error: result?.error || "Could not reset allocation lock.",
    };
  }

  revalidateAssignmentViews();
  return {
    ok: true,
    message:
      result.message ||
      "Allocation unlocked and Challenge 1 submissions cleared.",
  };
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
  revalidatePath("/my-secret-santa");
  revalidatePath("/dashboard");
  return { ok: true, message: "Event schedule and reveal time updated (IST)." };
}

export async function deleteEventAction(
  eventId: string
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  const supabase = await createClient();
  const { data: deletedRows, error } = await supabase
    .from("events")
    .delete()
    .eq("id", parsedId.data)
    .select("id, name");

  if (error) {
    return { ok: false, error: error.message };
  }

  if (!deletedRows || deletedRows.length === 0) {
    if (!getSupabaseSecretKey()) {
      return {
        ok: false,
        error:
          "Could not delete event (missing delete permission or event already removed).",
      };
    }
    const adminClient = createServiceRoleClient();
    const { data: svcDeleted, error: svcErr } = await adminClient
      .from("events")
      .delete()
      .eq("id", parsedId.data)
      .select("id, name");
    if (svcErr) {
      return { ok: false, error: svcErr.message };
    }
    if (!svcDeleted || svcDeleted.length === 0) {
      return { ok: false, error: "Event not found or already deleted." };
    }
  }

  const cookieStore = await cookies();
  if (cookieStore.get(ADMIN_EVENT_COOKIE)?.value === parsedId.data) {
    cookieStore.delete(ADMIN_EVENT_COOKIE);
  }

  revalidateAssignmentViews();
  revalidatePath("/admin/participants");
  revalidatePath("/admin/invitations");
  revalidatePath("/admin/settings");
  revalidatePath("/admin/mail-drafts");
  revalidatePath("/admin/whatsapp-drafts");
  revalidatePath("/", "layout");

  const deletedName = deletedRows?.[0]?.name;
  return {
    ok: true,
    message: deletedName
      ? `Deleted "${deletedName}" and all its event data.`
      : "Event deleted.",
  };
}

async function forceRevealEventWithServiceRole(
  eventId: string,
  adminUserId: string
): Promise<{ ok: boolean; already_revealed?: boolean; error?: string }> {
  const adminClient = createServiceRoleClient();
  const { data: eventRow, error: eventErr } = await adminClient
    .from("events")
    .select("id, name, event_status, game_stage, allocation_locked, revealed_at")
    .eq("id", eventId)
    .single<{
      id: string;
      name: string;
      event_status: EventStatus;
      game_stage: string | null;
      allocation_locked: boolean | null;
      revealed_at: string | null;
    }>();

  if (eventErr || !eventRow) {
    return { ok: false, error: eventErr?.message || "Event not found." };
  }

  if (
    eventRow.game_stage === "SANTA_REVEALED" ||
    eventRow.game_stage === "COMPLETED" ||
    ((eventRow.event_status === "revealed" ||
      eventRow.event_status === "completed") &&
      Boolean(eventRow.revealed_at))
  ) {
    return { ok: true, already_revealed: true };
  }

  if (eventRow.event_status === "cancelled") {
    return { ok: false, error: "Cannot reveal a cancelled event." };
  }

  if (!eventRow.allocation_locked) {
    return {
      ok: false,
      error: "Confirm and lock the allocation before revealing Secret Santas.",
    };
  }

  const [{ count: assignmentCount }, { data: approvedRows }] = await Promise.all([
    adminClient
      .from("santa_assignments")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId),
    adminClient
      .from("event_participants")
      .select("user_id")
      .eq("event_id", eventId)
      .eq("approval_status", "approved"),
  ]);

  if ((assignmentCount ?? 0) < 2) {
    return {
      ok: false,
      error: "Valid Secret Santa assignments do not exist yet.",
    };
  }

  const approvedUserIds = (approvedRows ?? []).map((row) => row.user_id);
  if (approvedUserIds.length < 2) {
    return {
      ok: false,
      error:
        "At least 2 approved participants are required before revealing Secret Santas.",
    };
  }

  const nowIso = new Date().toISOString();

  await adminClient
    .from("santa_game_progress")
    .update({ santa_revealed_at: nowIso })
    .eq("event_id", eventId)
    .is("santa_revealed_at", null);

  const { error: updateErr } = await adminClient
    .from("events")
    .update({
      event_status: "revealed",
      game_stage: "SANTA_REVEALED",
      revealed_at: nowIso,
      revealed_by: adminUserId,
      registration_open: false,
    })
    .eq("id", eventId);

  if (updateErr) {
    return { ok: false, error: updateErr.message };
  }

  // Non-fatal notification & audit fan-out matching reveal_event_santa RPC
  try {
    await adminClient.from("notifications").insert(
      approvedUserIds.map((userId) => ({
        event_id: eventId,
        recipient_id: userId,
        type: "santa_revealed",
        title: "Secret Santas have been revealed!",
        message: `The official reveal for ${eventRow.name} is live! Discover who your Secret Santa is.`,
        action_url: "/my-secret-santa",
        created_by: adminUserId,
      }))
    );
    await adminClient.from("game_audit_logs").insert({
      event_id: eventId,
      actor_id: adminUserId,
      action: "global_santa_reveal",
      target_id: eventId,
      metadata: {
        revealed_at: nowIso,
        assignment_count: assignmentCount ?? 0,
        forced_override: true,
        approved_count: approvedUserIds.length,
      },
    });
  } catch {
    // Reveal already persisted cleanly; ignore non-critical notification/audit error
  }

  return { ok: true, already_revealed: false };
}

function revalidateRevealPaths() {
  revalidatePath("/admin/settings");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/allocation");
  revalidatePath("/admin/find-your-santa");
  revalidatePath("/admin/reveal");
  revalidatePath("/admin/dares");
  revalidatePath("/admin/gifts");
  revalidatePath("/admin/notifications");
  revalidatePath("/dashboard");
  revalidatePath("/find-your-santa");
  revalidatePath("/my-secret-santa");
  revalidatePath("/dare-challenge");
  revalidatePath("/my-gift");
  revalidatePath("/gift-received");
  revalidatePath("/notifications");
  revalidatePath("/messages");
}

async function revertRevealEventWithServiceRole(
  eventId: string,
  adminUserId: string
): Promise<{ ok: boolean; error?: string; already_reverted?: boolean }> {
  const adminClient = createServiceRoleClient();
  const { data: eventRow, error: eventErr } = await adminClient
    .from("events")
    .select("id, name, event_status, game_stage, revealed_at, revealed_by")
    .eq("id", eventId)
    .single<{
      id: string;
      name: string;
      event_status: EventStatus;
      game_stage: string | null;
      revealed_at: string | null;
      revealed_by: string | null;
    }>();

  if (eventErr || !eventRow) {
    return { ok: false, error: eventErr?.message || "Event not found." };
  }

  if (eventRow.event_status === "cancelled") {
    return {
      ok: false,
      error: "Cannot revert reveal for a cancelled event.",
    };
  }

  const currentlyRevealed =
    eventRow.game_stage === "SANTA_REVEALED" ||
    eventRow.game_stage === "COMPLETED" ||
    eventRow.event_status === "revealed" ||
    eventRow.event_status === "completed" ||
    Boolean(eventRow.revealed_at);

  if (!currentlyRevealed) {
    return { ok: true, already_reverted: true };
  }

  await adminClient
    .from("santa_game_progress")
    .update({ santa_revealed_at: null })
    .eq("event_id", eventId);

  const { error: updateErr } = await adminClient
    .from("events")
    .update({
      event_status: "active",
      game_stage: "ALLOCATION_LOCKED",
      revealed_at: null,
      revealed_by: null,
    })
    .eq("id", eventId);

  if (updateErr) {
    return { ok: false, error: updateErr.message };
  }

  try {
    await adminClient
      .from("notifications")
      .delete()
      .eq("event_id", eventId)
      .eq("type", "santa_revealed");
    await adminClient.from("game_audit_logs").insert({
      event_id: eventId,
      actor_id: adminUserId,
      action: "global_santa_reveal_reverted",
      target_id: eventId,
      metadata: {
        previous_revealed_at: eventRow.revealed_at,
        previous_revealed_by: eventRow.revealed_by,
        reverted_by: adminUserId,
      },
    });
  } catch {
    // Revert already persisted cleanly; ignore non-critical notification/audit error
  }

  return { ok: true, already_reverted: false };
}

export async function triggerManualRevealAction(
  eventId: string,
  force: boolean
): Promise<SimpleActionResult> {
  const admin = await requireAdminUser();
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

  let res = data as { ok: boolean; error?: string; already_revealed?: boolean };
  if (
    !res?.ok &&
    force &&
    res?.error?.toLowerCase().includes("have not completed challenge 1") &&
    getSupabaseSecretKey()
  ) {
    res = await forceRevealEventWithServiceRole(parsedId.data, admin.userId);
  }

  if (!res?.ok) {
    return { ok: false, error: res?.error || "Reveal could not be triggered." };
  }

  revalidateRevealPaths();
  return {
    ok: true,
    message: res.already_revealed
      ? "Event was already revealed."
      : "All Secret Santas revealed! You can now unlock Challenge 2 (Give a Dare) when ready.",
  };
}

export async function revertGlobalRevealAction(
  eventId: string
): Promise<SimpleActionResult> {
  const admin = await requireAdminUser();
  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("revert_event_santa_reveal", {
    p_event_id: parsedId.data,
  });

  let res: {
    ok?: boolean;
    error?: string;
    already_reverted?: boolean;
    message?: string;
  } | null = null;

  if (error) {
    const msg = error.message.toLowerCase();
    const isMissingRpc =
      error.code === "PGRST202" ||
      error.code === "42883" ||
      msg.includes("could not find the function") ||
      msg.includes("does not exist");

    if (isMissingRpc && getSupabaseSecretKey()) {
      res = await revertRevealEventWithServiceRole(parsedId.data, admin.userId);
    } else {
      return { ok: false, error: error.message };
    }
  } else {
    res = data as typeof res;
  }

  if (!res?.ok) {
    return {
      ok: false,
      error: res?.error || "Global Reveal could not be reverted.",
    };
  }

  revalidateRevealPaths();
  return {
    ok: true,
    message: res.already_reverted
      ? "Event reveal was already reverted."
      : res.message ||
        "Global Reveal reverted! Secret Santa identities are hidden again.",
  };
}

export async function unlockChallenge2Action(
  eventId: string
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_unlock_challenge2", {
    p_event_id: parsedId.data,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const res = data as {
    ok: boolean;
    error?: string;
    already_unlocked?: boolean;
    message?: string;
  };

  if (!res?.ok) {
    return {
      ok: false,
      error: res?.error || "Challenge 2 could not be unlocked.",
    };
  }

  revalidatePath("/admin/settings");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/allocation");
  revalidatePath("/admin/find-your-santa");
  revalidatePath("/admin/reveal");
  revalidatePath("/admin/dares");
  revalidatePath("/admin/notifications");
  revalidatePath("/dashboard");
  revalidatePath("/my-secret-santa");
  revalidatePath("/dare-challenge");
  revalidatePath("/notifications");
  return {
    ok: true,
    message:
      res.message ||
      (res.already_unlocked
        ? "Challenge 2 (Give a Dare) is already unlocked."
        : "Challenge 2 (Give a Dare) is now unlocked for all participants!"),
  };
}

export async function adminCreateParticipantsAction(input: {
  eventId: string;
  defaultPassword?: string;
  enrollDirectly?: boolean;
  generateInviteTickets?: boolean;
  inviteMode?: "unique" | "shared" | "none";
  sharedInviteCode?: string;
  entries: Array<{
    email: string;
    fullName?: string;
    department?: string;
    designation?: string;
  }>;
}): Promise<CreateParticipantsResult> {
  await requireAdminUser();

  if (!getSupabaseSecretKey()) {
    return {
      ok: false,
      error: "Server service key is not configured for creating user accounts.",
    };
  }

  const dedupedMap = new Map<
    string,
    {
      email: string;
      fullName?: string;
      department?: string;
      designation?: string;
    }
  >();
  for (const item of input.entries) {
    const normalizedEmail = item.email.trim().toLowerCase();
    if (!normalizedEmail) continue;
    if (!dedupedMap.has(normalizedEmail)) {
      dedupedMap.set(normalizedEmail, {
        email: normalizedEmail,
        fullName: item.fullName?.trim() || undefined,
        department: item.department?.trim() || undefined,
        designation: item.designation?.trim() || undefined,
      });
    }
  }

  const resolvedMode: "unique" | "shared" | "none" =
    input.inviteMode ??
    (input.generateInviteTickets === false ? "none" : "unique");
  const enrollDirectly =
    input.enrollDirectly !== undefined
      ? input.enrollDirectly
      : resolvedMode === "none";

  const trimmedDefaultPassword = input.defaultPassword?.trim() || undefined;
  const parsed = adminCreateParticipantsSchema.safeParse({
    eventId: input.eventId,
    defaultPassword: trimmedDefaultPassword,
    enrollDirectly,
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

  if (
    enrollDirectly &&
    (!eventRow.registration_open ||
      eventRow.event_status === "active" ||
      eventRow.event_status === "revealed" ||
      eventRow.event_status === "completed" ||
      eventRow.event_status === "cancelled")
  ) {
    return {
      ok: false,
      error:
        "Registration is closed or finalized for this event, so new participants cannot be added directly. Reopen registration first if needed.",
    };
  }

  let inviteCodes: string[] = [];
  let sharedCodeNormalized: string | null = null;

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
          : `Invite tickets could not be generated (${msg}). No accounts were created.`,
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
          "Invite tickets could not be generated for every participant. No accounts were created.",
      };
    }
  }

  const adminClient = createServiceRoleClient();
  const baseAppUrl = await getServerAppUrl();
  const initialPassword = parsed.data.defaultPassword;
  const loginUrl = initialPassword
    ? baseAppUrl
    : enrollDirectly && resolvedMode === "none"
      ? `${baseAppUrl}/dashboard`
      : `${baseAppUrl}/join-event`;
  const results: CreatedParticipantEntry[] = new Array(parsed.data.entries.length);
  type ExistingUserLookup = {
    id: string;
    needsActivation: boolean;
    userMetadata: Record<string, unknown>;
  };
  let existingUsersByEmail: Map<string, ExistingUserLookup> | null = null;

  async function findExistingUserByEmail(
    email: string
  ): Promise<ExistingUserLookup | null> {
    if (!existingUsersByEmail) {
      existingUsersByEmail = new Map<string, ExistingUserLookup>();
      const { data: usersData } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      for (const u of usersData?.users ?? []) {
        if (u.email) {
          existingUsersByEmail.set(u.email.trim().toLowerCase(), {
            id: u.id,
            needsActivation:
              !u.email_confirmed_at ||
              !u.last_sign_in_at ||
              u.user_metadata?.must_change_password === true,
            userMetadata: (u.user_metadata ?? {}) as Record<string, unknown>,
          });
        }
      }
    }
    return existingUsersByEmail.get(email.toLowerCase()) ?? null;
  }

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

    const redirectNext =
      enrollDirectly && resolvedMode === "none" ? "/dashboard" : "/join-event";

    let targetUserId: string | null = null;
    let activationUrl: string | null = null;
    let assignedPassword: string | null = null;
    let existingAccount = false;

    if (initialPassword) {
      const { data: createdData, error: createErr } =
        await adminClient.auth.admin.createUser({
          email: entry.email,
          password: initialPassword,
          email_confirm: true,
          user_metadata: {
            full_name: fullName,
            display_name: fullName,
            must_change_password: true,
          },
        });

      if (createdData?.user) {
        targetUserId = createdData.user.id;
        assignedPassword = initialPassword;
      } else {
        const errMsg = createErr?.message?.toLowerCase() ?? "";
        const looksLikeAlreadyExists =
          errMsg.includes("already") || errMsg.includes("registered");
        const existingUser = looksLikeAlreadyExists
          ? await findExistingUserByEmail(entry.email)
          : null;

        if (!existingUser) {
          results[i] = {
            email: entry.email,
            fullName,
            department: entry.department,
            designation: entry.designation,
            password: null,
            activationUrl: null,
            inviteCode,
            ok: false,
            error: createErr?.message || "Failed to create participant account.",
          };
          continue;
        }

        targetUserId = existingUser.id;
        if (existingUser.needsActivation) {
          const { error: updErr } = await adminClient.auth.admin.updateUserById(
            existingUser.id,
            {
              password: initialPassword,
              email_confirm: true,
              user_metadata: {
                ...existingUser.userMetadata,
                full_name: existingUser.userMetadata.full_name || fullName,
                display_name:
                  existingUser.userMetadata.display_name || fullName,
                must_change_password: true,
              },
            }
          );
          if (updErr) {
            results[i] = {
              email: entry.email,
              fullName,
              department: entry.department,
              designation: entry.designation,
              password: null,
              activationUrl: null,
              inviteCode,
              ok: false,
              error: updErr.message,
            };
            continue;
          }
          assignedPassword = initialPassword;
          existingAccount = false;
        } else {
          assignedPassword = null;
          existingAccount = true;
        }
      }
    } else {
      const { data: invitedData, error: inviteErr } =
        await adminClient.auth.admin.generateLink({
          type: "invite",
          email: entry.email,
          options: {
            redirectTo: `${baseAppUrl}/auth/callback?next=${encodeURIComponent(redirectNext)}`,
            data: {
              full_name: fullName,
              display_name: fullName,
              must_change_password: true,
            },
          },
        });

      targetUserId = invitedData.user?.id ?? null;
      activationUrl = buildActivationCallbackUrl(
        baseAppUrl,
        redirectNext,
        invitedData.properties
      );

      if (inviteErr || !invitedData.user) {
        const errMsg = inviteErr?.message?.toLowerCase() ?? "";
        const looksLikeAlreadyExists =
          errMsg.includes("already") || errMsg.includes("registered");
        const existingUser = looksLikeAlreadyExists
          ? await findExistingUserByEmail(entry.email)
          : null;

        if (!existingUser) {
          results[i] = {
            email: entry.email,
            fullName,
            department: entry.department,
            designation: entry.designation,
            password: null,
            activationUrl: null,
            inviteCode,
            ok: false,
            error: inviteErr?.message || "Failed to generate invite link.",
          };
          continue;
        }

        targetUserId = existingUser.id;
        if (existingUser.needsActivation) {
          await adminClient.auth.admin.updateUserById(existingUser.id, {
            user_metadata: {
              ...existingUser.userMetadata,
              full_name: existingUser.userMetadata.full_name || fullName,
              display_name: existingUser.userMetadata.display_name || fullName,
              must_change_password: true,
            },
          });
          const { data: magicData } = await adminClient.auth.admin.generateLink({
            type: "magiclink",
            email: entry.email,
            options: {
              redirectTo: `${baseAppUrl}/auth/callback?next=${encodeURIComponent(redirectNext)}`,
            },
          });
          activationUrl = buildActivationCallbackUrl(
            baseAppUrl,
            "/change-password",
            magicData?.properties
          );
          existingAccount = false;
        } else {
          activationUrl = null;
          existingAccount = true;
        }
      }
    }

    if (targetUserId && (!existingAccount || entry.department || entry.designation)) {
      const profileUpdate: Record<string, string> = {};
      if (!existingAccount) profileUpdate.display_name = fullName;
      if (entry.department) profileUpdate.department = entry.department;
      if (entry.designation) profileUpdate.designation = entry.designation;
      if (Object.keys(profileUpdate).length > 0) {
        await adminClient.from("profiles").update(profileUpdate).eq("id", targetUserId);
      }
    }

    if (enrollDirectly && targetUserId) {
      const { data: enrollData, error: enrollErr } = await supabase.rpc(
        "admin_enroll_participant",
        {
          p_event_id: parsed.data.eventId,
          p_user_id: targetUserId,
          p_status: "approved",
        }
      );

      if (enrollErr) {
        const msg = (enrollErr.message ?? "").toLowerCase();
        if (
          msg.includes("could not find the function") ||
          msg.includes("does not exist")
        ) {
          const { error: upsertErr } = await adminClient
            .from("event_participants")
            .upsert(
              {
                event_id: parsed.data.eventId,
                user_id: targetUserId,
                approval_status: "approved",
                approved_at: new Date().toISOString(),
              },
              { onConflict: "event_id,user_id" }
            );
          if (upsertErr) {
            results[i] = {
              email: entry.email,
              fullName,
              department: entry.department,
              designation: entry.designation,
              activationUrl,
              inviteCode,
              ok: false,
              error: upsertErr.message,
            };
            continue;
          }
        } else {
          results[i] = {
            email: entry.email,
            fullName,
            department: entry.department,
            designation: entry.designation,
            activationUrl,
            inviteCode,
            ok: false,
            error: enrollErr.message,
          };
          continue;
        }
      } else {
        const enrollRes = enrollData as { ok?: boolean; error?: string } | null;
        if (enrollRes && !enrollRes.ok) {
          results[i] = {
            email: entry.email,
            fullName,
            department: entry.department,
            designation: entry.designation,
            activationUrl,
            inviteCode,
            ok: false,
            error: enrollRes.error || "Failed to enroll participant in event.",
          };
          continue;
        }
      }
    }

    results[i] = {
      email: entry.email,
      fullName,
      department: entry.department,
      designation: entry.designation,
      password: assignedPassword,
      activationUrl,
      inviteCode,
      enrolledDirectly: enrollDirectly,
      existingAccount,
      ok: true,
    };
  }

  const createdCount = results.filter((r) => r.ok).length;
  const failedCount = results.length - createdCount;

  revalidatePath("/admin/participants");
  revalidatePath("/admin/allocation");
  revalidatePath("/admin/invitations");
  revalidatePath("/admin/notifications");
  revalidatePath("/admin/mail-drafts");
  revalidatePath("/admin/whatsapp-drafts");
  revalidatePath("/admin/dashboard");

  if (createdCount === 0) {
    return {
      ok: false,
      error: results[0]?.error || "Could not create any participant accounts.",
      results,
    };
  }

  const label = createdCount === 1 ? "participant" : "participants";
  const inviteSuffix = enrollDirectly
    ? " and enrolled directly as Approved"
    : resolvedMode === "shared"
    ? " and shared team invite code"
    : inviteCodes.length > 0
    ? " and unique invite tickets"
    : "";
  return {
    ok: true,
    loginUrl,
    eventName: eventRow.name,
    results,
    message:
      failedCount > 0
        ? `Prepared ${createdCount} ${label} for ${eventRow.name}${inviteSuffix}; ${failedCount} failed.`
        : `Prepared ${createdCount} ${label} for ${eventRow.name}${inviteSuffix}. Use Mail Drafts to prepare and copy invites manually.`,
  };
}

export async function adminGenerateParticipantActivationLinkAction(
  userId: string
): Promise<GenerateActivationLinkResult> {
  await requireAdminUser();
  const parsedId = uuidSchema.safeParse(userId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid participant user ID." };
  }

  if (!getSupabaseSecretKey()) {
    return {
      ok: false,
      error: "Server service role key is not configured.",
    };
  }

  const adminClient = createServiceRoleClient();
  const { data: userData, error: userErr } =
    await adminClient.auth.admin.getUserById(parsedId.data);

  if (userErr || !userData?.user?.email) {
    return {
      ok: false,
      error: userErr?.message || "Participant account email not found.",
    };
  }

  const targetUser = userData.user;
  const email = targetUser.email!;
  const baseAppUrl = await getServerAppUrl();
  const isInitialActivation =
    !targetUser.email_confirmed_at ||
    !targetUser.last_sign_in_at ||
    targetUser.user_metadata?.must_change_password === true;

  if (isInitialActivation) {
    await adminClient.auth.admin.updateUserById(targetUser.id, {
      user_metadata: {
        ...(targetUser.user_metadata ?? {}),
        must_change_password: true,
      },
    });
    const { data: linkData, error: linkErr } =
      await adminClient.auth.admin.generateLink({
        type: "magiclink",
        email,
        options: {
          redirectTo: `${baseAppUrl}/auth/callback?next=${encodeURIComponent(
            "/change-password"
          )}`,
        },
      });

    const activationUrl = buildActivationCallbackUrl(
      baseAppUrl,
      "/change-password",
      linkData?.properties
    );
    if (linkErr || !activationUrl) {
      return {
        ok: false,
        error: linkErr?.message || "Could not generate activation link.",
      };
    }

    return {
      ok: true,
      email,
      activationUrl,
      isInitialActivation: true,
    };
  }

  const { data: resetData, error: resetErr } =
    await adminClient.auth.admin.generateLink({
      type: "recovery",
      email,
      options: {
        redirectTo: `${baseAppUrl}/auth/callback?next=${encodeURIComponent(
          "/forgot-password?mode=reset"
        )}`,
      },
    });

  const activationUrl = buildActivationCallbackUrl(
    baseAppUrl,
    "/forgot-password?mode=reset",
    resetData?.properties
  );
  if (resetErr || !activationUrl) {
    return {
      ok: false,
      error: resetErr?.message || "Could not generate password reset link.",
    };
  }

  return {
    ok: true,
    email,
    activationUrl,
    isInitialActivation: false,
  };
}

const setTempPasswordSchema = z.object({
  userId: uuidSchema,
  tempPassword: z
    .string()
    .min(8, "Temporary password must be at least 8 characters.")
    .max(72, "Temporary password must be under 72 characters.")
    .regex(/[A-Za-z]/, "Temporary password must include at least one letter.")
    .regex(/[0-9]/, "Temporary password must include at least one number."),
});

export async function adminSetParticipantTempPasswordAction(input: {
  userId: string;
  tempPassword: string;
}): Promise<SimpleActionResult> {
  await requireAdminUser();
  const parsed = setTempPasswordSchema.safeParse({
    userId: input.userId,
    tempPassword: input.tempPassword.trim(),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid temporary password.",
    };
  }

  if (!getSupabaseSecretKey()) {
    return {
      ok: false,
      error: "Server service role key is not configured.",
    };
  }

  const adminClient = createServiceRoleClient();
  const { data: userData, error: userErr } =
    await adminClient.auth.admin.getUserById(parsed.data.userId);

  if (userErr || !userData?.user) {
    return {
      ok: false,
      error: userErr?.message || "Participant account not found.",
    };
  }

  const targetUser = userData.user;
  const { error: updErr } = await adminClient.auth.admin.updateUserById(
    targetUser.id,
    {
      password: parsed.data.tempPassword,
      email_confirm: true,
      user_metadata: {
        ...(targetUser.user_metadata ?? {}),
        must_change_password: true,
      },
    }
  );

  if (updErr) {
    return { ok: false, error: updErr.message };
  }

  return {
    ok: true,
    message: `Temporary password set for ${targetUser.email ?? "participant"}. They can now sign in on /login and will be prompted to set a personal password.`,
  };
}
