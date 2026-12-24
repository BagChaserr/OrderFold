"use client";

import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { EDITABLE_LABELS } from "@/core/build/fields";
import { acknowledge, applyFix, editItems, unacknowledge } from "@/core/order";
import type { Issue } from "@/core/types";
import { useOrder } from "@/lib/order-context";
import { cn, plural } from "@/lib/utils";

const ICON = { error: AlertCircle, warning: AlertTriangle, info: Info };
const COLOR = { error: "text-destructive", warning: "text-warning", info: "text-muted-foreground" };
/** Fields where one answer often suits every listed line. */
const SET_ALL = [
  "product",
  "size",
  "color",
  "quantity",
  "design",
  "name",
  "style",
  "printedName",
  "number",
];

const rowsLabel = (rows: number[]) =>
  rows.length === 0
    ? ""
    : `${rows.length === 1 ? "Row" : "Rows"} ${rows.slice(0, 6).join(", ")}${rows.length > 6 ? ` and ${rows.length - 6} more` : ""}`;

function IssueCard({
  issue,
  focused,
  onFocus,
}: {
  issue: Issue;
  focused: boolean;
  onFocus: (issue: Issue | null) => void;
}) {
  const { update, order } = useOrder();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const Icon = ICON[issue.level];
  const accepted = issue.id in order.acknowledged;
  const canSet =
    issue.field &&
    SET_ALL.includes(issue.field) &&
    issue.itemIds.length > 0 &&
    ![
      "duplicate-row",
      "same-name",
      "duplicate-number",
      "similar-value",
      "separate-people",
      "similar-people",
      "conflicting-garment",
      "possible-multi-print",
      "control-total",
    ].includes(issue.code);

  return (
    <li className={cn("border-b px-4 py-3.5 last:border-0", focused && "bg-accent")}>
      <div className="flex gap-2.5">
        <Icon className={cn("mt-0.5 size-4 shrink-0", COLOR[issue.level])} aria-hidden />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-medium [overflow-wrap:anywhere]">
            <span className="sr-only">
              {issue.level === "error"
                ? "Error: "
                : issue.level === "warning"
                  ? "Warning: "
                  : "Note: "}
            </span>
            {issue.title}
          </h3>
          <p className="text-muted-foreground mt-0.5 text-[13px] [overflow-wrap:anywhere]">
            {issue.detail}
          </p>
          {issue.rows.length > 0 && (
            <p className="tabular text-muted-foreground mt-1 text-xs">{rowsLabel(issue.rows)}</p>
          )}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {issue.fixes.map((fix) => (
              <Button
                key={fix.label}
                size="sm"
                variant="outline"
                className="h-auto min-h-8 py-1 whitespace-normal"
                onClick={() => {
                  update((current) => applyFix(current, fix));
                  onFocus(null);
                  toast.success("Fixed. Undo is at the top of the page.");
                }}
              >
                {fix.label}
              </Button>
            ))}
            {issue.itemIds.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                aria-pressed={focused}
                onClick={() => onFocus(focused ? null : issue)}
              >
                {focused
                  ? "Show all lines"
                  : `Show ${issue.itemIds.length === 1 ? "line" : `${issue.itemIds.length} lines`}`}
              </Button>
            )}
            {issue.level === "warning" &&
              (accepted ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => update((current) => unacknowledge(current, issue.id))}
                >
                  Review again
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    update((current) => acknowledge(current, [issue.id]));
                    if (focused) onFocus(null);
                  }}
                >
                  It&apos;s fine
                </Button>
              ))}
          </div>
          {canSet && issue.level !== "info" && !accepted && (
            <form
              className="mt-2 flex flex-wrap items-center gap-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                const result = editItems(order, issue.itemIds, issue.field!, value, "bulk");
                if (!result.ok) return setError(result.message);
                update((current) => {
                  const next = editItems(current, issue.itemIds, issue.field!, value, "bulk");
                  return next.ok ? next.order : current;
                });
                setError(null);
                onFocus(null);
              }}
            >
              <Input
                aria-label={`${EDITABLE_LABELS[issue.field!]} for ${plural(issue.itemIds.length, "line")}`}
                placeholder={EDITABLE_LABELS[issue.field!]}
                list={issue.field === "size" ? "known-sizes" : undefined}
                className="h-8 w-32"
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
              <Button type="submit" size="sm" variant="outline" disabled={value.trim() === ""}>
                {issue.itemIds.length === 1 ? "Set" : `Set all ${issue.itemIds.length}`}
              </Button>
              {error && (
                <span role="alert" className="text-destructive text-[13px]">
                  {error}
                </span>
              )}
            </form>
          )}
        </div>
      </div>
    </li>
  );
}

export function IssuesPanel({
  focus,
  onFocus,
}: {
  focus: Issue | null;
  onFocus: (issue: Issue | null) => void;
}) {
  const { review, order, update } = useOrder();
  const accepted = review.warnings.filter((issue) => issue.id in order.acknowledged);
  const open = [...review.errors, ...review.openWarnings];
  const card = (issue: Issue) => (
    <IssueCard key={issue.id} issue={issue} focused={focus?.id === issue.id} onFocus={onFocus} />
  );

  return (
    <section aria-label="Problems to review" className="space-y-4">
      {open.length > 0 ? (
        <div className="bg-card rounded-lg border">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
            <h2 className="text-sm font-semibold">
              {[
                review.errors.length > 0 ? `${plural(review.errors.length, "error")} to fix` : "",
                review.openWarnings.length > 0
                  ? `${plural(review.openWarnings.length, "warning")} to check`
                  : "",
              ]
                .filter(Boolean)
                .join(", ")}
            </h2>
            {review.openWarnings.length > 1 && review.errors.length === 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  update((current) =>
                    acknowledge(
                      current,
                      review.openWarnings.map((issue) => issue.id),
                    ),
                  )
                }
              >
                Accept all
              </Button>
            )}
          </div>
          <ul>{open.map(card)}</ul>
        </div>
      ) : (
        <div className="bg-success-soft flex items-start gap-2.5 rounded-lg px-4 py-3.5 text-sm">
          <CheckCircle2 className="text-success mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            <span className="font-medium">Nothing left to review.</span> Every document has the same
            garment count.
          </p>
        </div>
      )}
      {accepted.length > 0 && (
        <details className="rounded-lg border">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
            {plural(accepted.length, "accepted warning")}
          </summary>
          <ul className="border-t">{accepted.map(card)}</ul>
        </details>
      )}
      {review.infos.length > 0 && (
        <details className="rounded-lg border">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
            {plural(review.infos.length, "note")}
          </summary>
          <ul className="border-t">{review.infos.map(card)}</ul>
        </details>
      )}
    </section>
  );
}
