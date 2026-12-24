import type { Metadata } from "next";
import { DocumentPage } from "@/components/orders/document-page";

export const metadata: Metadata = { title: "Production worksheet" };

export default function Page() {
  return <DocumentPage kind="production" />;
}
