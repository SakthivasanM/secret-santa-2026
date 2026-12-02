import { NextResponse } from "next/server";
import {
  EVENT_TIMEZONE,
  evaluateEventForReveal,
  toISTDateString,
} from "@/lib/cron-reveal";
import { timingSafeEqualStrings } from "@/lib/crypto";
import { getSupabaseSecretKey, isSupabaseConfigured } from "@/lib/env";
import { createServiceRoleClient } from "@/lib/supabase/server";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

interface RevealRpcResponse {
  ok?: boolean;
  already_revealed?: boolean;
  not_yet_due?: boolean;
  revealed_at?: string | null;
  assignment_count?: number;
  error?: string;
}

function sanitizeRpcResult(data: unknown): RevealRpcResponse {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, error: "Invalid reveal RPC response." };
  }
  const res = data as Record<string, unknown>;
  return {
    ok: typeof res.ok === "boolean" ? res.ok : false,
    already_revealed:
      typeof res.already_revealed === "boolean"
        ? res.already_revealed
        : undefined,
    not_yet_due:
      typeof res.not_yet_due === "boolean" ? res.not_yet_due : undefined,
    revealed_at:
      typeof res.revealed_at === "string" ? res.revealed_at : undefined,
    assignment_count:
      typeof res.assignment_count === "number"
        ? res.assignment_count
        : undefined,
    error: typeof res.error === "string" ? res.error : undefined,
  };
}

async function handleRevealCron(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || cronSecret.trim().length === 0) {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET is not configured on the server." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${cronSecret}`;
  if (!timingSafeEqualStrings(authHeader, expected)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized cron invocation." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  if (!isSupabaseConfigured() || !getSupabaseSecretKey()) {
    return NextResponse.json(
      { ok: false, error: "Supabase service role credentials missing." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const supabase = createServiceRoleClient();
    const now = new Date();
    const nowIso = now.toISOString();
    const todayIST = toISTDateString(now);

    // Fetch active, unrevealed events and validate dates/timestamps in Asia/Kolkata
    const { data: activeEvents, error: fetchError } = await supabase
      .from("events")
      .select(
        "id, title, start_date, end_date, reveal_at, timezone, status, is_active, is_revealed, assignments_generated"
      )
      .eq("is_active", true)
      .eq("is_revealed", false);

    if (fetchError) {
      return NextResponse.json(
        { ok: false, error: fetchError.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const eventsList = Array.isArray(activeEvents) ? activeEvents : [];
    const results: Array<{
      eventId: string;
      title: string;
      result: RevealRpcResponse;
    }> = [];
    const skipped: Array<{
      eventId: string | null;
      title: string;
      status: "invalid" | "skip";
      reason: string;
    }> = [];

    for (const ev of eventsList) {
      const evaluation = evaluateEventForReveal(ev, now);
      if (evaluation.status !== "due") {
        skipped.push({
          eventId: evaluation.eventId,
          title: evaluation.title,
          status: evaluation.status,
          reason: evaluation.reason,
        });
        continue;
      }

      const { data: revealRes, error: rpcErr } = await supabase.rpc(
        "reveal_event_santa",
        {
          p_event_id: evaluation.eventId,
          p_force: false,
        }
      );

      results.push({
        eventId: evaluation.eventId,
        title: evaluation.title,
        result: rpcErr
          ? { ok: false, error: rpcErr.message }
          : sanitizeRpcResult(revealRes),
      });
    }

    return NextResponse.json(
      {
        ok: true,
        timezone: EVENT_TIMEZONE,
        checkedAt: nowIso,
        todayIST,
        processedCount: results.length,
        skippedCount: skipped.length,
        results,
        skipped,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unexpected cron reveal failure.";
    return NextResponse.json(
      { ok: false, error: message },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function GET(request: Request) {
  return handleRevealCron(request);
}

export async function POST(request: Request) {
  return handleRevealCron(request);
}
