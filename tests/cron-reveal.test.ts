import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  evaluateEventForReveal,
  isValidCalendarDate,
  parseTimestampInIST,
  toISTDateString,
} from "@/lib/cron-reveal";

const { mockRpc, mockEqSecond, mockFrom } = vi.hoisted(
  () => {
    const mockRpc = vi.fn();
    const mockEqSecond = vi.fn();
    const mockEqFirst = vi.fn(() => ({ eq: mockEqSecond }));
    const mockSelect = vi.fn(() => ({ eq: mockEqFirst }));
    const mockFrom = vi.fn(() => ({ select: mockSelect }));
    return { mockRpc, mockEqSecond, mockFrom };
  }
);

vi.mock("@/lib/supabase/server", () => ({
  createServiceRoleClient: vi.fn(() => ({
    from: mockFrom,
    rpc: mockRpc,
  })),
}));

import { GET as cronRevealGet, POST as cronRevealPost } from "@/app/api/cron/reveal/route";

const VALID_EVENT_ID = "11111111-1111-4111-8111-111111111111";

describe("Asia/Kolkata Date & Reveal Evaluation", () => {
  it("formats UTC instants to Asia/Kolkata YYYY-MM-DD dates across midnight boundaries", () => {
    // 2026-12-24 18:30:00 UTC == 2026-12-25 00:00:00 IST
    expect(toISTDateString(new Date("2026-12-24T18:30:00.000Z"))).toBe(
      "2026-12-25"
    );
    // 2026-12-24 18:29:59 UTC == 2026-12-24 23:59:59 IST
    expect(toISTDateString(new Date("2026-12-24T18:29:59.000Z"))).toBe(
      "2026-12-24"
    );
  });

  it("validates strict calendar dates and parses offsetless timestamps in Asia/Kolkata", () => {
    expect(isValidCalendarDate("2026-12-25")).toBe(true);
    expect(isValidCalendarDate("2026-02-30")).toBe(false);
    expect(isValidCalendarDate("not-a-date")).toBe(false);

    const parsedLocal = parseTimestampInIST("2026-12-25T05:30");
    expect(parsedLocal?.toISOString()).toBe("2026-12-25T00:00:00.000Z");

    const parsedInvalid = parseTimestampInIST("2026-02-30T05:30:00Z");
    expect(parsedInvalid).toBeNull();
  });

  it("marks event due on scheduled final day at 0 0 * * * UTC (05:30 AM IST)", () => {
    const cronInstant = new Date("2026-12-25T00:00:05.000Z"); // 05:30:05 IST
    const res = evaluateEventForReveal(
      {
        id: VALID_EVENT_ID,
        title: "Dev Team Secret Santa 2026",
        start_date: "2026-12-21",
        end_date: "2026-12-25",
        reveal_at: "2026-12-25T05:30:00+05:30",
        is_active: true,
        is_revealed: false,
        assignments_generated: true,
      },
      cronInstant
    );
    expect(res.status).toBe("due");
  });

  it("does not reveal an event before its reveal_at timestamp has passed", () => {
    const earlyMorningIST = new Date("2026-12-25T00:00:00.000Z"); // 05:30 IST
    const res = evaluateEventForReveal(
      {
        id: VALID_EVENT_ID,
        title: "Dev Team Secret Santa 2026",
        start_date: "2026-12-21",
        end_date: "2026-12-25",
        reveal_at: "2026-12-25T18:00:00+05:30",
        is_active: true,
        is_revealed: false,
        assignments_generated: true,
      },
      earlyMorningIST
    );
    expect(res.status).toBe("skip");
  });

  it("skips already-revealed events and events without assignments", () => {
    const now = new Date("2026-12-26T00:00:00.000Z");

    const alreadyRevealed = evaluateEventForReveal(
      {
        id: VALID_EVENT_ID,
        title: "Already Revealed",
        start_date: "2026-12-21",
        end_date: "2026-12-25",
        reveal_at: "2026-12-25T05:30:00+05:30",
        is_active: true,
        is_revealed: true,
        assignments_generated: true,
      },
      now
    );
    expect(alreadyRevealed.status).toBe("skip");

    const noAssignments = evaluateEventForReveal(
      {
        id: VALID_EVENT_ID,
        title: "No Assignments",
        start_date: "2026-12-21",
        end_date: "2026-12-25",
        reveal_at: "2026-12-25T05:30:00+05:30",
        is_active: true,
        is_revealed: false,
        assignments_generated: false,
      },
      now
    );
    expect(noAssignments.status).toBe("skip");
  });

  it("handles missing or invalid event data safely without throwing", () => {
    const now = new Date("2026-12-25T00:00:05.000Z");
    expect(evaluateEventForReveal(null, now).status).toBe("invalid");
    expect(evaluateEventForReveal({ id: "bad-uuid" }, now).status).toBe(
      "invalid"
    );
    expect(
      evaluateEventForReveal(
        {
          id: VALID_EVENT_ID,
          title: "Broken Dates",
          start_date: "2026-12-25",
          end_date: "2026-12-21",
          reveal_at: "2026-12-25T05:30:00+05:30",
          is_active: true,
          is_revealed: false,
          assignments_generated: true,
        },
        now
      ).status
    ).toBe("invalid");
    expect(
      evaluateEventForReveal(
        {
          id: VALID_EVENT_ID,
          title: "Missing Reveal Timestamp",
          start_date: "2026-12-21",
          end_date: "2026-12-25",
          reveal_at: null,
          is_active: true,
          is_revealed: false,
          assignments_generated: true,
        },
        now
      ).status
    ).toBe("invalid");
  });
});

describe("/api/cron/reveal Route Handler", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = "test-cron-secret-value-at-least-32-chars";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    process.env.SUPABASE_SECRET_KEY = "sb_secret_test";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.useRealTimers();
  });

  it("returns 500 when CRON_SECRET is missing", async () => {
    delete process.env.CRON_SECRET;
    const res = await cronRevealGet(
      new Request("http://localhost:3000/api/cron/reveal")
    );
    expect(res.status).toBe(500);
  });

  it("rejects missing or invalid CRON_SECRET on GET and POST", async () => {
    const resNoAuth = await cronRevealPost(
      new Request("http://localhost:3000/api/cron/reveal", { method: "POST" })
    );
    expect(resNoAuth.status).toBe(401);

    const resWrongAuth = await cronRevealGet(
      new Request("http://localhost:3000/api/cron/reveal", {
        headers: { Authorization: "Bearer wrong-secret" },
      })
    );
    expect(resWrongAuth.status).toBe(401);
  });

  it("reveals due events once, stays idempotent on repeat calls, and skips invalid events", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-25T00:00:05.000Z")); // 05:30:05 IST

    mockEqSecond.mockResolvedValueOnce({
      data: [
        {
          id: VALID_EVENT_ID,
          title: "Dev Team Secret Santa 2026",
          start_date: "2026-12-21",
          end_date: "2026-12-25",
          reveal_at: "2026-12-25T05:30:00+05:30",
          timezone: "Asia/Kolkata",
          status: "active",
          is_active: true,
          is_revealed: false,
          assignments_generated: true,
        },
        {
          id: "22222222-2222-4222-8222-222222222222",
          title: "Corrupted Event",
          start_date: "2026-12-21",
          end_date: "2026-12-25",
          reveal_at: "invalid-timestamp",
          timezone: "Asia/Kolkata",
          status: "active",
          is_active: true,
          is_revealed: false,
          assignments_generated: true,
        },
      ],
      error: null,
    });

    mockRpc.mockResolvedValueOnce({
      data: {
        ok: true,
        already_revealed: false,
        revealed_at: "2026-12-25T00:00:05.000Z",
        assignment_count: 10,
      },
      error: null,
    });

    const firstRes = await cronRevealGet(
      new Request("http://localhost:3000/api/cron/reveal", {
        headers: {
          Authorization: `Bearer ${process.env.CRON_SECRET}`,
        },
      })
    );
    expect(firstRes.status).toBe(200);
    const firstBody = await firstRes.json();
    expect(firstBody.ok).toBe(true);
    expect(firstBody.timezone).toBe("Asia/Kolkata");
    expect(firstBody.todayIST).toBe("2026-12-25");
    expect(firstBody.processedCount).toBe(1);
    expect(firstBody.skippedCount).toBe(1);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith("reveal_event_santa", {
      p_event_id: VALID_EVENT_ID,
      p_force: false,
    });
    expect(JSON.stringify(firstBody)).not.toContain("santa_id");
    expect(JSON.stringify(firstBody)).not.toContain("recipient_id");

    // Second invocation (after reveal, Supabase returns no unrevealed events)
    mockEqSecond.mockResolvedValueOnce({ data: [], error: null });
    const secondRes = await cronRevealGet(
      new Request("http://localhost:3000/api/cron/reveal", {
        headers: {
          Authorization: `Bearer ${process.env.CRON_SECRET}`,
        },
      })
    );
    expect(secondRes.status).toBe(200);
    const secondBody = await secondRes.json();
    expect(secondBody.processedCount).toBe(0);
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });

  it("verifies vercel.json uses daily 0 0 * * * cron schedule for /api/cron/reveal", () => {
    const vercelPath = path.resolve(__dirname, "../vercel.json");
    const parsed = JSON.parse(fs.readFileSync(vercelPath, "utf8")) as {
      $schema?: string;
      crons?: Array<{ path: string; schedule: string }>;
    };
    expect(parsed.$schema).toBe("https://openapi.vercel.sh/vercel.json");
    expect(parsed.crons).toEqual([
      { path: "/api/cron/reveal", schedule: "0 0 * * *" },
    ]);
  });
});
