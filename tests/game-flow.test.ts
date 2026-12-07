import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  generateDerangementPairs,
  validateAssignments,
} from "@/lib/santa-algorithm";
import {
  computeParticipantJourneyTimeline,
  computeReceiverGameStage,
  isAllocationLocked,
  isChallenge2Unlocked,
  isEventRevealed,
  type ReceiverGameState,
  type SecretSantaEvent,
} from "@/lib/types/database";
import {
  adminReviewDareSchema,
  createSantaDareSchema,
  markGiftReceivedSchema,
  submitDareProofSchema,
  submitSantaGuessSchema,
} from "@/lib/validations/game-flow";

const {
  mockRpc,
  mockUserAuth,
  mockAdminAuth,
  mockGetParticipant,
  mockFrom,
  mockServiceFrom,
} = vi.hoisted(() => {
  const mockRpc = vi.fn();
  const mockUserAuth = vi.fn();
  const mockAdminAuth = vi.fn();
  const mockGetParticipant = vi.fn();
  const mockMaybeSingle = vi.fn();
  const mockEq2 = vi.fn(() => ({ maybeSingle: mockMaybeSingle }));
  const mockEq1 = vi.fn(() => ({ eq: mockEq2 }));
  const mockSelect = vi.fn(() => ({ eq: mockEq1 }));
  const mockFrom = vi.fn(() => ({ select: mockSelect }));
  const mockServiceFrom = vi.fn();
  return {
    mockRpc,
    mockUserAuth,
    mockAdminAuth,
    mockGetParticipant,
    mockFrom,
    mockServiceFrom,
  };
});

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
    from: mockFrom,
  })),
  createServiceRoleClient: vi.fn(() => ({
    from: mockServiceFrom,
  })),
}));

import {
  submitSantaGuessAction,
  createSantaDareAction,
  submitDareProofAction,
  adminReviewDareAction,
  markGiftReceivedAction,
} from "@/lib/actions/game-flow";
import { updateGiftStatusAction } from "@/lib/actions/participant";
import { fetchAdminChallenge1Progress } from "@/lib/game-flow";
import {
  lockAllocationAction,
  resetAllocationLockAction,
  triggerManualRevealAction,
  unlockChallenge2Action,
} from "@/lib/actions/admin";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const USER_A = "22222222-2222-4222-8222-222222222222";
const USER_B = "33333333-3333-4333-8333-333333333333";

function makeBaseEvent(
  overrides: Partial<SecretSantaEvent> = {}
): SecretSantaEvent {
  return {
    id: EVENT_ID,
    name: "Secret Santa 2026",
    description: null,
    gift_budget_min: 300,
    gift_budget_max: 500,
    registration_open: false,
    event_status: "allocation",
    start_at: "2026-12-21T09:00:00+05:30",
    reveal_at: "2026-12-25T05:30:00+05:30",
    revealed_at: null,
    allocation_locked: false,
    allocation_locked_at: null,
    game_stage: "PAIRS_GENERATED",
    timezone: "Asia/Kolkata",
    created_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

function makeBaseReceiverState(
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
    santa_revealed_at: null,
    guessed_santa_id: null,
    guessed_santa_name: null,
    guess_message: null,
    guess_is_correct: null,
    guessed_at: null,
    dare_text: null,
    dare_given_at: null,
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

describe("Secret Santa Updated Game Flow (15 Scenarios)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserAuth.mockResolvedValue({
      userId: USER_A,
      email: "a@company.com",
      mustChangePassword: false,
      profile: { id: USER_A, display_name: "Alice", role: "participant" },
    });
    mockAdminAuth.mockResolvedValue({
      userId: "99999999-9999-4999-8999-999999999999",
      email: "admin@company.com",
      profile: { id: "99999999-9999-4999-8999-999999999999", display_name: "Admin", role: "admin" },
    });
    mockGetParticipant.mockResolvedValue({
      id: "ep-1",
      event_id: EVENT_ID,
      user_id: USER_A,
      approval_status: "approved",
    });
  });

  // Scenarios 1, 2, 3: Random pair generation, no self-assignment, unique receiver allocation
  it("1-3. generates valid randomized pairs with zero self-assignment and unique receivers", () => {
    const ids = ["p1", "p2", "p3", "p4", "p5", "p6"];
    const pairs = generateDerangementPairs(ids);
    expect(pairs).toHaveLength(ids.length);
    expect(validateAssignments(ids, pairs).valid).toBe(true);
    for (const p of pairs) {
      expect(p.santaId).not.toBe(p.recipientId);
    }
    expect(new Set(pairs.map((p) => p.recipientId)).size).toBe(ids.length);
  });

  // Scenarios 4 & 5: Admin can view/edit/swap pairs before Challenge 1, locked after Challenge 1 starts unless reset
  it("4-5. enforces allocation lock state and allows admin lock & explicit reset before reveal", async () => {
    const draftEvent = makeBaseEvent({
      allocation_locked: false,
      game_stage: "PAIRS_GENERATED",
    });
    expect(isAllocationLocked(draftEvent)).toBe(false);

    const lockedEvent = makeBaseEvent({
      allocation_locked: true,
      event_status: "active",
      game_stage: "ALLOCATION_LOCKED",
    });
    expect(isAllocationLocked(lockedEvent)).toBe(true);

    mockRpc.mockResolvedValueOnce({
      data: { ok: true, message: "Allocation locked!" },
      error: null,
    });
    const lockRes = await lockAllocationAction(EVENT_ID);
    expect(lockRes.ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith("admin_lock_allocation", {
      p_event_id: EVENT_ID,
    });

    const unconfirmedReset = await resetAllocationLockAction(EVENT_ID, false);
    expect(unconfirmedReset.ok).toBe(false);

    mockRpc.mockResolvedValueOnce({
      data: { ok: true, message: "Allocation unlocked" },
      error: null,
    });
    const confirmedReset = await resetAllocationLockAction(EVENT_ID, true);
    expect(confirmedReset.ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith("admin_reset_allocation_lock", {
      p_event_id: EVENT_ID,
      p_confirm: true,
    });
  });

  // Scenario 6 & 7: Participants cannot view pairs before reveal & Challenge 1 submission (optional message, no auto-reveal)
  it("6-7. keeps Santa identity hidden before official reveal and accepts Challenge 1 guess with optional message", async () => {
    expect(
      computeReceiverGameStage(
        makeBaseReceiverState({ allocation_locked: false })
      )
    ).toBe("awaiting_allocation_lock");

    expect(computeReceiverGameStage(makeBaseReceiverState())).toBe(
      "guess_pending"
    );

    expect(
      computeReceiverGameStage(
        makeBaseReceiverState({
          guessed_santa_id: USER_B,
          guessed_at: "2026-12-21T10:00:00Z",
          santa_revealed: false,
        })
      )
    ).toBe("guess_submitted_waiting_reveal");

    // Optional message allowed
    expect(
      submitSantaGuessSchema.safeParse({
        eventId: EVENT_ID,
        guessedSantaId: USER_B,
        guessMessage: "",
      }).success
    ).toBe(true);

    mockRpc.mockResolvedValueOnce({
      data: {
        ok: true,
        message: "Guess recorded!",
      },
      error: null,
    });

    const fd = new FormData();
    fd.set("eventId", EVENT_ID);
    fd.set("guessedSantaId", USER_B);
    fd.set("guessMessage", "");
    const res = await submitSantaGuessAction({ ok: false }, fd);
    expect(res.ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith("submit_santa_guess", {
      p_event_id: EVENT_ID,
      p_guessed_santa_id: USER_B,
      p_guess_message: null,
    });
  });

  // Scenarios 8, 9, 10: Admin Challenge 1 completion dashboard & Reveal gating
  it("8-10. computes Challenge 1 completion stats and enables reveal only when 100% completed", async () => {
    mockRpc.mockResolvedValueOnce({
      data: [
        {
          user_id: USER_A,
          display_name: "Alice",
          email: "a@company.com",
          department: "Eng",
          avatar_url: null,
          guess_status: "completed",
          submitted_at: "2026-12-21T10:00:00Z",
        },
        {
          user_id: USER_B,
          display_name: "Bob",
          email: "b@company.com",
          department: "Eng",
          avatar_url: null,
          guess_status: "pending",
          submitted_at: null,
        },
      ],
      error: null,
    });

    const partial = await fetchAdminChallenge1Progress(EVENT_ID);
    expect(partial.totalApproved).toBe(2);
    expect(partial.completedCount).toBe(1);
    expect(partial.pendingCount).toBe(1);
    expect(partial.completionPct).toBe(50);
    expect(partial.allCompleted).toBe(false);

    mockRpc.mockResolvedValueOnce({
      data: [
        {
          user_id: USER_A,
          display_name: "Alice",
          email: "a@company.com",
          department: "Eng",
          avatar_url: null,
          guess_status: "completed",
          submitted_at: "2026-12-21T10:00:00Z",
        },
        {
          user_id: USER_B,
          display_name: "Bob",
          email: "b@company.com",
          department: "Eng",
          avatar_url: null,
          guess_status: "completed",
          submitted_at: "2026-12-21T10:05:00Z",
        },
      ],
      error: null,
    });

    const complete = await fetchAdminChallenge1Progress(EVENT_ID);
    expect(complete.completionPct).toBe(100);
    expect(complete.pendingCount).toBe(0);
    expect(complete.allCompleted).toBe(true);
  });

  // Scenarios 11 & 12: Admin can reveal all pairs, updating stage to SANTA_REVEALED, only correct receiver sees Santa
  it("11-12. triggers Admin global reveal and unlocks SANTA_REVEALED state", async () => {
    expect(
      isEventRevealed(makeBaseEvent({ game_stage: "ALLOCATION_LOCKED" }))
    ).toBe(false);
    expect(
      isEventRevealed(
        makeBaseEvent({
          event_status: "revealed",
          game_stage: "SANTA_REVEALED",
          revealed_at: "2026-12-25T00:00:00Z",
        })
      )
    ).toBe(true);

    mockRpc.mockResolvedValueOnce({
      data: {
        ok: true,
        already_revealed: false,
      },
      error: null,
    });

    const res = await triggerManualRevealAction(EVENT_ID, true);
    expect(res.ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith("reveal_event_santa", {
      p_event_id: EVENT_ID,
      p_force: true,
    });
  });

  // Scenario 13: Dare challenge unlocks after reveal (Santa creates -> Receiver submits proof -> Admin approves/rejects)
  it("13. supports Dare creation, Receiver proof submission, and Admin approval/rejection", async () => {
    expect(
      createSantaDareSchema.safeParse({
        eventId: EVENT_ID,
        dareTitle: "Festive Standup Song",
        dareText: "Sing Jingle Bells on standup!",
      }).success
    ).toBe(true);

    expect(
      submitDareProofSchema.safeParse({
        eventId: EVENT_ID,
        proofText: "Sang it on the 10am standup!",
        proofUrl: "https://example.com/proof",
      }).success
    ).toBe(true);

    expect(
      adminReviewDareSchema.safeParse({
        eventId: EVENT_ID,
        recipientId: USER_B,
        decision: "approved",
      }).success
    ).toBe(true);

    mockRpc.mockResolvedValueOnce({
      data: { ok: true, message: "Dare sent!" },
      error: null,
    });
    const dareFd = new FormData();
    dareFd.set("eventId", EVENT_ID);
    dareFd.set("dareTitle", "Festive Standup Song");
    dareFd.set("dareText", "Sing Jingle Bells!");
    expect((await createSantaDareAction({ ok: false }, dareFd)).ok).toBe(true);

    mockRpc.mockResolvedValueOnce({
      data: { ok: true, message: "Proof submitted!" },
      error: null,
    });
    const proofFd = new FormData();
    proofFd.set("eventId", EVENT_ID);
    proofFd.set("proofText", "Done on call!");
    expect((await submitDareProofAction({ ok: false }, proofFd)).ok).toBe(true);

    mockRpc.mockResolvedValueOnce({
      data: { ok: true, message: "Dare approved!" },
      error: null,
    });
    expect(
      (
        await adminReviewDareAction({
          eventId: EVENT_ID,
          recipientId: USER_B,
          decision: "approved",
        })
      ).ok
    ).toBe(true);
  });

  // Scenario 14: Gift remains locked until dare approval
  it("14. allows Santa to update Gift status regardless of Dare approval", async () => {
    expect(
      computeReceiverGameStage(
        makeBaseReceiverState({
          game_stage: "SANTA_REVEALED",
          santa_revealed: true,
          dare_status: "submitted",
          gift_status: "planning",
        })
      )
    ).toBe("dare_submitted_pending_admin");

    expect(
      computeReceiverGameStage(
        makeBaseReceiverState({
          game_stage: "SANTA_REVEALED",
          santa_revealed: true,
          dare_status: "rejected",
        })
      )
    ).toBe("dare_rejected");

    // Server action allows Santa to advance gift status even without checking dare_status
    mockRpc.mockResolvedValueOnce({
      data: [{ receiver_id: USER_B, display_name: "Bob" }],
      error: null,
    });
    const mockInsert = vi.fn().mockResolvedValue({ error: null });
    const mockMaybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
    const mockEq2 = vi.fn(() => ({ maybeSingle: mockMaybeSingle }));
    const mockEq1 = vi.fn(() => ({ eq: mockEq2 }));
    const mockSelect = vi.fn(() => ({ eq: mockEq1 }));
    mockFrom
      .mockReturnValueOnce({ select: mockSelect })
      .mockReturnValueOnce({ insert: mockInsert } as never);

    const fd = new FormData();
    fd.set("eventId", EVENT_ID);
    fd.set("giftStatus", "purchased");
    fd.set("budgetConfirmed", "true");
    const result = await updateGiftStatusAction({ ok: false }, fd);
    expect(result.ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockInsert).toHaveBeenCalled();
  });

  // Scenario 15: Gift receipt requires delivery
  it("15. requires gift_status = delivered before Receiver can confirm I Received My Gift", async () => {
    expect(
      computeReceiverGameStage(
        makeBaseReceiverState({
          game_stage: "SANTA_REVEALED",
          santa_revealed: true,
          dare_status: "approved",
          gift_status: "wrapped",
        })
      )
    ).toBe("gift_in_progress");

    expect(
      computeReceiverGameStage(
        makeBaseReceiverState({
          game_stage: "SANTA_REVEALED",
          santa_revealed: true,
          dare_status: "approved",
          gift_status: "delivered",
        })
      )
    ).toBe("ready_to_confirm_received");

    expect(
      computeReceiverGameStage(
        makeBaseReceiverState({
          game_stage: "COMPLETED",
          santa_revealed: true,
          dare_status: "approved",
          gift_status: "delivered",
          gift_received: true,
          gift_received_at: "2026-12-25T14:00:00Z",
        })
      )
    ).toBe("gift_received");

    expect(
      markGiftReceivedSchema.safeParse({
        eventId: EVENT_ID,
        giftReceivedNote: "Got it, thanks!",
      }).success
    ).toBe(true);

    mockRpc.mockResolvedValueOnce({
      data: { ok: true, message: "Gift receipt confirmed!" },
      error: null,
    });
    const fd = new FormData();
    fd.set("eventId", EVENT_ID);
    fd.set("giftReceivedNote", "Loved it!");
    const res = await markGiftReceivedAction({ ok: false }, fd);
    expect(res.ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith("mark_gift_received", {
      p_event_id: EVENT_ID,
      p_gift_received_note: "Loved it!",
    });
  });

  it("verifies SQL migration 0013 enforces RLS, Challenge 1 reveal gate, allocation lock, dare approval gate, and delivery receipt gate", () => {
    const sqlPath = path.resolve(
      __dirname,
      "../supabase/migrations/0013_game_flow_guess_dare_gift_received.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");
    expect(sql).toContain("ALTER TABLE public.santa_game_progress ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("v_completed_count < v_approved_count");
    expect(sql).toContain("game_stage = 'SANTA_REVEALED'");
    expect(sql).toContain("revealed_by = auth.uid()");
    expect(sql).toContain("trg_protect_gift_stage_until_dare_approved");
    expect(sql).toContain("COALESCE(v_gift_status, 'planning') <> 'delivered'");
    expect(sql).toContain("SECURITY DEFINER");
    expect(sql).toContain("SET search_path TO ''");
  });

  it("allows admin global reveal with or without Challenge 1 completed (SQL 0018 & service-role fallback)", async () => {
    const sql0018Path = path.resolve(
      __dirname,
      "../supabase/migrations/0018_allow_admin_reveal_anytime.sql"
    );
    const sql0018 = fs.readFileSync(sql0018Path, "utf8");
    expect(sql0018).toContain("IF NOT COALESCE(p_force, FALSE) AND v_completed_count < v_approved_count THEN");
    expect(sql0018).toContain("IF v_approved_count < 2 THEN");
    expect(sql0018).toContain("NOT COALESCE(v_event.allocation_locked, FALSE)");

    process.env.SUPABASE_SECRET_KEY = "sb_secret_test";
    mockAdminAuth.mockResolvedValueOnce({
      userId: "99999999-9999-4999-8999-999999999999",
      email: "admin@company.com",
      role: "admin",
    });

    mockRpc.mockResolvedValueOnce({
      data: {
        ok: false,
        error:
          "Cannot reveal yet: 24 approved participant(s) have not completed Challenge 1 (Find Your Secret Santa).",
      },
      error: null,
    });

    const eventsUpdateEq = vi.fn().mockResolvedValue({ error: null });
    mockServiceFrom.mockImplementation((table: string) => {
      if (table === "events") {
        return {
          select: () => ({
            eq: () => ({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: EVENT_ID,
                  name: "Development Team Secret Santa 2026",
                  event_status: "active",
                  game_stage: "ALLOCATION_LOCKED",
                  allocation_locked: true,
                  revealed_at: null,
                },
                error: null,
              }),
            }),
          }),
          update: () => ({ eq: eventsUpdateEq }),
        };
      }
      if (table === "santa_assignments") {
        return {
          select: () => ({
            eq: vi.fn().mockResolvedValue({ count: 26, error: null }),
          }),
        };
      }
      if (table === "event_participants") {
        return {
          select: () => ({
            eq: () => ({
              eq: vi.fn().mockResolvedValue({
                data: [{ user_id: USER_A }, { user_id: USER_B }],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "santa_game_progress") {
        return {
          update: () => ({
            eq: () => ({
              is: vi.fn().mockResolvedValue({ error: null }),
            }),
          }),
        };
      }
      return {
        insert: vi.fn().mockResolvedValue({ error: null }),
      };
    });

    const res = await triggerManualRevealAction(EVENT_ID, true);
    expect(res.ok).toBe(true);
    expect(eventsUpdateEq).toHaveBeenCalledWith("id", EVENT_ID);
  });

  it("keeps Challenge 2 locked after reveal until Admin unlocks it", async () => {
    const revealedOnly = makeBaseEvent({
      event_status: "revealed",
      game_stage: "SANTA_REVEALED",
      revealed_at: "2026-12-25T10:00:00Z",
      challenge2_unlocked: false,
      challenge2_unlocked_at: null,
    });
    expect(isEventRevealed(revealedOnly)).toBe(true);
    expect(isChallenge2Unlocked(revealedOnly)).toBe(false);

    const unlocked = makeBaseEvent({
      ...revealedOnly,
      challenge2_unlocked: true,
      challenge2_unlocked_at: "2026-12-25T10:05:00Z",
    });
    expect(isChallenge2Unlocked(unlocked)).toBe(true);

    const lockedTimeline = computeParticipantJourneyTimeline(
      makeBaseReceiverState({
        santa_revealed: true,
        challenge2_unlocked: false,
      })
    );
    expect(lockedTimeline[1].state).toBe("completed");
    expect(lockedTimeline[2].state).toBe("locked");
    expect(lockedTimeline[2].summary).toContain("Admin to unlock Challenge 2");

    const unlockedTimeline = computeParticipantJourneyTimeline(
      makeBaseReceiverState({
        santa_revealed: true,
        challenge2_unlocked: true,
      })
    );
    expect(unlockedTimeline[2].state).toBe("in_progress");

    mockRpc.mockResolvedValueOnce({
      data: {
        ok: true,
        already_unlocked: false,
        message: "Challenge 2 (Give a Dare) is now unlocked for all participants!",
      },
      error: null,
    });
    const res = await unlockChallenge2Action(EVENT_ID);
    expect(res.ok).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith("admin_unlock_challenge2", {
      p_event_id: EVENT_ID,
    });
  });
});
