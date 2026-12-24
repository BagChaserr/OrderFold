"use client";

import {
  columnVisibilityFeature,
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp, Columns3, Eye, EyeOff, Plus, Search, X } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { Dialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/misc";
import { EDITABLE_LABELS } from "@/core/build/fields";
import { COMMON_SIZES, compareSizes } from "@/core/normalize/sizes";
import { compareText } from "@/core/normalize/text";
import { addItem, editItems, getField, setExcluded } from "@/core/order";
import type { EditableField, Issue, IssueLevel, OrderItem } from "@/core/types";
import { useOrder } from "@/lib/order-context";
import { cn, plural } from "@/lib/utils";

const FIELDS = Object.keys(EDITABLE_LABELS) as EditableField[];
const ALWAYS: EditableField[] = ["name", "product", "color", "size", "quantity", "design"];
const WIDTH: Partial<Record<EditableField, number>> = {
  name: 150,
  product: 120,
  color: 100,
  size: 76,
  quantity: 62,
  design: 150,
  number: 84,
  printedName: 140,
  notes: 220,
  email: 200,
  shipping: 200,
  orderRef: 100,
  style: 100,
};
const ROW_HEIGHT = 37;

const features = tableFeatures({
  columnVisibilityFeature,
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
});
const helper = createColumnHelper<typeof features, OrderItem>();

const compareItems = (field: EditableField, a: OrderItem, b: OrderItem): number => {
  if (field === "quantity") return (a.quantity ?? -1) - (b.quantity ?? -1);
  return (field === "size" ? compareSizes : compareText)(getField(a, field), getField(b, field));
};

const columns = helper.columns([
  helper.accessor((item) => item.sourceRow ?? Number.MAX_SAFE_INTEGER, {
    id: "row",
    header: "Row",
  }),
  ...FIELDS.map((field) =>
    helper.accessor((item) => getField(item, field), {
      id: field,
      header: EDITABLE_LABELS[field],
      sortFn: (a, b) => compareItems(field, a.original, b.original),
    }),
  ),
]);

function Cell({
  item,
  field,
  level,
}: {
  item: OrderItem;
  field: EditableField;
  level?: IssueLevel;
}) {
  const { update, order } = useOrder();
  const stored = getField(item, field);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A quantity that couldn't be read shows the spreadsheet's text, so it can be corrected in place.
  const shown = field === "quantity" && item.quantity === null ? (item.raw.quantity ?? "") : stored;
  const raw = item.raw[field];
  const changed = raw !== undefined && raw !== shown;

  const commit = () => {
    if (draft === null) return;
    if (draft.trim() === shown) {
      setDraft(null);
      setError(null);
      return;
    }
    const result = editItems(order, [item.id], field, draft);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    // Recomputed inside update, so a quick second edit can't overwrite the first.
    update((current) => {
      const next = editItems(current, [item.id], field, draft);
      return next.ok ? next.order : current;
    });
    setDraft(null);
    setError(null);
  };
  const label = `${EDITABLE_LABELS[field]}, ${item.sourceRow ? `row ${item.sourceRow}` : "added line"}`;
  return (
    <div className="relative">
      <input
        aria-label={label}
        aria-invalid={error !== null || level === "error" || undefined}
        title={error ?? (changed ? `Spreadsheet: ${raw || "blank"}` : shown)}
        list={field === "size" ? "known-sizes" : undefined}
        inputMode={field === "quantity" ? "numeric" : undefined}
        value={draft ?? shown}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            setDraft(null);
            setError(null);
          }
        }}
        className={cn(
          "focus:bg-background h-9 w-full bg-transparent px-2 text-[13px] focus:relative focus:z-10",
          field === "quantity" && "tabular text-right",
          level === "error" && "bg-destructive-soft",
          level === "warning" && "bg-warning-soft",
          item.excluded && "text-muted-foreground line-through",
        )}
      />
      {changed && !error && (
        <span
          className="bg-primary pointer-events-none absolute top-1 right-1 size-1.5 rounded-full"
          aria-hidden
        />
      )}
      {error && (
        <p
          role="alert"
          className="bg-card text-destructive absolute top-full left-0 z-20 w-56 rounded-md border p-2 text-xs shadow-md"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export function ItemsGrid({
  issues,
  focus,
  onClearFocus,
}: {
  issues: Issue[];
  focus: Issue | null;
  onClearFocus: () => void;
}) {
  const { order, update } = useOrder();
  const [search, setSearch] = useState("");
  const [hidden, setHidden] = useState<Partial<Record<EditableField, boolean>>>({});
  const [choosing, setChoosing] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const scroller = useRef<HTMLDivElement>(null);

  const used = useMemo(() => {
    const set = new Set<EditableField>(["product", "size", "quantity"]);
    for (const field of FIELDS)
      if (order.items.some((item) => getField(item, field) !== "")) set.add(field);
    for (const issue of issues) if (issue.field) set.add(issue.field);
    if (order.items.length < 50) for (const field of ALWAYS) set.add(field);
    return set;
  }, [order.items, issues]);
  const visibility = useMemo(
    () =>
      Object.fromEntries(
        FIELDS.map((field) => [
          field,
          hidden[field] === undefined ? used.has(field) : !hidden[field],
        ]),
      ),
    [hidden, used],
  );

  const marks = useMemo(() => {
    const map = new Map<string, IssueLevel>();
    for (const issue of issues) {
      if (issue.level === "info" || issue.id in order.acknowledged) continue;
      for (const id of issue.itemIds) {
        const key = `${id}|${issue.field ?? "name"}`;
        if (map.get(key) !== "error") map.set(key, issue.level);
      }
    }
    return map;
  }, [issues, order.acknowledged]);

  const data = useMemo(() => {
    const only = focus ? new Set(focus.itemIds) : null;
    const query = search.trim().toLowerCase();
    if (!only && query === "") return order.items;
    return order.items.filter(
      (item) =>
        (!only || only.has(item.id)) &&
        (query === "" ||
          FIELDS.some((field) => getField(item, field).toLowerCase().includes(query)) ||
          String(item.sourceRow) === query),
    );
  }, [order.items, focus, search]);

  const table = useTable({
    features,
    columns,
    data,
    getRowId: (item) => item.id,
    state: { columnVisibility: visibility },
  });
  const rows = table.getRowModel().rows;
  const headers = table.getHeaderGroups()[0]?.headers ?? [];

  // The virtualizer returns functions that change identity-free, which the compiler can't memoize.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtual = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    getItemKey: (index) => rows[index]!.id,
    overscan: 12,
  });
  const visible = virtual.getVirtualItems();
  const before = visible[0]?.start ?? 0;
  const after = virtual.getTotalSize() - (visible.at(-1)?.end ?? 0);

  const active = useMemo(
    () => new Set([...selected].filter((id) => order.items.some((item) => item.id === id))),
    [selected, order.items],
  );
  const toggle = useCallback((ids: string[], on: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }, []);
  const allSelected = data.length > 0 && data.every((item) => active.has(item.id));

  return (
    <section aria-label="Order lines" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search
            className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
            aria-hidden
          />
          <Input
            aria-label="Search order lines"
            className="pl-8"
            placeholder="Search lines"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        {focus && (
          <Badge tone="accent" className="h-9 max-w-full px-3 text-[13px]">
            <span className="truncate">
              {plural(focus.itemIds.length, "line")} for this problem
            </span>
            <button type="button" onClick={onClearFocus} aria-label="Show every line">
              <X className="size-3.5" />
            </button>
          </Badge>
        )}
        <span className="text-muted-foreground text-[13px]" aria-live="polite">
          {data.length === order.items.length
            ? plural(order.items.length, "line")
            : `${data.length.toLocaleString("en-US")} of ${plural(order.items.length, "line")}`}
        </span>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setChoosing(true)}>
            <Columns3 /> Columns
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onClearFocus();
              setSearch("");
              update((current) =>
                addItem(current, {
                  product: current.items.at(-1)?.product ?? "",
                  color: current.items.at(-1)?.color ?? "",
                }),
              );
              requestAnimationFrame(() =>
                scroller.current?.scrollTo({ top: scroller.current.scrollHeight }),
              );
              toast.success("Line added at the end");
            }}
          >
            <Plus /> Add line
          </Button>
        </div>
      </div>

      {active.size > 0 && <BulkBar ids={[...active]} onDone={() => setSelected(new Set())} />}

      <datalist id="known-sizes">
        {[...COMMON_SIZES, ...order.settings.customSizes].map((size) => (
          <option key={size} value={size} />
        ))}
      </datalist>
      <div
        ref={scroller}
        className="relative max-h-[min(70dvh,760px)] overflow-auto rounded-lg border"
        tabIndex={0}
        role="region"
        aria-label="Order lines table"
      >
        <table className="w-full border-separate border-spacing-0" aria-rowcount={rows.length + 1}>
          <thead>
            <tr>
              <th scope="col" className="bg-panel sticky top-0 z-20 w-10 border-b px-2">
                <Checkbox
                  aria-label="Select every line shown"
                  checked={allSelected}
                  onChange={(event) =>
                    toggle(
                      data.map((item) => item.id),
                      event.target.checked,
                    )
                  }
                />
              </th>
              {headers.map((header) => {
                const sorted = header.column.getIsSorted();
                const field = header.column.id as EditableField | "row";
                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={
                      sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"
                    }
                    style={{ minWidth: field === "row" ? 58 : (WIDTH[field] ?? 120) }}
                    className="bg-panel sticky top-0 z-20 border-b p-0 text-left"
                  >
                    <button
                      type="button"
                      onClick={header.column.getToggleSortingHandler()}
                      className={cn(
                        "flex h-9 w-full items-center gap-1 px-2 text-xs font-medium",
                        field === "quantity" && "justify-end",
                      )}
                    >
                      <table.FlexRender header={header} />
                      {sorted === "asc" && <ArrowUp className="size-3" aria-hidden />}
                      {sorted === "desc" && <ArrowDown className="size-3" aria-hidden />}
                    </button>
                  </th>
                );
              })}
              <th scope="col" className="bg-panel sticky top-0 z-20 w-12 border-b">
                <span className="sr-only">Include</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {before > 0 && <tr aria-hidden style={{ height: before }} />}
            {visible.map((entry) => {
              const row = rows[entry.index]!;
              const item = row.original;
              return (
                <tr
                  key={row.id}
                  aria-rowindex={entry.index + 2}
                  className={cn(item.excluded && "bg-panel")}
                >
                  <td className="border-b px-2">
                    <Checkbox
                      aria-label={`Select ${item.sourceRow ? `row ${item.sourceRow}` : "added line"}`}
                      checked={active.has(item.id)}
                      onChange={(event) => toggle([item.id], event.target.checked)}
                    />
                  </td>
                  {row.getVisibleCells().map((cell) =>
                    cell.column.id === "row" ? (
                      <td
                        key={cell.id}
                        className="tabular text-muted-foreground border-b px-2 text-[13px]"
                        title={item.sourceColumn ? `Column ${item.sourceColumn}` : undefined}
                      >
                        {item.sourceRow ?? "New"}
                      </td>
                    ) : (
                      <td key={cell.id} className="border-b border-l p-0">
                        <Cell
                          item={item}
                          field={cell.column.id as EditableField}
                          level={marks.get(`${item.id}|${cell.column.id}`)}
                        />
                      </td>
                    ),
                  )}
                  <td className="border-b border-l text-center">
                    <button
                      type="button"
                      className="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex size-8 items-center justify-center rounded-md"
                      aria-label={item.excluded ? "Put this line back" : "Leave this line out"}
                      title={
                        item.excluded
                          ? `Left out: ${item.excludedReason}. Click to put it back.`
                          : "Leave this line out"
                      }
                      onClick={() =>
                        update((current) => setExcluded(current, [item.id], !item.excluded))
                      }
                    >
                      {item.excluded ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </td>
                </tr>
              );
            })}
            {after > 0 && <tr aria-hidden style={{ height: after }} />}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="text-muted-foreground px-4 py-10 text-center text-sm">No lines match.</p>
        )}
      </div>
      <p className="text-muted-foreground mt-2 text-[13px]">
        <span
          className="bg-primary mr-1 inline-block size-1.5 rounded-full align-middle"
          aria-hidden
        />
        A dot marks a value that differs from the spreadsheet. Hover over it to see the original.
      </p>

      <Dialog
        open={choosing}
        onOpenChange={setChoosing}
        title="Columns to show"
        footer={<Button onClick={() => setChoosing(false)}>Done</Button>}
      >
        <div className="grid grid-cols-2 gap-2.5 text-sm">
          {FIELDS.map((field) => (
            <label key={field} className="flex items-center gap-2">
              <Checkbox
                checked={visibility[field]}
                onChange={(event) =>
                  setHidden((current) => ({ ...current, [field]: !event.target.checked }))
                }
              />
              {EDITABLE_LABELS[field]}
            </label>
          ))}
        </div>
      </Dialog>
    </section>
  );
}

function BulkBar({ ids, onDone }: { ids: string[]; onDone: () => void }) {
  const { order, update } = useOrder();
  const [field, setField] = useState<EditableField>("size");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="bg-accent mb-3 flex flex-wrap items-center gap-2 rounded-md px-3 py-2 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        const result = editItems(order, ids, field, value, "bulk");
        if (!result.ok) return setError(result.message);
        update((current) => {
          const next = editItems(current, ids, field, value, "bulk");
          return next.ok ? next.order : current;
        });
        setValue("");
        setError(null);
        toast.success(`${plural(ids.length, "line")} updated`);
        onDone();
      }}
    >
      <span className="font-medium">{plural(ids.length, "line")} selected</span>
      <Select
        aria-label="Field to change"
        wrapperClassName="w-40"
        className="h-8"
        value={field}
        onChange={(event) => setField(event.target.value as EditableField)}
      >
        {FIELDS.map((entry) => (
          <option key={entry} value={entry}>
            {EDITABLE_LABELS[entry]}
          </option>
        ))}
      </Select>
      <Input
        aria-label="New value"
        className="h-8 w-40"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="New value"
      />
      <Button type="submit" size="sm">
        Change all
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          update((current) => setExcluded(current, ids, true));
          onDone();
        }}
      >
        Leave out
      </Button>
      <Button size="sm" variant="ghost" onClick={onDone}>
        Clear selection
      </Button>
      {error && (
        <span role="alert" className="text-destructive">
          {error}
        </span>
      )}
    </form>
  );
}
