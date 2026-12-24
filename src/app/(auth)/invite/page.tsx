import type { Metadata } from "next";
import { InviteForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Join a team" };

export default function Page() {
  return <InviteForm />;
}
