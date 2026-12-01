import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAuthenticatedUser } from "@/lib/auth";
import { ProfileForm } from "@/components/participant/ProfileForm";
import { DashboardSkeleton } from "@/components/layout/LoadingCards";

export const metadata: Metadata = {
  title: "My Profile",
};

async function ProfileContent() {
  const auth = await requireAuthenticatedUser();
  return (
    <div className="space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-[#101827] sm:text-3xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          My Profile &amp; Wishlist
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Role: <strong className="uppercase">{auth.profile.role}</strong> •{" "}
          {auth.email}
        </p>
      </div>
      <ProfileForm profile={auth.profile} />
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ProfileContent />
    </Suspense>
  );
}
