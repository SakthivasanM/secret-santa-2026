"use client";

import { useMemo, useState, useTransition } from "react";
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
} from "lucide-react";
import { toast } from "sonner";
import {
  adminCreateParticipantsAction,
  type CreatedParticipantEntry,
} from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
}: {
  eventId: string;
  eventName: string;
  registrationOpen: boolean;
  isLocked: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"bulk" | "single">("bulk");
  const [bulkInput, setBulkInput] = useState("");
  const [singleEmail, setSingleEmail] = useState("");
  const [singleFullName, setSingleFullName] = useState("");
  const [nameManuallyEdited, setNameManuallyEdited] = useState(false);
  const [defaultPassword, setDefaultPassword] = useState("Welcome@12345");
  const [generateInvites, setGenerateInvites] = useState(registrationOpen);
  const [createdResults, setCreatedResults] = useState<CreatedParticipantEntry[]>(
    []
  );
  const [loginUrl, setLoginUrl] = useState<string>("");
  const [warning, setWarning] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const parsedBulk = useMemo(() => parseBulkEmails(bulkInput), [bulkInput]);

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
        generateInviteTickets: generateInvites,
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
    const resolvedLoginUrl =
      loginUrl ||
      (typeof window !== "undefined"
        ? `${window.location.origin}/login`
        : "/login");

    return buildParticipantInviteEmailText({
      fullName: item.fullName,
      email: item.email,
      password: item.password,
      inviteCode: item.inviteCode,
      loginUrl: resolvedLoginUrl,
      eventName,
    });
  }

  function getMailtoHref(item: CreatedParticipantEntry) {
    const subject = encodeURIComponent(
      `${eventName} — Your Login Details & Invite Ticket`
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

  function handleDownloadCsv() {
    const successRows = createdResults.filter((r) => r.ok);
    if (successRows.length === 0) return;

    const header = ["Full Name", "Email", "Temporary Password", "Invite Ticket"];
    const csvRows = [
      header.join(","),
      ...successRows.map((r) =>
        [
          `"${r.fullName.replace(/"/g, '""')}"`,
          `"${r.email.replace(/"/g, '""')}"`,
          `"${r.password.replace(/"/g, '""')}"`,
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
            disabled={isLocked}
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

            <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="defaultPassword">
                  Temporary Default Password (changed on first login)
                </Label>
                <Input
                  id="defaultPassword"
                  type="text"
                  value={defaultPassword}
                  onChange={(e) => setDefaultPassword(e.target.value)}
                  disabled={isPending}
                  required
                />
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-gray-200 bg-[#F9FAFB] px-3.5 py-2.5 text-xs font-medium text-[#101827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={generateInvites}
                  onChange={(e) => setGenerateInvites(e.target.checked)}
                  disabled={isPending}
                  className="h-4 w-4 rounded border-gray-300 accent-[#B91C31]"
                />
                <span className="flex items-center gap-1.5">
                  <Ticket className="h-3.5 w-3.5 text-[#B91C31]" />
                  Generate unique Invite Ticket for each user
                </span>
              </label>
            </div>

            {!registrationOpen && generateInvites ? (
              <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Event registration is currently closed, so invite tickets
                  cannot be generated. Open registration in Event Management (or
                  uncheck invite ticket generation) before creating accounts.
                </span>
              </div>
            ) : null}

            <Button type="submit" disabled={isPending}>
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
                            Temp Password:{" "}
                            <code className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[#101827]">
                              {item.password}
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
                        </div>
                      ) : (
                        <p className="text-xs text-red-700">{item.error}</p>
                      )}
                    </div>

                    {item.ok ? (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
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
            </div>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}
