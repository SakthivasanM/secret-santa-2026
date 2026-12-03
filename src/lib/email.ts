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
  defaultPassword?: string | null;
  activationUrl?: string | null;
  inviteCode: string | null;
  loginUrl: string;
  eventName: string;
  existingAccount?: boolean;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHttpUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid URLs and fall back below.
  }
  return "#";
}

/**
 * Builds a minimal, Outlook/Gmail-compatible HTML invitation email
 * with clean, selectable fields for effortless copy & paste.
 */
export function buildParticipantInviteEmailHtml(
  params: ParticipantWelcomeEmailParams
): string {
  const fullName = escapeHtml(params.fullName);
  const eventName = escapeHtml(params.eventName);
  const toEmail = escapeHtml(params.toEmail);
  const password = escapeHtml(params.defaultPassword ?? "");
  const inviteCode = params.inviteCode?.trim()
    ? escapeHtml(params.inviteCode.trim())
    : null;
  const activationUrl = params.activationUrl?.trim()
    ? escapeHtml(sanitizeHttpUrl(params.activationUrl.trim()))
    : null;
  const safeLoginUrl = escapeHtml(
    sanitizeHttpUrl(activationUrl || params.loginUrl)
  );
  const isExistingAccount = Boolean(params.existingAccount);

  const preheader = inviteCode
    ? `Invite Code: ${inviteCode} — ${eventName}`
    : `Your portal invite for ${eventName}`;

  const passwordCell = isExistingAccount
    ? `<span style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 14px; font-weight: 600; color: #101827;">Use your existing portal password</span>`
    : activationUrl
      ? `<span style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 14px; font-weight: 600; color: #101827;">Set your personal password via the activation button below</span>`
      : `<code style="font-family: 'Courier New', Consolas, monospace; font-size: 14px; font-weight: 700; color: #101827; background: transparent;">${password}</code>`;

  const inviteRow = inviteCode
    ? `
                      <tr>
                        <td width="115" style="padding: 8px 0 0 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13px; color: #6B7280; border-top: 1px solid #E5E7EB;">
                          Invite Code
                        </td>
                        <td style="padding: 8px 0 0 0; border-top: 1px solid #E5E7EB;">
                          <code style="font-family: 'Courier New', Consolas, monospace; font-size: 16px; font-weight: 800; color: #B91C31; background: transparent;">${inviteCode}</code>
                        </td>
                      </tr>`
    : "";

  const stepsHtml = isExistingAccount
    ? inviteCode
      ? `1. Sign in with your email and existing password.<br />2. Enter Invite Code <strong>${inviteCode}</strong> on the Join Event page.`
      : `1. Sign in with your email and existing password.`
    : activationUrl
      ? inviteCode
        ? `1. Click the button above to activate your account &amp; choose a personal password.<br />2. Enter Invite Code <strong>${inviteCode}</strong> on the Join Event page.`
        : `1. Click the button above to activate your account &amp; choose a personal password.<br />2. Explore your Secret Santa dashboard.`
      : inviteCode
        ? `1. Sign in with your email &amp; password above.<br />2. Set your own personal password.<br />3. Enter Invite Code <strong>${inviteCode}</strong> on the Join Event page.`
        : `1. Sign in with your email &amp; password above.<br />2. Set your own personal password.`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${eventName}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F3F4F6; -webkit-font-smoothing: antialiased;">
  <div style="display: none; max-height: 0; overflow: hidden; opacity: 0; color: transparent;">
    ${preheader}
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F3F4F6">
    <tr>
      <td align="center" style="padding: 24px 12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 520px; background-color: #FFFFFF; border-radius: 12px; overflow: hidden; border: 1px solid #E5E7EB;">
          <tr>
            <td bgcolor="#B91C31" style="height: 4px; background-color: #B91C31; font-size: 0; line-height: 0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding: 24px 28px 16px 28px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;">
              <div style="font-size: 11px; font-weight: 700; letter-spacing: 1.4px; text-transform: uppercase; color: #B91C31; margin-bottom: 4px;">
                Secret Santa 2026
              </div>
              <h1 style="margin: 0 0 12px 0; font-family: Georgia, 'Times New Roman', serif; font-size: 20px; line-height: 26px; font-weight: 700; color: #101827;">
                ${eventName}
              </h1>
              <p style="margin: 0; font-size: 14px; line-height: 21px; color: #374151;">
                Hi <strong>${fullName}</strong>, here are your portal details to join:
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding: 0 28px 20px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 10px;">
                <tr>
                  <td style="padding: 14px 16px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td width="115" style="padding: 4px 0 8px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13px; color: #6B7280;">
                          Email
                        </td>
                        <td style="padding: 4px 0 8px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 14px; font-weight: 600; color: #101827; word-break: break-word;">
                          ${toEmail}
                        </td>
                      </tr>
                      <tr>
                        <td width="115" style="padding: 8px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13px; color: #6B7280; border-top: 1px solid #E5E7EB;">
                          Password
                        </td>
                        <td style="padding: 8px 0; border-top: 1px solid #E5E7EB;">
                          ${passwordCell}
                        </td>
                      </tr>
                      ${inviteRow}
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td align="left" style="padding: 0 28px 18px 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" bgcolor="#B91C31" style="background-color: #B91C31; border-radius: 8px;">
                    <a href="${safeLoginUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 11px 22px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 14px; font-weight: 700; color: #FFFFFF; text-decoration: none; border: 1px solid #B91C31; border-radius: 8px;">
                      <span style="color: #FFFFFF; text-decoration: none;">Open Event Invitation &rarr;</span>
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding: 0 28px 22px 28px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13px; line-height: 21px; color: #4B5563;">
              ${stepsHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Reads SMTP configuration from environment variables.
 * Defaults to Gmail SMTP (`smtp.gmail.com:465` with TLS) when only
 * `SMTP_USER` and `SMTP_PASS` are provided.
 */
export function getSmtpConfig(): SmtpConfig | null {
  const user = process.env.SMTP_USER?.trim();
  const rawPass = process.env.SMTP_PASS?.trim();
  if (!user || !rawPass) {
    return null;
  }

  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const pass =
    host.toLowerCase() === "smtp.gmail.com"
      ? rawPass.replace(/\s+/g, "")
      : rawPass;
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
    requireTLS: !config.secure && config.port === 587,
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 12_000,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  });
}

function isSmtpConnectionError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : "";
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
      ? (error as { code: string }).code.toUpperCase()
      : "";
  return (
    code === "ETIMEDOUT" ||
    code === "ECONNREFUSED" ||
    code === "ESOCKET" ||
    code === "ENETUNREACH" ||
    msg.includes("timeout") ||
    msg.includes("greeting never received") ||
    msg.includes("econnrefused")
  );
}

export interface SendEmailResult {
  ok: boolean;
  error?: string;
  messageId?: string;
  via?: string;
}

async function deliverWithTransporter(
  transporter: Transporter,
  mailOptions: {
    from: string;
    replyTo?: string;
    to: string;
    subject: string;
    text: string;
    html: string;
  },
  via: string
): Promise<SendEmailResult> {
  const info = await transporter.sendMail(mailOptions);
  const rejected = Array.isArray(info?.rejected) ? info.rejected : [];
  const accepted = Array.isArray(info?.accepted) ? info.accepted : null;
  if (rejected.length > 0 || (accepted !== null && accepted.length === 0)) {
    return {
      ok: false,
      error: `SMTP server rejected recipient (${mailOptions.to}).`,
    };
  }
  return { ok: true, messageId: info?.messageId, via };
}

/**
 * Sends a participant welcome & invite email via SMTP and returns a detailed status.
 * Automatically retries Gmail SMTP on port 587 (STARTTLS) if port 465 is blocked/times out.
 */
export async function sendParticipantWelcomeEmailDetailed(
  params: ParticipantWelcomeEmailParams,
  context?: { config?: SmtpConfig | null; transporter?: Transporter | null }
): Promise<SendEmailResult> {
  const config = context?.config !== undefined ? context.config : getSmtpConfig();
  if (!config) {
    return {
      ok: false,
      error: "SMTP_USER and SMTP_PASS are not configured on this server.",
    };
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
    existingAccount: params.existingAccount,
  });
  const html = buildParticipantInviteEmailHtml(params);
  const mailOptions = {
    from: config.from,
    replyTo: config.user,
    to: params.toEmail,
    subject: `${params.eventName} — Event Invitation & Ticket`,
    text,
    html,
  };

  try {
    return await deliverWithTransporter(
      transporter,
      mailOptions,
      `${config.user} (${config.host}:${config.port})`
    );
  } catch (error) {
    const canFallbackTo587 =
      ownsTransporter &&
      config.host.toLowerCase() === "smtp.gmail.com" &&
      config.port === 465 &&
      !process.env.SMTP_PORT?.trim() &&
      isSmtpConnectionError(error);

    if (canFallbackTo587) {
      const fallbackTransporter = createSmtpTransporter({
        ...config,
        port: 587,
        secure: false,
      });
      try {
        return await deliverWithTransporter(
          fallbackTransporter,
          mailOptions,
          `${config.user} (${config.host}:587)`
        );
      } catch (fallbackErr) {
        console.error(
          "Failed to send participant welcome email via Gmail port 587 fallback:",
          fallbackErr
        );
        const fallbackMsg =
          fallbackErr instanceof Error && fallbackErr.message
            ? fallbackErr.message
            : "SMTP delivery failed.";
        return { ok: false, error: fallbackMsg };
      } finally {
        fallbackTransporter.close();
      }
    }

    console.error("Failed to send participant welcome email via SMTP:", error);
    const message =
      error instanceof Error && error.message
        ? error.message
        : "SMTP delivery failed.";
    return { ok: false, error: message };
  } finally {
    if (ownsTransporter) {
      transporter.close();
    }
  }
}

/**
 * Sends a participant welcome & invite email via SMTP.
 * Returns `false` when SMTP is unconfigured or delivery fails so callers can fall back cleanly.
 */
export async function sendParticipantWelcomeEmail(
  params: ParticipantWelcomeEmailParams,
  context?: { config?: SmtpConfig | null; transporter?: Transporter | null }
): Promise<boolean> {
  const result = await sendParticipantWelcomeEmailDetailed(params, context);
  return result.ok;
}
