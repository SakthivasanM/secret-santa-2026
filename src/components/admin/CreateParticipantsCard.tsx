"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  UserPlus,
  Mail,
  Copy,
  Download,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Ticket,
  Users,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminCreateParticipantsAction,
  adminResendParticipantInviteAction,
  selectAdminEventAction,
  type CreatedParticipantEntry,
} from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoadingModal } from "@/components/ui/loading-modal";
import {
  buildParticipantInviteEmailText,
  deriveFirstNameFromEmail,
} from "@/lib/utils";
import type { SecretSantaEvent } from "@/lib/types/database";

function parseBulkEmails(raw: string): Array<{ email: string; fullName: string }> {
  const tokens = raw
    .split(/[\n,;]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const seen = new Set<string>();
  const entries: Array<{ email: string; fullName: string }> = [];
  for (const token of tokens) {
    if (!seen.has(token) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(token)) {
      seen.add(token);
      entries.push({
        email: token,
        fullName: deriveFirstNameFromEmail(token),
      });
    }
  }
  return entries;
}

export function CreateParticipantsCard({
  eventId,
  eventName,
  registrationOpen,
  isLocked,
  events = [],
}: {
  eventId: string;
  eventName: string;
  registrationOpen: boolean;
  isLocked: boolean;
  events?: SecretSantaEvent[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"bulk" | "single">("bulk");
  const [bulkInput, setBulkInput] = useState("");
  const [singleEmail, setSingleEmail] = useState("");
  const [singleFullName, setSingleFullName] = useState("");
  const [nameManuallyEdited, setNameManuallyEdited] = useState(false);
  const [defaultPassword, setDefaultPassword] = useState("Welcome@12345");
  const [inviteMode, setInviteMode] = useState<"unique" | "shared" | "none">(
    registrationOpen ? "unique" : "none"
  );
  const [sharedInviteCode, setSharedInviteCode] = useState("");
  const [createdResults, setCreatedResults] = useState<CreatedParticipantEntry[]>(
    []
  );
  const [loginUrl, setLoginUrl] = useState<string>("");
  const [warning, setWarning] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resendingEmail, setResendingEmail] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isSwitchingEvent, startSwitchTransition] = useTransition();

  const parsedBulk = useMemo(() => parseBulkEmails(bulkInput), [bulkInput]);

  function handleTargetEventChange(nextEventId: string) {
    if (!nextEventId || nextEventId === eventId) return;
    startSwitchTransition(async () => {
      const res = await selectAdminEventAction(nextEventId);
      if (res.ok) {
        setCreatedResults([]);
        setErrorMessage(null);
        setWarning(null);
        router.refresh();
      } else {
        toast.error(res.error || "Unable to switch event.");
      }
    });
  }

  function handleSingleEmailChange(value: string) {
    setSingleEmail(value);
    if (!nameManuallyEdited) {
      setSingleFullName(
        value.includes("@") || value.includes(".")
          ? deriveFirstNameFromEmail(value)
          : ""
      );
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const entries =
      mode === "bulk"
        ? parsedBulk
        : singleEmail.trim()
        ? [
            {
              email: singleEmail.trim().toLowerCase(),
              fullName:
                singleFullName.trim() ||
                deriveFirstNameFromEmail(singleEmail.trim()),
            },
          ]
        : [];

    if (entries.length === 0) {
      toast.error("Enter at least one valid email address.");
      return;
    }

    startTransition(async () => {
      setErrorMessage(null);
      const res = await adminCreateParticipantsAction({
        eventId,
        defaultPassword,
        generateInviteTickets: inviteMode === "unique",
        inviteMode,
        sharedInviteCode:
          inviteMode === "shared" ? sharedInviteCode.trim().toUpperCase() : undefined,
        entries,
      });

      if (res.results) {
        setCreatedResults(res.results);
      }
      if (res.loginUrl) {
        setLoginUrl(res.loginUrl);
      }
      setWarning(res.warning ?? null);

      if (res.ok) {
        toast.success(res.message || "Participant accounts created!");
        if (mode === "bulk") setBulkInput("");
        else {
          setSingleEmail("");
          setSingleFullName("");
          setNameManuallyEdited(false);
        }
      } else {
        const msg = res.error || "Could not create participants.";
        setErrorMessage(msg);
        toast.error(msg);
      }
    });
  }

  function getMailBody(item: CreatedParticipantEntry) {
    const publicAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(
      /\/$/,
      ""
    );
    const resolvedLoginUrl =
      loginUrl ||
      (publicAppUrl
        ? `${publicAppUrl}/join-event`
        : typeof window !== "undefined"
          ? `${window.location.origin}/join-event`
          : "/join-event");

    return buildParticipantInviteEmailText({
      fullName: item.fullName,
      email: item.email,
      password: item.password,
      inviteCode: item.inviteCode,
      loginUrl: resolvedLoginUrl,
      eventName,
      existingAccount: item.existingAccount,
    });
  }

  function getMailtoHref(item: CreatedParticipantEntry) {
    const subject = encodeURIComponent(
      `${eventName} — Event Invitation & Ticket`
    );
    const body = encodeURIComponent(getMailBody(item));
    return `mailto:${encodeURIComponent(item.email)}?subject=${subject}&body=${body}`;
  }

  async function handleCopyMail(item: CreatedParticipantEntry) {
    try {
      await navigator.clipboard.writeText(getMailBody(item));
      toast.success(`Copied login & invite mail for ${item.fullName}`);
    } catch {
      toast.error("Unable to copy to clipboard.");
    }
  }

  async function handleResendMail(item: CreatedParticipantEntry) {
    setResendingEmail(item.email);
    try {
      const res = await adminResendParticipantInviteAction({
        toEmail: item.email,
        fullName: item.fullName,
        defaultPassword: item.password,
        inviteCode: item.inviteCode,
        eventName,
        existingAccount: item.existingAccount,
      });
      setCreatedResults((prev) =>
        prev.map((row) =>
          row.email === item.email
            ? {
                ...row,
                mailSent: res.ok,
                mailError: res.ok ? undefined : res.error,
              }
            : row
        )
      );
      if (res.ok) {
        toast.success(res.message || `Invite email sent to ${item.email}`);
      } else {
        toast.error(res.error || "Could not resend invite email.");
      }
    } finally {
      setResendingEmail(null);
    }
  }

  function handleDownloadCsv() {
    const successRows = createdResults.filter((r) => r.ok);
    if (successRows.length === 0) return;

    const header = [
      "Event",
      "Full Name",
      "Email",
      "Temporary Password",
      "Invite Ticket",
    ];
    const csvRows = [
      header.join(","),
      ...successRows.map((r) =>
        [
          `"${eventName.replace(/"/g, '""')}"`,
          `"${r.fullName.replace(/"/g, '""')}"`,
          `"${r.email.replace(/"/g, '""')}"`,
          `"${(r.existingAccount ? "Existing account password" : r.password).replace(/"/g, '""')}"`,
          `"${(r.inviteCode ?? "").replace(/"/g, '""')}"`,
        ].join(",")
      ),
    ];

    const blob = new Blob([csvRows.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const slug = eventName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    a.download = `${slug || "secret-santa"}-participant-invites.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card className="border-[#D6A84B]/45 overflow-hidden">
      <LoadingModal
        open={isPending}
        title="Creating Participant Accounts..."
        description="Provisioning logins, deriving names, and generating unique invite tickets."
      />

      <CardHeader className="pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-[#B91C31]" />
              Create Participants &amp; Share Invite Mail
            </CardTitle>
            <CardDescription>
              Create accounts from email addresses (Full Name auto-derived from
              first name, default password <code className="font-mono">Welcome@12345</code>),
              generate unique invite tickets, and share login mail.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant={open ? "outline" : "default"}
            size="sm"
            onClick={() => setOpen((prev) => !prev)}
          >
            {open ? (
              <>
                Hide Creator
                <ChevronUp className="h-4 w-4" />
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                Create Participants
                <ChevronDown className="h-4 w-4" />
              </>
            )}
          </Button>
        </div>
      </CardHeader>

      {open ? (
        <CardContent className="space-y-5 border-t border-gray-100 pt-5">
          {events.length > 0 ? (
            <div className="rounded-xl border border-[#D6A84B]/35 bg-[#FFFBEB]/60 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label
                  htmlFor="targetEventSelect"
                  className="text-xs font-bold uppercase tracking-wider text-[#92400E]"
                >
                  Target Event
                </Label>
                <Badge variant={registrationOpen ? "success" : "outline"}>
                  {registrationOpen ? "Registration Open" : "Registration Closed"}
                </Badge>
              </div>
              {events.length > 1 ? (
                <Select
                  value={eventId}
                  onValueChange={handleTargetEventChange}
                  disabled={isPending || isSwitchingEvent}
                >
                  <SelectTrigger id="targetEventSelect" className="bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {events.map((ev) => (
                      <SelectItem key={ev.id} value={ev.id}>
                        {ev.name} (
                        {ev.registration_open && ev.event_status === "registration"
                          ? "Reg Open"
                          : "Reg Closed"}
                        )
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-sm font-semibold text-[#101827]">
                  {eventName}
                </p>
              )}
            </div>
          ) : null}

          {isLocked ? (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Assignments are already generated for <strong>{eventName}</strong>
                . Switch to another open event above to create participants for
                that team.
              </span>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={mode === "bulk" ? "navy" : "outline"}
              onClick={() => setMode("bulk")}
            >
              Bulk Emails (Up to 30)
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === "single" ? "navy" : "outline"}
              onClick={() => setMode("single")}
            >
              Single Participant
            </Button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "bulk" ? (
              <div className="space-y-2">
                <Label htmlFor="bulkEmails">
                  Work Emails (one per line or comma-separated)
                </Label>
                <Textarea
                  id="bulkEmails"
                  value={bulkInput}
                  onChange={(e) => setBulkInput(e.target.value)}
                  placeholder={
                    "firstname.lastname@kryptosinfosys.com\nragulakash.v@kryptosinfosys.com"
                  }
                  rows={4}
                  disabled={isPending}
                />
                {parsedBulk.length > 0 ? (
                  <div className="rounded-xl bg-[#F3F4F6] p-3 text-xs space-y-1.5">
                    <p className="font-semibold text-[#101827]">
                      Preview ({parsedBulk.length} participant
                      {parsedBulk.length === 1 ? "" : "s"}):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {parsedBulk.map((item) => (
                        <Badge key={item.email} variant="outline" className="bg-white">
                          {item.fullName} ({item.email})
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="singleEmail">Work Email</Label>
                  <Input
                    id="singleEmail"
                    type="email"
                    value={singleEmail}
                    onChange={(e) => handleSingleEmailChange(e.target.value)}
                    placeholder="firstname.lastname@kryptosinfosys.com"
                    disabled={isPending}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="singleFullName">
                    Full Name (auto from first name)
                  </Label>
                  <Input
                    id="singleFullName"
                    type="text"
                    value={singleFullName}
                    onChange={(e) => {
                      setNameManuallyEdited(true);
                      setSingleFullName(e.target.value);
                    }}
                    placeholder="Firstname"
                    disabled={isPending}
                    required
                  />
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="defaultPassword">
                  Temporary Default Password (changed on first login)
                </Label>
                <Input
                  id="defaultPassword"
                  type="text"
                  value={defaultPassword}
                  onChange={(e) => setDefaultPassword(e.target.value)}
                  disabled={isPending || isLocked}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label>Invite Ticket Option for {eventName}</Label>
                <div className="grid gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setInviteMode("unique")}
                    disabled={isPending || isLocked}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                      inviteMode === "unique"
                        ? "border-[#B91C31] bg-[#B91C31]/5 text-[#101827] ring-1 ring-[#B91C31]"
                        : "border-gray-200 bg-[#F9FAFB] text-[#4B5563] hover:bg-gray-100"
                    }`}
                  >
                    <Ticket className="h-3.5 w-3.5 shrink-0 text-[#B91C31]" />
                    <span>Unique ticket per user</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInviteMode("shared")}
                    disabled={isPending || isLocked}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                      inviteMode === "shared"
                        ? "border-[#B91C31] bg-[#B91C31]/5 text-[#101827] ring-1 ring-[#B91C31]"
                        : "border-gray-200 bg-[#F9FAFB] text-[#4B5563] hover:bg-gray-100"
                    }`}
                  >
                    <Users className="h-3.5 w-3.5 shrink-0 text-[#B91C31]" />
                    <span>Shared team invite code</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInviteMode("none")}
                    disabled={isPending || isLocked}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                      inviteMode === "none"
                        ? "border-[#B91C31] bg-[#B91C31]/5 text-[#101827] ring-1 ring-[#B91C31]"
                        : "border-gray-200 bg-[#F9FAFB] text-[#4B5563] hover:bg-gray-100"
                    }`}
                  >
                    <span>Accounts only (no code)</span>
                  </button>
                </div>
              </div>

              {inviteMode === "shared" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="sharedInviteCode">
                    Team Invite Code for {eventName}
                  </Label>
                  <Input
                    id="sharedInviteCode"
                    type="text"
                    value={sharedInviteCode}
                    onChange={(e) =>
                      setSharedInviteCode(e.target.value.toUpperCase())
                    }
                    placeholder="SS26-XXXXXXXXXXXX"
                    className="font-mono uppercase tracking-wider"
                    disabled={isPending || isLocked}
                    required
                  />
                  <p className="text-xs text-[#4B5563]">
                    Generate a shared multi-use team code for{" "}
                    <strong>{eventName}</strong> on Invitation Codes, then paste
                    it here so every participant in this batch gets that team
                    code.
                  </p>
                </div>
              ) : null}
            </div>

            {!registrationOpen && inviteMode !== "none" ? (
              <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Event registration is currently closed for{" "}
                  <strong>{eventName}</strong>, so invite tickets cannot be
                  issued. Open registration in Event Management (or choose
                  &ldquo;Accounts only&rdquo;) before creating accounts.
                </span>
              </div>
            ) : null}

            <Button type="submit" disabled={isPending || isLocked}>
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating accounts...
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  Create Accounts &amp; Prepare Mail
                </>
              )}
            </Button>
          </form>

          {errorMessage ? (
            <div className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {warning ? (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{warning}</span>
            </div>
          ) : null}

          {createdResults.length > 0 ? (
            <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <p className="text-sm font-bold text-[#101827]">
                    Created Accounts &amp; Mail Details ({createdResults.length})
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleDownloadCsv}
                >
                  <Download className="h-3.5 w-3.5" />
                  Download CSV
                </Button>
              </div>

              <div className="space-y-2">
                {createdResults.map((item) => (
                  <div
                    key={item.email}
                    className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-sm text-[#101827]">
                          {item.fullName}
                        </p>
                        <span className="text-xs text-[#4B5563] break-all">
                          {item.email}
                        </span>
                        {item.ok ? (
                          <Badge variant={item.mailSent ? "success" : "gold"}>
                            {item.mailSent ? "Mail Sent" : "Ready to Mail"}
                          </Badge>
                        ) : (
                          <Badge variant="danger">Failed</Badge>
                        )}
                      </div>

                      {item.ok ? (
                        <div className="flex flex-wrap items-center gap-3 text-xs text-[#4B5563]">
                          <span>
                            {item.existingAccount ? "Password:" : "Temp Password:"}{" "}
                            <code className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[#101827]">
                              {item.existingAccount
                                ? "Existing account password"
                                : item.password}
                            </code>
                          </span>
                          {item.inviteCode ? (
                            <span>
                              Invite Ticket:{" "}
                              <code className="rounded bg-[#FFFBEB] px-1.5 py-0.5 font-mono font-semibold text-[#B91C31]">
                                {item.inviteCode}
                              </code>
                            </span>
                          ) : null}
                          {!item.mailSent && item.mailError ? (
                            <span className="w-full text-[11px] text-amber-800">
                              Auto-mail skipped: {item.mailError}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <p className="text-xs text-red-700">{item.error}</p>
                      )}
                    </div>

                    {item.ok ? (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={resendingEmail === item.email}
                          onClick={() => handleResendMail(item)}
                        >
                          {resendingEmail === item.email ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          Resend
                        </Button>
                        <Button asChild size="sm" variant="default">
                          <a href={getMailtoHref(item)}>
                            <Mail className="h-3.5 w-3.5" />
                            Send Mail
                          </a>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleCopyMail(item)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Copy Mail
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
              {createdResults.some((r) => r.ok && r.mailSent) ? (
                <p className="text-[11px] text-[#4B5563]">
                  Emails marked <strong>Mail Sent</strong> were accepted by your
                  SMTP server. If a teammate doesn&apos;t see theirs in Inbox,
                  ask them to check Outlook <strong>Junk Email / Other</strong>{" "}
                  (external sender filter) or click <strong>Send Mail</strong>{" "}
                  to send from your work email client.
                </p>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}
