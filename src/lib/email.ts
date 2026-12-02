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
 * Builds a responsive, Outlook/Gmail-compatible HTML invitation email
 * matching the Secret Santa 2026 Navy, Crimson, and Gold palette.
 */
export function buildParticipantInviteEmailHtml(
  params: ParticipantWelcomeEmailParams
): string {
  const fullName = escapeHtml(params.fullName);
  const eventName = escapeHtml(params.eventName);
  const toEmail = escapeHtml(params.toEmail);
  const password = escapeHtml(params.defaultPassword);
  const inviteCode = params.inviteCode?.trim()
    ? escapeHtml(params.inviteCode.trim())
    : null;
  const safeLoginUrl = escapeHtml(sanitizeHttpUrl(params.loginUrl));
  const isExistingAccount = Boolean(params.existingAccount);

  const preheader = inviteCode
    ? `Your login details and Invite Ticket (${inviteCode}) for ${eventName}`
    : `Your login details for ${eventName}`;

  const inviteTicketBlock = inviteCode
    ? `
              <tr>
                <td style="padding: 0 32px 20px 32px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #FFFBEB; border: 2px dashed #D6A84B; border-radius: 12px;">
                    <tr>
                      <td align="center" style="padding: 18px 20px;">
                        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; color: #92400E; margin-bottom: 6px;">
                          Your Unique Invite Ticket
                        </div>
                        <div style="font-family: 'Courier New', Consolas, monospace; font-size: 22px; font-weight: 800; letter-spacing: 1.5px; color: #B91C31;">
                          ${inviteCode}
                        </div>
                        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 12px; color: #78350F; margin-top: 6px;">
                          Keep this invite code handy to join ${eventName} after signing in.
                        </div>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>`
    : "";

  const passwordRow = isExistingAccount
    ? `
                      <tr>
                        <td width="145" style="padding: 6px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13px; color: #4B5563;">
                          Password
                        </td>
                        <td style="padding: 6px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13px; font-weight: 600; color: #101827;">
                          Use your existing portal password
                        </td>
                      </tr>`
    : `
                      <tr>
                        <td width="145" style="padding: 6px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13px; color: #4B5563;">
                          Temporary Password
                        </td>
                        <td style="padding: 6px 0;">
                          <span style="display: inline-block; background-color: #FFFFFF; border: 1px solid #D1D5DB; border-radius: 6px; padding: 3px 10px; font-family: 'Courier New', Consolas, monospace; font-size: 14px; font-weight: 700; color: #101827;">
                            ${password}
                          </span>
                        </td>
                      </tr>`;

  const stepTwoRow = isExistingAccount
    ? ""
    : `
                  <tr>
                    <td valign="top" width="28" style="padding: 8px 0 4px 0;">
                      <span style="display: inline-block; width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 999px; background-color: #101827; color: #FFFFFF; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 12px; font-weight: 700;">2</span>
                    </td>
                    <td style="padding: 8px 0 4px 8px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 14px; line-height: 21px; color: #374151;">
                      Set your own personal password when prompted after signing in.
                    </td>
                  </tr>`;

  const stepThreeNumber = isExistingAccount ? 2 : 3;
  const stepThreeRow = inviteCode
    ? `
                    <tr>
                      <td valign="top" width="28" style="padding: 8px 0 0 0;">
                        <span style="display: inline-block; width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 999px; background-color: #B91C31; color: #FFFFFF; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 12px; font-weight: 700;">${stepThreeNumber}</span>
                      </td>
                      <td style="padding: 8px 0 0 8px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 14px; line-height: 21px; color: #374151;">
                        Enter your Invite Ticket <strong style="color: #B91C31; font-family: 'Courier New', Consolas, monospace;">${inviteCode}</strong> on the <strong>Join Event</strong> page.
                      </td>
                    </tr>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${eventName} &mdash; Invitation</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F3F4F6; -webkit-font-smoothing: antialiased;">
  <div style="display: none; max-height: 0; overflow: hidden; opacity: 0; color: transparent;">
    ${preheader}
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F3F4F6">
    <tr>
      <td align="center" style="padding: 28px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 580px; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; border: 1px solid #E5E7EB;">
          <!-- Header -->
          <tr>
            <td bgcolor="#101827" style="background-color: #101827; padding: 28px 32px; border-bottom: 4px solid #D6A84B;">
              <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; color: #D6A84B; margin-bottom: 8px;">
                Secret Santa 2026 &bull; Official Invitation
              </div>
              <h1 style="margin: 0; font-family: Georgia, 'Times New Roman', serif; font-size: 24px; line-height: 32px; font-weight: 700; color: #FFFFFF;">
                ${eventName}
              </h1>
            </td>
          </tr>

          <!-- Greeting -->
          <tr>
            <td style="padding: 28px 32px 20px 32px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 15px; line-height: 24px; color: #1F2937;">
              <p style="margin: 0 0 12px 0; font-size: 16px; font-weight: 700; color: #101827;">
                Hi ${fullName},
              </p>
              <p style="margin: 0;">
                You&rsquo;ve been invited to join <strong>${eventName}</strong>! Use the credentials below to sign in, set your wishlist, and get matched for the gift exchange.
              </p>
            </td>
          </tr>

          ${inviteTicketBlock}

          <!-- Credentials Card -->
          <tr>
            <td style="padding: 0 32px 24px 32px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 12px;">
                <tr>
                  <td style="padding: 16px 20px;">
                    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 1.2px; text-transform: uppercase; color: #6B7280; margin-bottom: 12px;">
                      Your Portal Login Credentials
                    </div>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td width="145" style="padding: 6px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13px; color: #4B5563;">
                          Work Email
                        </td>
                        <td style="padding: 6px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 14px; font-weight: 600; color: #101827; word-break: break-word;">
                          ${toEmail}
                        </td>
                      </tr>
                      ${passwordRow}
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Primary CTA Button -->
          <tr>
            <td align="center" style="padding: 0 32px 26px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center" bgcolor="#B91C31" style="background-color: #B91C31; border-radius: 10px;">
                    <a href="${safeLoginUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 14px 28px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 15px; font-weight: 700; color: #FFFFFF; text-decoration: none; border: 1px solid #B91C31; border-radius: 10px;">
                      <span style="color: #FFFFFF; text-decoration: none;">Sign In &amp; Join Event &rarr;</span>
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Steps -->
          <tr>
            <td style="padding: 0 32px 24px 32px;">
              <div style="border-top: 1px solid #E5E7EB; padding-top: 20px;">
                <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 13px; font-weight: 700; color: #101827; margin-bottom: 10px;">
                  Steps to Get Started
                </div>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td valign="top" width="28" style="padding: 4px 0;">
                      <span style="display: inline-block; width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 999px; background-color: #101827; color: #FFFFFF; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 12px; font-weight: 700;">1</span>
                    </td>
                    <td style="padding: 4px 0 4px 8px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 14px; line-height: 21px; color: #374151;">
                      Click <strong>Sign In &amp; Join Event</strong> above and log in using your email${isExistingAccount ? " and password" : " and temporary password"}.
                    </td>
                  </tr>
                  ${stepTwoRow}
                  ${stepThreeRow}
                </table>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td bgcolor="#F9FAFB" style="background-color: #F9FAFB; padding: 16px 32px; border-top: 1px solid #E5E7EB; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 12px; line-height: 18px; color: #6B7280;">
              Button not working? <a href="${safeLoginUrl}" target="_blank" rel="noopener noreferrer" style="color: #B91C31; font-weight: 600; text-decoration: underline;">Open the Secret Santa login page</a>.<br />
              Sent for <strong>${eventName}</strong> &bull; Please do not share your temporary password or invite ticket.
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
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  });
}

export interface SendEmailResult {
  ok: boolean;
  error?: string;
  messageId?: string;
}

/**
 * Sends a participant welcome & invite email via SMTP and returns a detailed status.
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

  try {
    const info = await transporter.sendMail({
      from: config.from,
      to: params.toEmail,
      subject: `${params.eventName} — Your Login Details & Invite Ticket`,
      text,
      html,
    });
    const rejected = Array.isArray(info?.rejected) ? info.rejected : [];
    const accepted = Array.isArray(info?.accepted) ? info.accepted : null;
    if (rejected.length > 0 || (accepted !== null && accepted.length === 0)) {
      return {
        ok: false,
        error: `SMTP server rejected recipient (${params.toEmail}).`,
      };
    }
    return { ok: true, messageId: info?.messageId };
  } catch (error) {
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
