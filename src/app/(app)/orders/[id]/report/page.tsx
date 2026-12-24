import type { Metadata } from "next";
import { DocumentPage } from "@/components/orders/document-page";

export const metadata: Metadata = { title: "Discrepancy report" };

export default function Page() {
  return <DocumentPage kind="discrepancy" />;
}
