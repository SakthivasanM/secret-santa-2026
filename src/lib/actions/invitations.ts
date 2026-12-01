"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminUser, requireAuthenticatedUser } from "@/lib/auth";
import {
  generateInvitationCode,
  hashInvitationCode,
} from "@/lib/crypto";
import { checkMemoryRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import {
  createInvitationSchema,
  redeemInvitationSchema,
} from "@/lib/validations/invitation";

export interface InviteCreateResult {
  ok: boolean;
  error?: string;
  plainCode?: string;
  message?: string;
}

export interface RedeemResult {
  ok: boolean;
  error?: string;
  eventTitle?: string;
  message?: string;
}

export async function createInvitationCodeAction(
  _prevState: InviteCreateResult,
  formData: FormData
): Promise<InviteCreateResult> {
  const admin = await requireAdminUser();

  const parsed = createInvitationSchema.safeParse({
    eventId: formData.get("eventId"),
    label: formData.get("label"),
    maxUses: formData.get("maxUses"),
    expiresAt: formData.get("expiresAt") || null,
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid invitation settings.",
    };
  }

  const { plainCode, prefix } = generateInvitationCode();
  const codeHash = hashInvitationCode(plainCode);

  const expiresIso = parsed.data.expiresAt
    ? new Date(`${parsed.data.expiresAt}:00+05:30`).toISOString()
    : null;

  const supabase = await createClient();
  const { error } = await supabase.from("invitation_codes").insert({
    event_id: parsed.data.eventId,
    label: parsed.data.label,
    code_prefix: prefix,
    code_hash: codeHash,
    max_uses: parsed.data.maxUses,
    expires_at: expiresIso,
    is_enabled: true,
    created_by: admin.userId,
  });

  if (error) {
    return {
      ok: false,
      error: error.message || "Failed to generate invitation code.",
    };
  }

  revalidatePath("/admin/invitations");
  return {
    ok: true,
    plainCode,
    message:
      "Invitation code created! Copy it now — only its cryptographic hash is stored in the database.",
  };
}

export async function toggleInvitationCodeAction(
  codeId: string,
  nextEnabled: boolean
): Promise<{ ok: boolean; error?: string }> {
  await requireAdminUser();
  const parsedId = z.string().uuid("Invalid invitation code ID.").safeParse(codeId);
  if (!parsedId.success) {
    return { ok: false, error: parsedId.error.issues[0]?.message };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("invitation_codes")
    .update({ is_enabled: nextEnabled })
    .eq("id", parsedId.data);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/invitations");
  return { ok: true };
}

export async function redeemInvitationCodeAction(
  _prevState: RedeemResult,
  formData: FormData
): Promise<RedeemResult> {
  const auth = await requireAuthenticatedUser();

  const limit = checkMemoryRateLimit(
    `redeem:${auth.userId}`,
    8,
    15 * 60 * 1000
  );
  if (!limit.allowed) {
    return {
      ok: false,
      error: `Too many attempts. Please wait ${limit.retryAfterSeconds}s before trying again.`,
    };
  }

  const parsed = redeemInvitationSchema.safeParse({
    code: formData.get("code"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid invitation code format.",
    };
  }

  const codeHash = hashInvitationCode(parsed.data.code);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("redeem_invitation_code", {
    p_code_hash: codeHash,
  });

  if (error) {
    return {
      ok: false,
      error: error.message || "Unable to validate invitation code.",
    };
  }

  const res = data as {
    ok: boolean;
    error?: string;
    event_title?: string;
  };

  if (!res?.ok) {
    return {
      ok: false,
      error: res?.error || "Invitation code could not be redeemed.",
    };
  }

  revalidatePath("/join-event");
  revalidatePath("/dashboard");
  revalidatePath("/admin/participants");
  return {
    ok: true,
    eventTitle: res.event_title,
    message: `Successfully requested to join ${res.event_title ?? "Secret Santa 2026"}! Awaiting admin approval.`,
  };
}
