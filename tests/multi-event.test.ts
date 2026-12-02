import { describe, expect, it } from "vitest";
import {
  resolveParticipantMembership,
  resolveSelectedEvent,
} from "@/lib/events";
import { createInvitationSchema } from "@/lib/validations/invitation";
import { buildParticipantInviteEmailHtml } from "@/lib/email";
import { buildParticipantInviteEmailText } from "@/lib/utils";
import type { EventParticipant, SecretSantaEvent } from "@/lib/types/database";

const devEvent: SecretSantaEvent = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Development",
  description: "Dev team",
  gift_budget_min: 300,
  gift_budget_max: 500,
  registration_open: true,
  event_status: "registration",
  start_at: "2026-12-21T03:30:00.000Z",
  reveal_at: "2026-12-25T00:00:00.000Z",
  revealed_at: null,
  timezone: "Asia/Kolkata",
  created_at: "2026-12-01T10:00:00.000Z",
};

const devopsEvent: SecretSantaEvent = {
  ...devEvent,
  id: "22222222-2222-4222-8222-222222222222",
  name: "DevOps",
  description: "DevOps team",
  created_at: "2026-12-02T10:00:00.000Z",
};

describe("Multi-Event Resolution & Team Invite Codes", () => {
  it("resolves admin-selected event by ID and falls back to the newest event", () => {
    const events = [devopsEvent, devEvent];

    expect(resolveSelectedEvent(events, devEvent.id)?.name).toBe("Development");
    expect(resolveSelectedEvent(events, devopsEvent.id)?.name).toBe("DevOps");
    expect(resolveSelectedEvent(events, "not-a-uuid")?.name).toBe("DevOps");
    expect(resolveSelectedEvent([], devEvent.id)).toBeNull();
  });

  it("resolves participant membership by preference, then approval priority", () => {
    const devPending: EventParticipant = {
      id: "aaaa1111-1111-4111-8111-111111111111",
      event_id: devEvent.id,
      user_id: "user-1",
      approval_status: "pending",
      joined_at: "2026-12-01T12:00:00.000Z",
      approved_at: null,
    };
    const devopsApproved: EventParticipant = {
      id: "bbbb2222-2222-4222-8222-222222222222",
      event_id: devopsEvent.id,
      user_id: "user-1",
      approval_status: "approved",
      joined_at: "2026-12-01T11:00:00.000Z",
      approved_at: "2026-12-01T11:30:00.000Z",
    };

    const memberships = [
      { event: devEvent, participant: devPending },
      { event: devopsEvent, participant: devopsApproved },
    ];

    expect(resolveParticipantMembership(memberships)?.event.id).toBe(
      devopsEvent.id
    );
    expect(resolveParticipantMembership(memberships, devEvent.id)?.event.id).toBe(
      devEvent.id
    );
  });

  it("validates single-use and shared multi-use team invite code settings", () => {
    const sharedTeam = createInvitationSchema.safeParse({
      eventId: devEvent.id,
      count: 1,
      maxUses: 30,
      expiresAt: "2026-12-20T18:00",
    });
    expect(sharedTeam.success).toBe(true);
    if (sharedTeam.success) {
      expect(sharedTeam.data.maxUses).toBe(30);
    }

    const defaultSingleUse = createInvitationSchema.safeParse({
      eventId: devopsEvent.id,
      count: 10,
      expiresAt: "2026-12-20T18:00",
    });
    expect(defaultSingleUse.success).toBe(true);
    if (defaultSingleUse.success) {
      expect(defaultSingleUse.data.maxUses).toBe(1);
    }

    const invalidMaxUses = createInvitationSchema.safeParse({
      eventId: devEvent.id,
      count: 1,
      maxUses: 0,
      expiresAt: "2026-12-20T18:00",
    });
    expect(invalidMaxUses.success).toBe(false);
  });

  it("formats existing-account event invite emails without revealing a fake temp password", () => {
    const text = buildParticipantInviteEmailText({
      fullName: "Asha",
      email: "asha@company.com",
      password: "",
      inviteCode: "SS26-DEVTEAM1234",
      loginUrl: "https://example.com/login",
      eventName: "Development",
      existingAccount: true,
    });
    expect(text).toContain("Development");
    expect(text).toContain("SS26-DEVTEAM1234");
    expect(text).toContain("existing portal password");
    expect(text).not.toContain("Temporary Password");

    const html = buildParticipantInviteEmailHtml({
      toEmail: "asha@company.com",
      fullName: "Asha",
      defaultPassword: "",
      inviteCode: "SS26-DEVTEAM1234",
      loginUrl: "https://example.com/login",
      eventName: "Development",
      existingAccount: true,
    });
    expect(html).toContain("Use your existing portal password");
    expect(html).toContain("SS26-DEVTEAM1234");
    expect(html).not.toContain("Temporary Password");
  });
});
