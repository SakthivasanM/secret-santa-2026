"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Bell, Sparkles, Volume2, VolumeX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CountdownTimer } from "@/components/christmas/CountdownTimer";
import { cn } from "@/lib/utils";

const BELL_NOTES = [
  { id: 0, label: "Joy", freq: 659.25, note: "♪" }, // E5
  { id: 1, label: "Jingle", freq: 783.99, note: "♫" }, // G5
  { id: 2, label: "Sparkle", freq: 1046.5, note: "✨" }, // C6
];

const FESTIVE_MESSAGES = [
  "Ho Ho Ho! Click Santa, the Reindeer, or any Jingle Bell!",
  "Rudolph's glowing nose is guiding the ₹300–₹500 gift sleigh!",
  "Ring the Jingle Bells & claim your spot on the Nice List!",
  "Psst… keep your Secret Santa identity hidden until the reveal!",
  "5 Stages of Mystery, Dares & Gifts await the Kryptos team!",
];

function playBellTone(
  ctx: AudioContext,
  freq: number,
  startOffset = 0,
  duration = 0.55
) {
  const now = ctx.currentTime + startOffset;
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const gain = ctx.createGain();

  osc1.type = "sine";
  osc1.frequency.setValueAtTime(freq, now);

  // Subtle metallic overtone for authentic jingle-bell shimmer
  osc2.type = "triangle";
  osc2.frequency.setValueAtTime(freq * 2.01, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.16, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

  osc1.connect(gain);
  osc2.connect(gain);
  gain.connect(ctx.destination);

  osc1.start(now);
  osc2.start(now);
  osc1.stop(now + duration);
  osc2.stop(now + duration);
}

export function InteractiveSantaStage({
  countdownTargetIso,
  countdownLabel,
  countdownCompletedText,
}: {
  countdownTargetIso: string;
  countdownLabel: string;
  countdownCompletedText: string;
}) {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const [muted, setMuted] = useState(false);
  const [ringingBells, setRingingBells] = useState<Record<number, boolean>>({});
  const [sleighDashing, setSleighDashing] = useState(false);
  const [noseBright, setNoseBright] = useState(false);
  const [jingleCount, setJingleCount] = useState(0);
  const [messageIdx, setMessageIdx] = useState(0);
  const [floatingNotes, setFloatingNotes] = useState<
    Array<{ key: number; symbol: string; leftPct: number }>
  >([]);
  const noteKeyRef = useRef(0);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const getAudioContext = useCallback((): AudioContext | null => {
    if (muted || typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, [muted]);

  const spawnNote = useCallback((symbol: string, leftPct: number) => {
    const key = ++noteKeyRef.current;
    setFloatingNotes((prev) => [...prev.slice(-8), { key, symbol, leftPct }]);
    setTimeout(() => {
      setFloatingNotes((prev) => prev.filter((item) => item.key !== key));
    }, 1100);
  }, []);

  const triggerBell = useCallback(
    (bellId: number, freq: number, note: string) => {
      setRingingBells((prev) => ({ ...prev, [bellId]: false }));
      requestAnimationFrame(() => {
        setRingingBells((prev) => ({ ...prev, [bellId]: true }));
      });
      setTimeout(() => {
        setRingingBells((prev) => ({ ...prev, [bellId]: false }));
      }, 800);

      setJingleCount((c) => c + 1);
      spawnNote(note, 22 + bellId * 28);

      const ctx = getAudioContext();
      if (ctx) {
        playBellTone(ctx, freq, 0, 0.55);
      }
    },
    [getAudioContext, spawnNote]
  );

  const fireFestiveConfetti = useCallback(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    confetti({
      particleCount: 42,
      spread: 65,
      origin: { y: 0.55 },
      colors: ["#B91C31", "#D6A84B", "#FFFFFF", "#16A34A"],
    });
  }, []);

  const handleSantaDash = useCallback(() => {
    setSleighDashing(false);
    requestAnimationFrame(() => setSleighDashing(true));
    setTimeout(() => setSleighDashing(false), 950);

    setNoseBright(true);
    setTimeout(() => setNoseBright(false), 1200);

    setJingleCount((c) => c + 1);
    setMessageIdx((idx) => (idx + 1) % FESTIVE_MESSAGES.length);
    spawnNote("🎅", 35);
    spawnNote("✨", 68);
    fireFestiveConfetti();

    const ctx = getAudioContext();
    if (ctx) {
      // Cheerful 3-note Jingle Bells motif (E5 - E5 - E5)
      playBellTone(ctx, 659.25, 0, 0.28);
      playBellTone(ctx, 659.25, 0.16, 0.28);
      playBellTone(ctx, 783.99, 0.34, 0.55);
    }
  }, [fireFestiveConfetti, getAudioContext, spawnNote]);

  const handleReindeerClick = useCallback(() => {
    setNoseBright(true);
    setTimeout(() => setNoseBright(false), 1300);
    setJingleCount((c) => c + 1);
    setMessageIdx(1);
    spawnNote("🦌", 64);
    spawnNote("🔔", 76);

    const ctx = getAudioContext();
    if (ctx) {
      playBellTone(ctx, 783.99, 0, 0.35);
      playBellTone(ctx, 1046.5, 0.14, 0.5);
    }
  }, [getAudioContext, spawnNote]);

  const handleRingAllBells = useCallback(() => {
    BELL_NOTES.forEach((bell, idx) => {
      setTimeout(() => {
        triggerBell(bell.id, bell.freq, bell.note);
      }, idx * 140);
    });
    setMessageIdx((idx) => (idx + 1) % FESTIVE_MESSAGES.length);
    fireFestiveConfetti();
  }, [fireFestiveConfetti, triggerBell]);

  return (
    <div className="relative rounded-3xl border border-[#D6A84B]/35 bg-gradient-to-b from-white/12 via-white/8 to-[#101827]/45 p-5 sm:p-6 backdrop-blur-md shadow-2xl overflow-hidden">
      {/* Subtle twinkling background stars */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <span className="absolute top-6 left-8 h-1.5 w-1.5 rounded-full bg-[#FDE68A] animate-twinkle" />
        <span
          className="absolute top-12 right-12 h-2 w-2 rounded-full bg-[#D6A84B] animate-twinkle"
          style={{ animationDelay: "0.7s" }}
        />
        <span
          className="absolute top-28 left-1/3 h-1.5 w-1.5 rounded-full bg-white/80 animate-twinkle"
          style={{ animationDelay: "1.3s" }}
        />
        <span
          className="absolute bottom-36 right-8 h-1.5 w-1.5 rounded-full bg-[#FDE68A] animate-twinkle"
          style={{ animationDelay: "1.9s" }}
        />
      </div>

      {/* Top Controls: Jingle Counter & Sound Toggle */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <Badge variant="gold" className="gap-1.5">
          <Bell className="h-3 w-3" />
          <span>
            {jingleCount === 0
              ? "Interactive Jingle Stage"
              : `${jingleCount} Jingle${jingleCount === 1 ? "" : "s"}`}
          </span>
        </Badge>

        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? "Unmute jingle bells" : "Mute jingle bells"}
          title={muted ? "Unmute jingle bells" : "Mute jingle bells"}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-gray-200 hover:bg-white/20 transition-colors cursor-pointer"
        >
          {muted ? (
            <>
              <VolumeX className="h-3.5 w-3.5 text-gray-300" />
              <span>Muted</span>
            </>
          ) : (
            <>
              <Volume2 className="h-3.5 w-3.5 text-[#FDE68A]" />
              <span>Sound On</span>
            </>
          )}
        </button>
      </div>

      {/* Interactive Hanging Jingle Bells Garland */}
      <div className="relative z-10 mt-3 flex items-start justify-center gap-5 sm:gap-7">
        {/* Garland curve */}
        <svg
          viewBox="0 0 280 28"
          className="pointer-events-none absolute -top-1 left-1/2 h-7 w-64 -translate-x-1/2"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 6 Q140 30 268 6"
            stroke="#15803D"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M12 6 Q140 30 268 6"
            stroke="#D6A84B"
            strokeWidth="1.5"
            strokeDasharray="5 7"
            strokeLinecap="round"
          />
        </svg>

        {BELL_NOTES.map((bell, idx) => {
          const isRinging = Boolean(ringingBells[bell.id]);
          return (
            <button
              key={bell.id}
              type="button"
              onClick={() => triggerBell(bell.id, bell.freq, bell.note)}
              aria-label={`Ring ${bell.label} jingle bell`}
              className={cn(
                "group relative mt-2 flex flex-col items-center cursor-pointer focus:outline-none",
                isRinging ? "animate-bell-ring" : "animate-bell-idle"
              )}
              style={{
                animationDelay: isRinging ? "0s" : `${idx * 0.45}s`,
              }}
            >
              <svg
                viewBox="0 0 48 52"
                className="h-11 w-11 drop-shadow-[0_4px_10px_rgba(214,168,75,0.45)] transition-transform duration-150 group-hover:scale-110"
                fill="none"
                aria-hidden="true"
              >
                {/* Red ribbon bow */}
                <circle cx="24" cy="7" r="4" fill="#B91C31" />
                <path
                  d="M24 7 L16 3 L18 10 Z M24 7 L32 3 L30 10 Z"
                  fill="#B91C31"
                />
                {/* Golden bell body */}
                <path
                  d="M12 34 C12 20 16 12 24 12 C32 12 36 20 36 34 L40 40 H8 L12 34 Z"
                  fill="url(#bellGoldGrad)"
                  stroke="#FDE68A"
                  strokeWidth="1.2"
                />
                {/* Bell clapper */}
                <circle cx="24" cy="43" r="4" fill="#B91C31" />
                {/* Shine */}
                <path
                  d="M18 18 C17 23 16 28 15 33"
                  stroke="#FFFFFF"
                  strokeOpacity="0.65"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <defs>
                  <linearGradient
                    id="bellGoldGrad"
                    x1="12"
                    y1="12"
                    x2="38"
                    y2="42"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#FDE68A" />
                    <stop offset="0.55" stopColor="#D6A84B" />
                    <stop offset="1" stopColor="#A16207" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#FDE68A]/90 group-hover:text-white">
                {bell.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Floating Musical Notes & Sparkles */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative z-20 h-0 w-full"
      >
        {floatingNotes.map((item) => (
          <span
            key={item.key}
            className="animate-note-float absolute -top-2 text-lg font-bold text-[#FDE68A] drop-shadow"
            style={{ left: `${item.leftPct}%` }}
          >
            {item.symbol}
          </span>
        ))}
      </div>

      {/* Interactive Santa & Reindeer Sleigh Stage */}
      <div className="relative z-10 mt-2 flex flex-col items-center">
        <div
          className={cn(
            "w-full max-w-[360px] transition-transform",
            sleighDashing ? "animate-sleigh-dash" : "animate-float-slow"
          )}
        >
          <svg
            viewBox="0 0 360 175"
            className="w-full h-auto drop-shadow-[0_12px_24px_rgba(0,0,0,0.35)]"
            fill="none"
            role="img"
            aria-label="Interactive Santa Claus and Reindeer sleigh"
          >
            {/* Snowy cloud trail */}
            <ellipse
              cx="178"
              cy="152"
              rx="145"
              ry="12"
              fill="#FFFFFF"
              fillOpacity="0.09"
            />

            {/* Golden harness reins connecting Reindeer to Sleigh */}
            <path
              d="M148 118 C178 124 205 110 228 96"
              stroke="#D6A84B"
              strokeWidth="2.5"
              strokeDasharray="4 3"
              strokeLinecap="round"
            />
            <path
              d="M150 124 C180 132 210 120 236 105"
              stroke="#FDE68A"
              strokeWidth="1.5"
              strokeLinecap="round"
            />

            {/* CLICKABLE SANTA & SLEIGH GROUP */}
            <g
              onClick={handleSantaDash}
              className="cursor-pointer group"
              role="button"
              tabIndex={0}
              aria-label="Click Santa to launch sleigh dash"
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleSantaDash();
                }
              }}
            >
              {/* Gift Sack behind Santa */}
              <path
                d="M42 78 C32 95 38 120 62 120 C80 120 86 100 76 80 Z"
                fill="#92400E"
              />
              <rect
                x="46"
                y="64"
                width="18"
                height="18"
                rx="3"
                fill="#16A34A"
                transform="rotate(-10 46 64)"
              />
              <rect
                x="53"
                y="63"
                width="4"
                height="18"
                fill="#FDE68A"
                transform="rotate(-10 53 63)"
              />
              <rect
                x="62"
                y="68"
                width="16"
                height="16"
                rx="3"
                fill="#D6A84B"
                transform="rotate(8 62 68)"
              />

              {/* Santa Torso */}
              <path
                d="M78 78 C78 65 112 65 112 78 L115 114 H75 Z"
                fill="#B91C31"
              />
              {/* Santa Belt */}
              <rect x="76" y="96" width="38" height="7" fill="#101827" />
              <rect
                x="90"
                y="95"
                width="10"
                height="9"
                rx="2"
                stroke="#D6A84B"
                strokeWidth="2"
                fill="none"
              />
              {/* Santa Waving Arm */}
              <path
                d="M110 80 C122 72 128 60 124 52"
                stroke="#B91C31"
                strokeWidth="10"
                strokeLinecap="round"
              />
              <circle cx="124" cy="50" r="5.5" fill="#FDE68A" />

              {/* Santa Face */}
              <circle cx="95" cy="55" r="14" fill="#FDBA74" />
              {/* Rosy cheeks */}
              <circle cx="89" cy="57" r="2.5" fill="#F87171" fillOpacity="0.65" />
              <circle cx="101" cy="57" r="2.5" fill="#F87171" fillOpacity="0.65" />
              {/* Eyes */}
              <circle cx="90" cy="53" r="1.7" fill="#101827" />
              <circle cx="100" cy="53" r="1.7" fill="#101827" />
              {/* Fluffy Beard */}
              <path
                d="M80 58 C80 76 110 76 110 58 C105 63 85 63 80 58 Z"
                fill="#FFFFFF"
              />
              {/* Santa Hat */}
              <path d="M79 47 C82 28 106 24 116 36 L109 47 Z" fill="#B91C31" />
              <rect x="78" y="44" width="34" height="7" rx="3.5" fill="#FFFFFF" />
              <circle cx="117" cy="36" r="4.5" fill="#FFFFFF" />

              {/* Sleigh Runners */}
              <path
                d="M28 140 C42 148 134 148 154 134 C159 130 158 122 150 122"
                stroke="#D6A84B"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <line
                x1="56"
                y1="126"
                x2="52"
                y2="142"
                stroke="#D6A84B"
                strokeWidth="3.5"
              />
              <line
                x1="122"
                y1="126"
                x2="126"
                y2="141"
                stroke="#D6A84B"
                strokeWidth="3.5"
              />

              {/* Sleigh Body */}
              <path
                d="M34 94 C34 122 50 130 88 130 H136 C148 130 156 116 146 102 C136 108 122 108 112 98 H46 C39 98 34 96 34 94 Z"
                fill="#B91C31"
                stroke="#D6A84B"
                strokeWidth="2.5"
              />
              {/* Gold sleigh trim */}
              <path
                d="M44 114 H138"
                stroke="#FDE68A"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray="6 5"
              />
            </g>

            {/* CLICKABLE REINDEER ("DEER") GROUP */}
            <g
              onClick={handleReindeerClick}
              className="cursor-pointer animate-reindeer-prance"
              style={{ transformOrigin: "265px 115px" }}
              role="button"
              tabIndex={0}
              aria-label="Click Reindeer to light Rudolph's nose and jingle"
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleReindeerClick();
                }
              }}
            >
              {/* Reindeer Legs */}
              <path
                d="M242 122 L232 146"
                stroke="#78350F"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
              <path
                d="M254 124 L250 148"
                stroke="#92400E"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
              <path
                d="M282 122 L292 144"
                stroke="#78350F"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
              <path
                d="M292 118 L306 138"
                stroke="#92400E"
                strokeWidth="5.5"
                strokeLinecap="round"
              />

              {/* Fluffy Tail */}
              <ellipse cx="226" cy="102" rx="6" ry="4" fill="#FDE68A" />

              {/* Reindeer Body */}
              <ellipse cx="265" cy="110" rx="34" ry="18" fill="#92400E" />
              <ellipse cx="268" cy="114" rx="22" ry="11" fill="#B45309" />

              {/* Neck & Head */}
              <path
                d="M286 102 L296 74 L310 78 L300 110 Z"
                fill="#92400E"
              />
              <ellipse cx="308" cy="75" rx="18" ry="13" fill="#B45309" />

              {/* Ears */}
              <ellipse
                cx="293"
                cy="64"
                rx="6"
                ry="3.5"
                fill="#78350F"
                transform="rotate(-28 293 64)"
              />

              {/* Antlers */}
              <path
                d="M298 63 L292 40 M294 50 L283 45 M296 46 L303 37"
                stroke="#FDE68A"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                d="M308 62 L314 38 M312 49 L322 44 M310 45 L304 36"
                stroke="#FDE68A"
                strokeWidth="3"
                strokeLinecap="round"
              />

              {/* Red Collar & Golden Jingle Bell */}
              <path
                d="M287 95 Q299 102 304 91"
                stroke="#B91C31"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <circle
                cx="301"
                cy="99"
                r="4.5"
                fill="#FDE68A"
                stroke="#A16207"
                strokeWidth="1"
              />

              {/* Reindeer Eye */}
              <circle cx="310" cy="71" r="2.2" fill="#101827" />
              <circle cx="310.8" cy="70.2" r="0.8" fill="#FFFFFF" />

              {/* Glowing Rudolph Red Nose */}
              <circle
                cx="326"
                cy="75"
                r={noseBright ? "12" : "8"}
                fill="#EF4444"
                fillOpacity={noseBright ? "0.45" : "0.22"}
              />
              <circle
                cx="326"
                cy="75"
                r="5"
                fill="#EF4444"
                stroke="#FCA5A5"
                strokeWidth="1.2"
              />
            </g>
          </svg>
        </div>

        {/* Interactive Speech Bubble */}
        <div className="mt-2 w-full rounded-xl border border-[#D6A84B]/25 bg-white/10 px-3.5 py-2 text-center text-xs font-medium text-[#FDE68A]">
          {FESTIVE_MESSAGES[messageIdx]}
        </div>

        {/* Interactive Action Buttons */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleRingAllBells}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#D6A84B] px-3.5 py-1.5 text-xs font-bold text-[#101827] shadow hover:bg-[#FDE68A] active:scale-95 transition-all cursor-pointer"
          >
            <Bell className="h-3.5 w-3.5" />
            <span>Ring Jingle Bells</span>
          </button>
          <button
            type="button"
            onClick={handleSantaDash}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20 active:scale-95 transition-all cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#FDE68A]" />
            <span>Dash Santa&apos;s Sleigh</span>
          </button>
        </div>

        {/* Countdown Timer */}
        <div className="mt-4 w-full">
          <CountdownTimer
            targetIso={countdownTargetIso}
            label={countdownLabel}
            completedText={countdownCompletedText}
            variant="dark"
          />
        </div>
      </div>
    </div>
  );
}
