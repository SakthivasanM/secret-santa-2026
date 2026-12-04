import Link from "next/link";
import { Sparkles, LogIn, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SantaCrestLogo } from "@/components/christmas/ChristmasIllustrations";

export function PublicNavbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#101827]/95 text-white backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3.5 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 sm:gap-3 group min-w-0">
          <SantaCrestLogo className="shrink-0 transition-transform duration-300 group-hover:scale-105" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="truncate text-sm font-bold tracking-tight text-white sm:text-base">
                Kryptos Secret Santa
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#D6A84B]/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#D6A84B]">
                <Sparkles className="h-2.5 w-2.5" />
                2026
              </span>
            </div>
            <p className="text-[11px] text-gray-400 hidden sm:block">
              Kryptos Christmas Gift Exchange Portal
            </p>
          </div>
        </Link>

        <nav className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="px-2.5 sm:px-3 text-gray-200 hover:bg-white/10 hover:text-white"
          >
            <Link href="/login">
              <LogIn className="h-4 w-4" />
              <span>Sign In</span>
            </Link>
          </Button>
          <Button asChild variant="gold" size="sm" className="px-2.5 sm:px-3">
            <Link href="/register">
              <UserPlus className="h-4 w-4" />
              <span>Join Game</span>
            </Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}
