"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

interface CountdownTimerProps {
  targetIso: string | null;
  label: string;
  completedText?: string;
  variant?: "dark" | "light";
}

interface TimeParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

function computeRemaining(targetIso: string | null): TimeParts {
  if (!targetIso) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: false };
  }
  const diff = new Date(targetIso).getTime() - Date.now();
  if (Number.isNaN(diff) || diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, expired: false };
}

export function CountdownTimer({
  targetIso,
  label,
  completedText = "Time has arrived!",
  variant = "dark",
}: CountdownTimerProps) {
  const [parts, setParts] = useState<TimeParts | null>(null);

  useEffect(() => {
    const initial = window.setTimeout(() => {
      setParts(computeRemaining(targetIso));
    }, 0);
    const timer = window.setInterval(() => {
      setParts(computeRemaining(targetIso));
    }, 1000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [targetIso]);

  const boxClass =
    variant === "dark"
      ? "bg-white/10 text-white border border-white/15"
      : "bg-[#101827]/5 text-[#101827] border border-[#101827]/10";

  const labelClass =
    variant === "dark" ? "text-gray-300" : "text-[#4B5563]";

  if (!targetIso) {
    return (
      <div className="flex items-center gap-2 text-xs font-medium opacity-80">
        <Clock className="h-4 w-4 text-[#D6A84B]" />
        <span>{label}: Schedule pending</span>
      </div>
    );
  }

  if (!parts) {
    return (
      <div className="space-y-2">
        <p className={`text-xs font-semibold uppercase tracking-wider ${labelClass}`}>
          {label}
        </p>
        <div className="grid grid-cols-4 gap-2">
          {["Days", "Hrs", "Min", "Sec"].map((unit) => (
            <div
              key={unit}
              className={`rounded-xl px-2 py-2 text-center ${boxClass}`}
            >
              <div className="text-lg font-bold font-mono">--</div>
              <div className="text-[10px] uppercase opacity-75">{unit}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (parts.expired) {
    return (
      <div className="inline-flex items-center gap-2 rounded-xl border border-[#D6A84B]/40 bg-[#D6A84B]/15 px-3 py-2 text-xs font-semibold text-[#D6A84B]">
        <Clock className="h-4 w-4" />
        <span>{completedText}</span>
      </div>
    );
  }

  const units = [
    { value: parts.days, title: "Days" },
    { value: parts.hours, title: "Hrs" },
    { value: parts.minutes, title: "Min" },
    { value: parts.seconds, title: "Sec" },
  ];

  return (
    <div className="space-y-2">
      <p className={`text-xs font-semibold uppercase tracking-wider ${labelClass}`}>
        {label}
      </p>
      <div className="grid grid-cols-4 gap-2">
        {units.map((u) => (
          <div
            key={u.title}
            className={`rounded-xl px-2 py-2 text-center ${boxClass}`}
          >
            <div className="text-lg font-bold font-mono tabular-nums">
              {String(u.value).padStart(2, "0")}
            </div>
            <div className="text-[10px] uppercase tracking-wider opacity-75">
              {u.title}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
