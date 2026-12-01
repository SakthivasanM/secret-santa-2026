import Link from "next/link";
import { LucideIcon, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionHref,
}: EmptyStateProps) {
  return (
    <Card className="relative overflow-hidden border-dashed border-[#D6A84B]/50 bg-white/90 animate-fade-up">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-[#D6A84B]/10 blur-2xl"
      />
      <CardContent className="relative flex flex-col items-center justify-center px-6 py-14 text-center">
        <div className="relative mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D6A84B]/30 bg-gradient-to-br from-[#B91C31]/10 to-[#D6A84B]/15 text-[#B91C31] shadow-xs">
          <Icon className="h-7 w-7" />
          <Sparkles className="absolute -right-1.5 -top-1.5 h-4 w-4 text-[#D6A84B]" />
        </div>
        <h3
          className="text-xl font-bold text-[#101827]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {title}
        </h3>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-[#4B5563]">
          {description}
        </p>
        {actionLabel && actionHref ? (
          <Button asChild className="mt-6" size="default">
            <Link href={actionHref}>{actionLabel}</Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
