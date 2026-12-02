import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Transporter } from "nodemailer";
import { getSmtpConfig, sendParticipantWelcomeEmail } from "@/lib/email";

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
      pass: "abcd efgh ijkl mnop",
      from: "Secret Santa 2026 <santa@gmail.com>",
    });
  });

  it("respects custom SMTP host, port, STARTTLS, and EMAIL_FROM overrides", () => {
    process.env.SMTP_USER = "santa@company.com";
    process.env.SMTP_PASS = "app-password";
    process.env.SMTP_HOST = "smtp.office365.com";
    process.env.SMTP_PORT = "587";
    process.env.EMAIL_FROM = "Company Secret Santa <santa@company.com>";

    expect(getSmtpConfig()).toEqual({
      host: "smtp.office365.com",
      port: 587,
      secure: false,
      user: "santa@company.com",
      pass: "app-password",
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
});
