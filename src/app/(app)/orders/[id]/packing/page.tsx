import type { Metadata } from "next";
import { DocumentPage } from "@/components/orders/document-page";

export const metadata: Metadata = { title: "Packing slips" };

export default function Page() {
  return <DocumentPage kind="packing" />;
}
