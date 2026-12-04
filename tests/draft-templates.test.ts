import { describe, expect, it } from "vitest";
import {
  buildDraftPageHref,
  buildFormattedEmailHtml,
  buildWhatsAppShareUrl,
  getTemplatePresets,
  resolveTemplateText,
} from "@/lib/draft-templates";
import {
  buildParticipantInviteEmailText,
  buildParticipantInviteWhatsAppText,
} from "@/lib/utils";

describe("Mail & WhatsApp Draft Templates with Default Password", () => {
  const baseVars = {
    name: "Alice",
    email: "alice@company.com",
    eventName: "Kryptos Secret Santa 2026",
    loginUrl: "https://santa.kryptos.dev",
    defaultPassword: "Kryptos@2026",
    inviteCode: "SS26-ALICE123",
    budget: "₹300–₹500",
    revealDate: "24 Dec 2026, 4:00 PM IST",
    activationUrl: "",
  };

  it("resolves mail invite template with default password and invite code", () => {
    const invitePreset = getTemplatePresets("mail")[0];
    const subject = resolveTemplateText(invitePreset.subject, baseVars, "mail");
    const body = resolveTemplateText(invitePreset.body, baseVars, "mail");

    expect(subject).toBe(
      "Kryptos Secret Santa 2026 — Your Secret Santa Portal Invite"
    );
    expect(body).toContain("Portal Link: https://santa.kryptos.dev");
    expect(body).toContain("Work Email: alice@company.com");
    expect(body).toContain("Temporary Password: Kryptos@2026");
    expect(body).toContain("Invite Code: SS26-ALICE123");
    expect(body).toContain(
      "explore the event landing page, click Sign In to Portal, sign in with your work email & default password"
    );
    expect(body).toContain("Enter Invite Code SS26-ALICE123 on the Join Event page.");
  });

  it("resolves WhatsApp invite template with bold credentials and omits empty lines", () => {
    const waPreset = getTemplatePresets("whatsapp")[0];
    const bodyWithPassword = resolveTemplateText(
      waPreset.body,
      baseVars,
      "whatsapp"
    );

    expect(bodyWithPassword).toContain("🎄 *Kryptos Secret Santa 2026 — Secret Santa Invite!*");
    expect(bodyWithPassword).toContain("🔑 *Default Password:* Kryptos@2026");
    expect(bodyWithPassword).toContain("🎟️ *Invite Code:* SS26-ALICE123");

    const bodyWithoutPassword = resolveTemplateText(
      waPreset.body,
      {
        ...baseVars,
        defaultPassword: "",
        inviteCode: "",
        activationUrl: "https://santa.kryptos.dev/auth/callback?token_hash=abc",
      },
      "whatsapp"
    );

    expect(bodyWithoutPassword).not.toContain("Default Password");
    expect(bodyWithoutPassword).not.toContain("Invite Code:");
    expect(bodyWithoutPassword).toContain(
      "🔐 *Activation Link:* https://santa.kryptos.dev/auth/callback?token_hash=abc"
    );
    expect(bodyWithoutPassword).not.toMatch(/\n{3,}/);
  });

  it("renders temporary default password badge in formatted email HTML when provided", () => {
    const html = buildFormattedEmailHtml({
      eventName: "Kryptos Secret Santa 2026",
      subject: "Invite",
      bodyText: "Hi Alice,\n\nWelcome!",
      ctaUrl: "https://santa.kryptos.dev",
      inviteCode: "SS26-ALICE123",
      defaultPassword: "Kryptos@2026",
    });

    expect(html).toContain("Temporary Default Password");
    expect(html).toContain("Kryptos@2026");
    expect(html).toContain("SS26-ALICE123");
  });

  it("builds WhatsApp share URLs with or without a phone number", () => {
    const genericUrl = buildWhatsAppShareUrl("Hello Alice!");
    expect(genericUrl).toBe(
      "https://api.whatsapp.com/send?text=Hello%20Alice!"
    );

    const directUrl = buildWhatsAppShareUrl("Hello Alice!", "+91 98765-43210");
    expect(directUrl).toBe(
      "https://wa.me/919876543210?text=Hello%20Alice!"
    );
  });

  it("builds draft page hrefs carrying defaultPassword for both channels", () => {
    const mailHref = buildDraftPageHref("mail", {
      to: "alice@company.com",
      name: "Alice",
      inviteCode: "SS26-1",
      defaultPassword: "Kryptos@2026",
    });
    expect(mailHref).toContain("/admin/mail-drafts?");
    expect(mailHref).toContain("defaultPassword=Kryptos%402026");

    const waHref = buildDraftPageHref("whatsapp", {
      to: "alice@company.com",
      name: "Alice",
      defaultPassword: "Kryptos@2026",
    });
    expect(waHref).toContain("/admin/whatsapp-drafts?");
    expect(waHref).toContain("defaultPassword=Kryptos%402026");
  });

  it("builds matching participant invite text for Mail and WhatsApp with temp password", () => {
    const mailText = buildParticipantInviteEmailText({
      fullName: "Bob",
      email: "bob@company.com",
      password: "Kryptos@2026",
      inviteCode: "SS26-TEAM",
      loginUrl: "https://santa.kryptos.dev",
      eventName: "Holiday Exchange",
    });
    expect(mailText).toContain("Portal Link: https://santa.kryptos.dev");
    expect(mailText).toContain("Temp Password: Kryptos@2026");
    expect(mailText).toContain("Invite Code: SS26-TEAM");
    expect(mailText).toContain("explore the landing page, then click Sign In to Portal");

    const waText = buildParticipantInviteWhatsAppText({
      fullName: "Bob",
      email: "bob@company.com",
      password: "Kryptos@2026",
      inviteCode: "SS26-TEAM",
      loginUrl: "https://santa.kryptos.dev",
      eventName: "Holiday Exchange",
    });
    expect(waText).toContain("🔑 *Default Password:* Kryptos@2026");
    expect(waText).toContain("🎟️ *Invite Code:* SS26-TEAM");
    expect(waText).toContain("🔗 *Portal:* https://santa.kryptos.dev");
    expect(waText).toContain("explore the landing page, then click Sign In to Portal");
  });

  it("includes Participant Guide preset with 7-step How to Play for WhatsApp and Mail", () => {
    const waGuide = getTemplatePresets("whatsapp").find(
      (preset) => preset.key === "guide"
    );
    expect(waGuide).toBeDefined();
    const waBody = resolveTemplateText(waGuide!.body, baseVars, "whatsapp");
    expect(waBody).toContain("Welcome to *Kryptos Secret Santa 2026!* 🎄");
    expect(waBody).toContain("*How to Play:*");
    expect(waBody).toContain(
      "1. *Join Event:* Open the portal link, click Sign In to Portal, and join using your invite code."
    );
    expect(waBody).not.toContain("Admin approval");
    expect(waBody).toContain("2. *Complete Profile:*");
    expect(waBody).toContain("3. *Challenge 1:*");
    expect(waBody).toContain("4. *Santa Reveal:* Automatically unlocks on *24 Dec 2026, 4:00 PM IST*");
    expect(waBody).toContain("5. *Challenge 2:*");
    expect(waBody).toContain("6. *Gift Preparation:*");
    expect(waBody).toContain("7. *Gift Received:*");
    expect(waBody).toContain("*Important:* Keep identities secret until the official reveal");
    expect(waBody).toContain("Happy Secret Santa! 🎅🎁");

    const mailGuide = getTemplatePresets("mail").find(
      (preset) => preset.key === "guide"
    );
    expect(mailGuide).toBeDefined();
    const mailSubject = resolveTemplateText(mailGuide!.subject, baseVars, "mail");
    const mailBody = resolveTemplateText(mailGuide!.body, baseVars, "mail");
    expect(mailSubject).toBe(
      "Kryptos Secret Santa 2026 — How to Play & Participant Guide"
    );
    expect(mailBody).toContain("How to Play:");
    expect(mailBody).toContain(
      "1. Join Event: Open the portal link, click Sign In to Portal, and join using your invite code."
    );
    expect(mailBody).not.toContain("Admin approval");
    expect(mailBody).toContain("7. Gift Received:");
  });
});
