"use client";

import { useMemo, useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

function getClientSnowSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function Snowfall({ count = 28 }: { count?: number }) {
  const shouldRender = useSyncExternalStore(
    emptySubscribe,
    getClientSnowSnapshot,
    () => false
  );

  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, idx) => ({
        id: idx,
        left: `${((idx * 37) % 98) + 1}%`,
        size: 3 + (idx % 4) * 1.5,
        duration: `${9 + (idx % 7) * 2.2}s`,
        delay: `${-((idx * 1.3) % 10)}s`,
        opacity: 0.25 + (idx % 5) * 0.12,
      })),
    [count]
  );

  if (!shouldRender || flakes.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
    >
      {flakes.map((flake) => (
        <span
          key={flake.id}
          className="animate-snowfall absolute -top-4 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.8)]"
          style={{
            left: flake.left,
            width: `${flake.size}px`,
            height: `${flake.size}px`,
            animationDuration: flake.duration,
            animationDelay: flake.delay,
            opacity: flake.opacity,
          }}
        />
      ))}
    </div>
  );
}
