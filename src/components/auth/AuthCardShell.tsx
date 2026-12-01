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
    <div className="relative min-h-screen flex flex-col justify-center bg-gradient-to-br from-[#101827] via-[#172136] to-[#2B1220] px-4 py-12">
      <Snowfall count={18} />
      <div className="relative z-20 mx-auto w-full max-w-md space-y-6">
        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-3 group focus:outline-none"
          >
            <SantaCrestLogo className="h-11 w-11 transition-transform group-hover:scale-105" />
            <div className="text-left">
              <p className="text-lg font-bold text-white leading-tight">
                Secret Santa 2026
              </p>
              <p className="text-xs text-[#D6A84B]">
                Development Team Portal
              </p>
            </div>
          </Link>
        </div>

        <Card className="border-[#D6A84B]/30 bg-white shadow-2xl">
          <CardContent className="p-6 sm:p-8">
            <div className="mb-6 space-y-1">
              <h1
                className="text-2xl font-bold text-[#101827]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {title}
              </h1>
              <p className="text-sm text-[#4B5563]">{subtitle}</p>
            </div>
            {children}
          </CardContent>
        </Card>

        <p className="text-center text-xs text-gray-400">
          Protected by Supabase Auth &amp; Row Level Security
        </p>
      </div>
    </div>
  );
}
