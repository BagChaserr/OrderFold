import type { Metadata } from "next";
import { AccountSettings } from "@/components/app/account-settings";

export const metadata: Metadata = { title: "Account and data" };

export default function Page() {
  return <AccountSettings />;
}
