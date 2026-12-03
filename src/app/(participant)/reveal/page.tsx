import { redirect } from "next/navigation";

export default function LegacyRevealRedirect() {
  redirect("/my-secret-santa");
}
