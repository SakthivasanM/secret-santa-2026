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

interface CronCheckResult {
  ok: boolean;
  awaitingAdminReveal: boolean;
  message: string;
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

    const { data: activeEvents, error: fetchError } = await supabase
      .from("events")
      .select("id, name, start_at, reveal_at, revealed_at, event_status, timezone")
      .eq("event_status", "active")
      .is("revealed_at", null);

    if (fetchError) {
      return NextResponse.json(
        { ok: false, error: fetchError.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const eventsList = Array.isArray(activeEvents) ? activeEvents : [];
    const results: Array<{
      eventId: string;
      name: string;
      result: CronCheckResult;
    }> = [];
    const skipped: Array<{
      eventId: string | null;
      name: string;
      status: "invalid" | "skip";
      reason: string;
    }> = [];

    for (const ev of eventsList) {
      const evaluation = evaluateEventForReveal(ev, now);
      if (evaluation.status !== "due") {
        skipped.push({
          eventId: evaluation.eventId,
          name: evaluation.name,
          status: evaluation.status,
          reason: evaluation.reason,
        });
        continue;
      }

      // CRITICAL SECURITY REQUIREMENT: Never auto-reveal Secret Santas from cron.
      // Only the Admin can initiate the official global reveal after 100% Challenge 1 completion.
      results.push({
        eventId: evaluation.eventId,
        name: evaluation.name,
        result: {
          ok: true,
          awaitingAdminReveal: true,
          message:
            "Reveal timestamp reached; awaiting explicit Admin global reveal on /admin/reveal.",
        },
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
