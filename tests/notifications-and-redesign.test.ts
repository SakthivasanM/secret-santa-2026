import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  computeParticipantJourneyTimeline,
  type ReceiverGameState,
} from "@/lib/types/database";
import {
  adminSendNotificationSchema,
  requestDifferentDareSchema,
} from "@/lib/validations/game-flow";
import { updateEventDetailsSchema } from "@/lib/validations/event";
import {
  adminUpdateParticipantProfileSchema,
  updateProfileSchema,
} from "@/lib/validations/gift";

const { mockRpc, mockUserAuth, mockAdminAuth, mockGetParticipant } =
  vi.hoisted(() => ({
    mockRpc: vi.fn(),
    mockUserAuth: vi.fn(),
    mockAdminAuth: vi.fn(),
    mockGetParticipant: vi.fn(),
  }));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: vi.fn(),
    set: vi.fn(),
  })),
}));

vi.mock("@/lib/auth", () => ({
  requireAuthenticatedUser: mockUserAuth,
  requireAdminUser: mockAdminAuth,
  getParticipantRecord: mockGetParticipant,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    rpc: mockRpc,
  })),
  createServiceRoleClient: vi.fn(() => ({})),
}));

import {
  adminSendNotificationAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
  requestDifferentDareAction,
} from "@/lib/actions/game-flow";
import {
  adminRemoveParticipantAction,
  adminUpdateParticipantProfileAction,
  closeRegistrationAndAllocateAction,
  reopenRegistrationAction,
  resetAndRegeneratePairsAction,
  updateParticipantStatusAction,
} from "@/lib/actions/admin";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";
const NOTIF_ID = "33333333-3333-4333-8333-333333333333";

function makeState(
  overrides: Partial<ReceiverGameState> = {}
): ReceiverGameState {
  return {
    has_assignment: true,
    allocation_locked: true,
    game_stage: "ALLOCATION_LOCKED",
    santa_revealed: false,
    santa_id: null,
    santa_name: null,
    santa_avatar_url: null,
    santa_department: null,
    santa_designation: null,
    santa_revealed_at: null,
    guessed_santa_id: null,
    guessed_santa_name: null,
    guess_message: null,
    guess_is_correct: null,
    guessed_at: null,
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
    gift_received: false,
    gift_received_at: null,
    gift_received_note: null,
    ...overrides,
  };
}

describe("Secret Santa 2026 Redesign Workflow & Notifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserAuth.mockResolvedValue({
      userId: USER_ID,
      email: "member@company.com",
      role: "participant",
    });
    mockAdminAuth.mockResolvedValue({
      userId: "99999999-9999-4999-8999-999999999999",
      email: "admin@company.com",
      role: "admin",
    });
    mockGetParticipant.mockResolvedValue({
      id: "44444444-4444-4444-8444-444444444444",
      event_id: EVENT_ID,
      user_id: USER_ID,
      approval_status: "approved",
      joined_at: "2026-12-18T10:00:00Z",
      approved_at: "2026-12-18T10:01:00Z",
    });
  });

  it("computes the 5-stage participant journey timeline sequentially", () => {
    const locked = computeParticipantJourneyTimeline(
      makeState({ allocation_locked: false })
    );
    expect(locked.map((s) => s.state)).toEqual([
      "locked",
      "locked",
      "locked",
      "locked",
      "locked",
    ]);

    const challenge1Open = computeParticipantJourneyTimeline(makeState());
    expect(challenge1Open.map((s) => s.state)).toEqual([
      "available",
      "locked",
      "locked",
      "locked",
      "locked",
    ]);

    const guessedWaitingReveal = computeParticipantJourneyTimeline(
      makeState({
        guessed_santa_id: "55555555-5555-4555-8555-555555555555",
        guessed_santa_name: "Alice",
        guessed_at: "2026-12-21T10:00:00Z",
      })
    );
    expect(guessedWaitingReveal[0].state).toBe("completed");
    expect(guessedWaitingReveal[1].state).toBe("locked");
    expect(guessedWaitingReveal[2].state).toBe("pending_approval");

    const dareApprovedGiftDelivered = computeParticipantJourneyTimeline(
      makeState({
        game_stage: "SANTA_REVEALED",
        santa_revealed: true,
        santa_name: "Alice",
        guessed_at: "2026-12-21T10:00:00Z",
        dare_status: "approved",
        gift_status: "delivered",
      })
    );
    expect(dareApprovedGiftDelivered.map((s) => s.state)).toEqual([
      "completed",
      "completed",
      "completed",
      "completed",
      "available",
    ]);

    const finished = computeParticipantJourneyTimeline(
      makeState({
        game_stage: "COMPLETED",
        santa_revealed: true,
        guessed_at: "2026-12-21T10:00:00Z",
        dare_status: "approved",
        gift_status: "received",
        gift_received: true,
      })
    );
    expect(finished.every((s) => s.state === "completed")).toBe(true);
  });

  it("validates event edit, participant edit with designation, and dare change requests", () => {
    expect(
      updateEventDetailsSchema.safeParse({
        eventId: EVENT_ID,
        name: "Development Team Secret Santa 2026",
        minBudgetInr: 300,
        maxBudgetInr: 500,
        startAt: "2026-12-21T09:00",
        revealAt: "2026-12-25T16:00",
        registrationOpen: true,
      }).success
    ).toBe(true);

    expect(
      updateProfileSchema.safeParse({
        displayName: "Asha Nair",
        department: "Engineering",
        designation: "Senior Full-Stack Engineer",
      }).success
    ).toBe(true);

    expect(
      adminUpdateParticipantProfileSchema.safeParse({
        eventId: EVENT_ID,
        userId: USER_ID,
        displayName: "Asha Nair",
        department: "Platform",
        designation: "Staff Engineer",
      }).success
    ).toBe(true);

    expect(
      requestDifferentDareSchema.safeParse({
        eventId: EVENT_ID,
        reason: "Working remotely today so desk decoration photo is not possible.",
      }).success
    ).toBe(true);
  });

  it("executes dare change request, admin participant edit/remove, and notification actions", async () => {
    mockRpc.mockResolvedValueOnce({
      data: { ok: true, message: "Change request sent!" },
      error: null,
    });
    const reqFd = new FormData();
    reqFd.set("eventId", EVENT_ID);
    reqFd.set("reason", "Need a remote-friendly dare today.");
    expect((await requestDifferentDareAction({ ok: false }, reqFd)).ok).toBe(
      true
    );
    expect(mockRpc).toHaveBeenCalledWith("request_different_dare", {
      p_event_id: EVENT_ID,
      p_reason: "Need a remote-friendly dare today.",
    });

    mockRpc.mockResolvedValueOnce({ data: { ok: true }, error: null });
    expect(
      (
        await adminUpdateParticipantProfileAction({
          eventId: EVENT_ID,
          userId: USER_ID,
          displayName: "Updated Member",
          department: "QA",
          designation: "SDET II",
        })
      ).ok
    ).toBe(true);

    mockRpc.mockResolvedValueOnce({ data: { ok: true }, error: null });
    expect(
      (await adminRemoveParticipantAction({ eventId: EVENT_ID, userId: USER_ID })).ok
    ).toBe(true);

    mockRpc.mockResolvedValueOnce({ data: null, error: null });
    expect((await markNotificationReadAction(NOTIF_ID)).ok).toBe(true);

    mockRpc.mockResolvedValueOnce({ data: null, error: null });
    expect((await markAllNotificationsReadAction(EVENT_ID)).ok).toBe(true);

    expect(
      adminSendNotificationSchema.safeParse({
        eventId: EVENT_ID,
        title: "Ceremony at 4 PM IST",
        message: "Submit Find Your Secret Santa before 3:30 PM IST!",
      }).success
    ).toBe(true);

    mockRpc.mockResolvedValueOnce({
      data: { ok: true, sent_count: 15 },
      error: null,
    });
    const notifFd = new FormData();
    notifFd.set("eventId", EVENT_ID);
    notifFd.set("title", "Ceremony at 4 PM IST");
    notifFd.set("message", "Submit Find Your Secret Santa before 3:30 PM IST!");
    const notifRes = await adminSendNotificationAction({ ok: false }, notifFd);
    expect(notifRes.ok).toBe(true);
    expect(notifRes.message).toContain("15 participant(s)");
  });

  it("verifies migration 0014 preserves data, disables legacy seeding, and sets DROP FUNCTION IF EXISTS before CREATE FUNCTION", () => {
    const sqlPath = path.resolve(
      __dirname,
      "../supabase/migrations/0014_secret_santa_redesign_workflow.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    expect(sql).toContain("ADD COLUMN IF NOT EXISTS designation TEXT");
    expect(sql).toContain("DROP TRIGGER IF EXISTS trg_seed_default_challenges ON public.events;");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.notifications");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.game_audit_logs");
    expect(sql).toContain(
      "CHECK (gift_status IN ('planning', 'purchased', 'wrapped', 'delivered', 'received'))"
    );
    expect(sql).toContain("DROP FUNCTION IF EXISTS public.get_my_receiver_game_state(UUID);");
    expect(sql).toContain("DROP FUNCTION IF EXISTS public.get_my_santa_duty_state(UUID);");
    expect(sql).toContain("DROP FUNCTION IF EXISTS public.admin_get_game_flow(UUID);");
    expect(sql).toContain("DROP FUNCTION IF EXISTS public.request_different_dare(UUID, TEXT);");
    const sqlWithoutComments = sql.replace(/--.*$/gm, "");
    expect(sqlWithoutComments).not.toMatch(/DROP\s+TABLE\s+/i);
    expect(sqlWithoutComments).not.toMatch(/TRUNCATE\s+TABLE\s+/i);

    const noAutoCreate = path.resolve(
      __dirname,
      "../src/components/admin/CreateParticipantsCard.tsx"
    );
    expect(fs.readFileSync(noAutoCreate, "utf8")).not.toContain("Welcome@12345");
  });

  it("supports open-registration pair regeneration, closure allocation, reopening invalidation, and 0016 DB invariants", async () => {
    mockRpc.mockResolvedValueOnce({
      data: { ok: true, assigned_count: 6, regenerated: true },
      error: null,
    });
    const approveRes = await updateParticipantStatusAction(
      "66666666-6666-4666-8666-666666666666",
      "approved"
    );
    expect(approveRes.ok).toBe(true);
    expect(approveRes.message).toContain("6 eligible participants");

    mockRpc.mockResolvedValueOnce({
      data: {
        ok: true,
        message: "Generated valid random Secret Santa pairs (v3).",
      },
      error: null,
    });
    const regenRes = await resetAndRegeneratePairsAction(EVENT_ID);
    expect(regenRes.ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith("admin_reset_and_regenerate_pairs", {
      p_event_id: EVENT_ID,
    });

    mockRpc.mockResolvedValueOnce({
      data: {
        ok: true,
        message: "Registration closed! Fresh final Secret Santa pairs generated.",
      },
      error: null,
    });
    const closeRes = await closeRegistrationAndAllocateAction(EVENT_ID);
    expect(closeRes.ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith(
      "admin_close_registration_and_allocate",
      { p_event_id: EVENT_ID }
    );

    mockRpc.mockResolvedValueOnce({
      data: {
        ok: true,
        message: "Registration reopened and previous unstarted pairs invalidated.",
      },
      error: null,
    });
    const reopenRes = await reopenRegistrationAction(EVENT_ID);
    expect(reopenRes.ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith("admin_reopen_registration", {
      p_event_id: EVENT_ID,
    });

    const sql0016Path = path.resolve(
      __dirname,
      "../supabase/migrations/0016_registration_pair_allocation_workflow.sql"
    );
    const sql0016 = fs.readFileSync(sql0016Path, "utf8");
    const clean0016 = sql0016.replace(/--.*$/gm, "");
    expect(sql0016).toContain("allocation_version INTEGER NOT NULL DEFAULT 0");
    expect(sql0016).toContain("pg_catalog.gen_random_uuid()");
    expect(sql0016).toContain("CREATE FUNCTION public.admin_reset_and_regenerate_pairs");
    expect(sql0016).toContain("CREATE FUNCTION public.admin_close_registration_and_allocate");
    expect(sql0016).toContain("CREATE FUNCTION public.admin_reopen_registration");
    expect(sql0016).toContain("v_guess_count > 0");
    expect(clean0016).not.toMatch(/DROP\s+TABLE\s+/i);
    expect(clean0016).not.toMatch(/TRUNCATE\s+TABLE\s+/i);
  });
});
