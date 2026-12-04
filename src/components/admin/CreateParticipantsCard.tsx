"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  UserPlus,
  Mail,
  MessageCircle,
  Copy,
  Download,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Ticket,
  Users,
  ShieldCheck,
  KeyRound,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminCreateParticipantsAction,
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
  buildDraftPageHref,
  type DraftChannel,
} from "@/lib/draft-templates";
import {
  buildParticipantInviteEmailText,
  buildParticipantInviteWhatsAppText,
  deriveFirstNameFromEmail,
} from "@/lib/utils";
import type { SecretSantaEvent } from "@/lib/types/database";

function parseBulkEmails(
  raw: string,
  defaultDepartment?: string
): Array<{ email: string; fullName: string; department?: string }> {
  const tokens = raw
    .split(/[\n,;]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const seen = new Set<string>();
  const entries: Array<{
    email: string;
    fullName: string;
    department?: string;
  }> = [];
  for (const token of tokens) {
    if (!seen.has(token) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(token)) {
      seen.add(token);
      entries.push({
        email: token,
        fullName: deriveFirstNameFromEmail(token),
        ...(defaultDepartment?.trim()
          ? { department: defaultDepartment.trim() }
          : {}),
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
  defaultOpen = false,
}: {
  eventId: string;
  eventName: string;
  registrationOpen: boolean;
  isLocked: boolean;
  events?: SecretSantaEvent[];
  defaultOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [mode, setMode] = useState<"bulk" | "single">("bulk");
  const [bulkInput, setBulkInput] = useState("");
  const [bulkDepartment, setBulkDepartment] = useState("Engineering");
  const [singleEmail, setSingleEmail] = useState("");
  const [singleFullName, setSingleFullName] = useState("");
  const [singleDepartment, setSingleDepartment] = useState("Engineering");
  const [singleDesignation, setSingleDesignation] = useState("");
  const [nameManuallyEdited, setNameManuallyEdited] = useState(false);
  const [authMethod, setAuthMethod] = useState<"password" | "invite">("password");
  const [defaultPassword, setDefaultPassword] = useState("");
  const [enrollDirectly, setEnrollDirectly] = useState(!isLocked);
  const [inviteMode, setInviteMode] = useState<"unique" | "shared" | "none">(
    !isLocked ? "none" : registrationOpen ? "unique" : "none"
  );
  const [sharedInviteCode, setSharedInviteCode] = useState("");
  const [createdResults, setCreatedResults] = useState<CreatedParticipantEntry[]>(
    []
  );
  const [loginUrl, setLoginUrl] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isSwitchingEvent, startSwitchTransition] = useTransition();

  const parsedBulk = useMemo(
    () => parseBulkEmails(bulkInput, bulkDepartment),
    [bulkInput, bulkDepartment]
  );

  function handleTargetEventChange(nextEventId: string) {
    if (!nextEventId || nextEventId === eventId) return;
    startSwitchTransition(async () => {
      const res = await selectAdminEventAction(nextEventId);
      if (res.ok) {
        setCreatedResults([]);
        setErrorMessage(null);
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
              department: singleDepartment.trim() || undefined,
              designation: singleDesignation.trim() || undefined,
            },
          ]
        : [];

    if (entries.length === 0) {
      toast.error("Enter at least one valid email address.");
      return;
    }

    const trimmedPassword = defaultPassword.trim();
    if (authMethod === "password") {
      if (
        trimmedPassword.length < 8 ||
        !/[A-Za-z]/.test(trimmedPassword) ||
        !/[0-9]/.test(trimmedPassword)
      ) {
        toast.error(
          "Default password must be at least 8 characters and include a letter and a number."
        );
        return;
      }
    }

    startTransition(async () => {
      setErrorMessage(null);
      const res = await adminCreateParticipantsAction({
        eventId,
        ...(authMethod === "password"
          ? { defaultPassword: trimmedPassword }
          : {}),
        enrollDirectly,
        generateInviteTickets: inviteMode === "unique",
        inviteMode,
        sharedInviteCode:
          inviteMode === "shared"
            ? sharedInviteCode.trim().toUpperCase()
            : undefined,
        entries,
      });

      if (res.results) {
        setCreatedResults(res.results);
      }
      if (res.loginUrl) {
        setLoginUrl(res.loginUrl);
      }

      if (res.ok) {
        toast.success(res.message || "Participant invitations prepared!");
        if (mode === "bulk") setBulkInput("");
        else {
          setSingleEmail("");
          setSingleFullName("");
          setSingleDesignation("");
          setNameManuallyEdited(false);
        }
        router.refresh();
      } else {
        const msg = res.error || "Could not create participants.";
        setErrorMessage(msg);
        toast.error(msg);
      }
    });
  }

  function getResolvedLoginUrl(item: CreatedParticipantEntry) {
    const publicAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(
      /\/$/,
      ""
    );
    const fallbackPath = item.password ? "/login" : "/join-event";
    return (
      loginUrl ||
      (publicAppUrl
        ? `${publicAppUrl}${fallbackPath}`
        : typeof window !== "undefined"
          ? `${window.location.origin}${fallbackPath}`
          : fallbackPath)
    );
  }

  function getInviteMessageBody(
    item: CreatedParticipantEntry,
    channel: DraftChannel
  ) {
    const payload = {
      fullName: item.fullName,
      email: item.email,
      password: item.password ?? null,
      activationUrl: item.activationUrl ?? null,
      inviteCode: item.inviteCode,
      loginUrl: getResolvedLoginUrl(item),
      eventName,
      existingAccount: item.existingAccount,
    };
    return channel === "whatsapp"
      ? buildParticipantInviteWhatsAppText(payload)
      : buildParticipantInviteEmailText(payload);
  }

  function getDraftHref(item: CreatedParticipantEntry, channel: DraftChannel) {
    return buildDraftPageHref(channel, {
      to: item.email,
      name: item.fullName,
      inviteCode: item.inviteCode,
      activationUrl: item.activationUrl,
      defaultPassword: item.password,
    });
  }

  async function handleCopyInvite(
    item: CreatedParticipantEntry,
    channel: DraftChannel
  ) {
    try {
      await navigator.clipboard.writeText(getInviteMessageBody(item, channel));
      toast.success(
        `Copied ${channel === "whatsapp" ? "WhatsApp" : "mail"} invite for ${item.fullName}`
      );
    } catch {
      toast.error("Unable to copy to clipboard.");
    }
  }

  async function handleCopyActivationLink(item: CreatedParticipantEntry) {
    if (!item.activationUrl) return;
    try {
      await navigator.clipboard.writeText(item.activationUrl);
      toast.success(`Copied activation link for ${item.fullName}`);
    } catch {
      toast.error("Unable to copy to clipboard.");
    }
  }

  function handleDownloadCsv() {
    const successRows = createdResults.filter((r) => r.ok);
    if (successRows.length === 0) return;

    const header = [
      "Event",
      "Full Name",
      "Email",
      "Department",
      "Designation",
      "Temp Password",
      "Activation Link",
      "Invite Ticket",
    ];
    const csvRows = [
      header.join(","),
      ...successRows.map((r) =>
        [
          `"${eventName.replace(/"/g, '""')}"`,
          `"${r.fullName.replace(/"/g, '""')}"`,
          `"${r.email.replace(/"/g, '""')}"`,
          `"${(r.department ?? "").replace(/"/g, '""')}"`,
          `"${(r.designation ?? "").replace(/"/g, '""')}"`,
          `"${(r.existingAccount ? "Existing account" : r.password ?? "").replace(/"/g, '""')}"`,
          `"${(r.existingAccount ? "Existing account" : r.activationUrl ?? "").replace(/"/g, '""')}"`,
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
    a.download = "secret-santa-participant-invites.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card className="border-[#D6A84B]/35">
      <LoadingModal
        open={isPending}
        title="Provisioning Participant Accounts..."
        description="Generating individual activation links and preparing manual invite drafts."
      />
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-[#B91C31]" />
            Add / Invite Event Participants
          </CardTitle>
          <CardDescription>
            Create accounts with secure personal activation links (no shared
            placeholder passwords) and optionally enroll members directly into{" "}
            <span className="font-semibold text-[#101827]">{eventName}</span>.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant={open ? "outline" : "default"}
          size="sm"
          onClick={() => setOpen((v) => !v)}
          disabled={isLocked}
        >
          {open ? (
            <>
              <ChevronUp className="h-4 w-4" />
              Hide Form
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" />
              Add Participants
              <ChevronDown className="h-4 w-4" />
            </>
          )}
        </Button>
      </CardHeader>

      {open ? (
        <CardContent className="space-y-5">
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" />
            <span>
              Set a temporary default password so teammates can sign in
              immediately on <code className="font-mono">/login</code> (they
              will be asked to choose their own password on first sign-in), or
              use personal Activation Links for passwordless onboarding.
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant={mode === "bulk" ? "default" : "outline"}
              onClick={() => setMode("bulk")}
              disabled={isPending}
            >
              Bulk Add Emails
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === "single" ? "default" : "outline"}
              onClick={() => setMode("single")}
              disabled={isPending}
            >
              Single Member (with Designation)
            </Button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {events.length > 1 ? (
              <div className="space-y-1.5">
                <Label htmlFor="createParticipantsTargetEvent">
                  Target Event
                </Label>
                <Select
                  value={eventId}
                  onValueChange={handleTargetEventChange}
                  disabled={isPending || isSwitchingEvent}
                >
                  <SelectTrigger id="createParticipantsTargetEvent">
                    <SelectValue placeholder="Choose event..." />
                  </SelectTrigger>
                  <SelectContent>
                    {events.map((ev) => (
                      <SelectItem key={ev.id} value={ev.id}>
                        {ev.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {mode === "bulk" ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="bulkEmails">Team Email Addresses</Label>
                    <span className="text-xs font-medium text-[#4B5563]">
                      {parsedBulk.length} valid email
                      {parsedBulk.length === 1 ? "" : "s"} detected
                    </span>
                  </div>
                  <Textarea
                    id="bulkEmails"
                    rows={4}
                    placeholder={
                      "alice.dev@company.com\nbob.qa@company.com\ncharlie.ui@company.com"
                    }
                    value={bulkInput}
                    onChange={(e) => setBulkInput(e.target.value)}
                    disabled={isPending || isLocked}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bulkDepartment">
                    Default Department / Team (Optional)
                  </Label>
                  <Input
                    id="bulkDepartment"
                    value={bulkDepartment}
                    onChange={(e) => setBulkDepartment(e.target.value)}
                    placeholder="Engineering"
                    disabled={isPending || isLocked}
                  />
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="singleEmail">Email Address</Label>
                  <Input
                    id="singleEmail"
                    type="email"
                    placeholder="firstname.lastname@company.com"
                    value={singleEmail}
                    onChange={(e) => handleSingleEmailChange(e.target.value)}
                    disabled={isPending || isLocked}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="singleFullName">Full Name</Label>
                  <Input
                    id="singleFullName"
                    type="text"
                    placeholder="Auto-filled from email"
                    value={singleFullName}
                    onChange={(e) => {
                      setSingleFullName(e.target.value);
                      setNameManuallyEdited(true);
                    }}
                    disabled={isPending || isLocked}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="singleDepartment">Department</Label>
                  <Input
                    id="singleDepartment"
                    type="text"
                    placeholder="Engineering / QA / Product"
                    value={singleDepartment}
                    onChange={(e) => setSingleDepartment(e.target.value)}
                    disabled={isPending || isLocked}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="singleDesignation">Designation (Optional)</Label>
                  <Input
                    id="singleDesignation"
                    type="text"
                    placeholder="Senior Backend Engineer"
                    value={singleDesignation}
                    onChange={(e) => setSingleDesignation(e.target.value)}
                    disabled={isPending || isLocked}
                  />
                </div>
              </div>
            )}

            <div className="space-y-3 border-t border-gray-100 pt-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                  Account Login Setup
                </Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setAuthMethod("password")}
                    disabled={isPending || isLocked}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                      authMethod === "password"
                        ? "border-[#B91C31] bg-[#B91C31]/5 text-[#101827] ring-1 ring-[#B91C31]"
                        : "border-gray-200 bg-[#F9FAFB] text-[#4B5563] hover:bg-gray-100"
                    }`}
                  >
                    <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#B91C31]" />
                    <span>Set Default Password (Direct Login)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAuthMethod("invite")}
                    disabled={isPending || isLocked}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                      authMethod === "invite"
                        ? "border-[#B91C31] bg-[#B91C31]/5 text-[#101827] ring-1 ring-[#B91C31]"
                        : "border-gray-200 bg-[#F9FAFB] text-[#4B5563] hover:bg-gray-100"
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span>Activation Link Only (No Password)</span>
                  </button>
                </div>
              </div>

              {authMethod === "password" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="defaultPassword">
                    Default / Temporary Password
                  </Label>
                  <Input
                    id="defaultPassword"
                    type="text"
                    value={defaultPassword}
                    onChange={(e) => setDefaultPassword(e.target.value)}
                    placeholder="Min 8 chars, include a letter & number (e.g. Kryptos@2026)"
                    disabled={isPending || isLocked}
                    required
                  />
                  <p className="text-[11px] text-[#4B5563]">
                    Participants can log in immediately on{" "}
                    <code className="font-mono">/login</code> with this
                    password and will be prompted to set a personal password on
                    first login.
                  </p>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                  Enrollment &amp; Invite Mode
                </Label>
                <div className="grid gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => {
                      setInviteMode("none");
                      setEnrollDirectly(true);
                    }}
                    disabled={isPending || isLocked}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                      inviteMode === "none" && enrollDirectly
                        ? "border-[#B91C31] bg-[#B91C31]/5 text-[#101827] ring-1 ring-[#B91C31]"
                        : "border-gray-200 bg-[#F9FAFB] text-[#4B5563] hover:bg-gray-100"
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <span>Add directly as Approved (Recommended)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setInviteMode("unique");
                      setEnrollDirectly(false);
                    }}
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
                    onClick={() => {
                      setInviteMode("shared");
                      setEnrollDirectly(false);
                    }}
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
                </div>
              ) : null}
            </div>

            {!registrationOpen && inviteMode !== "none" ? (
              <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Event registration is currently closed for{" "}
                  <strong>{eventName}</strong>, so invite tickets cannot be
                  issued. Open registration in Event Management or choose &ldquo;Add
                  directly as Approved&rdquo;.
                </span>
              </div>
            ) : null}

            <Button type="submit" disabled={isPending || isLocked}>
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Provisioning participants...
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  Create Participants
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

          {createdResults.length > 0 ? (
            <div className="space-y-3 border-t border-gray-100 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#101827]">
                  Provisioned Participants (
                  {createdResults.filter((r) => r.ok).length}/
                  {createdResults.length})
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleDownloadCsv}
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Invites CSV
                </Button>
              </div>

              {createdResults.some((r) => r.ok && r.activationUrl) ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                  <span>
                    New participants do not have a password yet — signing in on{" "}
                    <code className="font-mono">/login</code> will show{" "}
                    <strong>Invalid login credentials</strong> until they open
                    their personal <strong>Activation Link</strong> below to
                    verify their account and set their password.
                  </span>
                </div>
              ) : null}

              <div className="grid gap-2.5">
                {createdResults.map((item) => (
                  <div
                    key={item.email}
                    className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-[#F9FAFB] p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#101827]">
                          {item.fullName}
                        </span>
                        <Badge variant={item.ok ? "success" : "danger"}>
                          {item.ok ? "Ready" : "Failed"}
                        </Badge>
                        {item.enrolledDirectly ? (
                          <Badge variant="gold">Approved</Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-[#4B5563] break-all">
                        {item.email}
                        {item.password
                          ? ` • Temp Password: ${item.password}`
                          : item.existingAccount
                            ? " • Existing account password"
                            : ""}
                        {item.inviteCode ? ` • Ticket: ${item.inviteCode}` : ""}
                      </p>
                      {item.error ? (
                        <p className="text-xs text-red-700">{item.error}</p>
                      ) : null}
                    </div>

                    {item.ok ? (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {item.activationUrl ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleCopyActivationLink(item)}
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            Copy Activation Link
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleCopyInvite(item, "mail")}
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Copy Invite
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleCopyInvite(item, "whatsapp")}
                        >
                          <MessageCircle className="h-3.5 w-3.5 text-emerald-700" />
                          Copy WhatsApp
                        </Button>
                        <Button asChild size="sm" variant="outline">
                          <Link href={getDraftHref(item, "mail")}>
                            <Mail className="h-3.5 w-3.5" />
                            Draft Mail
                          </Link>
                        </Button>
                        <Button asChild size="sm" variant="outline">
                          <Link href={getDraftHref(item, "whatsapp")}>
                            <MessageCircle className="h-3.5 w-3.5 text-emerald-700" />
                            Draft WhatsApp
                          </Link>
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}
