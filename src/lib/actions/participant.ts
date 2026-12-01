"use server";

import { revalidatePath } from "next/cache";
import { getParticipantRecord, requireAuthenticatedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { submitChallengeSchema } from "@/lib/validations/challenge";
import { sendAnonymousMessageSchema } from "@/lib/validations/message";
import {
  updateGiftSchema,
  updateProfileSchema,
} from "@/lib/validations/gift";
import type { SimpleActionResult } from "@/lib/actions/admin";

export async function updateProfileAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  const auth = await requireAuthenticatedUser();

  const parsed = updateProfileSchema.safeParse({
    fullName: formData.get("fullName"),
    department: formData.get("department") ?? "",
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
      full_name: parsed.data.fullName,
      department: parsed.data.department || null,
      wishlist: parsed.data.wishlist || null,
      gift_preferences: parsed.data.giftPreferences || null,
      avatar_url: parsed.data.avatarUrl || null,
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
    clueText: formData.get("clueText") ?? "",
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
  if (!participant || participant.status !== "approved") {
    return {
      ok: false,
      error: "Only approved event participants can submit daily challenges.",
    };
  }

  const supabase = await createClient();

  // Verify challenge belongs to event and fetch points
  const { data: challenge, error: chErr } = await supabase
    .from("challenges")
    .select("id, points, is_active")
    .eq("id", parsed.data.challengeId)
    .eq("event_id", parsed.data.eventId)
    .single<{ id: string; points: number; is_active: boolean }>();

  if (chErr || !challenge || !challenge.is_active) {
    return { ok: false, error: "This challenge is not currently active." };
  }

  const { error } = await supabase.from("challenge_submissions").upsert(
    {
      challenge_id: parsed.data.challengeId,
      event_id: parsed.data.eventId,
      user_id: auth.userId,
      submission_text: parsed.data.submissionText,
      clue_text: parsed.data.clueText || null,
      status: "approved",
      points_awarded: challenge.points,
    },
    { onConflict: "challenge_id,user_id" }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/challenges");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: `Challenge completed! +${challenge.points} points awarded.`,
  };
}

export async function sendAnonymousMessageAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  const auth = await requireAuthenticatedUser();

  const parsed = sendAnonymousMessageSchema.safeParse({
    eventId: formData.get("eventId"),
    messageType: formData.get("messageType"),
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
  if (!participant || participant.status !== "approved") {
    return {
      ok: false,
      error: "Only approved event participants can send messages.",
    };
  }

  const supabase = await createClient();
  let receiverId: string | null = null;

  if (parsed.data.messageType === "thank_you") {
    const { data: santaRows, error: santaErr } = await supabase.rpc(
      "get_my_santa_identity",
      { p_event_id: parsed.data.eventId }
    );
    if (santaErr) {
      return { ok: false, error: santaErr.message };
    }
    const santa = Array.isArray(santaRows) ? santaRows[0] : null;
    if (!santa?.santa_id) {
      return {
        ok: false,
        error: "You can only send a thank-you note after your Santa is revealed.",
      };
    }
    receiverId = santa.santa_id;
  } else {
    const { data: assignment, error: assignErr } = await supabase
      .from("santa_assignments")
      .select("recipient_id")
      .eq("event_id", parsed.data.eventId)
      .eq("santa_id", auth.userId)
      .maybeSingle<{ recipient_id: string }>();

    if (assignErr) {
      return { ok: false, error: assignErr.message };
    }
    if (!assignment?.recipient_id) {
      return {
        ok: false,
        error:
          "Your Secret Receiver has not been assigned yet. Wait for admin allocation.",
      };
    }
    receiverId = assignment.recipient_id;
  }

  const { error } = await supabase.from("anonymous_messages").insert({
    event_id: parsed.data.eventId,
    sender_id: auth.userId,
    receiver_id: receiverId,
    message_type: parsed.data.messageType,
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
      parsed.data.messageType === "thank_you"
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
    status: formData.get("status"),
    giftTitle: formData.get("giftTitle") ?? "",
    notes: formData.get("notes") ?? "",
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
  if (!participant || participant.status !== "approved") {
    return {
      ok: false,
      error: "Only approved event participants can update gift progress.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("gifts").upsert(
    {
      event_id: parsed.data.eventId,
      santa_id: auth.userId,
      status: parsed.data.status,
      gift_title: parsed.data.giftTitle || null,
      notes: parsed.data.notes || null,
      budget_confirmed: parsed.data.budgetConfirmed,
      delivered_at:
        parsed.data.status === "delivered" ? new Date().toISOString() : null,
    },
    { onConflict: "event_id,santa_id" }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/gifts");
  revalidatePath("/dashboard");
  revalidatePath("/admin/gifts");
  revalidatePath("/admin/dashboard");
  return {
    ok: true,
    message: `Gift status updated to ${parsed.data.status.toUpperCase()}.`,
  };
}
