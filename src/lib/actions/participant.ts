"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getParticipantRecord, requireAuthenticatedUser } from "@/lib/auth";
import { PARTICIPANT_EVENT_COOKIE } from "@/lib/events";
import { createClient } from "@/lib/supabase/server";
import { submitChallengeSchema } from "@/lib/validations/challenge";
import { sendAnonymousMessageSchema } from "@/lib/validations/message";
import {
  updateGiftSchema,
  updateProfileSchema,
} from "@/lib/validations/gift";
import type { SimpleActionResult } from "@/lib/actions/admin";
import type {
  MyAssignmentProfile,
  RevealedSantaIdentity,
  SantaDutyState,
} from "@/lib/types/database";
import { getDefaultAvatarUrl } from "@/lib/utils";

const selectEventUuidSchema = z.string().uuid("Invalid event ID.");

export async function selectParticipantEventAction(
  eventId: string
): Promise<SimpleActionResult> {
  const auth = await requireAuthenticatedUser();
  const parsedId = selectEventUuidSchema.safeParse(eventId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid event ID." };
  }

  const membership = await getParticipantRecord(parsedId.data, auth.userId);
  if (!membership) {
    return { ok: false, error: "You are not registered for this event." };
  }

  const cookieStore = await cookies();
  cookieStore.set(PARTICIPANT_EVENT_COOKIE, parsedId.data, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateProfileAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  const auth = await requireAuthenticatedUser();

  const parsed = updateProfileSchema.safeParse({
    displayName: formData.get("displayName"),
    department: formData.get("department") ?? "",
    designation: formData.get("designation") ?? "",
    wishlist: formData.get("wishlist") ?? "",
    giftPreferences: formData.get("giftPreferences") ?? "",
    avatarUrl: formData.get("avatarUrl") ?? "",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid profile data.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.displayName,
      department: parsed.data.department || null,
      designation: parsed.data.designation || null,
      wishlist: parsed.data.wishlist || null,
      gift_preferences: parsed.data.giftPreferences || null,
      avatar_url: getDefaultAvatarUrl(parsed.data.displayName),
    })
    .eq("id", auth.userId);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/profile");
  revalidatePath("/dashboard");
  return { ok: true, message: "Profile & wishlist updated!" };
}

export async function submitChallengeAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  const auth = await requireAuthenticatedUser();

  const parsed = submitChallengeSchema.safeParse({
    challengeId: formData.get("challengeId"),
    eventId: formData.get("eventId"),
    submissionText: formData.get("submissionText"),
    submissionUrl: formData.get("submissionUrl") ?? "",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid challenge submission.",
    };
  }

  const participant = await getParticipantRecord(
    parsed.data.eventId,
    auth.userId
  );
  if (!participant || participant.approval_status !== "approved") {
    return {
      ok: false,
      error: "Only approved event participants can submit daily challenges.",
    };
  }

  const supabase = await createClient();
  const { data: challenge, error: chErr } = await supabase
    .from("challenges")
    .select("id, is_active")
    .eq("id", parsed.data.challengeId)
    .eq("event_id", parsed.data.eventId)
    .single<{ id: string; is_active: boolean }>();

  if (chErr || !challenge || !challenge.is_active) {
    return { ok: false, error: "This challenge is not currently active." };
  }

  const { error } = await supabase.from("challenge_submissions").insert({
    challenge_id: parsed.data.challengeId,
    user_id: auth.userId,
    submission_text: parsed.data.submissionText,
    submission_url: parsed.data.submissionUrl || null,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: "You have already submitted an entry for this challenge.",
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath("/challenges");
  revalidatePath("/dashboard");
  revalidatePath("/admin/challenges");
  return {
    ok: true,
    message: "Challenge submitted! Points will be credited after admin review.",
  };
}

export async function sendAnonymousMessageAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  const auth = await requireAuthenticatedUser();

  const parsed = sendAnonymousMessageSchema.safeParse({
    eventId: formData.get("eventId"),
    recipientRole: formData.get("recipientRole") || "receiver",
    message: formData.get("message"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid message.",
    };
  }

  const participant = await getParticipantRecord(
    parsed.data.eventId,
    auth.userId
  );
  if (!participant || participant.approval_status !== "approved") {
    return {
      ok: false,
      error: "Only approved event participants can send messages.",
    };
  }

  const supabase = await createClient();
  let receiverId: string | null = null;

  if (parsed.data.recipientRole === "santa") {
    const { data: santaRows, error: santaErr } = await supabase.rpc(
      "get_my_santa_identity",
      { p_event_id: parsed.data.eventId }
    );
    if (santaErr) {
      return { ok: false, error: santaErr.message };
    }
    const rows = Array.isArray(santaRows) ? santaRows : [];
    const santa = rows[0] as RevealedSantaIdentity | undefined;
    if (!santa?.santa_id) {
      return {
        ok: false,
        error: "You can only send a thank-you note after your Santa is revealed.",
      };
    }
    receiverId = santa.santa_id;
  } else {
    const { data: assignRows, error: assignErr } = await supabase.rpc(
      "get_my_assignment",
      { p_event_id: parsed.data.eventId }
    );
    if (assignErr) {
      return { ok: false, error: assignErr.message };
    }
    const rows = Array.isArray(assignRows) ? assignRows : [];
    const assignment = rows[0] as MyAssignmentProfile | undefined;
    if (!assignment?.receiver_id) {
      return {
        ok: false,
        error:
          "Your Secret Receiver has not been assigned yet. Pairings unlock once registration closes.",
      };
    }
    receiverId = assignment.receiver_id;
  }

  const { error } = await supabase.from("santa_messages").insert({
    event_id: parsed.data.eventId,
    sender_id: auth.userId,
    receiver_id: receiverId,
    message: parsed.data.message,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/messages");
  revalidatePath("/reveal");
  return {
    ok: true,
    message:
      parsed.data.recipientRole === "santa"
        ? "Thank-you note sent to your Secret Santa!"
        : "Anonymous message delivered securely to your Secret Receiver!",
  };
}

export async function updateGiftStatusAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  const auth = await requireAuthenticatedUser();

  const parsed = updateGiftSchema.safeParse({
    eventId: formData.get("eventId"),
    giftStatus: formData.get("giftStatus"),
    giftDescription: formData.get("giftDescription") ?? "",
    budgetConfirmed: formData.get("budgetConfirmed") === "true",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid gift update.",
    };
  }

  const participant = await getParticipantRecord(
    parsed.data.eventId,
    auth.userId
  );
  if (!participant || participant.approval_status !== "approved") {
    return {
      ok: false,
      error: "Only approved event participants can update gift progress.",
    };
  }

  const supabase = await createClient();
  const { data: assignRows, error: assignErr } = await supabase.rpc(
    "get_my_assignment",
    { p_event_id: parsed.data.eventId }
  );

  if (assignErr) {
    return { ok: false, error: assignErr.message };
  }

  const assignment = (Array.isArray(assignRows) ? assignRows[0] : null) as
    | MyAssignmentProfile
    | null;

  if (!assignment?.receiver_id) {
    return {
      ok: false,
      error: "Assignments have not been generated for this event yet.",
    };
  }

  if (parsed.data.giftStatus !== "planning") {
    const { data: dutyRows, error: dutyErr } = await supabase.rpc(
      "get_my_santa_duty_state",
      { p_event_id: parsed.data.eventId }
    );
    if (!dutyErr) {
      const duty = (Array.isArray(dutyRows) ? dutyRows[0] : null) as
        | SantaDutyState
        | null;
      if (duty) {
        if (
          duty.game_stage !== "SANTA_REVEALED" &&
          duty.game_stage !== "COMPLETED"
        ) {
          return {
            ok: false,
            error:
              "The Gift stage is locked until Secret Santas are revealed and your Receiver's Dare is verified.",
          };
        }
        if (duty.dare_status !== "approved") {
          return {
            ok: false,
            error:
              duty.dare_status === "submitted"
                ? "Your Receiver submitted their Dare proof — waiting for verification to unlock the Gift stage."
                : duty.dare_status === "assigned"
                ? "Waiting for your Receiver to complete the Dare and get verified before updating gift progress."
                : duty.dare_status === "rejected"
                ? "Your Receiver's Dare proof needs an update — waiting for them to resubmit and get verified."
                : duty.dare_status === "change_requested"
                ? "Your Receiver requested a different dare — assign a new dare on Dare Challenge first."
                : "Send a Dare to your Receiver first; the Gift stage unlocks once their completed Dare is verified.",
          };
        }
      }
    }
  }

  const { data: existingGift } = await supabase
    .from("gifts")
    .select("id, purchased_at, wrapped_at, delivered_at")
    .eq("event_id", parsed.data.eventId)
    .eq("santa_id", auth.userId)
    .maybeSingle<{
      id: string;
      purchased_at: string | null;
      wrapped_at?: string | null;
      delivered_at: string | null;
    }>();

  const nowIso = new Date().toISOString();
  const nextPurchasedAt =
    parsed.data.giftStatus === "planning"
      ? null
      : existingGift?.purchased_at ?? nowIso;
  const nextWrappedAt =
    parsed.data.giftStatus === "wrapped" || parsed.data.giftStatus === "delivered"
      ? existingGift?.wrapped_at ?? nowIso
      : null;
  const nextDeliveredAt =
    parsed.data.giftStatus === "delivered"
      ? existingGift?.delivered_at ?? nowIso
      : null;

  const { error } = existingGift
    ? await supabase
        .from("gifts")
        .update({
          gift_status: parsed.data.giftStatus,
          gift_description: parsed.data.giftDescription || null,
          purchased_at: nextPurchasedAt,
          wrapped_at: nextWrappedAt,
          delivered_at: nextDeliveredAt,
        })
        .eq("id", existingGift.id)
    : await supabase.from("gifts").insert({
        event_id: parsed.data.eventId,
        santa_id: auth.userId,
        receiver_id: assignment.receiver_id,
        gift_status: parsed.data.giftStatus,
        gift_description: parsed.data.giftDescription || null,
        purchased_at: nextPurchasedAt,
        wrapped_at: nextWrappedAt,
        delivered_at: nextDeliveredAt,
      });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/gifts");
  revalidatePath("/my-gift");
  revalidatePath("/gift-received");
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  revalidatePath("/admin/gifts");
  revalidatePath("/admin/dashboard");
  return {
    ok: true,
    message: `Gift status updated to ${parsed.data.giftStatus.toUpperCase()}.`,
  };
}
