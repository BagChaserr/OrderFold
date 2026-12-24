"use client";

import { ArrowRight, Check, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { detectImport } from "@/core/build/detect";
import { buildDocument } from "@/core/documents/build";
import {
  DEFAULT_LABEL_SETTINGS,
  type DocKind as AnyDocKind,
  type RenderOptions,
} from "@/core/documents/types";
import { sumQuantity, acceptedItems } from "@/core/aggregate";
import { createOrder } from "@/core/order";
import { rowsToSheet } from "@/core/samples";
import { reviewOrder } from "@/core/validate/validate";
import { cn, plural } from "@/lib/utils";
import { DocumentView } from "./document-view";

type DocKind = Exclude<AnyDocKind, "labels">;

const HEADER = ["Name", "Item", "Color", "Size", "Qty", "Print"];
// Invented people. The spellings are the kind that turn up in shared order sheets.
const START = [
  ["Maya Torres", "Hoodie", "Navy", "Large", "1", "Otter Crest"],
  ["Liam O'Brien", "Tee", "navy", "XXL", "2", "Otter Crest"],
  ["Priya Raman", "Hoodie", "Navy", "sm", "1", "Otter Crest"],
  ["Noah Whitfield", "Tee", "Sport Grey", "", "1", "Otter Crest"],
  ["Ava Lindgren", "Tee", "Navy", "Med", "3", "Otter Crest"],
  ["Tyler Dawson", "Hoodie", "Black", "3X", "1", "Otter Crest"],
];

const TABS: { kind: DocKind; label: string }[] = [
  { kind: "purchasing", label: "Buy" },
  { kind: "production", label: "Print" },
  { kind: "packing", label: "Pack" },
];

const OPTIONS: RenderOptions = {
  paper: "letter",
  blackAndWhite: false,
  purchasingView: "matrix",
  slipsPerPage: "many",
  labels: DEFAULT_LABEL_SETTINGS,
  branding: null,
  limit: 3,
};
// Fixed, so the server and the browser draw the same thing.
const ID = "00000000-0000-4000-8000-000000000000";
const NOW = new Date("2026-01-01T12:00:00Z");

/** The real engine on a small sheet. Editing a cell rebuilds every document. */
export function LiveDemo() {
  const [rows, setRows] = useState(START);
  const [kind, setKind] = useState<DocKind>("purchasing");
  const { order, review, model } = useMemo(() => {
    const sheet = rowsToSheet("Orders", [HEADER, ...rows]);
    const built = createOrder({
      sheet,
      config: detectImport(sheet, { headerRow: 0, layout: "rows" }).config,
      name: "Otter spirit wear",
      sourceName: "orders.csv",
      id: ID,
      now: NOW,
    });
    return { order: built, review: reviewOrder(built), model: buildDocument(built, kind, OPTIONS) };
  }, [rows, kind]);

  const problems = [...review.errors, ...review.openWarnings];
  const flagged = new Set(
    problems.flatMap((issue) =>
      issue.itemIds.map(
        (id) => `${order.items.find((item) => item.id === id)?.sourceRow}|${issue.field ?? ""}`,
      ),
    ),
  );
  const garments = sumQuantity(acceptedItems(order));
  const set = (row: number, column: number, value: string) =>
    setRows((current) =>
      current.map((cells, index) =>
        index === row ? cells.map((cell, at) => (at === column ? value : cell)) : cells,
      ),
    );
  const missingSize = rows.findIndex((row) => row[3]!.trim() === "");

  return (
    <div className="grid overflow-hidden rounded-lg border lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="bg-panel flex min-w-0 flex-col">
        <div className="flex h-12 items-center justify-between border-b px-4">
          <h2 className="text-sm font-medium">Your spreadsheet</h2>
          <span className="text-muted-foreground text-[13px]">Change a size or quantity</span>
        </div>
        <div className="relative overflow-x-auto">
          <table className="bg-background w-full min-w-[540px] border-collapse text-[13px]">
            <thead>
              <tr>
                <th className="bg-panel w-8 border-r border-b" aria-label="Row" />
                {HEADER.map((label) => (
                  <th
                    key={label}
                    scope="col"
                    className="border-r border-b px-2 py-1.5 text-left font-medium last:border-r-0"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  <td className="bg-panel text-muted-foreground border-r border-b text-center text-xs">
                    {rowIndex + 2}
                  </td>
                  {row.map((cell, column) => {
                    const editable = column === 3 || column === 4;
                    const field = column === 3 ? "size" : "quantity";
                    const bad = editable && flagged.has(`${rowIndex + 2}|${field}`);
                    return (
                      <td
                        key={column}
                        className={cn(
                          "border-r border-b p-0 last:border-r-0",
                          bad && "bg-destructive-soft",
                        )}
                      >
                        {editable ? (
                          <input
                            value={cell}
                            maxLength={16}
                            aria-label={`${HEADER[column]} for ${row[0]}`}
                            aria-invalid={bad || undefined}
                            onChange={(event) => set(rowIndex, column, event.target.value)}
                            className="h-9 w-full min-w-14 bg-transparent px-2 focus-visible:outline-offset-[-2px]"
                          />
                        ) : (
                          <span className="block px-2 whitespace-nowrap">{cell}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div
          className="flex flex-1 flex-wrap items-center justify-between gap-3 px-4 py-3.5"
          aria-live="polite"
        >
          {problems.length > 0 ? (
            <>
              <p className="min-w-0 flex-1 text-sm">
                <span className="text-destructive font-medium">
                  {plural(problems.length, "thing")} to fix.
                </span>{" "}
                {problems[0]!.title}.
              </p>
              {missingSize >= 0 && (
                <Button size="sm" variant="outline" onClick={() => set(missingSize, 3, "L")}>
                  Fill in L
                </Button>
              )}
            </>
          ) : (
            <p className="text-success flex items-center gap-2 text-sm font-medium">
              <Check className="size-4" aria-hidden /> Every document counts{" "}
              {plural(garments, "garment")}
            </p>
          )}
          {rows !== START && (
            <Button size="sm" variant="ghost" onClick={() => setRows(START)}>
              <RotateCcw /> Start over
            </Button>
          )}
        </div>
      </div>
      <div className="bg-muted flex min-w-0 flex-col border-t lg:border-t-0 lg:border-l">
        <div className="bg-panel flex h-12 items-center gap-1 border-b px-2">
          <div role="tablist" aria-label="Documents" className="flex gap-1">
            {TABS.map((tab) => (
              <button
                key={tab.kind}
                type="button"
                role="tab"
                id={`demo-tab-${tab.kind}`}
                aria-selected={kind === tab.kind}
                aria-controls="demo-document"
                onClick={() => setKind(tab.kind)}
                className={cn(
                  "text-muted-foreground hover:text-foreground rounded-md px-3 py-1.5 text-sm",
                  kind === tab.kind &&
                    "bg-background text-foreground font-medium shadow-[0_0_0_1px_var(--border)]",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <Link
            href="/demo"
            className="text-primary ml-auto flex items-center gap-1 px-2 text-sm hover:underline"
          >
            Full samples <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
        <div
          id="demo-document"
          role="tabpanel"
          aria-labelledby={`demo-tab-${kind}`}
          tabIndex={0}
          className="h-[400px] overflow-y-auto p-4 sm:p-6"
        >
          {/* The turned-down corner is the mark's fold, at paper size. */}
          <div className="after:bg-primary relative bg-white p-5 [clip-path:polygon(0_0,calc(100%-28px)_0,100%_28px,100%_100%,0_100%)] after:absolute after:top-0 after:right-0 after:size-7 after:[clip-path:polygon(0_0,100%_100%,0_100%)] sm:p-6 dark:after:bg-[#2f45c5]">
            <DocumentView model={model} />
          </div>
        </div>
      </div>
    </div>
  );
}
