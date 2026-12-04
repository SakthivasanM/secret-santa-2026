"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export interface SectionTabItem {
  href: string;
  label: string;
}

export function SectionTabs({ tabs }: { tabs: SectionTabItem[] }) {
  const pathname = usePathname();

  return (
    <div className="inline-flex w-full sm:w-auto flex-wrap gap-1.5 rounded-2xl border border-[#101827]/10 bg-white p-1.5 shadow-xs">
      {tabs.map((tab) => {
        const active =
          pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "rounded-xl px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm",
              active
                ? "bg-[#101827] text-white shadow-xs"
                : "text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#101827]"
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
