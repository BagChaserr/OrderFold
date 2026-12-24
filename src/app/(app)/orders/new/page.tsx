import type { Metadata } from "next";
import { NewOrder } from "@/components/import/new-order";

export const metadata: Metadata = { title: "New order", robots: { index: false } };

export default async function Page({ searchParams }: PageProps<"/orders/new">) {
  const { sample } = await searchParams;
  return <NewOrder sampleId={typeof sample === "string" ? sample : undefined} />;
}
