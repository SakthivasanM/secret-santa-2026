import Link from "next/link";
import { Snowfall } from "@/components/christmas/Snowfall";
import { SantaCrestLogo } from "@/components/christmas/ChristmasIllustrations";
import { Card, CardContent } from "@/components/ui/card";

interface AuthCardShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AuthCardShell({
  title,
  subtitle,
  children,
}: AuthCardShellProps) {
  return (
    <div className="relative min-h-dvh flex flex-col justify-center overflow-x-hidden bg-gradient-to-br from-[#101827] via-[#172136] to-[#2B1220] px-4 py-4 sm:py-6">
      <Snowfall count={18} />
      <div className="relative z-20 mx-auto w-full max-w-md space-y-3.5 sm:space-y-4">
        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-3 group focus:outline-none"
          >
            <SantaCrestLogo className="h-9 w-9 sm:h-10 sm:w-10 transition-transform group-hover:scale-105" />
            <div className="text-left">
              <p className="text-base sm:text-lg font-bold text-white leading-tight">
                Kryptos Secret Santa 2026
              </p>
              <p className="text-xs text-[#D6A84B]">
                Kryptos Company Portal
              </p>
            </div>
          </Link>
        </div>

        <Card className="border-[#D6A84B]/30 bg-white shadow-2xl">
          <CardContent className="p-5 sm:p-6">
            <div className="mb-4 space-y-0.5">
              <h1
                className="text-2xl font-bold text-[#101827]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {title}
              </h1>
              <p className="text-xs sm:text-sm text-[#4B5563]">{subtitle}</p>
            </div>
            {children}
          </CardContent>
        </Card>

        <p className="text-center text-xs text-gray-400">
          Private &amp; Secure Kryptos Team Portal
        </p>
      </div>
    </div>
  );
}
