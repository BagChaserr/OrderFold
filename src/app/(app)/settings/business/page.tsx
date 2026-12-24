import type { Metadata } from "next";
import { BusinessSettings } from "@/components/app/business-settings";

export const metadata: Metadata = { title: "Business details" };

export default function Page() {
  return <BusinessSettings />;
}
