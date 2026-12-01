import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "secret-santa-2026",
    supabaseConfigured: isSupabaseConfigured(),
    timezone: "Asia/Kolkata",
  });
}
