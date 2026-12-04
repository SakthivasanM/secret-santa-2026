"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Gift,
  HelpCircle,
  Loader2,
  Search,
  Sparkles,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { adminReviewDareAction } from "@/lib/actions/game-flow";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { formatISTDateTime, getAvatarUrl, getInitials } from "@/lib/utils";
import type { AdminGameFlowRow } from "@/lib/types/database";

export function AdminGameFlowPanel({
  eventId,
  rows,
  migrationRequired = false,
  title = "Secret Santa Pairs & Live Game Flow",
}: {
  eventId: string;
  rows: AdminGameFlowRow[];
  migrationRequired?: boolean;
  title?: string;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<
    | "all"
    | "guessing"
    | "dare_review"
    | "dare_approved"
    | "gift_received"
  >("all");
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const stats = useMemo(() => {
    const total = rows.length;
    const guessed = rows.filter((r) => Boolean(r.guessed_at)).length;
    const dareSubmitted = rows.filter((r) => r.dare_status === "submitted").length;
    const dareApproved = rows.filter((r) => r.dare_status === "approved").length;
    const giftDelivered = rows.filter((r) => r.gift_status === "delivered").length;
    const giftReceived = rows.filter((r) => r.gift_received).length;
    return {
      total,
      guessed,
      dareSubmitted,
      dareApproved,
      giftDelivered,
      giftReceived,
      pct: total > 0 ? Math.round((giftReceived / total) * 100) : 0,
    };
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (stageFilter === "guessing" && row.guessed_at) return false;
      if (stageFilter === "dare_review" && row.dare_status !== "submitted") {
        return false;
      }
      if (
        stageFilter === "dare_approved" &&
        (row.dare_status !== "approved" || row.gift_received)
      ) {
        return false;
      }
      if (stageFilter === "gift_received" && !row.gift_received) return false;

      if (!q) return true;
      return (
        row.santa_name.toLowerCase().includes(q) ||
        row.recipient_name.toLowerCase().includes(q) ||
        (row.santa_email ?? "").toLowerCase().includes(q) ||
        (row.recipient_email ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, search, stageFilter]);

  function handleReviewDare(
    recipientId: string,
    decision: "approved" | "rejected"
  ) {
    setReviewingId(recipientId);
    startTransition(async () => {
      const res = await adminReviewDareAction({
        eventId,
        recipientId,
        decision,
        reviewNote: reviewNotes[recipientId] ?? "",
      });
      setReviewingId(null);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        toast.error(res.error || "Could not review dare.");
      }
    });
  }

  if (rows.length === 0) return null;

  return (
    <Card className="border-[#D6A84B]/40 overflow-hidden">
      <div className="h-1.5 w-full bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#B91C31]" />
              {title} ({rows.length} Pairs)
            </CardTitle>
            <CardDescription>
              Monitor pairs across Challenge 1, Global Reveal, Dare Review
              (Approve/Reject), Gift Delivery, and Gift Received confirmations.
            </CardDescription>
          </div>
          <Badge variant="gold" className="self-start text-sm px-3 py-1 tabular-nums">
            {stats.giftReceived}/{stats.total} Gifts Received ({stats.pct}%)
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {migrationRequired ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
            Run{" "}
            <code className="font-mono font-semibold">
              supabase/migrations/0014_secret_santa_redesign_workflow.sql
            </code>{" "}
            in Supabase SQL Editor to enable full Challenge 1, Dare review, and
            Gift Received tracking.
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5 text-xs">
            <div className="rounded-xl bg-[#F3F4F6] p-3">
              <span className="text-[#4B5563] block">1. Challenge 1 Done</span>
              <span className="mt-0.5 text-lg font-bold text-[#101827] tabular-nums">
                {stats.guessed}/{stats.total}
              </span>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <span className="text-amber-900 block">2. Dares to Review</span>
              <span className="mt-0.5 text-lg font-bold text-amber-700 tabular-nums">
                {stats.dareSubmitted}
              </span>
            </div>
            <div className="rounded-xl bg-[#F3F4F6] p-3">
              <span className="text-[#4B5563] block">3. Dares Approved</span>
              <span className="mt-0.5 text-lg font-bold text-[#101827] tabular-nums">
                {stats.dareApproved}/{stats.total}
              </span>
            </div>
            <div className="rounded-xl bg-[#F3F4F6] p-3">
              <span className="text-[#4B5563] block">4. Gifts Delivered</span>
              <span className="mt-0.5 text-lg font-bold text-[#B91C31] tabular-nums">
                {stats.giftDelivered}/{stats.total}
              </span>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-xl bg-emerald-50 p-3 border border-emerald-200">
              <span className="text-emerald-800 block">5. Gifts Received</span>
              <span className="mt-0.5 text-lg font-bold text-emerald-700 tabular-nums">
                {stats.giftReceived}/{stats.total}
              </span>
            </div>
          </div>
          <Progress value={stats.pct} />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-gray-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search pair by Santa or Receiver..."
              className="pl-10"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: "all", label: "All Pairs" },
                { key: "guessing", label: "Challenge 1 Pending" },
                {
                  key: "dare_review",
                  label: `Dare Review (${stats.dareSubmitted})`,
                },
                { key: "dare_approved", label: "Gift Stage Unlocked" },
                { key: "gift_received", label: "Gift Received" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStageFilter(tab.key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  stageFilter === tab.key
                    ? "bg-[#101827] text-white"
                    : "border border-gray-200 bg-white text-[#4B5563] hover:bg-gray-50"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="rounded-xl bg-[#F3F4F6] p-6 text-center text-xs text-[#4B5563]">
              No Secret Santa pairs match this filter.
            </div>
          ) : (
            filtered.map((row) => (
              <div
                key={row.assignment_id}
                className="rounded-2xl border border-gray-200 bg-white p-4 space-y-3"
              >
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="flex flex-wrap items-center gap-3 min-w-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar className="h-9 w-9">
                        <AvatarImage
                          src={getAvatarUrl(row.santa_avatar_url, row.santa_name)}
                          alt={row.santa_name}
                        />
                        <AvatarFallback>{getInitials(row.santa_name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#B91C31] block">
                          Secret Santa
                        </span>
                        <span className="text-sm font-bold text-[#101827] truncate block">
                          {row.santa_name}
                        </span>
                      </div>
                    </div>

                    <ArrowRight className="h-4 w-4 text-gray-400 shrink-0" />

                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar className="h-9 w-9">
                        <AvatarImage
                          src={getAvatarUrl(
                            row.recipient_avatar_url,
                            row.recipient_name
                          )}
                          alt={row.recipient_name}
                        />
                        <AvatarFallback>
                          {getInitials(row.recipient_name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                          Receiver
                        </span>
                        <span className="text-sm font-bold text-[#101827] truncate block">
                          {row.recipient_name}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {row.gift_received ? (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" />
                        Gift Received
                      </Badge>
                    ) : row.gift_status === "delivered" ? (
                      <Badge variant="gold">
                        <Gift className="h-3 w-3" />
                        Delivered • Awaiting Receipt
                      </Badge>
                    ) : row.dare_status === "approved" ? (
                      <Badge variant="gold">
                        Dare Approved • Gift Stage Open
                      </Badge>
                    ) : row.dare_status === "submitted" ? (
                      <Badge variant="warning">
                        <Flame className="h-3 w-3" />
                        Dare Proof Needs Review
                      </Badge>
                    ) : row.dare_status === "assigned" ? (
                      <Badge variant="navy">Dare Assigned to Receiver</Badge>
                    ) : row.dare_status === "rejected" ? (
                      <Badge variant="danger">Dare Rejected • Retry</Badge>
                    ) : row.santa_revealed_at ? (
                      <Badge variant="navy">Revealed • Santa Gives Dare</Badge>
                    ) : row.guessed_at ? (
                      <Badge variant="success">Challenge 1 Submitted</Badge>
                    ) : (
                      <Badge variant="outline">
                        <HelpCircle className="h-3 w-3" />
                        Challenge 1 Pending
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Detailed step trace */}
                <div className="grid gap-2 sm:grid-cols-3 text-xs">
                  <div className="rounded-xl bg-[#F9FAFB] border border-gray-100 p-2.5 space-y-1">
                    <p className="font-semibold text-[#101827] flex items-center gap-1">
                      <HelpCircle className="h-3.5 w-3.5 text-[#B91C31]" />
                      1. Challenge 1 &amp; Reveal
                    </p>
                    {row.guessed_at ? (
                      <>
                        <p className="text-[#4B5563]">
                          Guessed:{" "}
                          <strong className="text-[#101827]">
                            {row.guessed_santa_name ?? "Teammate"}
                          </strong>{" "}
                          ({row.guess_is_correct ? "Correct!" : "Missed"})
                        </p>
                        {row.guess_message ? (
                          <p className="text-gray-600 italic line-clamp-2">
                            &ldquo;{row.guess_message}&rdquo;
                          </p>
                        ) : null}
                      </>
                    ) : (
                      <p className="text-gray-500">
                        Waiting for {row.recipient_name} to guess.
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl bg-[#F9FAFB] border border-gray-100 p-2.5 space-y-1.5">
                    <p className="font-semibold text-[#101827] flex items-center gap-1">
                      <Flame className="h-3.5 w-3.5 text-amber-600" />
                      2. Challenge 2: Dare ({row.santa_name} →{" "}
                      {row.recipient_name})
                    </p>
                    {row.dare_text ? (
                      <>
                        <p className="text-[#101827]">
                          Dare: &ldquo;{row.dare_text}&rdquo;
                        </p>
                        {row.dare_proof_text ? (
                          <p className="text-[#4B5563]">
                            Proof: &ldquo;{row.dare_proof_text}&rdquo;
                          </p>
                        ) : null}
                        {row.dare_proof_url ? (
                          <a
                            href={row.dare_proof_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#B91C31] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            View proof link
                          </a>
                        ) : null}
                        <p
                          className={`font-semibold ${
                            row.dare_status === "approved"
                              ? "text-emerald-700"
                              : row.dare_status === "rejected"
                              ? "text-red-700"
                              : "text-amber-700"
                          }`}
                        >
                          Status: {row.dare_status}
                          {row.dare_review_note ? ` (${row.dare_review_note})` : ""}
                        </p>
                      </>
                    ) : (
                      <p className="text-gray-500">
                        {row.santa_revealed_at
                          ? `Waiting for ${row.santa_name} to create a Dare.`
                          : "Unlocks after Admin reveals Secret Santas."}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl bg-[#F9FAFB] border border-gray-100 p-2.5 space-y-1">
                    <p className="font-semibold text-[#101827] flex items-center gap-1">
                      <Gift className="h-3.5 w-3.5 text-emerald-600" />
                      3. Gift Delivery &amp; Receipt
                    </p>
                    <p className="text-[#4B5563]">
                      Santa Progress:{" "}
                      <strong className="capitalize text-[#101827]">
                        {row.gift_status}
                      </strong>
                    </p>
                    {row.gift_received ? (
                      <p className="text-emerald-700 font-semibold">
                        Gift Received ({formatISTDateTime(row.gift_received_at)})
                        {row.gift_received_note
                          ? ` — "${row.gift_received_note}"`
                          : ""}
                      </p>
                    ) : (
                      <p className="text-gray-500 flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {row.gift_status === "delivered"
                          ? `Delivered — awaiting ${row.recipient_name}'s confirmation`
                          : row.dare_status === "approved"
                          ? "Unlocked — Santa preparing gift"
                          : "Locked until Dare approval"}
                      </p>
                    )}
                  </div>
                </div>

                {/* Inline Admin Dare Review Controls */}
                {row.dare_status === "submitted" ? (
                  <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <Input
                      value={reviewNotes[row.recipient_id] ?? ""}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({
                          ...prev,
                          [row.recipient_id]: e.target.value,
                        }))
                      }
                      placeholder="Optional review note (e.g., Great job! / Please upload proof)..."
                      disabled={isPending && reviewingId === row.recipient_id}
                      className="bg-white h-9 text-xs sm:max-w-sm"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="default"
                        disabled={isPending && reviewingId === row.recipient_id}
                        onClick={() =>
                          handleReviewDare(row.recipient_id, "approved")
                        }
                      >
                        {isPending && reviewingId === row.recipient_id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Approve Dare
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="text-red-700 border-red-200 hover:bg-red-50"
                        disabled={isPending && reviewingId === row.recipient_id}
                        onClick={() =>
                          handleReviewDare(row.recipient_id, "rejected")
                        }
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject Dare
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
