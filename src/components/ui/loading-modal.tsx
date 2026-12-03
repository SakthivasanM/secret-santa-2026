"use client";

import { createPortal } from "react-dom";
import { useFormStatus } from "react-dom";
import { Loader2, Sparkles } from "lucide-react";

interface LoadingModalProps {
  open: boolean;
  title?: string;
  description?: string;
}

export function LoadingModal({
  open,
  title = "Processing Request...",
  description = "Please wait while we securely save your changes.",
}: LoadingModalProps) {
  if (!open || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#101827]/65 backdrop-blur-xs p-4 animate-in fade-in duration-150"
    >
      <div
        role="status"
        aria-live="polite"
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-[#D6A84B]/45 bg-white shadow-[0_24px_60px_-12px_rgba(16,24,39,0.45)]"
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-[#B91C31] via-[#D6A84B] to-[#101827]" />

        <div className="p-6 text-center space-y-4">
          <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full border-4 border-[#D6A84B]/25 border-t-[#B91C31] animate-spin"
            />
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#101827] text-[#D6A84B] shadow-inner">
              <Sparkles className="h-5 w-5" />
            </div>
          </div>

          <div className="space-y-1.5">
            <h3
              className="text-lg font-bold text-[#101827]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {title}
            </h3>
            <p className="text-xs leading-relaxed text-[#4B5563]">
              {description}
            </p>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-[#D6A84B]/30 bg-[#F3F4F6] px-3 py-1 text-[11px] font-semibold text-[#101827]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B91C31]" />
            <span>Kryptos Secret Santa 2026</span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function FormPendingModal({
  title,
  description,
}: Omit<LoadingModalProps, "open">) {
  const { pending } = useFormStatus();
  return <LoadingModal open={pending} title={title} description={description} />;
}
