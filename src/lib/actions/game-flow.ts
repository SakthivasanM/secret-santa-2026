"use server";

import { revalidatePath } from "next/cache";
import {
  getParticipantRecord,
  requireAdminUser,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { SimpleActionResult } from "@/lib/actions/admin";
import {
  adminReviewDareSchema,
  adminSendNotificationSchema,
  createSantaDareSchema,
  markGiftReceivedSchema,
  requestDifferentDareSchema,
  submitDareProofSchema,
  submitSantaGuessSchema,
} from "@/lib/validations/game-flow";

function revalidateGameFlowPaths() {
  revalidatePath("/dashboard");
  revalidatePath("/find-your-santa");
  revalidatePath("/my-secret-santa");
  revalidatePath("/dare-challenge");
  revalidatePath("/my-gift");
  revalidatePath("/gift-received");
  revalidatePath("/notifications");
  revalidatePath("/profile");
  revalidatePath("/challenges");
  revalidatePath("/messages");
  revalidatePath("/gifts");
  revalidatePath("/reveal");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/events");
  revalidatePath("/admin/participants");
  revalidatePath("/admin/allocation");
  revalidatePath("/admin/find-your-santa");
  revalidatePath("/admin/reveal");
  revalidatePath("/admin/dares");
  revalidatePath("/admin/challenges");
  revalidatePath("/admin/gifts");
  revalidatePath("/admin/notifications");
  revalidatePath("/admin/settings");
}

function formatGameFlowRpcError(message: string): string {
  const lower = message.toLowerCase();
  if (
    lower.includes("could not find the function") ||
    lower.includes("does not exist")
  ) {
    return "Database migration (0014_secret_santa_redesign_workflow.sql) has not been applied in Supabase yet.";
  }
  return message;
}

export async function submitSantaGuessAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  const auth = await requireAuthenticatedUser();

  const parsed = submitSantaGuessSchema.safeParse({
    eventId: formData.get("eventId"),
    guessedSantaId: formData.get("guessedSantaId"),
    guessMessage: formData.get("guessMessage") ?? "",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid guess submission.",
    };
  }

  const participant = await getParticipantRecord(
    parsed.data.eventId,
    auth.userId
  );
  if (!participant || participant.approval_status !== "approved") {
    return {
      ok: false,
      error: "Only approved event participants can submit Challenge 1.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_santa_guess", {
    p_event_id: parsed.data.eventId,
    p_guessed_santa_id: parsed.data.guessedSantaId,
    p_guess_message: parsed.data.guessMessage || null,
  });

  if (error) {
    return { ok: false, error: formatGameFlowRpcError(error.message) };
  }

  const result = data as {
    ok?: boolean;
    error?: string;
    message?: string;
  } | null;

  if (!result?.ok) {
    return {
      ok: false,
      error: result?.error || "Could not submit your Secret Santa guess.",
    };
  }

  revalidateGameFlowPaths();
  return {
    ok: true,
    message:
      result.message ||
      "Guess recorded! Your Secret Santa will be revealed once the official reveal goes live.",
  };
}

export async function createSantaDareAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  const auth = await requireAuthenticatedUser();

  const parsed = createSantaDareSchema.safeParse({
    eventId: formData.get("eventId"),
    dareTitle: formData.get("dareTitle"),
    dareText: formData.get("dareText"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid dare details.",
    };
  }

  const participant = await getParticipantRecord(
    parsed.data.eventId,
    auth.userId
  );
  if (!participant || participant.approval_status !== "approved") {
    return {
      ok: false,
      error: "Only approved event participants can create a dare.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_santa_dare", {
    p_event_id: parsed.data.eventId,
    p_dare_title: parsed.data.dareTitle,
    p_dare_description: parsed.data.dareText,
  });

  if (error) {
    return { ok: false, error: formatGameFlowRpcError(error.message) };
  }

  const result = data as { ok?: boolean; error?: string; message?: string } | null;
  if (!result?.ok) {
    return {
      ok: false,
      error: result?.error || "Could not send dare to your Receiver.",
    };
  }

  revalidateGameFlowPaths();
  return {
    ok: true,
    message:
      result.message ||
      "Dare sent! Your Receiver has been notified to complete it.",
  };
}

export async function requestDifferentDareAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  const auth = await requireAuthenticatedUser();

  const parsed = requestDifferentDareSchema.safeParse({
    eventId: formData.get("eventId"),
    reason: formData.get("reason"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid dare change request.",
    };
  }

  const participant = await getParticipantRecord(
    parsed.data.eventId,
    auth.userId
  );
  if (!participant || participant.approval_status !== "approved") {
    return {
      ok: false,
      error: "Only approved participants can request a dare update.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_different_dare", {
    p_event_id: parsed.data.eventId,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return { ok: false, error: formatGameFlowRpcError(error.message) };
  }

  const result = data as { ok?: boolean; error?: string; message?: string } | null;
  if (!result?.ok) {
    return {
      ok: false,
      error: result?.error || "Could not send dare change request.",
    };
  }

  revalidateGameFlowPaths();
  return {
    ok: true,
    message:
      result.message || "Dare change request sent to your Secret Santa.",
  };
}

export async function submitDareProofAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  const auth = await requireAuthenticatedUser();

  const parsed = submitDareProofSchema.safeParse({
    eventId: formData.get("eventId"),
    proofText: formData.get("proofText"),
    proofUrl: formData.get("proofUrl") ?? "",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid dare proof.",
    };
  }

  const participant = await getParticipantRecord(
    parsed.data.eventId,
    auth.userId
  );
  if (!participant || participant.approval_status !== "approved") {
    return {
      ok: false,
      error: "Only approved event participants can submit dare proof.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_dare_proof", {
    p_event_id: parsed.data.eventId,
    p_proof_text: parsed.data.proofText,
    p_proof_url: parsed.data.proofUrl || null,
  });

  if (error) {
    return { ok: false, error: formatGameFlowRpcError(error.message) };
  }

  const result = data as { ok?: boolean; error?: string; message?: string } | null;
  if (!result?.ok) {
    return {
      ok: false,
      error: result?.error || "Could not submit dare proof.",
    };
  }

  revalidateGameFlowPaths();
  return {
    ok: true,
    message:
      result.message ||
      "Dare proof submitted! Awaiting verification to unlock the Gift stage.",
  };
}

export async function adminReviewDareAction(input: {
  eventId: string;
  recipientId: string;
  decision: "approved" | "rejected";
  reviewNote?: string;
}): Promise<SimpleActionResult> {
  await requireAdminUser();

  const parsed = adminReviewDareSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid dare review payload.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_review_dare", {
    p_event_id: parsed.data.eventId,
    p_receiver_id: parsed.data.recipientId,
    p_decision: parsed.data.decision,
    p_review_note: parsed.data.reviewNote || null,
  });

  if (error) {
    return { ok: false, error: formatGameFlowRpcError(error.message) };
  }

  const result = data as { ok?: boolean; error?: string; message?: string } | null;
  if (!result?.ok) {
    return {
      ok: false,
      error: result?.error || "Could not review dare submission.",
    };
  }

  revalidateGameFlowPaths();
  return {
    ok: true,
    message: result.message || `Dare ${parsed.data.decision}.`,
  };
}

export async function markGiftReceivedAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  const auth = await requireAuthenticatedUser();

  const parsed = markGiftReceivedSchema.safeParse({
    eventId: formData.get("eventId"),
    giftReceivedNote: formData.get("giftReceivedNote") ?? "",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid gift receipt update.",
    };
  }

  const participant = await getParticipantRecord(
    parsed.data.eventId,
    auth.userId
  );
  if (!participant || participant.approval_status !== "approved") {
    return {
      ok: false,
      error: "Only approved event participants can confirm gift receipt.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mark_gift_received", {
    p_event_id: parsed.data.eventId,
    p_gift_received_note: parsed.data.giftReceivedNote || null,
  });

  if (error) {
    return { ok: false, error: formatGameFlowRpcError(error.message) };
  }

  const result = data as { ok?: boolean; error?: string; message?: string } | null;
  if (!result?.ok) {
    return {
      ok: false,
      error: result?.error || "Could not confirm gift receipt.",
    };
  }

  revalidateGameFlowPaths();
  return {
    ok: true,
    message:
      result.message ||
      "Gift receipt confirmed! Your Secret Santa has been notified.",
  };
}

export async function markNotificationReadAction(
  notificationId: string
): Promise<SimpleActionResult> {
  await requireAuthenticatedUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_notification_read", {
    p_notification_id: notificationId,
  });
  if (error) {
    return { ok: false, error: formatGameFlowRpcError(error.message) };
  }
  revalidatePath("/notifications");
  revalidatePath("/admin/notifications");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function markAllNotificationsReadAction(
  eventId?: string | null
): Promise<SimpleActionResult> {
  await requireAuthenticatedUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_all_notifications_read", {
    p_event_id: eventId ?? null,
  });
  if (error) {
    return { ok: false, error: formatGameFlowRpcError(error.message) };
  }
  revalidatePath("/notifications");
  revalidatePath("/admin/notifications");
  revalidatePath("/", "layout");
  return { ok: true, message: "All notifications marked as read." };
}

export async function adminSendNotificationAction(
  _prevState: SimpleActionResult,
  formData: FormData
): Promise<SimpleActionResult> {
  await requireAdminUser();
  const rawRecipientIds = formData.getAll("recipientIds").map(String).filter(Boolean);

  const parsed = adminSendNotificationSchema.safeParse({
    eventId: formData.get("eventId"),
    title: formData.get("title"),
    message: formData.get("message"),
    actionUrl: formData.get("actionUrl") || "/notifications",
    recipientIds: rawRecipientIds.length > 0 ? rawRecipientIds : undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid notification payload.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_send_notification", {
    p_event_id: parsed.data.eventId,
    p_title: parsed.data.title,
    p_message: parsed.data.message,
    p_recipient_ids: parsed.data.recipientIds ?? null,
    p_action_url: parsed.data.actionUrl || "/notifications",
  });

  if (error) {
    return { ok: false, error: formatGameFlowRpcError(error.message) };
  }

  const res = data as { ok?: boolean; error?: string; sent_count?: number } | null;
  if (!res?.ok) {
    return { ok: false, error: res?.error || "Could not send notification." };
  }

  revalidatePath("/notifications");
  revalidatePath("/admin/notifications");
  return {
    ok: true,
    message: `Sent notification to ${res.sent_count ?? 0} participant(s).`,
  };
}
