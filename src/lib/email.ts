import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { buildParticipantInviteEmailText } from "@/lib/utils";

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export interface ParticipantWelcomeEmailParams {
  toEmail: string;
  fullName: string;
  defaultPassword: string;
  inviteCode: string | null;
  loginUrl: string;
  eventName: string;
}

/**
 * Reads SMTP configuration from environment variables.
 * Defaults to Gmail SMTP (`smtp.gmail.com:465` with TLS) when only
 * `SMTP_USER` and `SMTP_PASS` are provided.
 */
export function getSmtpConfig(): SmtpConfig | null {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!user || !pass) {
    return null;
  }

  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const parsedPort = Number.parseInt(process.env.SMTP_PORT?.trim() || "", 10);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 465;

  const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase();
  const secure =
    secureEnv === "true"
      ? true
      : secureEnv === "false"
        ? false
        : port === 465;

  const from =
    process.env.EMAIL_FROM?.trim() || `Secret Santa 2026 <${user}>`;

  return {
    host,
    port,
    secure,
    user,
    pass,
    from,
  };
}

/**
 * Creates a pooled Nodemailer SMTP transporter for sending a batch of emails.
 */
export function createSmtpTransporter(config: SmtpConfig): Transporter {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    pool: true,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  });
}

/**
 * Sends a participant welcome & invite email via SMTP.
 * Returns `false` when SMTP is unconfigured or delivery fails so callers can fall back cleanly.
 */
export async function sendParticipantWelcomeEmail(
  params: ParticipantWelcomeEmailParams,
  context?: { config?: SmtpConfig | null; transporter?: Transporter | null }
): Promise<boolean> {
  const config = context?.config !== undefined ? context.config : getSmtpConfig();
  if (!config) {
    return false;
  }

  const ownsTransporter = !context?.transporter;
  const transporter = context?.transporter ?? createSmtpTransporter(config);

  const text = buildParticipantInviteEmailText({
    fullName: params.fullName,
    email: params.toEmail,
    password: params.defaultPassword,
    inviteCode: params.inviteCode,
    loginUrl: params.loginUrl,
    eventName: params.eventName,
  });

  try {
    await transporter.sendMail({
      from: config.from,
      to: params.toEmail,
      subject: `${params.eventName} — Your Login Details & Invite Ticket`,
      text,
    });
    return true;
  } catch (error) {
    console.error("Failed to send participant welcome email via SMTP:", error);
    return false;
  } finally {
    if (ownsTransporter) {
      transporter.close();
    }
  }
}
