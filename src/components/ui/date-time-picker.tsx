"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export interface TimePreset {
  label: string;
  time24: string; // "HH:mm"
}

interface DateTimePickerProps {
  id?: string;
  name: string;
  defaultValue?: string; // "YYYY-MM-DDTHH:mm"
  required?: boolean;
  disabled?: boolean;
  presets?: TimePreset[];
  align?: "left" | "right";
  className?: string;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const DEFAULT_PRESETS: TimePreset[] = [
  { label: "05:30 AM", time24: "05:30" },
  { label: "09:00 AM", time24: "09:00" },
  { label: "12:00 PM", time24: "12:00" },
  { label: "06:00 PM", time24: "18:00" },
];

function parseDateTimeLocal(value?: string): {
  year: number;
  month: number; // 0-indexed
  day: number;
  hour24: number;
  minute: number;
} {
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value?.trim() ?? "");
  if (match) {
    const year = Number(match[1]);
    const month = Math.min(11, Math.max(0, Number(match[2]) - 1));
    const day = Math.min(31, Math.max(1, Number(match[3])));
    const hour24 = Math.min(23, Math.max(0, Number(match[4])));
    const minute = Math.min(59, Math.max(0, Number(match[5])));
    return { year, month, day, hour24, minute };
  }
  return { year: 2026, month: 11, day: 25, hour24: 5, minute: 30 };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDateKey(year: number, month: number, day: number): string {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

function getISTTodayKey(): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "12";
  const d = parts.find((p) => p.type === "day")?.value ?? "02";
  return `${y}-${m}-${d}`;
}

export function DateTimePicker({
  id,
  name,
  defaultValue,
  required,
  disabled,
  presets = DEFAULT_PRESETS,
  align = "left",
  className,
}: DateTimePickerProps) {
  const initial = parseDateTimeLocal(defaultValue);
  const [selected, setSelected] = useState(initial);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const todayKey = open ? getISTTodayKey() : null;

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const hiddenValue = `${formatDateKey(selected.year, selected.month, selected.day)}T${pad2(selected.hour24)}:${pad2(selected.minute)}`;

  const period: "AM" | "PM" = selected.hour24 >= 12 ? "PM" : "AM";
  const hour12 = selected.hour24 % 12 === 0 ? 12 : selected.hour24 % 12;

  const displayLabel = `${pad2(selected.day)} ${SHORT_MONTHS[selected.month]} ${selected.year} • ${pad2(hour12)}:${pad2(selected.minute)} ${period}`;

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const prevMonthDays = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();

    const cells: Array<{
      year: number;
      month: number;
      day: number;
      inCurrentMonth: boolean;
    }> = [];

    for (let i = firstWeekday - 1; i >= 0; i--) {
      const m = viewMonth === 0 ? 11 : viewMonth - 1;
      const y = viewMonth === 0 ? viewYear - 1 : viewYear;
      cells.push({
        year: y,
        month: m,
        day: prevMonthDays - i,
        inCurrentMonth: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        year: viewYear,
        month: viewMonth,
        day: d,
        inCurrentMonth: true,
      });
    }

    const remaining = 42 - cells.length;
    for (let d = 1; d <= remaining; d++) {
      const m = viewMonth === 11 ? 0 : viewMonth + 1;
      const y = viewMonth === 11 ? viewYear + 1 : viewYear;
      cells.push({
        year: y,
        month: m,
        day: d,
        inCurrentMonth: false,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonth(next.getUTCMonth());
  }

  function updateHour12(nextHour12: number, nextPeriod: "AM" | "PM") {
    let h24 = nextHour12 % 12;
    if (nextPeriod === "PM") h24 += 12;
    setSelected((prev) => ({ ...prev, hour24: h24 }));
  }

  function applyPreset(time24: string) {
    const [hStr, mStr] = time24.split(":");
    setSelected((prev) => ({
      ...prev,
      hour24: Number(hStr),
      minute: Number(mStr),
    }));
  }

  function selectTodayIST() {
    const key = getISTTodayKey();
    const [y, m, d] = key.split("-").map(Number);
    setSelected((prev) => ({ ...prev, year: y, month: m - 1, day: d }));
    setViewYear(y);
    setViewMonth(m - 1);
  }

  const selectedDateKey = formatDateKey(
    selected.year,
    selected.month,
    selected.day
  );

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <input
        type="hidden"
        id={id ? `${id}-value` : undefined}
        name={name}
        value={hiddenValue}
        required={required}
      />

      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-[#101827]/15 bg-white px-3.5 py-2 text-sm text-[#101827] shadow-xs transition-all cursor-pointer",
          "hover:border-[#D6A84B]/70 focus:outline-none focus:ring-2 focus:ring-[#D6A84B]",
          open && "border-[#D6A84B] ring-2 ring-[#D6A84B]/40",
          disabled && "cursor-not-allowed opacity-50"
        )}
      >
        <span className="flex items-center gap-2.5 truncate">
          <Calendar className="h-4 w-4 shrink-0 text-[#B91C31]" />
          <span className="font-medium tabular-nums truncate">
            {displayLabel}
          </span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-[#101827]/[0.06] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#101827] shrink-0">
          IST
        </span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Select date and time in Asia/Kolkata"
          className={cn(
            "absolute top-full z-50 mt-2 w-[min(92vw,450px)] max-h-[80dvh] overflow-y-auto rounded-2xl border border-[#D6A84B]/45 bg-white shadow-[0_20px_50px_-12px_rgba(16,24,39,0.28)]",
            align === "right" ? "left-0 sm:left-auto sm:right-0" : "left-0"
          )}
        >
          <div className="h-1 w-full bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />

          {/* Header */}
          <div className="flex items-center justify-between bg-[#101827] px-4 py-2.5 text-white">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="rounded-lg p-1.5 text-gray-300 hover:bg-white/10 hover:text-[#D6A84B] transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm font-bold tracking-wide">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="rounded-lg p-1.5 text-gray-300 hover:bg-white/10 hover:text-[#D6A84B] transition-colors cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid sm:grid-cols-[1.3fr_1fr]">
            {/* Calendar Grid */}
            <div className="p-3.5 sm:border-r border-[#101827]/10">
              <div className="grid grid-cols-7 gap-1 mb-1.5 text-center">
                {WEEKDAYS.map((dayName) => (
                  <span
                    key={dayName}
                    className="py-1 text-[11px] font-bold uppercase tracking-wider text-[#4B5563]"
                  >
                    {dayName}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarCells.map((cell) => {
                  const key = formatDateKey(cell.year, cell.month, cell.day);
                  const isSelected = key === selectedDateKey;
                  const isToday = todayKey === key;

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setSelected((prev) => ({
                          ...prev,
                          year: cell.year,
                          month: cell.month,
                          day: cell.day,
                        }));
                        setViewYear(cell.year);
                        setViewMonth(cell.month);
                      }}
                      className={cn(
                        "flex h-8 w-full items-center justify-center rounded-lg text-xs tabular-nums transition-all cursor-pointer",
                        isSelected
                          ? "bg-[#B91C31] font-bold text-white shadow-[0_4px_12px_-3px_rgba(185,28,49,0.55)]"
                          : cell.inCurrentMonth
                          ? "font-medium text-[#101827] hover:bg-[#D6A84B]/20"
                          : "text-gray-300 hover:bg-gray-50",
                        !isSelected &&
                          isToday &&
                          "ring-1.5 ring-[#D6A84B] font-bold text-[#926B1B]"
                      )}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Time Picker & IST Presets */}
            <div className="flex flex-col justify-between bg-[#F9FAFB]/70 p-3.5 space-y-3 border-t sm:border-t-0 border-[#101827]/10">
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#101827]">
                  <Clock className="h-3.5 w-3.5 text-[#B91C31]" />
                  Time (Asia/Kolkata)
                </div>

                {/* Hour / Minute / AM-PM Controls */}
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[10px] font-semibold text-[#4B5563] mb-1">
                      Hour
                    </label>
                    <select
                      aria-label="Hour"
                      value={hour12}
                      onChange={(e) =>
                        updateHour12(Number(e.target.value), period)
                      }
                      className="h-9 w-full rounded-lg border border-[#101827]/15 bg-white px-2 text-xs font-semibold text-[#101827] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#D6A84B]"
                    >
                      {Array.from({ length: 12 }, (_, idx) => {
                        const h = idx === 0 ? 12 : idx;
                        return (
                          <option key={h} value={h}>
                            {pad2(h)}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-[#4B5563] mb-1">
                      Min
                    </label>
                    <select
                      aria-label="Minute"
                      value={selected.minute}
                      onChange={(e) =>
                        setSelected((prev) => ({
                          ...prev,
                          minute: Number(e.target.value),
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-[#101827]/15 bg-white px-2 text-xs font-semibold text-[#101827] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#D6A84B]"
                    >
                      {Array.from({ length: 60 }, (_, m) => (
                        <option key={m} value={m}>
                          {pad2(m)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-[#4B5563] mb-1">
                      Period
                    </label>
                    <div className="grid grid-cols-2 h-9 rounded-lg border border-[#101827]/15 bg-white p-0.5">
                      {(["AM", "PM"] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => updateHour12(hour12, p)}
                          className={cn(
                            "rounded-md text-[11px] font-bold transition-colors cursor-pointer",
                            period === p
                              ? "bg-[#101827] text-[#D6A84B]"
                              : "text-[#4B5563] hover:text-[#101827]"
                          )}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Quick Presets */}
                {presets.length > 0 ? (
                  <div className="space-y-1.5 pt-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#4B5563]">
                      Quick IST Times
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {presets.map((preset) => {
                        const active =
                          `${pad2(selected.hour24)}:${pad2(selected.minute)}` ===
                          preset.time24;
                        return (
                          <button
                            key={preset.time24}
                            type="button"
                            onClick={() => applyPreset(preset.time24)}
                            className={cn(
                              "rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer text-left truncate",
                              active
                                ? "border-[#B91C31] bg-[#B91C31]/10 text-[#B91C31]"
                                : "border-[#D6A84B]/35 bg-white text-[#101827] hover:border-[#D6A84B] hover:bg-[#D6A84B]/10"
                            )}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-[#101827]/10 bg-[#F9FAFB] px-4 py-2.5">
            <button
              type="button"
              onClick={selectTodayIST}
              className="text-xs font-semibold text-[#B91C31] hover:underline cursor-pointer"
            >
              Today (IST)
            </button>
            <Button
              type="button"
              size="sm"
              variant="navy"
              onClick={() => setOpen(false)}
            >
              <Check className="h-3.5 w-3.5 text-[#D6A84B]" />
              Done
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
