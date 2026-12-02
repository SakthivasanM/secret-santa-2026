"use client";

import { useActionState, useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { updateProfileAction } from "@/lib/actions/participant";
import type { SimpleActionResult } from "@/lib/actions/admin";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { LoadingModal } from "@/components/ui/loading-modal";
import { getAvatarUrl, getInitials } from "@/lib/utils";
import type { Profile } from "@/lib/types/database";

const initialState: SimpleActionResult = { ok: false };

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, formAction, isPending] = useActionState(
    updateProfileAction,
    initialState
  );
  const [displayName, setDisplayName] = useState(profile.display_name ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url ?? "");

  useEffect(() => {
    if (state.error) toast.error(state.error);
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  return (
    <Card>
      <LoadingModal
        open={isPending}
        title="Saving Your Profile..."
        description="Updating your display name, team details, and gift wishlist."
      />
      <CardHeader>
        <CardTitle>Your Christmas Profile &amp; Wishlist</CardTitle>
        <CardDescription>
          Help your Secret Santa choose a thoughtful ₹300–₹500 gift by sharing
          your interests and wishlist!
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="displayName">Full Name</Label>
              <Input
                id="displayName"
                name="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Enter your full name"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="department">Team / Role</Label>
              <Input
                id="department"
                name="department"
                defaultValue={profile.department ?? "Engineering"}
                placeholder="Frontend / Backend / QA / DevOps"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="wishlist">Wishlist Ideas (₹300–₹500)</Label>
            <Textarea
              id="wishlist"
              name="wishlist"
              defaultValue={profile.wishlist ?? ""}
              placeholder="Desk plants, funny dev mug, artisanal coffee, dark chocolate, sticky notes, keyboard keycaps..."
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="giftPreferences">
              Interests, Dietary Notes &amp; Dislikes
            </Label>
            <Textarea
              id="giftPreferences"
              name="giftPreferences"
              defaultValue={profile.gift_preferences ?? ""}
              placeholder="Love filter coffee and tech stickers; allergic to peanuts; prefer dark colors."
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="avatarUrl">Avatar Image URL (Optional)</Label>
            <div className="flex items-center gap-3">
              <Avatar className="h-12 w-12 shrink-0">
                <AvatarImage
                  src={getAvatarUrl(avatarUrl, displayName)}
                  alt={displayName || "Profile avatar"}
                />
                <AvatarFallback>
                  {getInitials(displayName || profile.display_name)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 space-y-1">
                <Input
                  id="avatarUrl"
                  name="avatarUrl"
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder={`https://api.dicebear.com/11.x/bears/svg?seed=${encodeURIComponent(displayName.trim() || "Secret Santa")}`}
                />
                <p className="text-[11px] text-[#4B5563]">
                  Leave blank to automatically use your DiceBear Bear avatar generated from your full name.
                </p>
              </div>
            </div>
          </div>

          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save Profile
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
