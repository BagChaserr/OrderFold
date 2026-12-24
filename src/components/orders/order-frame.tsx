"use client";

import { Check, CloudOff, Loader2, Pencil, Undo2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";
import { Breadcrumbs } from "@/components/app/shell";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { Badge, EmptyState, Notice, Skeleton } from "@/components/ui/misc";
import { formatDate, STATUS_LABELS } from "@/core/documents/build";
import { reviewStatus } from "@/core/order";
import type { Order, OrderStatus } from "@/core/types";
import { useAccount } from "@/lib/account";
import { OrderProvider, useOrder } from "@/lib/order-context";
import { useCheckoutReturn } from "@/lib/use-checkout-return";
import { useAsync } from "@/lib/use-async";
import { cn, plural } from "@/lib/utils";
import { ExportButton } from "./export-dialog";

export function OrderFrame({ id, children }: { id: string; children: ReactNode }) {
  const { repository, loading, account, refresh } = useAccount();
  const unlocked = account.passes.includes(id);
  const returned = useCheckoutReturn(unlocked, refresh);
  const load = useCallback(() => repository.getOrder(id), [repository, id]);
  const { data, error, loading: pending, reload } = useAsync<Order | null>(load, !loading);

  if (error) {
    return (
      <Notice
        tone="error"
        role="alert"
        title="This order didn't load"
        action={
          <Button size="sm" variant="outline" onClick={reload}>
            Try again
          </Button>
        }
      >
        {error}
      </Notice>
    );
  }
  if (pending) {
    return (
      <div role="status" aria-label="Loading order">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="mt-6 h-10 w-full" />
        <Skeleton className="mt-6 h-80 w-full" />
      </div>
    );
  }
  if (!data) {
    return (
      <EmptyState
        title="Order not found"
        action={
          <Button asChild>
            <Link href="/orders">All orders</Link>
          </Button>
        }
      >
        It may have been deleted, or it was saved in a different browser or account.
      </EmptyState>
    );
  }
  return (
    <OrderProvider key={data.id} initial={data}>
      {returned && (
        <Notice
          tone={unlocked ? "success" : "accent"}
          role="status"
          className="mb-5"
          title={unlocked ? "This order is unlocked" : "Confirming your payment"}
        >
          {unlocked
            ? "Every document and format is ready to export."
            : "This usually takes a few seconds."}
        </Notice>
      )}
      <Header />
      {children}
    </OrderProvider>
  );
}

const TABS = [
  { path: "", label: "Review" },
  { path: "/summary", label: "Summary" },
  { path: "/purchasing", label: "Purchasing" },
  { path: "/production", label: "Production" },
  { path: "/packing", label: "Packing slips" },
  { path: "/labels", label: "Labels" },
  { path: "/personalization", label: "Names & numbers" },
  { path: "/report", label: "Report" },
];

/** Statuses a person sets by hand. The review statuses follow from the data. */
const WORKFLOW: OrderStatus[] = ["ready", "in-production", "packing", "completed", "archived"];

function SaveIndicator() {
  const { saveState, retrySave } = useOrder();
  if (saveState === "error") {
    return (
      <button
        type="button"
        onClick={retrySave}
        className="text-destructive inline-flex items-center gap-1.5 text-[13px] underline underline-offset-2"
      >
        <CloudOff className="size-3.5" aria-hidden /> Not saved. Try again
      </button>
    );
  }
  return (
    <span
      className="text-muted-foreground inline-flex items-center gap-1.5 text-[13px]"
      role="status"
    >
      {saveState === "saved" ? (
        <Check className="size-3.5" aria-hidden />
      ) : (
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
      )}
      {saveState === "saved" ? "Saved" : "Saving"}
    </span>
  );
}

function Header() {
  const { order, review, counts, update, undo, canUndo, saveError, saveUpgrade } = useOrder();
  const pathname = usePathname();
  const base = `/orders/${order.id}`;
  const [editing, setEditing] = useState(false);
  const open = review.errors.length + review.openWarnings.length;
  const facts = [
    plural(counts.expected, "garment"),
    order.customer,
    order.dueDate ? `due ${formatDate(order.dueDate)}` : "",
  ].filter(Boolean);

  return (
    <>
      <Breadcrumbs items={[{ label: "Orders", href: "/orders" }, { label: order.name }]} />
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">
              {order.name}
            </h1>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Edit order details"
              onClick={() => setEditing(true)}
            >
              <Pencil />
            </Button>
            {order.isSample && <Badge tone="accent">Sample data</Badge>}
          </div>
          <p className="text-muted-foreground mt-1 text-sm">{facts.join(", ")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SaveIndicator />
          <Button variant="outline" onClick={undo} disabled={!canUndo}>
            <Undo2 /> Undo
          </Button>
          {order.finalizedAt ? (
            <Select
              aria-label="Order status"
              wrapperClassName="w-40"
              value={order.status}
              onChange={(event) => {
                const status = event.target.value as OrderStatus;
                update((current) => ({ ...current, status }));
              }}
            >
              {WORKFLOW.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </Select>
          ) : order.status === "archived" ? (
            <Button
              variant="outline"
              onClick={() => update((current) => ({ ...current, status: reviewStatus(current) }))}
            >
              Restore from archive
            </Button>
          ) : (
            <Badge tone={open > 0 ? "warning" : "neutral"} className="h-9 px-3 text-sm">
              {STATUS_LABELS[open > 0 ? "needs-review" : order.status]}
            </Badge>
          )}
          <ExportButton />
        </div>
      </div>
      {saveUpgrade ? (
        <div className="mt-4">
          <UpgradePrompt info={saveUpgrade} orderId={order.id} />
        </div>
      ) : (
        saveError && (
          <Notice tone="error" role="alert" className="mt-4" title="Your last change isn't saved">
            {saveError}
          </Notice>
        )
      )}
      <nav
        aria-label="Order documents"
        className="relative mt-5 mb-6 flex gap-1 overflow-x-auto border-b"
      >
        {TABS.map((tab) => {
          const active = pathname === `${base}${tab.path}`;
          return (
            <Link
              key={tab.path}
              href={`${base}${tab.path}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "text-muted-foreground hover:text-foreground -mb-px flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2.5 text-sm whitespace-nowrap",
                active && "border-primary text-foreground font-medium",
              )}
            >
              {tab.label}
              {tab.path === "" && open > 0 && (
                <span
                  className={cn(
                    "tabular rounded-sm px-1.5 text-xs font-medium",
                    review.errors.length > 0
                      ? "bg-destructive-soft text-destructive"
                      : "bg-warning-soft text-warning",
                  )}
                >
                  {open}
                  <span className="sr-only"> to review</span>
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      {editing && <DetailsDialog onClose={() => setEditing(false)} />}
    </>
  );
}

function DetailsDialog({ onClose }: { onClose: () => void }) {
  const { order, update } = useOrder();
  const [values, setValues] = useState({
    name: order.name,
    customer: order.customer,
    orderDate: order.orderDate,
    dueDate: order.dueDate,
  });
  const set = (key: keyof typeof values) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));
  const save = () => {
    if (!values.name.trim()) return;
    update((current) => ({
      ...current,
      ...values,
      name: values.name.trim(),
      customer: values.customer.trim(),
    }));
    onClose();
  };
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="Order details"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="order-details">
            Save details
          </Button>
        </>
      }
    >
      <form
        id="order-details"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Field label="Order name" error={values.name.trim() ? undefined : "Give the order a name."}>
          {(props) => (
            <Input {...props} value={values.name} onChange={set("name")} maxLength={200} />
          )}
        </Field>
        <Field label="Customer or organization">
          {(props) => (
            <Input {...props} value={values.customer} onChange={set("customer")} maxLength={200} />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Order date">
            {(props) => (
              <Input {...props} type="date" value={values.orderDate} onChange={set("orderDate")} />
            )}
          </Field>
          <Field label="Due date">
            {(props) => (
              <Input {...props} type="date" value={values.dueDate} onChange={set("dueDate")} />
            )}
          </Field>
        </div>
      </form>
    </Dialog>
  );
}
