import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockVerifyOtp,
  mockExchangeCodeForSession,
  mockGetUserById,
  mockUpdateUserById,
  mockGenerateLink,
  mockRequireAdminUser,
} = vi.hoisted(() => ({
  mockVerifyOtp: vi.fn(),
  mockExchangeCodeForSession: vi.fn(),
  mockGetUserById: vi.fn(),
  mockUpdateUserById: vi.fn(),
  mockGenerateLink: vi.fn(),
  mockRequireAdminUser: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: vi.fn(),
    set: vi.fn(),
  })),
  headers: vi.fn(async () => new Headers({ host: "localhost:3000" })),
}));

vi.mock("@/lib/auth", () => ({
  requireAdminUser: mockRequireAdminUser,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      verifyOtp: mockVerifyOtp,
      exchangeCodeForSession: mockExchangeCodeForSession,
    },
  })),
  createServiceRoleClient: vi.fn(() => ({
    auth: {
      admin: {
        getUserById: mockGetUserById,
        updateUserById: mockUpdateUserById,
        generateLink: mockGenerateLink,
      },
    },
  })),
}));

import { GET as authCallbackGet } from "@/app/auth/callback/route";
import {
  adminGenerateParticipantActivationLinkAction,
  adminSetParticipantTempPasswordAction,
} from "@/lib/actions/admin";

describe("Participant Activation & Auth Callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    process.env.SUPABASE_SECRET_KEY = "sb_secret_test";
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    mockRequireAdminUser.mockResolvedValue({
      userId: "99999999-9999-4999-8999-999999999999",
      email: "admin@company.com",
      profile: { role: "admin" },
    });
  });

  it("verifies token_hash invite links in /auth/callback and routes to /change-password", async () => {
    mockVerifyOtp.mockResolvedValueOnce({
      data: {
        user: {
          id: "user-1",
          user_metadata: { must_change_password: true },
        },
      },
      error: null,
    });

    const res = await authCallbackGet(
      new Request(
        "http://localhost:3000/auth/callback?token_hash=abc123&type=invite&next=%2Fdashboard"
      )
    );

    expect(mockVerifyOtp).toHaveBeenCalledWith({
      token_hash: "abc123",
      type: "invite",
    });
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/change-password"
    );
  });

  it("redirects implicit hash-fragment callbacks to /auth/complete instead of failing", async () => {
    const res = await authCallbackGet(
      new Request("http://localhost:3000/auth/callback?next=%2Fdashboard")
    );
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/auth/complete?next=%2Fdashboard"
    );
  });

  it("generates a direct activation link for unactivated participants and a reset link for active users", async () => {
    const participantId = "22222222-2222-4222-8222-222222222222";

    mockGetUserById.mockResolvedValueOnce({
      data: {
        user: {
          id: participantId,
          email: "elf@company.com",
          email_confirmed_at: null,
          last_sign_in_at: null,
          user_metadata: { full_name: "Elf" },
        },
      },
      error: null,
    });
    mockUpdateUserById.mockResolvedValueOnce({ data: {}, error: null });
    mockGenerateLink.mockResolvedValueOnce({
      data: {
        properties: {
          hashed_token: "hash-invite-1",
          verification_type: "magiclink",
          action_link: "https://example.supabase.co/auth/v1/verify?...",
        },
      },
      error: null,
    });

    const unactivatedRes =
      await adminGenerateParticipantActivationLinkAction(participantId);
    expect(unactivatedRes.ok).toBe(true);
    expect(unactivatedRes.isInitialActivation).toBe(true);
    expect(unactivatedRes.activationUrl).toBe(
      "http://localhost:3000/auth/callback?token_hash=hash-invite-1&type=magiclink&next=%2Fchange-password"
    );

    mockGetUserById.mockResolvedValueOnce({
      data: {
        user: {
          id: participantId,
          email: "elf@company.com",
          email_confirmed_at: "2026-12-01T10:00:00Z",
          last_sign_in_at: "2026-12-02T10:00:00Z",
          user_metadata: { must_change_password: false },
        },
      },
      error: null,
    });
    mockGenerateLink.mockResolvedValueOnce({
      data: {
        properties: {
          hashed_token: "hash-reset-1",
          verification_type: "recovery",
          action_link: "https://example.supabase.co/auth/v1/verify?...",
        },
      },
      error: null,
    });

    const activeRes =
      await adminGenerateParticipantActivationLinkAction(participantId);
    expect(activeRes.ok).toBe(true);
    expect(activeRes.isInitialActivation).toBe(false);
    expect(activeRes.activationUrl).toBe(
      "http://localhost:3000/auth/callback?token_hash=hash-reset-1&type=recovery&next=%2Fforgot-password%3Fmode%3Dreset"
    );
  });

  it("allows admin to set a temporary password for a participant and enforces password rules", async () => {
    const participantId = "22222222-2222-4222-8222-222222222222";

    const weakRes = await adminSetParticipantTempPasswordAction({
      userId: participantId,
      tempPassword: "short",
    });
    expect(weakRes.ok).toBe(false);

    mockGetUserById.mockResolvedValueOnce({
      data: {
        user: {
          id: participantId,
          email: "elf@company.com",
          user_metadata: { full_name: "Elf" },
        },
      },
      error: null,
    });
    mockUpdateUserById.mockResolvedValueOnce({ data: {}, error: null });

    const okRes = await adminSetParticipantTempPasswordAction({
      userId: participantId,
      tempPassword: "Kryptos@2026",
    });
    expect(okRes.ok).toBe(true);
    expect(mockUpdateUserById).toHaveBeenCalledWith(participantId, {
      password: "Kryptos@2026",
      email_confirm: true,
      user_metadata: {
        full_name: "Elf",
        must_change_password: true,
      },
    });
  });
});
