import "server-only";
import { getSupabaseSecretKey } from "@/lib/env";
import {
  generateDerangementPairs,
  validateAssignments,
  type SantaPair,
} from "@/lib/santa-algorithm";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import type { AdminAssignmentRow } from "@/lib/types/database";

function isMissingRpcError(error: { code?: string; message?: string } | null): boolean {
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

export async function fetchAdminAssignments(eventId: string): Promise<{
  assignments: AdminAssignmentRow[];
  error: string | null;
}> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_get_assignments", {
    p_event_id: eventId,
  });

  if (!error) {
    return {
      assignments: (Array.isArray(data) ? data : []) as AdminAssignmentRow[],
      error: null,
    };
  }

  if (!isMissingRpcError(error) || !getSupabaseSecretKey()) {
    return { assignments: [], error: error.message };
  }

  try {
    const adminClient = createServiceRoleClient();
    const { data: rows, error: assignErr } = await adminClient
      .from("santa_assignments")
      .select("id, giver_id, receiver_id")
      .eq("event_id", eventId);

    if (assignErr) {
      return { assignments: [], error: assignErr.message };
    }

    const assignmentRows = (rows ?? []) as Array<{
      id: string;
      giver_id: string;
      receiver_id: string;
    }>;

    if (assignmentRows.length === 0) {
      return { assignments: [], error: null };
    }

    const userIds = Array.from(
      new Set(assignmentRows.flatMap((r) => [r.giver_id, r.receiver_id]))
    );

    const [{ data: profileRows, error: profileErr }, { data: usersData }] =
      await Promise.all([
        adminClient
          .from("profiles")
          .select("id, display_name, department, avatar_url")
          .in("id", userIds),
        adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      ]);

    if (profileErr) {
      return { assignments: [], error: profileErr.message };
    }

    const profileById = new Map(
      (
        (profileRows ?? []) as Array<{
          id: string;
          display_name: string;
          department: string | null;
          avatar_url: string | null;
        }>
      ).map((p) => [p.id, p])
    );

    const emailById = new Map(
      (usersData?.users ?? []).map((u) => [u.id, u.email ?? null])
    );

    const assignments: AdminAssignmentRow[] = assignmentRows
      .map((row) => {
        const santa = profileById.get(row.giver_id);
        const recipient = profileById.get(row.receiver_id);
        return {
          assignment_id: row.id,
          santa_id: row.giver_id,
          santa_name: santa?.display_name ?? "Participant",
          santa_email: emailById.get(row.giver_id) ?? null,
          santa_department: santa?.department ?? null,
          santa_avatar_url: santa?.avatar_url ?? null,
          recipient_id: row.receiver_id,
          recipient_name: recipient?.display_name ?? "Participant",
          recipient_email: emailById.get(row.receiver_id) ?? null,
          recipient_department: recipient?.department ?? null,
          recipient_avatar_url: recipient?.avatar_url ?? null,
        };
      })
      .sort((a, b) => a.santa_name.localeCompare(b.santa_name));

    return { assignments, error: null };
  } catch (err) {
    return {
      assignments: [],
      error:
        err instanceof Error ? err.message : "Failed to load assignments.",
    };
  }
}

export async function saveAdminAssignments(
  eventId: string,
  pairs: SantaPair[]
): Promise<{ ok: boolean; error?: string; message?: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_update_assignments", {
    p_event_id: eventId,
    p_pairs: pairs,
  });

  if (!error) {
    const result = data as {
      ok?: boolean;
      error?: string;
      message?: string;
    } | null;
    if (!result?.ok) {
      return {
        ok: false,
        error: result?.error || "Failed to update Secret Santa assignments.",
      };
    }
    return {
      ok: true,
      message:
        result.message ||
        `Secret Santa assignments updated for ${pairs.length} participants.`,
    };
  }

  if (!isMissingRpcError(error) || !getSupabaseSecretKey()) {
    return { ok: false, error: error.message };
  }

  try {
    const adminClient = createServiceRoleClient();
    const { data: eventRow, error: eventErr } = await adminClient
      .from("events")
      .select("id, event_status")
      .eq("id", eventId)
      .single<{ id: string; event_status: string }>();

    if (eventErr || !eventRow) {
      return { ok: false, error: eventErr?.message || "Event not found." };
    }
    if (eventRow.event_status === "cancelled") {
      return {
        ok: false,
        error: "Cannot update assignments for a cancelled event.",
      };
    }

    const { data: approvedRows, error: epErr } = await adminClient
      .from("event_participants")
      .select("user_id")
      .eq("event_id", eventId)
      .eq("approval_status", "approved");

    if (epErr) {
      return { ok: false, error: epErr.message };
    }

    const approvedIds = (
      (approvedRows ?? []) as Array<{ user_id: string }>
    ).map((r) => r.user_id);

    const validation = validateAssignments(approvedIds, pairs);
    if (!validation.valid) {
      return {
        ok: false,
        error: validation.reason || "Invalid Secret Santa pairings.",
      };
    }

    const { data: previousRows } = await adminClient
      .from("santa_assignments")
      .select("giver_id, receiver_id")
      .eq("event_id", eventId);

    const { error: delErr } = await adminClient
      .from("santa_assignments")
      .delete()
      .eq("event_id", eventId);

    if (delErr) {
      return { ok: false, error: delErr.message };
    }

    const { error: insErr } = await adminClient
      .from("santa_assignments")
      .insert(
        pairs.map((p) => ({
          event_id: eventId,
          giver_id: p.santaId,
          receiver_id: p.recipientId,
        }))
      );

    if (insErr) {
      // Best-effort restore of previous assignments if re-insert fails
      if (Array.isArray(previousRows) && previousRows.length > 0) {
        await adminClient.from("santa_assignments").insert(
          previousRows.map((r: { giver_id: string; receiver_id: string }) => ({
            event_id: eventId,
            giver_id: r.giver_id,
            receiver_id: r.receiver_id,
          }))
        );
      }
      return { ok: false, error: insErr.message };
    }

    await Promise.all(
      pairs.map((p) =>
        adminClient
          .from("gifts")
          .update({ receiver_id: p.recipientId })
          .eq("event_id", eventId)
          .eq("santa_id", p.santaId)
      )
    );

    return {
      ok: true,
      message: `Secret Santa assignments updated for ${pairs.length} participants.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to update assignments.",
    };
  }
}

export async function reshuffleAdminAssignments(
  eventId: string
): Promise<{ ok: boolean; error?: string; message?: string }> {
  const supabase = await createClient();
  const { data: participantRows, error } = await supabase.rpc(
    "admin_get_participants",
    { p_event_id: eventId }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  const approvedIds = (
    (Array.isArray(participantRows) ? participantRows : []) as Array<{
      user_id: string;
      approval_status: string;
    }>
  )
    .filter((p) => p.approval_status === "approved")
    .map((p) => p.user_id);

  if (approvedIds.length < 2) {
    return {
      ok: false,
      error: "At least 2 approved participants are required to reshuffle.",
    };
  }

  const pairs = generateDerangementPairs(approvedIds);
  const res = await saveAdminAssignments(eventId, pairs);
  if (!res.ok) return res;

  return {
    ok: true,
    message: `Secret Santa pairings reshuffled for ${approvedIds.length} participants.`,
  };
}
