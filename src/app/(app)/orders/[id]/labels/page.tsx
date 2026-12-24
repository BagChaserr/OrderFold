import type { Metadata } from "next";
import { DocumentPage } from "@/components/orders/document-page";

export const metadata: Metadata = { title: "Bag labels" };

export default function Page() {
  return <DocumentPage kind="labels" />;
}
