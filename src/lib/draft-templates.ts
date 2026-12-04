export type DraftChannel = "mail" | "whatsapp";

export type TemplatePresetKey =
  | "invite"
  | "guide"
  | "challenge1"
  | "reveal"
  | "gifts"
  | "custom";

export interface TemplatePreset {
  key: TemplatePresetKey;
  label: string;
  description: string;
  subject: string;
  body: string;
}

export interface DraftTemplateVars {
  name: string;
  email: string;
  eventName: string;
  loginUrl: string;
  defaultPassword: string;
  inviteCode: string;
  budget: string;
  revealDate: string;
  activationUrl: string;
}

export const MAIL_TEMPLATE_PRESETS: TemplatePreset[] = [
  {
    key: "invite",
    label: "Event Invite",
    description: "Share portal link, email, default password & invite code",
    subject: "{{eventName}} — Your Secret Santa Portal Invite",
    body: [
      "Hi {{name}},",
      "",
      "You're invited to {{eventName}}!",
      "",
      "Portal Link: {{loginUrl}}",
      "Work Email: {{email}}",
      "{{passwordLine}}",
      "{{inviteLine}}",
      "{{activationLine}}",
      "",
      "Quick Steps:",
      "1. {{loginStep}}",
      "2. {{joinStep}}",
      "3. Update your profile & wishlist (Gift Budget: {{budget}}).",
      "",
      "Happy gifting!",
    ].join("\n"),
  },
  {
    key: "guide",
    label: "Participant Guide",
    description: "Share the 7-step How to Play guide",
    subject: "{{eventName}} — How to Play & Participant Guide",
    body: [
      "Hi {{name}},",
      "",
      "Welcome to {{eventName}}!",
      "",
      "How to Play:",
      "",
      "1. Join Event: Open the portal link, click Sign In to Portal, and join using your invite code.",
      "2. Complete Profile: Update your profile and wishlist (Budget: {{budget}}).",
      "3. Challenge 1: Find and guess your Secret Santa using the clues.",
      "4. Santa Reveal: Automatically unlocks on {{revealDate}}, once everyone completes Challenge 1.",
      "5. Challenge 2: Complete your assigned dare, upload proof, and assign a dare to your receiver.",
      "6. Gift Preparation: Update your gift status and share anonymous clues.",
      "7. Gift Received: Confirm your gift and leave a thank-you note.",
      "",
      "Important: Keep identities secret until the official reveal and ensure all dares are workplace-friendly.",
      "",
      "Open Portal & Play:",
      "{{loginUrl}}",
      "",
      "Happy Secret Santa!",
    ].join("\n"),
  },
  {
    key: "challenge1",
    label: "Challenge 1 Reminder",
    description: "Nudge teammates to submit Find Your Secret Santa",
    subject: "[Action Needed] {{eventName}} — Guess Your Secret Santa!",
    body: [
      "Hi {{name}},",
      "",
      "Secret Santa pairs are locked for {{eventName}}!",
      "",
      "Open Challenge 1 (Find Your Secret Santa) and submit your guess:",
      "{{loginUrl}}",
      "",
      "Once 100% of approved teammates submit their guess, we will unlock the official global reveal!",
    ].join("\n"),
  },
  {
    key: "reveal",
    label: "Reveal & Dare Live",
    description: "Announce global reveal & Challenge 2 dares",
    subject: "{{eventName}} — Secret Santas Revealed & Dare Challenge Open!",
    body: [
      "Hi {{name}},",
      "",
      "The official Secret Santa reveal for {{eventName}} is now LIVE!",
      "",
      "Sign in to discover who your Secret Santa is and complete your workplace dare:",
      "{{loginUrl}}",
      "",
      "Gift Budget: {{budget}} | Target Ceremony: {{revealDate}}",
    ].join("\n"),
  },
  {
    key: "gifts",
    label: "Gift Check-in",
    description: "Remind Santas to update delivery & receipt status",
    subject: "{{eventName}} — Gift Preparation & Delivery Reminder",
    body: [
      "Hi {{name}},",
      "",
      "Friendly reminder for {{eventName}}!",
      "",
      "Once your Receiver's dare is approved, update your gift milestone (Planning -> Purchased -> Wrapped -> Delivered) in the portal:",
      "{{loginUrl}}",
      "",
      "Gift Budget: {{budget}}",
    ].join("\n"),
  },
  {
    key: "custom",
    label: "Custom Draft",
    description: "Start from a clean editable template",
    subject: "{{eventName}} — Team Update",
    body: ["Hi {{name}},", "", "", "", "Portal: {{loginUrl}}"].join("\n"),
  },
];

export const WHATSAPP_TEMPLATE_PRESETS: TemplatePreset[] = [
  {
    key: "invite",
    label: "Event Invite",
    description: "Share portal link, email, default password & invite code",
    subject: "",
    body: [
      "🎄 *{{eventName}} — Secret Santa Invite!*",
      "",
      "Hi {{name}}, you're invited to *{{eventName}}*!",
      "",
      "🔗 *Portal:* {{loginUrl}}",
      "📧 *Work Email:* {{email}}",
      "{{passwordLine}}",
      "{{inviteLine}}",
      "{{activationLine}}",
      "",
      "*Quick Steps:*",
      "1. {{loginStep}}",
      "2. {{joinStep}}",
      "3. Update your profile & wishlist (Gift Budget: *{{budget}}*).",
      "",
      "Happy gifting! 🎅✨",
    ].join("\n"),
  },
  {
    key: "guide",
    label: "Participant Guide",
    description: "Share the 7-step How to Play guide",
    subject: "",
    body: [
      "Hi {{name}},",
      "",
      "Welcome to *{{eventName}}!* 🎄",
      "",
      "*How to Play:*",
      "",
      "1. *Join Event:* Open the portal link, click Sign In to Portal, and join using your invite code.",
      "2. *Complete Profile:* Update your profile and wishlist (Budget: {{budget}}).",
      "3. *Challenge 1:* Find and guess your Secret Santa using the clues.",
      "4. *Santa Reveal:* Automatically unlocks on *{{revealDate}}*, once everyone completes Challenge 1.",
      "5. *Challenge 2:* Complete your assigned dare, upload proof, and assign a dare to your receiver.",
      "6. *Gift Preparation:* Update your gift status and share anonymous clues.",
      "7. *Gift Received:* Confirm your gift and leave a thank-you note.",
      "",
      "*Important:* Keep identities secret until the official reveal and ensure all dares are workplace-friendly.",
      "",
      "*Open Portal & Play:*",
      "{{loginUrl}}",
      "",
      "Happy Secret Santa! 🎅🎁",
    ].join("\n"),
  },
  {
    key: "challenge1",
    label: "Challenge 1 Reminder",
    description: "Nudge teammates to submit Find Your Secret Santa",
    subject: "",
    body: [
      "🕵️ *{{eventName}} — Find Your Secret Santa!*",
      "",
      "Hi {{name}}, Secret Santa pairs are locked!",
      "",
      "Open *Challenge 1* and submit your guess here:",
      "{{loginUrl}}",
      "",
      "Once 100% of approved teammates submit their guess, we'll unlock the official reveal! 🎁",
    ].join("\n"),
  },
  {
    key: "reveal",
    label: "Reveal & Dare Live",
    description: "Announce global reveal & Challenge 2 dares",
    subject: "",
    body: [
      "🎉 *{{eventName}} — Secret Santas Revealed!*",
      "",
      "Hi {{name}}, the official Secret Santa reveal is now *LIVE*! 🎅",
      "",
      "Sign in to discover your Secret Santa & complete your Dare Challenge:",
      "{{loginUrl}}",
      "",
      "💰 *Budget:* {{budget}}",
      "📅 *Ceremony:* {{revealDate}}",
    ].join("\n"),
  },
  {
    key: "gifts",
    label: "Gift Check-in",
    description: "Remind Santas to update delivery & receipt status",
    subject: "",
    body: [
      "🎁 *{{eventName}} — Gift Check-in*",
      "",
      "Hi {{name}}, friendly reminder for *{{eventName}}*!",
      "",
      "Once your Receiver's dare is approved, update your gift milestone (*Planning → Purchased → Wrapped → Delivered*) in the portal:",
      "{{loginUrl}}",
      "",
      "💰 *Budget:* {{budget}}",
    ].join("\n"),
  },
  {
    key: "custom",
    label: "Custom Draft",
    description: "Start from a clean WhatsApp message template",
    subject: "",
    body: [
      "🎄 *{{eventName}}*",
      "",
      "Hi {{name}},",
      "",
      "",
      "🔗 Portal: {{loginUrl}}",
    ].join("\n"),
  },
];

export function getTemplatePresets(channel: DraftChannel): TemplatePreset[] {
  return channel === "whatsapp"
    ? WHATSAPP_TEMPLATE_PRESETS
    : MAIL_TEMPLATE_PRESETS;
}

export const PLACEHOLDER_TOKENS = [
  { token: "{{name}}", label: "Name" },
  { token: "{{email}}", label: "Email" },
  { token: "{{defaultPassword}}", label: "Default Password" },
  { token: "{{eventName}}", label: "Event" },
  { token: "{{loginUrl}}", label: "Portal URL" },
  { token: "{{inviteCode}}", label: "Invite Code" },
  { token: "{{budget}}", label: "Budget" },
  { token: "{{revealDate}}", label: "Reveal Date" },
  { token: "{{activationUrl}}", label: "Activation Link" },
];

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeHttpUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid URL
  }
  return "#";
}

/**
 * Resolves mail or WhatsApp draft placeholders into final message text,
 * adapting credential lines and onboarding steps to the active channel.
 */
export function resolveTemplateText(
  template: string,
  vars: DraftTemplateVars,
  channel: DraftChannel = "mail"
): string {
  const trimmedPassword = vars.defaultPassword.trim();
  const trimmedInvite = vars.inviteCode.trim();
  const trimmedActivation = vars.activationUrl.trim();

  const passwordLine = trimmedPassword
    ? channel === "whatsapp"
      ? `🔑 *Default Password:* ${trimmedPassword}`
      : `Temporary Password: ${trimmedPassword}`
    : "";

  const inviteLine = trimmedInvite
    ? channel === "whatsapp"
      ? `🎟️ *Invite Code:* ${trimmedInvite}`
      : `Invite Code: ${trimmedInvite}`
    : "";

  const activationLine = trimmedActivation
    ? channel === "whatsapp"
      ? `🔐 *Activation Link:* ${trimmedActivation}`
      : `Personal Activation Link: ${trimmedActivation}`
    : "";

  const loginStep = trimmedPassword
    ? "Open the portal link above to explore the event landing page, click Sign In to Portal, sign in with your work email & default password, and set your personal password."
    : trimmedActivation
      ? "Open the portal link above to explore the event landing page, or use your personal Activation Link above to verify your email and set your password."
      : "Open the portal link above to explore the event landing page, then click Sign In to Portal and sign in with your work email.";

  const joinStep = trimmedInvite
    ? `Enter Invite Code ${trimmedInvite} on the Join Event page.`
    : "Check your 5-stage Secret Santa dashboard.";

  const replaced = template
    .replace(/\{\{name\}\}/g, vars.name || "Teammate")
    .replace(/\{\{email\}\}/g, vars.email || "")
    .replace(/\{\{eventName\}\}/g, vars.eventName)
    .replace(/\{\{loginUrl\}\}/g, vars.loginUrl)
    .replace(/\{\{defaultPassword\}\}/g, trimmedPassword || "(not set)")
    .replace(/\{\{inviteCode\}\}/g, trimmedInvite || "(none)")
    .replace(/\{\{budget\}\}/g, vars.budget)
    .replace(/\{\{revealDate\}\}/g, vars.revealDate)
    .replace(/\{\{activationUrl\}\}/g, trimmedActivation || vars.loginUrl)
    .replace(/\{\{passwordLine\}\}/g, passwordLine)
    .replace(/\{\{inviteLine\}\}/g, inviteLine)
    .replace(/\{\{activationLine\}\}/g, activationLine)
    .replace(/\{\{loginStep\}\}/g, loginStep)
    .replace(/\{\{joinStep\}\}/g, joinStep);

  return replaced.replace(/\n{3,}/g, "\n\n").trim();
}

export function buildFormattedEmailHtml({
  eventName,
  subject,
  bodyText,
  ctaUrl,
  inviteCode,
  defaultPassword = "",
}: {
  eventName: string;
  subject: string;
  bodyText: string;
  ctaUrl: string;
  inviteCode: string;
  defaultPassword?: string;
}): string {
  const safeEvent = escapeHtml(eventName);
  const safeSubject = escapeHtml(subject);
  const safeCta = escapeHtml(sanitizeHttpUrl(ctaUrl));
  const safeInvite = inviteCode.trim() ? escapeHtml(inviteCode.trim()) : "";
  const safePassword = defaultPassword.trim()
    ? escapeHtml(defaultPassword.trim())
    : "";

  const paragraphs = bodyText
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(
      (block) =>
        `<p style="margin: 0 0 12px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 14px; line-height: 22px; color: #374151;">${escapeHtml(
          block
        ).replace(/\n/g, "<br />")}</p>`
    )
    .join("");

  const passwordBadgeHtml = safePassword
    ? `<div style="margin: 14px 0; padding: 12px 14px; background-color: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 10px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;">
         <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #475569;">Temporary Default Password</div>
         <div style="margin-top: 4px; font-family: 'Courier New', Consolas, monospace; font-size: 16px; font-weight: 800; color: #101827;">${safePassword}</div>
       </div>`
    : "";

  const inviteBadgeHtml = safeInvite
    ? `<div style="margin: 14px 0; padding: 12px 14px; background-color: #FFFDF7; border: 1px solid #D6A84B; border-radius: 10px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;">
         <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #6B7280;">Invite Code</div>
         <div style="margin-top: 4px; font-family: 'Courier New', Consolas, monospace; font-size: 16px; font-weight: 800; color: #B91C31;">${safeInvite}</div>
       </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${safeSubject}</title>
</head>
<body style="margin: 0; padding: 16px; background-color: #F3F4F6;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 560px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; overflow: hidden;">
    <tr>
      <td bgcolor="#B91C31" style="height: 4px; background-color: #B91C31; font-size: 0; line-height: 0;">&nbsp;</td>
    </tr>
    <tr>
      <td style="padding: 24px 28px;">
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 1.2px; text-transform: uppercase; color: #B91C31; margin-bottom: 6px;">
          ${safeEvent}
        </div>
        ${paragraphs}
        ${passwordBadgeHtml}
        ${inviteBadgeHtml}
        <div style="margin-top: 18px;">
          <a href="${safeCta}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 10px 20px; background-color: #B91C31; color: #FFFFFF; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 14px; font-weight: 700; text-decoration: none; border-radius: 8px;">
            Open Secret Santa Portal &rarr;
          </a>
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildWhatsAppShareUrl(
  message: string,
  phoneNumber?: string
): string {
  const digits = (phoneNumber ?? "").replace(/[^\d]/g, "");
  const encoded = encodeURIComponent(message);
  if (digits.length >= 8) {
    return `https://wa.me/${digits}?text=${encoded}`;
  }
  return `https://api.whatsapp.com/send?text=${encoded}`;
}

export function buildDraftPageHref(
  channel: DraftChannel,
  params: {
    to?: string | null;
    name?: string | null;
    inviteCode?: string | null;
    activationUrl?: string | null;
    defaultPassword?: string | null;
  }
): string {
  const query = new URLSearchParams();
  if (params.to) query.set("to", params.to);
  if (params.name) query.set("name", params.name);
  if (params.inviteCode) query.set("inviteCode", params.inviteCode);
  if (params.activationUrl) query.set("activationUrl", params.activationUrl);
  if (params.defaultPassword) {
    query.set("defaultPassword", params.defaultPassword);
  }
  const basePath =
    channel === "whatsapp" ? "/admin/whatsapp-drafts" : "/admin/mail-drafts";
  const qs = query.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}
