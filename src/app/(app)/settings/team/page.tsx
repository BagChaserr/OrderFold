import type { Metadata } from "next";
import { SignedIn } from "@/components/app/settings";
import { TeamSettings } from "@/components/app/team-settings";

export const metadata: Metadata = { title: "Team" };

export default function Page() {
  return (
    <SignedIn what="manage your team">
      <TeamSettings />
    </SignedIn>
  );
}
