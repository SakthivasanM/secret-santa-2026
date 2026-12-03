"use client";

import { useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  FileText,
  Mail,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  cn,
  getAvatarUrl,
  getInitials,
} from "@/lib/utils";
import type {
  AdminParticipantRow,
  InvitationCodeSummary,
} from "@/lib/types/database";

type TemplatePresetKey =
  | "invite"
  | "challenge1"
  | "reveal"
  | "gifts"
  | "custom";

interface TemplatePreset {
  key: TemplatePresetKey;
  label: string;
  description: string;
  subject: string;
  body: string;
}

const TEMPLATE_PRESETS: TemplatePreset[] = [
  {
    key: "invite",
    label: "Event Invite",
    description: "Share portal link, email & optional invite code",
    subject: "{{eventName}} — Your Secret Santa Portal Invite",
    body: [
      "Hi {{name}},",
      "",
      "You're invited to {{eventName}}!",
      "",
      "Portal Link: {{loginUrl}}",
      "Work Email: {{email}}",
      "{{inviteLine}}",
      "{{activationLine}}",
      "",
      "Quick Steps:",
      "1. Open the portal link above and sign in with your work email.",
      "2. {{joinStep}}",
      "3. Update your profile & wishlist (Gift Budget: {{budget}}).",
      "",
      "Happy gifting!",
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

const PLACEHOLDER_TOKENS = [
  { token: "{{name}}", label: "Name" },
  { token: "{{email}}", label: "Email" },
  { token: "{{eventName}}", label: "Event" },
  { token: "{{loginUrl}}", label: "Portal URL" },
  { token: "{{inviteCode}}", label: "Invite Code" },
  { token: "{{budget}}", label: "Budget" },
  { token: "{{revealDate}}", label: "Reveal Date" },
  { token: "{{activationUrl}}", label: "Activation Link" },
];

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
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid URL
  }
  return "#";
}

function resolveTemplateText(
  template: string,
  vars: {
    name: string;
    email: string;
    eventName: string;
    loginUrl: string;
    inviteCode: string;
    budget: string;
    revealDate: string;
    activationUrl: string;
  }
): string {
  const inviteLine = vars.inviteCode.trim()
    ? `Invite Code: ${vars.inviteCode.trim()}`
    : "";
  const activationLine = vars.activationUrl.trim()
    ? `Personal Activation Link: ${vars.activationUrl.trim()}`
    : "";
  const joinStep = vars.inviteCode.trim()
    ? `Enter Invite Code ${vars.inviteCode.trim()} on the Join Event page.`
    : "Check your 5-stage Secret Santa dashboard.";

  const replaced = template
    .replace(/\{\{name\}\}/g, vars.name || "Teammate")
    .replace(/\{\{email\}\}/g, vars.email || "")
    .replace(/\{\{eventName\}\}/g, vars.eventName)
    .replace(/\{\{loginUrl\}\}/g, vars.loginUrl)
    .replace(/\{\{inviteCode\}\}/g, vars.inviteCode.trim() || "(none)")
    .replace(/\{\{budget\}\}/g, vars.budget)
    .replace(/\{\{revealDate\}\}/g, vars.revealDate)
    .replace(/\{\{activationUrl\}\}/g, vars.activationUrl.trim() || vars.loginUrl)
    .replace(/\{\{inviteLine\}\}/g, inviteLine)
    .replace(/\{\{activationLine\}\}/g, activationLine)
    .replace(/\{\{joinStep\}\}/g, joinStep);

  return replaced.replace(/\n{3,}/g, "\n\n").trim();
}

function buildFormattedEmailHtml({
  eventName,
  subject,
  bodyText,
  ctaUrl,
  inviteCode,
}: {
  eventName: string;
  subject: string;
  bodyText: string;
  ctaUrl: string;
  inviteCode: string;
}): string {
  const safeEvent = escapeHtml(eventName);
  const safeSubject = escapeHtml(subject);
  const safeCta = escapeHtml(sanitizeHttpUrl(ctaUrl));
  const safeInvite = inviteCode.trim() ? escapeHtml(inviteCode.trim()) : "";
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

export function AdminMailDraftStudio({
  eventName,
  budgetLabel,
  revealDateLabel,
  defaultLoginUrl,
  participants,
  activeInviteCodes,
  initialTo = "",
  initialName = "",
  initialInviteCode = "",
  initialActivationUrl = "",
}: {
  eventName: string;
  budgetLabel: string;
  revealDateLabel: string;
  defaultLoginUrl: string;
  participants: AdminParticipantRow[];
  activeInviteCodes: InvitationCodeSummary[];
  initialTo?: string;
  initialName?: string;
  initialInviteCode?: string;
  initialActivationUrl?: string;
}) {
  const [presetKey, setPresetKey] = useState<TemplatePresetKey>("invite");
  const [toInput, setToInput] = useState<string>(initialTo);
  const [previewNameOverride, setPreviewNameOverride] = useState<string>(
    initialName
  );
  const [subjectTemplate, setSubjectTemplate] = useState<string>(
    TEMPLATE_PRESETS[0].subject
  );
  const [bodyTemplate, setBodyTemplate] = useState<string>(
    TEMPLATE_PRESETS[0].body
  );
  const [loginUrl, setLoginUrl] = useState<string>(defaultLoginUrl);
  const [inviteCode, setInviteCode] = useState<string>(initialInviteCode);
  const [activationUrl, setActivationUrl] = useState<string>(
    initialActivationUrl
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "approved" | "pending"
  >("all");
  const [previewMode, setPreviewMode] = useState<"formatted" | "plain">(
    "formatted"
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const selectedEmailList = useMemo(
    () =>
      toInput
        .split(/[\n,;]+/)
        .map((e) => e.trim())
        .filter(Boolean),
    [toInput]
  );

  const selectedEmailSet = useMemo(
    () => new Set(selectedEmailList.map((e) => e.toLowerCase())),
    [selectedEmailList]
  );

  const participantByEmail = useMemo(() => {
    const map = new Map<string, AdminParticipantRow>();
    for (const p of participants) {
      if (p.email) {
        map.set(p.email.trim().toLowerCase(), p);
      }
    }
    return map;
  }, [participants]);

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return participants.filter((p) => {
      if (!p.email) return false;
      if (statusFilter !== "all" && p.approval_status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.display_name.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q)
      );
    });
  }, [participants, searchQuery, statusFilter]);

  const activePreviewPerson = useMemo(() => {
    const firstSelectedEmail = selectedEmailList[0]?.toLowerCase() ?? "";
    const matched = firstSelectedEmail
      ? participantByEmail.get(firstSelectedEmail)
      : undefined;
    if (selectedEmailList.length > 1) {
      return {
        name: previewNameOverride || "Team",
        email: selectedEmailList.join(", "),
      };
    }
    return {
      name:
        previewNameOverride ||
        matched?.display_name ||
        (firstSelectedEmail ? firstSelectedEmail.split("@")[0] : "Teammate"),
      email:
        matched?.email || selectedEmailList[0] || "teammate@company.com",
    };
  }, [participantByEmail, previewNameOverride, selectedEmailList]);

  const resolvedSubject = useMemo(
    () =>
      resolveTemplateText(subjectTemplate, {
        name: activePreviewPerson.name,
        email: activePreviewPerson.email,
        eventName,
        loginUrl,
        inviteCode,
        budget: budgetLabel,
        revealDate: revealDateLabel,
        activationUrl,
      }),
    [
      activationUrl,
      activePreviewPerson.email,
      activePreviewPerson.name,
      budgetLabel,
      eventName,
      inviteCode,
      loginUrl,
      revealDateLabel,
      subjectTemplate,
    ]
  );

  const resolvedBody = useMemo(
    () =>
      resolveTemplateText(bodyTemplate, {
        name: activePreviewPerson.name,
        email: activePreviewPerson.email,
        eventName,
        loginUrl,
        inviteCode,
        budget: budgetLabel,
        revealDate: revealDateLabel,
        activationUrl,
      }),
    [
      activationUrl,
      activePreviewPerson.email,
      activePreviewPerson.name,
      bodyTemplate,
      budgetLabel,
      eventName,
      inviteCode,
      loginUrl,
      revealDateLabel,
    ]
  );

  const primaryCtaUrl = activationUrl.trim() || loginUrl;

  function markCopied(key: string, message: string) {
    setCopiedKey(key);
    toast.success(message);
    window.setTimeout(() => {
      setCopiedKey((current) => (current === key ? null : current));
    }, 1800);
  }

  async function copyPlain(key: string, value: string, label: string) {
    if (!value.trim()) {
      toast.error(`Nothing in ${label} to copy.`);
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      markCopied(key, `${label} copied!`);
    } catch {
      toast.error("Unable to access clipboard.");
    }
  }

  async function copyRichHtml(
    key: string,
    opts: { subject: string; bodyText: string; label: string }
  ) {
    const html = buildFormattedEmailHtml({
      eventName,
      subject: opts.subject,
      bodyText: opts.bodyText,
      ctaUrl: primaryCtaUrl,
      inviteCode,
    });
    try {
      if (
        typeof ClipboardItem !== "undefined" &&
        typeof navigator.clipboard?.write === "function"
      ) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([opts.bodyText], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(opts.bodyText);
      }
      markCopied(key, `${opts.label} copied!`);
    } catch {
      try {
        await navigator.clipboard.writeText(opts.bodyText);
        markCopied(key, `${opts.label} (text) copied!`);
      } catch {
        toast.error("Unable to copy formatted email.");
      }
    }
  }

  function handleSelectPreset(nextKey: TemplatePresetKey) {
    const preset = TEMPLATE_PRESETS.find((p) => p.key === nextKey);
    if (!preset) return;
    setPresetKey(nextKey);
    setSubjectTemplate(preset.subject);
    setBodyTemplate(preset.body);
  }

  function handleResetTemplate() {
    const preset =
      TEMPLATE_PRESETS.find((p) => p.key === presetKey) ?? TEMPLATE_PRESETS[0];
    setSubjectTemplate(preset.subject);
    setBodyTemplate(preset.body);
    toast.success(`Reset "${preset.label}" template.`);
  }

  function handleToggleParticipant(p: AdminParticipantRow) {
    if (!p.email) return;
    const emailLower = p.email.trim().toLowerCase();
    const next = [...selectedEmailList];
    const existingIdx = next.findIndex((e) => e.toLowerCase() === emailLower);
    if (existingIdx >= 0) {
      next.splice(existingIdx, 1);
      if (next.length === 0) {
        setPreviewNameOverride("");
      } else {
        const firstNext = participantByEmail.get(next[0].toLowerCase());
        setPreviewNameOverride(firstNext?.display_name ?? "");
      }
    } else {
      next.push(p.email.trim());
      setPreviewNameOverride(next.length > 1 ? "Team" : p.display_name);
    }
    setToInput(next.join(", "));
  }

  function handleSelectGroup(group: "approved" | "pending" | "clear") {
    if (group === "clear") {
      setToInput("");
      setPreviewNameOverride("");
      return;
    }
    const emails = participants
      .filter((p) => p.approval_status === group && p.email)
      .map((p) => p.email!.trim());
    setToInput(emails.join(", "));
    setPreviewNameOverride(emails.length > 1 ? "Team" : "");
    toast.success(
      emails.length > 0
        ? `Added ${emails.length} ${group} email(s) to To.`
        : `No ${group} participants with email found.`
    );
  }

  function insertPlaceholderIntoBody(token: string) {
    const el = bodyRef.current;
    if (!el) {
      setBodyTemplate((prev) => `${prev}${prev.endsWith(" ") ? "" : " "}${token}`);
      return;
    }
    const start = el.selectionStart ?? bodyTemplate.length;
    const end = el.selectionEnd ?? bodyTemplate.length;
    const updated =
      bodyTemplate.slice(0, start) + token + bodyTemplate.slice(end);
    setBodyTemplate(updated);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  }

  const mailtoHref = `mailto:${encodeURIComponent(
    selectedEmailList.join(",")
  )}?subject=${encodeURIComponent(resolvedSubject)}&body=${encodeURIComponent(
    resolvedBody
  )}`;

  const fullCopyBundle = [
    `To: ${selectedEmailList.join(", ") || activePreviewPerson.email}`,
    `Subject: ${resolvedSubject}`,
    "",
    resolvedBody,
  ].join("\n");

  return (
    <div className="space-y-6">
      {/* Template Presets Bar */}
      <Card className="border-[#D6A84B]/35">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Sparkles className="h-4 w-4 text-[#B91C31]" />
                Interactive Mail Templates
              </CardTitle>
              <CardDescription>
                Pick a preset, edit the To, Subject, and Message template
                interactively, and copy formatted or plain text in one click.
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleResetTemplate}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Template
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {TEMPLATE_PRESETS.map((preset) => {
              const active = presetKey === preset.key;
              return (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => handleSelectPreset(preset.key)}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-all cursor-pointer",
                    active
                      ? "border-[#B91C31] bg-[#B91C31]/5 ring-1 ring-[#B91C31]"
                      : "border-gray-200 bg-[#F9FAFB] hover:bg-gray-100"
                  )}
                >
                  <p className="text-xs font-bold text-[#101827]">
                    {preset.label}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#4B5563] line-clamp-2">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Recipients & Template Editor */}
        <div className="space-y-5 lg:col-span-6">
          {/* Recipient Picker */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Users className="h-4 w-4 text-[#B91C31]" />
                  1. Select Recipients (To)
                </CardTitle>
                <Badge variant="gold">
                  {selectedEmailList.length} Selected
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleSelectGroup("approved")}
                >
                  All Approved
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleSelectGroup("pending")}
                >
                  All Pending
                </Button>
                {selectedEmailList.length > 0 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleSelectGroup("clear")}
                  >
                    <X className="h-3.5 w-3.5" />
                    Clear
                  </Button>
                ) : null}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter participants by name or email..."
                    className="h-9 pl-9 text-xs"
                  />
                </div>
                <Select
                  value={statusFilter}
                  onValueChange={(v) =>
                    setStatusFilter(v as "all" | "approved" | "pending")
                  }
                >
                  <SelectTrigger className="h-9 w-full sm:w-32 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="approved">Approved</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="max-h-44 overflow-y-auto rounded-xl border border-gray-200 bg-[#F9FAFB] p-2 space-y-1">
                {filteredParticipants.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#4B5563]">
                    No participants with email match your filter. You can still
                    type any email directly in the To box below.
                  </p>
                ) : (
                  filteredParticipants.map((p) => {
                    const checked = p.email
                      ? selectedEmailSet.has(p.email.trim().toLowerCase())
                      : false;
                    return (
                      <button
                        key={p.user_id}
                        type="button"
                        onClick={() => handleToggleParticipant(p)}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer",
                          checked
                            ? "bg-[#B91C31]/10 text-[#101827] ring-1 ring-[#B91C31]/30"
                            : "hover:bg-white text-[#101827]"
                        )}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Avatar className="h-6 w-6 shrink-0 border border-[#D6A84B]/40">
                            <AvatarImage
                              src={getAvatarUrl(p.avatar_url, p.display_name)}
                              alt={p.display_name}
                            />
                            <AvatarFallback className="text-[9px]">
                              {getInitials(p.display_name)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="truncate font-semibold">
                            {p.display_name}
                          </span>
                          <span className="truncate text-[11px] text-[#4B5563]">
                            {p.email}
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          <Badge
                            variant={
                              p.approval_status === "approved"
                                ? "success"
                                : "warning"
                            }
                            className="text-[10px]"
                          >
                            {p.approval_status}
                          </Badge>
                          {checked ? (
                            <Check className="h-3.5 w-3.5 text-[#B91C31]" />
                          ) : null}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="draftToEmails">To Email(s)</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={() =>
                      void copyPlain("to", selectedEmailList.join(", "), "To email(s)")
                    }
                  >
                    {copiedKey === "to" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy To
                  </Button>
                </div>
                <Input
                  id="draftToEmails"
                  value={toInput}
                  onChange={(e) => setToInput(e.target.value)}
                  placeholder="alice@company.com, bob@company.com"
                />
              </div>
            </CardContent>
          </Card>

          {/* Subject & Body Template Editor */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="h-4 w-4 text-[#B91C31]" />
                2. Edit Subject &amp; Body Template
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="draftSubject">Subject Template</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={() =>
                      void copyPlain("subject", resolvedSubject, "Subject")
                    }
                  >
                    {copiedKey === "subject" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy Subject
                  </Button>
                </div>
                <Input
                  id="draftSubject"
                  value={subjectTemplate}
                  onChange={(e) => setSubjectTemplate(e.target.value)}
                  placeholder="Enter email subject..."
                />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="draftBody">Message Template</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={() =>
                      void copyPlain("body-edit", resolvedBody, "Message body")
                    }
                  >
                    {copiedKey === "body-edit" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy Body
                  </Button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {PLACEHOLDER_TOKENS.map((item) => (
                    <button
                      key={item.token}
                      type="button"
                      onClick={() => insertPlaceholderIntoBody(item.token)}
                      className="rounded-lg border border-[#D6A84B]/40 bg-[#FFFDF7] px-2 py-0.5 text-[11px] font-medium text-[#101827] hover:bg-[#D6A84B]/15 transition-colors cursor-pointer"
                      title={`Insert ${item.token}`}
                    >
                      + {item.label}
                    </button>
                  ))}
                </div>

                <Textarea
                  ref={bodyRef}
                  id="draftBody"
                  rows={10}
                  value={bodyTemplate}
                  onChange={(e) => setBodyTemplate(e.target.value)}
                  className="font-mono text-xs leading-relaxed"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2 border-t border-gray-100 pt-3">
                <div className="space-y-1">
                  <Label htmlFor="draftPreviewName" className="text-xs">
                    Preview Name ({"{{name}}"})
                  </Label>
                  <Input
                    id="draftPreviewName"
                    value={activePreviewPerson.name}
                    onChange={(e) => setPreviewNameOverride(e.target.value)}
                    placeholder="Teammate name"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="draftLoginUrl" className="text-xs">
                    Portal URL ({"{{loginUrl}}"})
                  </Label>
                  <Input
                    id="draftLoginUrl"
                    value={loginUrl}
                    onChange={(e) => setLoginUrl(e.target.value)}
                    placeholder="https://.../login"
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="draftInviteCode" className="text-xs">
                    Invite Code ({"{{inviteCode}}"})
                  </Label>
                  <Input
                    id="draftInviteCode"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="Optional invite code"
                    className="h-9 font-mono text-xs uppercase"
                  />
                  {activeInviteCodes.length > 0 ? (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {activeInviteCodes.slice(0, 3).map((code) => (
                        <button
                          key={code.id}
                          type="button"
                          onClick={() =>
                            toast.info(
                              "Use newly generated invite codes from Team & Invites → Invite Codes (stored codes are hashed)."
                            )
                          }
                          className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-[#4B5563]"
                        >
                          Active code ({code.used_count}/{code.max_uses} used)
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="draftActivationUrl" className="text-xs">
                    Activation Link (Optional)
                  </Label>
                  <Input
                    id="draftActivationUrl"
                    value={activationUrl}
                    onChange={(e) => setActivationUrl(e.target.value)}
                    placeholder="Optional personal activation link"
                    className="h-9 text-xs"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Live Interactive Preview & Copy Studio */}
        <div className="space-y-5 lg:col-span-6 lg:sticky lg:top-24">
          <Card className="border-[#D6A84B]/40 overflow-hidden">
            <div className="h-1.5 bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Eye className="h-4 w-4 text-[#B91C31]" />
                    3. Live Preview &amp; Copy
                  </CardTitle>
                  <CardDescription>
                    Updates live as you edit To, Subject, or Body.
                  </CardDescription>
                </div>

                <div className="inline-flex rounded-xl border border-gray-200 bg-[#F3F4F6] p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setPreviewMode("formatted")}
                    className={cn(
                      "rounded-lg px-2.5 py-1 font-semibold transition-colors cursor-pointer",
                      previewMode === "formatted"
                        ? "bg-white text-[#101827] shadow-xs"
                        : "text-[#4B5563]"
                    )}
                  >
                    Formatted Card
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode("plain")}
                    className={cn(
                      "rounded-lg px-2.5 py-1 font-semibold transition-colors cursor-pointer",
                      previewMode === "plain"
                        ? "bg-white text-[#101827] shadow-xs"
                        : "text-[#4B5563]"
                    )}
                  >
                    Plain Text
                  </button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Envelope Preview */}
              <div className="rounded-xl border border-gray-200 bg-[#F9FAFB] p-3 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 truncate">
                    <span className="font-semibold text-[#4B5563]">To: </span>
                    <span className="font-medium text-[#101827]">
                      {selectedEmailList.join(", ") || "No recipient selected yet"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void copyPlain(
                        "preview-to",
                        selectedEmailList.join(", "),
                        "To email(s)"
                      )
                    }
                    className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold text-[#B91C31] hover:bg-[#B91C31]/10"
                  >
                    {copiedKey === "preview-to" ? "Copied" : "Copy"}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-gray-200/80 pt-2">
                  <div className="min-w-0">
                    <span className="font-semibold text-[#4B5563]">
                      Subject:{" "}
                    </span>
                    <span className="font-bold text-[#101827]">
                      {resolvedSubject}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void copyPlain(
                        "preview-sub",
                        resolvedSubject,
                        "Subject"
                      )
                    }
                    className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold text-[#B91C31] hover:bg-[#B91C31]/10"
                  >
                    {copiedKey === "preview-sub" ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>

              {/* Body Preview */}
              {previewMode === "formatted" ? (
                <div className="rounded-2xl border border-[#E5E7EB] bg-[#F3F4F6] p-4">
                  <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white shadow-sm">
                    <div className="h-1 bg-[#B91C31]" />
                    <div className="p-5 space-y-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#B91C31]">
                        {eventName}
                      </p>
                      <div className="space-y-2.5 text-sm leading-relaxed text-[#374151] whitespace-pre-line">
                        {resolvedBody}
                      </div>
                      {inviteCode.trim() ? (
                        <div className="rounded-xl border border-[#D6A84B]/60 bg-[#FFFDF7] p-3">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#4B5563]">
                            Invite Code
                          </p>
                          <p className="mt-0.5 font-mono text-base font-extrabold text-[#B91C31]">
                            {inviteCode.trim()}
                          </p>
                        </div>
                      ) : null}
                      <div className="pt-1">
                        <span className="inline-flex items-center rounded-lg bg-[#B91C31] px-4 py-2 text-xs font-bold text-white">
                          Open Secret Santa Portal →
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <pre className="whitespace-pre-wrap rounded-2xl border border-gray-200 bg-[#F9FAFB] p-4 font-mono text-xs leading-relaxed text-[#101827]">
                  {resolvedBody}
                </pre>
              )}

              {/* Copy & Launch Actions */}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    void copyRichHtml("rich-html", {
                      subject: resolvedSubject,
                      bodyText: resolvedBody,
                      label: "Formatted email",
                    })
                  }
                >
                  {copiedKey === "rich-html" ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy Formatted Template
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void copyPlain("plain-body", resolvedBody, "Plain text body")
                  }
                >
                  {copiedKey === "plain-body" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy Text
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void copyPlain(
                      "copy-all",
                      fullCopyBundle,
                      "To + Subject + Body"
                    )
                  }
                >
                  {copiedKey === "copy-all" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy All
                </Button>

                <Button asChild size="sm" variant="gold">
                  <a href={mailtoHref}>
                    <Mail className="h-3.5 w-3.5" />
                    Open Mail App
                  </a>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Personalized Per-Recipient Quick Copy when multiple emails selected */}
          {selectedEmailList.length > 1 ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">
                  Personalized Drafts ({selectedEmailList.length} Recipients)
                </CardTitle>
                <CardDescription className="text-xs">
                  Copy or open a personalized mail with each teammate&apos;s own{" "}
                  <code>{"{{name}}"}</code> and <code>{"{{email}}"}</code>.
                </CardDescription>
              </CardHeader>
              <CardContent className="max-h-72 overflow-y-auto space-y-2">
                {selectedEmailList.map((email) => {
                  const matched = participantByEmail.get(email.toLowerCase());
                  const personName =
                    matched?.display_name || email.split("@")[0] || "Teammate";
                  const personSubject = resolveTemplateText(subjectTemplate, {
                    name: personName,
                    email,
                    eventName,
                    loginUrl,
                    inviteCode,
                    budget: budgetLabel,
                    revealDate: revealDateLabel,
                    activationUrl,
                  });
                  const personBody = resolveTemplateText(bodyTemplate, {
                    name: personName,
                    email,
                    eventName,
                    loginUrl,
                    inviteCode,
                    budget: budgetLabel,
                    revealDate: revealDateLabel,
                    activationUrl,
                  });
                  const personMailto = `mailto:${encodeURIComponent(
                    email
                  )}?subject=${encodeURIComponent(
                    personSubject
                  )}&body=${encodeURIComponent(personBody)}`;

                  return (
                    <div
                      key={email}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-200 bg-[#F9FAFB] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#101827] truncate">
                          {personName}
                        </p>
                        <p className="text-[11px] text-[#4B5563] truncate">
                          {email}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() =>
                            void copyRichHtml(`row-${email}`, {
                              subject: personSubject,
                              bodyText: personBody,
                              label: `Draft for ${personName}`,
                            })
                          }
                        >
                          {copiedKey === `row-${email}` ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          Copy
                        </Button>
                        <Button
                          asChild
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px]"
                        >
                          <a href={personMailto}>
                            <Mail className="h-3 w-3" />
                            Mail App
                          </a>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
