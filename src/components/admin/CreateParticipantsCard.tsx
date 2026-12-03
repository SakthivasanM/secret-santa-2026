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
  ShieldCheck,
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
  const [enrollDirectly, setEnrollDirectly] = useState(!isLocked);
  const [inviteMode, setInviteMode] = useState<"unique" | "shared" | "none">(
    !isLocked ? "none" : registrationOpen ? "unique" : "none"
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
              department: singleDepartment.trim() || undefined,
              designation: singleDesignation.trim() || undefined,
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
      setWarning(res.warning ?? null);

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
      activationUrl: item.activationUrl ?? null,
      inviteCode: item.inviteCode,
      loginUrl: resolvedLoginUrl,
      eventName,
      existingAccount: item.existingAccount,
    });
  }

  function getMailtoHref(item: CreatedParticipantEntry) {
    const subject = encodeURIComponent(
      `${eventName} — Event Invitation & Activation`
    );
    const body = encodeURIComponent(getMailBody(item));
    return `mailto:${encodeURIComponent(item.email)}?subject=${subject}&body=${body}`;
  }

  async function handleCopyMail(item: CreatedParticipantEntry) {
    try {
      await navigator.clipboard.writeText(getMailBody(item));
      toast.success(`Copied secure invite details for ${item.fullName}`);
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
        activationUrl: item.activationUrl ?? null,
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
      "Department",
      "Designation",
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
        title="Provisioning Participant Invites..."
        description="Generating individual activation links and emailing onboarding details."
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
              Each new team member receives an individual Supabase Auth
              activation link to set their own personal password securely — no
              shared temporary passwords are generated or stored.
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
                  Create Participants &amp; Send Invites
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
                        {item.mailSent ? (
                          <Badge variant="outline">Mail Sent</Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-[#4B5563] break-all">
                        {item.email}
                        {item.inviteCode ? ` • Ticket: ${item.inviteCode}` : ""}
                      </p>
                      {item.error ? (
                        <p className="text-xs text-red-700">{item.error}</p>
                      ) : null}
                      {item.mailError ? (
                        <p className="text-xs text-amber-800">
                          SMTP: {item.mailError}
                        </p>
                      ) : null}
                    </div>

                    {item.ok ? (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleCopyMail(item)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Copy Invite
                        </Button>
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
                          Send Mail
                        </Button>
                        <Button asChild size="sm" variant="ghost">
                          <a href={getMailtoHref(item)}>
                            <Mail className="h-3.5 w-3.5" />
                            Mail App
                          </a>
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
