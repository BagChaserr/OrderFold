import type { Metadata } from "next";
import { TemplatesPage } from "@/components/app/templates-page";

export const metadata: Metadata = { title: "Import templates" };

export default function Page() {
  return <TemplatesPage />;
}
