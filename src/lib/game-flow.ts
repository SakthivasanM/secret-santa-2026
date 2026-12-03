import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fetchAdminAssignments } from "@/lib/admin-assignments";
import type {
  AdminChallenge1Row,
  AdminGameFlowRow,
  GiftReceivedBoardRow,
  GuessCandidate,
  ReceiverGameState,
  SantaDutyState,
} from "@/lib/types/database";

function isMissingGameFlowRpc(
  error: { code?: string; message?: string } | null
): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  return (
    code === "PGRST202" ||
    code === "42883" ||
    code === "42P01" ||
    msg.includes("could not find the function") ||
    msg.includes("does not exist")
  );
}

export async function fetchParticipantGameFlowData(eventId: string): Promise<{
  receiverState: ReceiverGameState | null;
  santaDuty: SantaDutyState | null;
  candidates: GuessCandidate[];
  giftBoard: GiftReceivedBoardRow[];
  migrationRequired: boolean;
  error: string | null;
}> {
  const supabase = await createClient();

  const [
    { data: receiverRows, error: recErr },
    { data: dutyRows, error: dutyErr },
    { data: candidateRows, error: candErr },
    { data: boardRows, error: boardErr },
  ] = await Promise.all([
    supabase.rpc("get_my_receiver_game_state", { p_event_id: eventId }),
    supabase.rpc("get_my_santa_duty_state", { p_event_id: eventId }),
    supabase.rpc("get_event_candidates_for_guess", { p_event_id: eventId }),
    supabase.rpc("get_event_gift_received_board", { p_event_id: eventId }),
  ]);

  const anyError = recErr || dutyErr || candErr || boardErr;
  if (anyError && isMissingGameFlowRpc(anyError)) {
    return {
      receiverState: null,
      santaDuty: null,
      candidates: [],
      giftBoard: [],
      migrationRequired: true,
      error: null,
    };
  }

  return {
    receiverState: (
      Array.isArray(receiverRows) ? receiverRows[0] ?? null : null
    ) as ReceiverGameState | null,
    santaDuty: (
      Array.isArray(dutyRows) ? dutyRows[0] ?? null : null
    ) as SantaDutyState | null,
    candidates: (Array.isArray(candidateRows)
      ? candidateRows
      : []) as GuessCandidate[],
    giftBoard: (Array.isArray(boardRows)
      ? boardRows
      : []) as GiftReceivedBoardRow[],
    migrationRequired: false,
    error: anyError?.message ?? null,
  };
}

export async function fetchAdminChallenge1Progress(eventId: string): Promise<{
  rows: AdminChallenge1Row[];
  totalApproved: number;
  completedCount: number;
  pendingCount: number;
  completionPct: number;
  allCompleted: boolean;
  migrationRequired: boolean;
  error: string | null;
}> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_get_challenge1_progress", {
    p_event_id: eventId,
  });

  if (error) {
    if (isMissingGameFlowRpc(error)) {
      return {
        rows: [],
        totalApproved: 0,
        completedCount: 0,
        pendingCount: 0,
        completionPct: 0,
        allCompleted: false,
        migrationRequired: true,
        error: null,
      };
    }
    return {
      rows: [],
      totalApproved: 0,
      completedCount: 0,
      pendingCount: 0,
      completionPct: 0,
      allCompleted: false,
      migrationRequired: false,
      error: error.message,
    };
  }

  const rows = (Array.isArray(data) ? data : []) as AdminChallenge1Row[];
  const totalApproved = rows.length;
  const completedCount = rows.filter(
    (r) => r.guess_status === "completed"
  ).length;
  const pendingCount = totalApproved - completedCount;
  const completionPct =
    totalApproved > 0 ? Math.round((completedCount / totalApproved) * 100) : 0;

  return {
    rows,
    totalApproved,
    completedCount,
    pendingCount,
    completionPct,
    allCompleted: totalApproved >= 2 && pendingCount === 0,
    migrationRequired: false,
    error: null,
  };
}

export async function fetchAdminGameFlow(eventId: string): Promise<{
  rows: AdminGameFlowRow[];
  migrationRequired: boolean;
  error: string | null;
}> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_get_game_flow", {
    p_event_id: eventId,
  });

  if (!error) {
    return {
      rows: (Array.isArray(data) ? data : []) as AdminGameFlowRow[],
      migrationRequired: false,
      error: null,
    };
  }

  if (!isMissingGameFlowRpc(error)) {
    return { rows: [], migrationRequired: false, error: error.message };
  }

  const fallback = await fetchAdminAssignments(eventId);
  return {
    rows: fallback.assignments.map((a) => ({
      assignment_id: a.assignment_id,
      santa_id: a.santa_id,
      santa_name: a.santa_name,
      santa_email: a.santa_email,
      santa_department: a.santa_department,
      santa_designation: null,
      santa_avatar_url: a.santa_avatar_url,
      recipient_id: a.recipient_id,
      recipient_name: a.recipient_name,
      recipient_email: a.recipient_email,
      recipient_department: a.recipient_department,
      recipient_designation: null,
      recipient_avatar_url: a.recipient_avatar_url,
      guessed_santa_name: null,
      guess_message: null,
      guess_is_correct: null,
      guessed_at: null,
      santa_revealed_at: null,
      dare_title: null,
      dare_text: null,
      dare_given_at: null,
      dare_change_requested_at: null,
      dare_change_reason: null,
      dare_proof_text: null,
      dare_proof_url: null,
      dare_submitted_at: null,
      dare_status: "not_assigned",
      dare_review_note: null,
      dare_reviewed_at: null,
      gift_status: "planning",
      purchased_at: null,
      wrapped_at: null,
      delivered_at: null,
      gift_received: false,
      gift_received_at: null,
      gift_received_note: null,
    })),
    migrationRequired: true,
    error: fallback.error,
  };
}

export async function fetchEventGiftReceivedBoard(eventId: string): Promise<{
  rows: GiftReceivedBoardRow[];
  migrationRequired: boolean;
  error: string | null;
}> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_event_gift_received_board", {
    p_event_id: eventId,
  });

  if (error) {
    if (isMissingGameFlowRpc(error)) {
      return { rows: [], migrationRequired: true, error: null };
    }
    return { rows: [], migrationRequired: false, error: error.message };
  }

  return {
    rows: (Array.isArray(data) ? data : []) as GiftReceivedBoardRow[],
    migrationRequired: false,
    error: null,
  };
}
