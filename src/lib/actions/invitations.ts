"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminUser, requireAuthenticatedUser } from "@/lib/auth";
import { parseTimestampInIST } from "@/lib/cron-reveal";
import { PARTICIPANT_EVENT_COOKIE } from "@/lib/events";
import { checkMemoryRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import type { GeneratedInvitationCode } from "@/lib/types/database";
import {
  createInvitationSchema,
  redeemInvitationSchema,
} from "@/lib/validations/invitation";

export interface InviteCreateResult {
  ok: boolean;
  error?: string;
  codes?: GeneratedInvitationCode[];
  message?: string;
}

export interface RedeemResult {
  ok: boolean;
  error?: string;
  eventId?: string;
  message?: string;
}

export async function createInvitationCodeAction(
  _prevState: InviteCreateResult,
  formData: FormData
): Promise<InviteCreateResult> {
  await requireAdminUser();

  const parsed = createInvitationSchema.safeParse({
    eventId: formData.get("eventId"),
    count: formData.get("count"),
    maxUses: formData.get("maxUses") ?? 1,
    expiresAt: formData.get("expiresAt"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid invitation settings.",
    };
  }

  const parsedExpiry = parseTimestampInIST(parsed.data.expiresAt);
  if (!parsedExpiry) {
    return { ok: false, error: "Invalid expiration date/time." };
  }

  const supabase = await createClient();
  const rpcArgs: {
    p_event_id: string;
    p_count: number;
    p_expires_at: string;
    p_max_uses?: number;
  } = {
    p_event_id: parsed.data.eventId,
    p_count: parsed.data.count,
    p_expires_at: parsedExpiry.toISOString(),
  };

  if (parsed.data.maxUses > 1) {
    rpcArgs.p_max_uses = parsed.data.maxUses;
  }

  const { data, error } = await supabase.rpc(
    "generate_invitation_codes",
    rpcArgs
  );

  if (error) {
    const isMissingMaxUsesRpc =
      parsed.data.maxUses > 1 &&
      (error.message?.includes("p_max_uses") ||
        error.message?.includes("Could not find the function"));
    return {
      ok: false,
      error: isMissingMaxUsesRpc
        ? "Multi-use team invite codes require running supabase/migrations/0012_team_multi_use_invite_codes.sql in Supabase SQL Editor first."
        : error.message || "Failed to generate invitation codes.",
    };
  }

  const codes = (Array.isArray(data) ? data : []) as GeneratedInvitationCode[];
  revalidatePath("/admin/invitations");
  const usageLabel =
    parsed.data.maxUses > 1
      ? `shared team invitation code (${parsed.data.maxUses} max uses each)`
      : `single-use invitation code${codes.length === 1 ? "" : "s"}`;
  return {
    ok: true,
    codes,
    message: `Generated ${codes.length} ${usageLabel}! Copy ${codes.length === 1 ? "it" : "them"} now — only SHA-256 hashes are stored.`,
  };
}

export async function toggleInvitationCodeAction(
  codeId: string,
  nextActive: boolean
): Promise<{ ok: boolean; error?: string }> {
  await requireAdminUser();
  const parsedId = z.string().uuid("Invalid invitation code ID.").safeParse(codeId);
  if (!parsedId.success) {
    return { ok: false, error: parsedId.error.issues[0]?.message };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_toggle_invitation_code", {
    p_code_id: parsedId.data,
    p_is_active: nextActive,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const res = data as { ok?: boolean; error?: string } | null;
  if (!res?.ok) {
    return { ok: false, error: res?.error || "Unable to update invitation code." };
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

  const normalizedCode = parsed.data.code.trim().toUpperCase();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("redeem_invitation", {
    p_code: normalizedCode,
  });

  if (error) {
    return {
      ok: false,
      error: error.message || "Unable to validate invitation code.",
    };
  }

  const rows = Array.isArray(data) ? data : [];
  const row = rows[0] as
    | { participant_id: string; event_id: string; approval_status: string }
    | undefined;

  if (!row?.participant_id) {
    return {
      ok: false,
      error: "Invitation code could not be redeemed.",
    };
  }

  const cookieStore = await cookies();
  cookieStore.set(PARTICIPANT_EVENT_COOKIE, row.event_id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath("/", "layout");
  revalidatePath("/join-event");
  revalidatePath("/dashboard");
  revalidatePath("/admin/participants");
  return {
    ok: true,
    eventId: row.event_id,
    message:
      "Invitation redeemed! Your registration is pending admin approval.",
  };
}
