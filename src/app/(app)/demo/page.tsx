import type { Metadata } from "next";
import { DemoPage } from "@/components/app/demo-page";

export const metadata: Metadata = {
  title: "Sample apparel orders",
  description:
    "Open a made-up spirit wear, team uniform, fraternity or corporate order and turn it into production documents. No account needed.",
  alternates: { canonical: "/demo" },
};

export default function Page() {
  return <DemoPage />;
}
