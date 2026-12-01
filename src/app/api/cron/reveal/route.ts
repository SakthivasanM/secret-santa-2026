import { NextResponse } from "next/server";
import { timingSafeEqualStrings } from "@/lib/crypto";
import { getSupabaseSecretKey, isSupabaseConfigured } from "@/lib/env";
import { createServiceRoleClient } from "@/lib/supabase/server";

async function handleRevealCron(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET is not configured on the server." },
      { status: 500 }
    );
  }

  const authHeader = request.headers.get("authorization") || "";
  const expected = `Bearer ${cronSecret}`;
  if (!timingSafeEqualStrings(authHeader, expected)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized cron invocation." },
      { status: 401 }
    );
  }

  if (!isSupabaseConfigured() || !getSupabaseSecretKey()) {
    return NextResponse.json(
      { ok: false, error: "Supabase service role credentials missing." },
      { status: 500 }
    );
  }

  const supabase = createServiceRoleClient();
  const nowIso = new Date().toISOString();

  // Fetch all active unrevealed events whose reveal_at timestamp has passed
  const { data: dueEvents, error: fetchError } = await supabase
    .from("events")
    .select("id, title, reveal_at")
    .eq("is_active", true)
    .eq("is_revealed", false)
    .eq("assignments_generated", true)
    .lte("reveal_at", nowIso);

  if (fetchError) {
    return NextResponse.json(
      { ok: false, error: fetchError.message },
      { status: 500 }
    );
  }

  const results = [];
  for (const ev of dueEvents ?? []) {
    const { data: revealRes, error: rpcErr } = await supabase.rpc(
      "reveal_event_santa",
      {
        p_event_id: ev.id,
        p_force: false,
      }
    );

    results.push({
      eventId: ev.id,
      title: ev.title,
      result: rpcErr ? { ok: false, error: rpcErr.message } : revealRes,
    });
  }

  return NextResponse.json({
    ok: true,
    checkedAt: nowIso,
    processedCount: results.length,
    results,
  });
}

export async function GET(request: Request) {
  return handleRevealCron(request);
}

export async function POST(request: Request) {
  return handleRevealCron(request);
}
