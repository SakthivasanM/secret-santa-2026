import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Transporter } from "nodemailer";
import {
  buildParticipantInviteEmailHtml,
  getSmtpConfig,
  sendParticipantWelcomeEmail,
  sendParticipantWelcomeEmailDetailed,
} from "@/lib/email";
import { computeInviteCodeExpiry } from "@/lib/utils";

describe("Gmail / SMTP Email Configuration & Delivery", () => {
  const envKeys = [
    "SMTP_USER",
    "SMTP_PASS",
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_SECURE",
    "EMAIL_FROM",
  ] as const;

  let savedEnv: Record<string, string | undefined>;

  beforeEach(() => {
    savedEnv = {};
    for (const key of envKeys) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of envKeys) {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
    vi.restoreAllMocks();
  });

  it("returns null when SMTP_USER or SMTP_PASS is missing", () => {
    expect(getSmtpConfig()).toBeNull();

    process.env.SMTP_USER = "santa@gmail.com";
    expect(getSmtpConfig()).toBeNull();
  });

  it("defaults to Gmail SMTP (smtp.gmail.com:465 TLS) and uses SMTP_USER as fallback sender", () => {
    process.env.SMTP_USER = "santa@gmail.com";
    process.env.SMTP_PASS = "abcd efgh ijkl mnop";

    expect(getSmtpConfig()).toEqual({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      user: "santa@gmail.com",
      pass: "abcdefghijklmnop",
      from: "Secret Santa 2026 <santa@gmail.com>",
    });
  });

  it("respects custom SMTP host, port, STARTTLS, and EMAIL_FROM overrides", () => {
    process.env.SMTP_USER = "santa@company.com";
    process.env.SMTP_PASS = "app password";
    process.env.SMTP_HOST = "smtp.office365.com";
    process.env.SMTP_PORT = "587";
    process.env.EMAIL_FROM = "Company Secret Santa <santa@company.com>";

    expect(getSmtpConfig()).toEqual({
      host: "smtp.office365.com",
      port: 587,
      secure: false,
      user: "santa@company.com",
      pass: "app password",
      from: "Company Secret Santa <santa@company.com>",
    });
  });

  it("returns false when SMTP is unconfigured", async () => {
    const sent = await sendParticipantWelcomeEmail({
      toEmail: "alice@example.com",
      fullName: "Alice",
      defaultPassword: "Welcome@12345",
      inviteCode: "SANTA26-ABCD-1234",
      loginUrl: "https://example.com/login",
      eventName: "Secret Santa 2026",
    });

    expect(sent).toBe(false);
  });

  it("sends welcome email with expected fields when transporter succeeds", async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: "msg-1" });
    const close = vi.fn();
    const fakeTransporter = { sendMail, close } as unknown as Transporter;

    const sent = await sendParticipantWelcomeEmail(
      {
        toEmail: "alice@example.com",
        fullName: "Alice",
        defaultPassword: "Welcome@12345",
        inviteCode: "SANTA26-ABCD-1234",
        loginUrl: "https://example.com/login",
        eventName: "Secret Santa 2026",
      },
      {
        config: {
          host: "smtp.gmail.com",
          port: 465,
          secure: true,
          user: "organizer@gmail.com",
          pass: "app-password",
          from: "Secret Santa 2026 <organizer@gmail.com>",
        },
        transporter: fakeTransporter,
      }
    );

    expect(sent).toBe(true);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "Secret Santa 2026 <organizer@gmail.com>",
        to: "alice@example.com",
        subject: "Secret Santa 2026 — Your Login Details & Invite Ticket",
      })
    );
    expect(sendMail.mock.calls[0]?.[0]?.text).toContain("SANTA26-ABCD-1234");
    expect(sendMail.mock.calls[0]?.[0]?.html).toContain("SANTA26-ABCD-1234");
    expect(sendMail.mock.calls[0]?.[0]?.html).toContain("Sign In &amp; Join Event");
    expect(close).not.toHaveBeenCalled();
  });

  it("returns false cleanly when SMTP delivery throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const sendMail = vi.fn().mockRejectedValue(new Error("Auth failed"));
    const fakeTransporter = { sendMail, close: vi.fn() } as unknown as Transporter;

    const sent = await sendParticipantWelcomeEmail(
      {
        toEmail: "alice@example.com",
        fullName: "Alice",
        defaultPassword: "Welcome@12345",
        inviteCode: null,
        loginUrl: "https://example.com/login",
        eventName: "Secret Santa 2026",
      },
      {
        config: {
          host: "smtp.gmail.com",
          port: 465,
          secure: true,
          user: "organizer@gmail.com",
          pass: "wrong-pass",
          from: "Secret Santa 2026 <organizer@gmail.com>",
        },
        transporter: fakeTransporter,
      }
    );

    expect(sent).toBe(false);
  });

  it("clamps invite expiry before future event start and falls back to 7 days when start has passed", () => {
    const nowMs = Date.parse("2026-12-02T10:00:00.000Z");

    // Future start within 7 days -> 60s before start_at
    expect(computeInviteCodeExpiry("2026-12-03T10:00:00.000Z", nowMs)).toBe(
      "2026-12-03T09:59:00.000Z"
    );

    // Near-future start (30s away) -> 5s before start_at
    expect(computeInviteCodeExpiry("2026-12-02T10:00:30.000Z", nowMs)).toBe(
      "2026-12-02T10:00:25.000Z"
    );

    // Future start > 7 days away -> capped at 7 days
    expect(computeInviteCodeExpiry("2026-12-21T09:00:00.000Z", nowMs)).toBe(
      "2026-12-09T10:00:00.000Z"
    );

    // Past start_at -> 7 days from now
    expect(computeInviteCodeExpiry("2026-12-01T09:00:00.000Z", nowMs)).toBe(
      "2026-12-09T10:00:00.000Z"
    );
  });

  it("renders interactive HTML invite email with invite ticket and escapes unsafe HTML", () => {
    const html = buildParticipantInviteEmailHtml({
      toEmail: "alice@example.com",
      fullName: "Alice <Santa>",
      defaultPassword: "Welcome@<123>",
      inviteCode: "SS26-1234567890AB",
      loginUrl: "https://secret-santa-2026-gray-theta.vercel.app/login",
      eventName: "Dev Team Secret Santa & 2026",
    });

    expect(html).toContain("Alice &lt;Santa&gt;");
    expect(html).toContain("Welcome@&lt;123&gt;");
    expect(html).toContain("SS26-1234567890AB");
    expect(html).toContain("Your Unique Invite Ticket");
    expect(html).toContain(
      'href="https://secret-santa-2026-gray-theta.vercel.app/login"'
    );

    const sanitizedHrefHtml = buildParticipantInviteEmailHtml({
      toEmail: "alice@example.com",
      fullName: "Alice",
      defaultPassword: "Welcome@12345",
      inviteCode: null,
      loginUrl: "javascript:alert(1)",
      eventName: "Secret Santa 2026",
    });

    expect(sanitizedHrefHtml).toContain('href="#"');
    expect(sanitizedHrefHtml).not.toContain("javascript:");
    expect(sanitizedHrefHtml).not.toContain("Your Unique Invite Ticket");
  });

  it("returns explicit error details when SMTP is unconfigured or fails", async () => {
    const unconfigured = await sendParticipantWelcomeEmailDetailed({
      toEmail: "alice@example.com",
      fullName: "Alice",
      defaultPassword: "Welcome@12345",
      inviteCode: "SS26-1234567890AB",
      loginUrl: "https://example.com/login",
      eventName: "Secret Santa 2026",
    });

    expect(unconfigured).toEqual({
      ok: false,
      error: "SMTP_USER and SMTP_PASS are not configured on this server.",
    });

    vi.spyOn(console, "error").mockImplementation(() => {});
    const sendMail = vi
      .fn()
      .mockRejectedValue(new Error("Invalid login: 535-5.7.8 BadCredentials"));
    const fakeTransporter = { sendMail, close: vi.fn() } as unknown as Transporter;

    const failed = await sendParticipantWelcomeEmailDetailed(
      {
        toEmail: "alice@example.com",
        fullName: "Alice",
        defaultPassword: "Welcome@12345",
        inviteCode: "SS26-1234567890AB",
        loginUrl: "https://example.com/login",
        eventName: "Secret Santa 2026",
      },
      {
        config: {
          host: "smtp.gmail.com",
          port: 465,
          secure: true,
          user: "organizer@gmail.com",
          pass: "wrong-pass",
          from: "Secret Santa 2026 <organizer@gmail.com>",
        },
        transporter: fakeTransporter,
      }
    );

    expect(failed).toEqual({
      ok: false,
      error: "Invalid login: 535-5.7.8 BadCredentials",
    });

    const rejectedMail = vi.fn().mockResolvedValue({
      messageId: "msg-2",
      accepted: [],
      rejected: ["alice@example.com"],
    });
    const rejectedTransporter = {
      sendMail: rejectedMail,
      close: vi.fn(),
    } as unknown as Transporter;

    const rejectedRes = await sendParticipantWelcomeEmailDetailed(
      {
        toEmail: "alice@example.com",
        fullName: "Alice",
        defaultPassword: "Welcome@12345",
        inviteCode: "SS26-1234567890AB",
        loginUrl: "https://example.com/login",
        eventName: "Secret Santa 2026",
      },
      {
        config: {
          host: "smtp.gmail.com",
          port: 465,
          secure: true,
          user: "organizer@gmail.com",
          pass: "app-password",
          from: "Secret Santa 2026 <organizer@gmail.com>",
        },
        transporter: rejectedTransporter,
      }
    );

    expect(rejectedRes).toEqual({
      ok: false,
      error: "SMTP server rejected recipient (alice@example.com).",
    });
  });
});
