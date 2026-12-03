import { redirect } from "next/navigation";

export default function LegacyGiftsRedirect() {
  redirect("/my-gift");
}
