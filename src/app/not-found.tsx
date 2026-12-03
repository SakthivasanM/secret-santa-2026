import Link from "next/link";
import { Snowfall } from "@/components/christmas/Snowfall";
import { SantaCrestLogo } from "@/components/christmas/ChristmasIllustrations";
import { ErrorStateCard } from "@/components/layout/ErrorStateCard";

export default function NotFound() {
  return (
    <div className="relative min-h-dvh flex flex-col justify-center overflow-x-hidden bg-gradient-to-br from-[#101827] via-[#172136] to-[#2B1220] px-4 py-8">
      <Snowfall count={18} />
      <div className="relative z-20 mx-auto w-full max-w-lg space-y-5">
        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-3 group focus:outline-none"
          >
            <SantaCrestLogo className="h-10 w-10 transition-transform group-hover:scale-105" />
            <div className="text-left">
              <p className="text-base font-bold text-white leading-tight">
                Kryptos Secret Santa 2026
              </p>
              <p className="text-xs text-[#D6A84B]">
                Kryptos Company Portal
              </p>
            </div>
          </Link>
        </div>

        <ErrorStateCard
          variant="not-found"
          badgeText="404 • Page Not Found"
          title="Lost in the North Pole?"
          description="We could not find the page you were looking for. The link may be misspelled or the route does not exist."
          primaryHref="/dashboard"
          primaryLabel="Go to Dashboard"
        />
      </div>
    </div>
  );
}
