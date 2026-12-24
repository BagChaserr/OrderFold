import type { Metadata } from "next";
import { ConfirmForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Confirm your email" };

export default function Page() {
  return <ConfirmForm />;
}
