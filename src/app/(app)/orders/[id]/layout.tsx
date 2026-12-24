import type { Metadata } from "next";
import { OrderFrame } from "@/components/orders/order-frame";

export const metadata: Metadata = { title: "Order" };

export default async function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <OrderFrame id={id}>{children}</OrderFrame>;
}
