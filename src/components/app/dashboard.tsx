"use client";

import { CalendarClock, Download, FileSpreadsheet, Plus, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice, PageHeader, Skeleton } from "@/components/ui/misc";
import { StatusBadge } from "@/components/orders/status-badge";
import { useProfile } from "@/components/orders/export-dialog";
import { formatDate } from "@/core/documents/build";
import { DOC_INFO } from "@/core/documents/types";
import { today } from "@/core/order";
import { useAccount } from "@/lib/account";
import { exportOrder } from "@/lib/export-order";
import type { ExportRecord, OrderListItem } from "@/lib/store";
import { unsyncedOrders } from "@/lib/store";
import { localRepository } from "@/lib/store/local";
import { useAsync } from "@/lib/use-async";
import { cn, formatNumber, plural } from "@/lib/utils";

const DONE = ["completed", "archived"];

export function Dashboard() {
  const { repository, loading, account } = useAccount();
  const load = useCallback(async () => {
    const [orders, exports] = await Promise.all([
      repository.listOrders(),
      repository.listExports(),
    ]);
    return { orders, exports };
  }, [repository]);
  const { data, error, reload } = useAsync(load, !loading);

  const view = useMemo(() => {
    const real = (data?.orders ?? []).filter((order) => !order.isSample);
    const current = real.filter((order) => !DONE.includes(order.status));
    return {
      real,
      samples: (data?.orders ?? []).filter((order) => order.isSample),
      attention: current.filter((order) => order.openIssues > 0),
      due: current
        .filter((order) => order.dueDate)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 6),
      stats: [
        { label: "Orders", value: real.length, href: "/orders" },
        {
          label: "Garments",
          value: real.reduce((sum, order) => sum + order.garments, 0),
          href: "/orders",
        },
        {
          label: "In production",
          value: real.filter((order) => order.status === "in-production").length,
          href: "/orders",
        },
        {
          label: "Need attention",
          value: current.filter((order) => order.openIssues > 0).length,
          href: "/orders",
        },
      ],
    };
  }, [data]);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Dashboard"
        actions={
          <Button asChild>
            <Link href="/orders/new">
              <Plus /> New order
            </Link>
          </Button>
        }
      />
      {error && (
        <Notice
          tone="error"
          role="alert"
          title="Your dashboard didn't load"
          action={
            <Button size="sm" variant="outline" onClick={reload}>
              Try again
            </Button>
          }
        >
          {error}
        </Notice>
      )}
      {!data && !error && (
        <div role="status" aria-label="Loading dashboard" className="space-y-4">
          <Skeleton className="h-20" />
          <Skeleton className="h-72" />
        </div>
      )}
      {data && (
        <div className="space-y-8">
          {account.signedIn && <MoveOrders onMoved={reload} />}
          {view.real.length === 0 ? (
            <div className="rounded-lg border">
              <EmptyState
                icon={<FileSpreadsheet />}
                title="Start with the spreadsheet you already have"
                action={
                  <>
                    <Button asChild>
                      <Link href="/orders/new">Upload a spreadsheet</Link>
                    </Button>
                    <Button asChild variant="outline">
                      <Link href="/demo">Try a sample order</Link>
                    </Button>
                  </>
                }
              >
                Confirm the columns, fix what OrderFold flags, then download your production
                documents.
              </EmptyState>
            </div>
          ) : (
            <>
              <dl className="divide-border grid grid-cols-2 rounded-lg border sm:grid-cols-4 sm:divide-x">
                {view.stats.map((stat) => (
                  <div key={stat.label} className="px-4 py-3.5">
                    <dt className="text-muted-foreground text-[13px]">{stat.label}</dt>
                    <dd className="tabular mt-0.5 text-2xl font-semibold">
                      {formatNumber(stat.value)}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                <OrderList title="Recent orders" orders={view.real.slice(0, 8)} more />
                <div className="space-y-8">
                  <section aria-labelledby="due-heading">
                    <h2 id="due-heading" className="mb-2 font-semibold">
                      Due next
                    </h2>
                    {view.due.length === 0 ? (
                      <p className="text-muted-foreground text-sm">
                        No open order has a due date. Add one from the pencil beside an order&apos;s
                        name.
                      </p>
                    ) : (
                      <ul className="divide-y rounded-lg border">
                        {view.due.map((order) => {
                          const late = order.dueDate < today();
                          return (
                            <li
                              key={order.id}
                              className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                            >
                              <Link
                                href={`/orders/${order.id}`}
                                className="min-w-0 truncate font-medium hover:underline"
                              >
                                {order.name}
                              </Link>
                              <span
                                className={cn(
                                  "flex shrink-0 items-center gap-1.5 text-[13px]",
                                  late ? "text-destructive font-medium" : "text-muted-foreground",
                                )}
                              >
                                <CalendarClock className="size-3.5" aria-hidden />
                                {late ? "Overdue, " : ""}
                                {formatDate(order.dueDate)}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                  <RecentExports records={data.exports.slice(0, 6)} />
                </div>
              </div>
            </>
          )}
          {view.samples.length > 0 && (
            <section aria-label="Sample workspace" className="bg-panel rounded-lg p-4">
              <OrderList title="Sample workspace" orders={view.samples} />
              <p className="text-muted-foreground mt-2 text-[13px]">
                Made-up data for trying things out. It isn&apos;t counted above and stays in this
                browser.
              </p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function OrderList({
  title,
  orders,
  more,
}: {
  title: string;
  orders: OrderListItem[];
  more?: boolean;
}) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="font-semibold">{title}</h2>
        {more && (
          <Link href="/orders" className="text-primary text-sm hover:underline">
            All orders
          </Link>
        )}
      </div>
      <ul className="bg-background divide-y rounded-lg border">
        {orders.map((order) => (
          <li
            key={order.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-3"
          >
            <div className="min-w-0">
              <Link
                href={`/orders/${order.id}`}
                className="block truncate text-sm font-medium hover:underline"
              >
                {order.name}
              </Link>
              <p className="text-muted-foreground truncate text-[13px]">
                {[
                  order.customer,
                  plural(order.garments, "garment"),
                  order.openIssues > 0 ? `${order.openIssues} to review` : "",
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>
            <StatusBadge status={order.status} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function RecentExports({ records }: { records: ExportRecord[] }) {
  const { repository, account, refresh } = useAccount();
  const branding = useProfile(null);
  const [busy, setBusy] = useState<string | null>(null);
  const again = async (record: ExportRecord) => {
    setBusy(record.id);
    try {
      const order = await repository.getOrder(record.orderId);
      if (!order) throw new Error("That order was deleted, so its documents can't be made again.");
      if (!order.finalizedAt && record.kind !== "discrepancy")
        throw new Error("This order changed since the export. Open it and approve it first.");
      await exportOrder({
        order,
        kind: record.kind,
        format: record.format,
        options: record.options,
        branding,
        repository,
        signedIn: account.signedIn,
      });
      if (order.updatedAt > record.createdAt)
        toast.warning(
          "Download started. The order changed since that export, so this copy has the current data.",
        );
      else toast.success("Download started");
      void refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The download failed. Try again.");
    } finally {
      setBusy(null);
    }
  };
  if (records.length === 0) return null;
  return (
    <section aria-labelledby="exports-heading">
      <h2 id="exports-heading" className="mb-2 font-semibold">
        Recent exports
      </h2>
      <ul className="divide-y rounded-lg border">
        {records.map((record) => (
          <li
            key={record.id}
            className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
          >
            <div className="min-w-0">
              <p className="truncate">
                {record.kind === "all" ? "All documents" : DOC_INFO[record.kind].title} (
                {record.format.toUpperCase()})
              </p>
              <p className="text-muted-foreground truncate text-[13px]">
                {record.orderName},{" "}
                {new Date(record.createdAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Download ${record.orderName} again`}
              loading={busy === record.id}
              onClick={() => void again(record)}
            >
              {busy !== record.id && <Download />}
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground mt-2 text-[13px]">
        Files aren&apos;t stored. Downloading again rebuilds them from the order.
      </p>
    </section>
  );
}

/** Orders made before signing in stay in the browser until the user moves them. */
function MoveOrders({ onMoved }: { onMoved: () => void }) {
  const { repository, refresh } = useAccount();
  const { data, reload } = useAsync(unsyncedOrders);
  const [busy, setBusy] = useState(false);
  if (!data || data.length === 0) return null;
  const move = async () => {
    setBusy(true);
    try {
      for (const order of data) {
        await repository.saveOrder(order);
        await localRepository.deleteOrder(order.id);
      }
      toast.success(`${plural(data.length, "order")} moved to your account`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Some orders weren't moved. Try again.");
    } finally {
      setBusy(false);
      reload();
      onMoved();
      void refresh();
    }
  };
  return (
    <Notice
      tone="accent"
      title={`${plural(data.length, "order is", "orders are")} saved only in this browser`}
      action={
        <Button size="sm" onClick={() => void move()} loading={busy}>
          {!busy && <RotateCcw />} Move to my account
        </Button>
      }
    >
      Move {data.length === 1 ? "it" : "them"} to open {data.length === 1 ? "it" : "them"} from any
      computer.
    </Notice>
  );
}
