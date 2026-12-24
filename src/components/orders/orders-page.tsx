"use client";

import {
  createColumnHelper,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Copy,
  FileSpreadsheet,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { Badge, EmptyState, Notice, PageHeader, Skeleton } from "@/components/ui/misc";
import { formatDate, STATUS_LABELS } from "@/core/documents/build";
import { duplicateOrder } from "@/core/order";
import { compareText } from "@/core/normalize/text";
import type { OrderStatus } from "@/core/types";
import { useAccount } from "@/lib/account";
import type { OrderListItem } from "@/lib/store";
import { useAsync } from "@/lib/use-async";
import { cn, plural } from "@/lib/utils";
import { StatusBadge } from "./status-badge";

const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
});
const helper = createColumnHelper<typeof features, OrderListItem>();
/** An order without a due date sorts as if it were due far in the future. */
const dueKey = (order: OrderListItem) => order.dueDate || "9999-99-99";
const byText =
  (read: (order: OrderListItem) => string) =>
  (a: { original: OrderListItem }, b: { original: OrderListItem }) =>
    read(a.original).localeCompare(read(b.original));
const columns = helper.columns([
  helper.accessor("name", {
    header: "Order",
    sortFn: (a, b) => compareText(a.original.name, b.original.name),
  }),
  helper.accessor("customer", {
    header: "Customer",
    sortFn: (a, b) => compareText(a.original.customer, b.original.customer),
  }),
  helper.accessor("status", {
    header: "Status",
    sortFn: byText((order) => STATUS_LABELS[order.status]),
  }),
  helper.accessor("garments", {
    header: "Garments",
    sortFn: (a, b) => a.original.garments - b.original.garments,
  }),
  helper.accessor(dueKey, { id: "due", header: "Due", sortFn: byText(dueKey) }),
  helper.accessor("updatedAt", { header: "Updated", sortFn: byText((order) => order.updatedAt) }),
]);

const FILTERS: { id: string; label: string; test: (order: OrderListItem) => boolean }[] = [
  { id: "active", label: "All active", test: (order) => order.status !== "archived" },
  ...(
    [
      "needs-review",
      "draft",
      "ready",
      "in-production",
      "packing",
      "completed",
      "archived",
    ] as OrderStatus[]
  ).map((status) => ({
    id: status,
    label: STATUS_LABELS[status],
    test: (order: OrderListItem) => order.status === status,
  })),
];

const message = (error: unknown) =>
  error instanceof Error ? error.message : "That didn't work. Try again.";

export function OrdersPage() {
  const router = useRouter();
  const { repository, loading, limits, refresh } = useAccount();
  const load = useCallback(() => repository.listOrders(), [repository]);
  const orders = useAsync(load, !loading);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("active");
  const [renaming, setRenaming] = useState<OrderListItem | null>(null);
  const [deleting, setDeleting] = useState<OrderListItem[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const data = useMemo(() => {
    const test = FILTERS.find((entry) => entry.id === filter)!.test;
    const text = query.trim().toLowerCase();
    return (orders.data ?? []).filter(
      (order) =>
        test(order) &&
        (text === "" || `${order.name} ${order.customer}`.toLowerCase().includes(text)),
    );
  }, [orders.data, filter, query]);

  const table = useTable({
    features,
    columns,
    data,
    getRowId: (order) => order.id,
    initialState: {
      sorting: [{ id: "updatedAt", desc: true }],
      pagination: { pageIndex: 0, pageSize: 25 },
    },
  });
  const rows = table.getRowModel().rows;
  const pages = table.getPageCount();

  const act = async (work: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await work();
      toast.success(done);
      orders.reload();
      void refresh();
    } catch (error) {
      toast.error(message(error));
    } finally {
      setBusy(false);
    }
  };
  const setStatus = (ids: string[], status: OrderStatus, done: string) =>
    act(async () => {
      for (const id of ids) await repository.patchOrder(id, { status });
      setSelected(new Set());
    }, done);
  const duplicate = (order: OrderListItem) =>
    act(async () => {
      const source = await repository.getOrder(order.id);
      if (!source) throw new Error("That order no longer exists.");
      const copy = duplicateOrder(source);
      await repository.saveOrder(copy);
      router.push(`/orders/${copy.id}`);
    }, "Order duplicated");
  const restore = (order: OrderListItem) =>
    setStatus([order.id], order.openIssues > 0 ? "needs-review" : "draft", "Order restored");

  const chosen = data.filter((order) => selected.has(order.id));

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Orders"
        actions={
          <Button asChild>
            <Link href="/orders/new">
              <Plus /> New order
            </Link>
          </Button>
        }
      />
      {orders.error && (
        <Notice
          tone="error"
          role="alert"
          title="Your orders didn't load"
          action={
            <Button size="sm" variant="outline" onClick={orders.reload}>
              Try again
            </Button>
          }
        >
          {orders.error}
        </Notice>
      )}
      {orders.loading && !orders.data && (
        <div role="status" aria-label="Loading orders" className="space-y-2">
          <Skeleton className="h-10" />
          <Skeleton className="h-64" />
        </div>
      )}
      {orders.data?.length === 0 && (
        <EmptyState
          icon={<FileSpreadsheet />}
          title="No orders yet"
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
          Upload the spreadsheet for your next job. You&apos;ll get a purchasing list, production
          sheets and packing slips from it.
        </EmptyState>
      )}
      {orders.data && orders.data.length > 0 && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search
                className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
                aria-hidden
              />
              <Input
                aria-label="Search orders"
                placeholder="Search by order or customer"
                className="pl-8"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <Select
              aria-label="Filter by status"
              wrapperClassName="w-44"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              {FILTERS.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </Select>
            <span className="text-muted-foreground text-[13px]" aria-live="polite">
              {plural(data.length, "order")}
            </span>
          </div>
          {chosen.length > 0 && (
            <div className="bg-accent mb-3 flex flex-wrap items-center gap-2 rounded-md px-3 py-2 text-sm">
              <span className="font-medium">{plural(chosen.length, "order")} selected</span>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void setStatus(
                    chosen.map((order) => order.id),
                    "archived",
                    `${plural(chosen.length, "order")} archived`,
                  )
                }
              >
                <Archive /> Archive
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={busy}
                onClick={() => setDeleting(chosen)}
              >
                <Trash2 /> Delete
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                Clear selection
              </Button>
            </div>
          )}
          <div className="relative overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-panel">
                <tr>
                  {limits.bulkActions && (
                    <th scope="col" className="w-10 border-b px-3">
                      <Checkbox
                        aria-label="Select every order on this page"
                        checked={rows.length > 0 && rows.every((row) => selected.has(row.id))}
                        onChange={(event) =>
                          setSelected(
                            event.target.checked ? new Set(rows.map((row) => row.id)) : new Set(),
                          )
                        }
                      />
                    </th>
                  )}
                  {table.getHeaderGroups()[0]?.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        scope="col"
                        aria-sort={
                          sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"
                        }
                        className="border-b p-0 text-left font-medium"
                      >
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            "flex w-full items-center gap-1 px-3 py-2.5 text-[13px]",
                            header.column.id === "garments" && "justify-end",
                          )}
                        >
                          <table.FlexRender header={header} />
                          {sorted === "asc" && <ArrowUp className="size-3" aria-hidden />}
                          {sorted === "desc" && <ArrowDown className="size-3" aria-hidden />}
                        </button>
                      </th>
                    );
                  })}
                  <th scope="col" className="w-12 border-b">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ id, original: order }) => (
                  <tr key={id} className="hover:bg-panel border-b last:border-0">
                    {limits.bulkActions && (
                      <td className="px-3">
                        <Checkbox
                          aria-label={`Select ${order.name}`}
                          checked={selected.has(id)}
                          onChange={(event) =>
                            setSelected((current) => {
                              const next = new Set(current);
                              if (event.target.checked) next.add(id);
                              else next.delete(id);
                              return next;
                            })
                          }
                        />
                      </td>
                    )}
                    <td className="max-w-72 min-w-44 px-3 py-2.5">
                      <Link href={`/orders/${id}`} className="font-medium hover:underline">
                        {order.name}
                      </Link>
                      {order.isSample && (
                        <Badge tone="accent" className="ml-2">
                          Sample
                        </Badge>
                      )}
                    </td>
                    <td className="text-muted-foreground max-w-52 truncate px-3 py-2.5">
                      {order.customer}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={order.status} />
                    </td>
                    <td className="tabular px-3 py-2.5 text-right">
                      {order.garments.toLocaleString("en-US")}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {order.dueDate ? formatDate(order.dueDate) : ""}
                    </td>
                    <td className="text-muted-foreground px-3 py-2.5 whitespace-nowrap">
                      {new Date(order.updatedAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </td>
                    <td className="px-2">
                      <Menu
                        trigger={
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Actions for ${order.name}`}
                            disabled={busy}
                          >
                            <MoreHorizontal />
                          </Button>
                        }
                      >
                        <MenuItem onSelect={() => setRenaming(order)}>
                          <Pencil /> Rename
                        </MenuItem>
                        <MenuItem onSelect={() => void duplicate(order)}>
                          <Copy /> Duplicate
                        </MenuItem>
                        {order.status === "archived" ? (
                          <MenuItem onSelect={() => void restore(order)}>
                            <ArchiveRestore /> Restore
                          </MenuItem>
                        ) : (
                          <MenuItem
                            onSelect={() => void setStatus([id], "archived", "Order archived")}
                          >
                            <Archive /> Archive
                          </MenuItem>
                        )}
                        <MenuSeparator />
                        <MenuItem destructive onSelect={() => setDeleting([order])}>
                          <Trash2 /> Delete
                        </MenuItem>
                      </Menu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && (
              <p className="text-muted-foreground px-4 py-10 text-center text-sm">
                No orders match.
              </p>
            )}
          </div>
          {pages > 1 && (
            <div className="mt-3 flex items-center justify-end gap-2 text-sm">
              <span className="text-muted-foreground">
                Page {table.state.pagination.pageIndex + 1} of {pages}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
      {renaming && (
        <RenameDialog
          order={renaming}
          onClose={() => setRenaming(null)}
          onSave={(name) => {
            const { id } = renaming;
            setRenaming(null);
            void act(() => repository.patchOrder(id, { name }), "Order renamed");
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={
          deleting?.length === 1
            ? `Delete “${deleting[0]!.name}”?`
            : `Delete ${deleting?.length ?? 0} orders?`
        }
        description="The order, its corrections and its export history are deleted for good. Files you downloaded are not affected."
        confirmLabel={deleting?.length === 1 ? "Delete order" : "Delete orders"}
        busy={busy}
        onConfirm={() => {
          const targets = deleting ?? [];
          void act(
            async () => {
              for (const order of targets) await repository.deleteOrder(order.id);
              setSelected(new Set());
            },
            targets.length === 1 ? "Order deleted" : "Orders deleted",
          ).then(() => setDeleting(null));
        }}
      />
    </div>
  );
}

function RenameDialog({
  order,
  onClose,
  onSave,
}: {
  order: OrderListItem;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(order.name);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="Rename order"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="rename-order" disabled={name.trim() === ""}>
            Rename
          </Button>
        </>
      }
    >
      <form
        id="rename-order"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) onSave(name.trim());
        }}
      >
        <Field label="Order name">
          {(props) => (
            <Input
              {...props}
              value={name}
              maxLength={200}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>
      </form>
    </Dialog>
  );
}
