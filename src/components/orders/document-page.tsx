"use client";

import { Printer } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef } from "react";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, Checkbox } from "@/components/ui/form";
import { EmptyState, Notice, Skeleton } from "@/components/ui/misc";
import { buildPacking, buildPersonalization, buildProduction } from "@/core/aggregate";
import { decideExport } from "@/core/billing/entitlements";
import { buildDocument } from "@/core/documents/build";
import {
  buildLabels,
  checkLabelSettings,
  LABEL_FORMATS,
  labelGeometry,
} from "@/core/documents/labels";
import {
  DOC_INFO,
  type DocKind,
  type LabelFormatId,
  type LabelSettings,
} from "@/core/documents/types";
import { renderHtml, renderLabelsHtml } from "@/core/export/html";
import { updateSettings } from "@/core/order";
import type { GroupBy, PersonalizationRule } from "@/core/types";
import { useAccount } from "@/lib/account";
import { FONT_URLS, useDocumentFonts } from "@/lib/fonts";
import { IS_LOCAL } from "@/lib/mode";
import { useOrder } from "@/lib/order-context";
import { usePrintPrefs } from "@/lib/prefs";
import { plural } from "@/lib/utils";
import { useProfile } from "./export-dialog";

/** Larger orders preview their first slips. Exports always include every one. */
const PREVIEW_SLIPS = 30;

function Preview({
  html,
  title,
  canPrint,
  printReason,
}: {
  html: string;
  title: string;
  canPrint: boolean;
  printReason?: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  return (
    <section aria-label={`${title} preview`} className="min-w-0">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Print preview</h2>
        <Button
          variant="outline"
          size="sm"
          disabled={!canPrint}
          title={canPrint ? undefined : printReason}
          onClick={() => frame.current?.contentWindow?.print()}
        >
          <Printer /> Print
        </Button>
      </div>
      {/* No scripts can run in here; same-origin access is only for the Print button. */}
      <iframe
        ref={frame}
        title={`${title} preview`}
        sandbox="allow-same-origin allow-modals"
        srcDoc={html}
        className="h-[min(78dvh,1000px)] w-full rounded-lg border bg-white"
      />
    </section>
  );
}

export function DocumentPage({ kind }: { kind: DocKind }) {
  const { order, review, counts } = useOrder();
  const { account } = useAccount();
  const [prefs] = usePrintPrefs();
  const fonts = useDocumentFonts();
  const branding = useProfile(order.businessProfileId);
  const info = DOC_INFO[kind];

  const decision = useMemo(
    () =>
      decideExport({
        plan: account.plan,
        isSample: order.isSample || IS_LOCAL,
        hasPass: account.passes.includes(order.id),
        garments: counts.expected,
        kind,
        format: "pdf",
        ordersUsed: 0,
      }),
    [account, order.id, order.isSample, counts.expected, kind],
  );
  const watermark = decision.allowed ? undefined : "Preview";
  const labelProblem = kind === "labels" ? checkLabelSettings(prefs.labels) : null;

  const { html, hidden } = useMemo(() => {
    const slips = kind === "packing" || kind === "labels" ? buildPacking(order).length : 0;
    if (kind === "labels") {
      if (!fonts.data || labelProblem) return { html: null, hidden: 0 };
      const geometry = labelGeometry(prefs.labels);
      const limit = Math.max(PREVIEW_SLIPS, geometry.columns * geometry.rows * 3);
      const sheet = buildLabels(order, prefs.labels, fonts.data, limit);
      return {
        html: renderLabelsHtml(sheet, order.name, {
          watermark,
          outlines: true,
          fontUrls: FONT_URLS,
        }),
        hidden: Math.max(0, slips - limit),
      };
    }
    const options = { ...prefs, branding, limit: PREVIEW_SLIPS };
    return {
      html: renderHtml(buildDocument(order, kind, options), options, { watermark }),
      hidden: Math.max(0, slips - PREVIEW_SLIPS),
    };
  }, [kind, fonts.data, labelProblem, order, prefs, branding, watermark]);

  const open = review.errors.length + review.openWarnings.length;
  const blocked = open > 0 && kind !== "discrepancy" && kind !== "summary";
  const printReason = !decision.allowed
    ? decision.message
    : blocked
      ? "Review the open problems first."
      : "Large orders print from the PDF, which has every page.";

  const side = {
    summary: null,
    purchasing: <PurchasingOptions />,
    production: <ProductionOptions />,
    packing: <PackingOptions />,
    labels: <LabelOptions problem={labelProblem} />,
    personalization: <PersonalizationOptions />,
    discrepancy: null,
  }[kind];

  return (
    <div className="space-y-5">
      <p className="text-muted-foreground text-sm">{info.description}.</p>
      {blocked && (
        <Notice
          tone="warning"
          title={`${plural(open, "problem")} may change this document`}
          action={
            <Button size="sm" variant="outline" asChild>
              <Link href={`/orders/${order.id}`}>Review</Link>
            </Button>
          }
        >
          You can look now. Printing and exporting open once the order is reviewed.
        </Notice>
      )}
      {kind === "labels" && hidden > 0 && (
        <Notice>{`The preview leaves out ${plural(hidden, "label")}. The PDF has all of them.`}</Notice>
      )}
      {!decision.allowed && <UpgradePrompt info={decision} orderId={order.id} />}
      <div className={side ? "grid items-start gap-6 xl:grid-cols-[280px_minmax(0,1fr)]" : ""}>
        {side && (
          <section aria-label="Document options" className="space-y-5">
            {side}
          </section>
        )}
        {kind === "labels" && fonts.error ? (
          <Notice
            tone="error"
            role="alert"
            action={
              <Button size="sm" variant="outline" onClick={fonts.reload}>
                Try again
              </Button>
            }
          >
            {fonts.error}
          </Notice>
        ) : html ? (
          <Preview
            html={html}
            title={info.title}
            canPrint={decision.allowed && !blocked && hidden === 0}
            printReason={printReason}
          />
        ) : labelProblem ? (
          <EmptyState title="These label settings can't be printed">{labelProblem}</EmptyState>
        ) : (
          <Skeleton className="h-96" />
        )}
      </div>
    </div>
  );
}

function PurchasingOptions() {
  const [prefs, setPrefs] = usePrintPrefs();
  return (
    <Field
      label="Show as"
      hint={
        prefs.purchasingView === "matrix"
          ? "Colors down the side, sizes across the top."
          : "One line per size, with a box to tick."
      }
    >
      {(props) => (
        <Select
          {...props}
          value={prefs.purchasingView}
          onChange={(event) =>
            setPrefs({ purchasingView: event.target.value as "matrix" | "list" })
          }
        >
          <option value="matrix">Size grid</option>
          <option value="list">Checklist</option>
        </Select>
      )}
    </Field>
  );
}

function ProductionOptions() {
  const { order, update } = useOrder();
  const designs = useMemo(() => {
    const production = buildProduction(order);
    const names = new Map<string, number>();
    for (const job of production.jobs)
      names.set(job.design || "blank", (names.get(job.design || "blank") ?? 0) + job.pieces);
    return [...names.keys()];
  }, [order]);
  return (
    <>
      {designs.map((design) => (
        <fieldset key={design} className="space-y-3 rounded-lg border p-3.5">
          <legend className="px-1 text-sm font-medium">
            {design === "blank" ? "Garments with no design" : design}
          </legend>
          {design !== "blank" && (
            <Field label="Artwork file or reference">
              {(props) => (
                <Input
                  {...props}
                  maxLength={300}
                  defaultValue={order.settings.artworkRefs[design] ?? ""}
                  onBlur={(event) => {
                    const value = event.target.value.trim();
                    if (value !== (order.settings.artworkRefs[design] ?? ""))
                      update((current) =>
                        updateSettings(current, {
                          artworkRefs: { ...current.settings.artworkRefs, [design]: value },
                        }),
                      );
                  }}
                />
              )}
            </Field>
          )}
          <Field label="Production notes">
            {(props) => (
              <Textarea
                {...props}
                rows={3}
                maxLength={2000}
                placeholder="Ink colors, thread, press settings"
                defaultValue={order.settings.productionNotes[design] ?? ""}
                onBlur={(event) => {
                  const value = event.target.value.trim();
                  if (value !== (order.settings.productionNotes[design] ?? ""))
                    update((current) =>
                      updateSettings(current, {
                        productionNotes: { ...current.settings.productionNotes, [design]: value },
                      }),
                    );
                }}
              />
            )}
          </Field>
        </fieldset>
      ))}
    </>
  );
}

function PackingOptions() {
  const { order, update } = useOrder();
  const [prefs, setPrefs] = usePrintPrefs();
  const groups: { id: GroupBy; label: string }[] = [
    { id: "household", label: "Household" },
    { id: "team", label: "Team" },
    { id: "department", label: "Department" },
    { id: "group", label: "Class or group" },
    { id: "pickup", label: "Pickup location" },
  ];
  const available = groups.filter(
    (group) =>
      group.id === order.settings.packingGroupBy ||
      order.items.some((item) => item[group.id as "team"] !== ""),
  );
  return (
    <>
      <Field label="One slip for each" hint="Labels use the same grouping.">
        {(props) => (
          <Select
            {...props}
            value={order.settings.packingGroupBy}
            onChange={(event) =>
              update((current) =>
                updateSettings(current, { packingGroupBy: event.target.value as GroupBy }),
              )
            }
          >
            <option value="none">Customer</option>
            {available.map((group) => (
              <option key={group.id} value={group.id}>
                {group.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Page layout">
        {(props) => (
          <Select
            {...props}
            value={prefs.slipsPerPage}
            onChange={(event) => setPrefs({ slipsPerPage: event.target.value as "one" | "many" })}
          >
            <option value="one">New page for each slip</option>
            <option value="many">Fit several on a page</option>
          </Select>
        )}
      </Field>
      <BrandingHint />
    </>
  );
}

function BrandingHint() {
  const { order, update } = useOrder();
  const { repository, limits } = useAccount();
  const profile = useProfile(order.businessProfileId);
  void repository;
  if (!limits.branding) return null;
  return (
    <p className="text-muted-foreground text-[13px]">
      {profile
        ? `Printed with ${profile.name}'s details. `
        : "Add your business name and logo to these documents. "}
      <Link href="/settings/business" className="text-primary underline underline-offset-2">
        {profile ? "Change" : "Set them up"}
      </Link>
      {order.businessProfileId && !profile && (
        <button
          type="button"
          className="ml-2 underline"
          onClick={() => update((current) => ({ ...current, businessProfileId: null }))}
        >
          Use the default
        </button>
      )}
    </p>
  );
}

function PersonalizationOptions() {
  const { order, update } = useOrder();
  const products = [
    ...new Set(order.items.filter((item) => !item.excluded).map((item) => item.product)),
  ].filter(Boolean);
  const empty = buildPersonalization(order).length === 0;
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">
        {empty ? "No garment has a printed name or number yet. " : ""}Choose what each garment
        needs, and OrderFold lists any that are missing it.
      </p>
      {products.slice(0, 30).map((product) => (
        <Field key={product} label={product}>
          {(props) => (
            <Select
              {...props}
              value={order.settings.personalization[product] ?? ""}
              onChange={(event) => {
                const value = event.target.value as PersonalizationRule | "";
                update((current) => {
                  const personalization = { ...current.settings.personalization };
                  if (value === "") delete personalization[product];
                  else personalization[product] = value;
                  return updateSettings(current, { personalization });
                });
              }}
            >
              <option value="">Not set</option>
              <option value="none">Neither</option>
              <option value="name">Printed name</option>
              <option value="number">Number</option>
              <option value="both">Name and number</option>
            </Select>
          )}
        </Field>
      ))}
    </div>
  );
}

function LabelOptions({ problem }: { problem: string | null }) {
  const [prefs, setPrefs] = usePrintPrefs();
  const settings = prefs.labels;
  const set = (patch: Partial<LabelSettings>) => setPrefs({ labels: { ...settings, ...patch } });
  const geometry = labelGeometry(settings);
  const perPage = geometry.columns * geometry.rows;
  const numeric = (value: string) => (value.trim() === "" ? 0 : Number(value));
  const customFields = [
    ["width", "Width"], ["height", "Height"], ["columns", "Across"], ["rows", "Down"],
    ["marginLeft", "Left margin"], ["marginTop", "Top margin"], ["gapX", "Gap across"], ["gapY", "Gap down"],
  ] as const; // prettier-ignore
  return (
    <div className="space-y-4">
      <Field label="Label size">
        {(props) => (
          <Select
            {...props}
            value={settings.format}
            onChange={(event) => set({ format: event.target.value as LabelFormatId, startAt: 1 })}
          >
            {LABEL_FORMATS.map((format) => (
              <option key={format.id} value={format.id}>
                {format.name}
              </option>
            ))}
            <option value="custom">Custom size</option>
          </Select>
        )}
      </Field>
      {settings.format === "custom" && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Measurements in inches</legend>
          <div className="grid grid-cols-2 gap-3">
            {customFields.map(([key, label]) => (
              <Field key={key} label={label}>
                {(props) => (
                  <Input
                    {...props}
                    type="number"
                    step={key === "columns" || key === "rows" ? 1 : "any"}
                    min={0}
                    value={settings.custom[key]}
                    onChange={(event) =>
                      set({ custom: { ...settings.custom, [key]: numeric(event.target.value) } })
                    }
                  />
                )}
              </Field>
            ))}
          </div>
          <p className="text-muted-foreground mt-2 text-[13px]">
            For a thermal roll, use 1 across, 1 down and no margins.
          </p>
        </fieldset>
      )}
      {perPage > 1 && (
        <Field
          label="Start at label"
          hint={`Skip labels already used on the first sheet. 1 to ${perPage}, counted left to right.`}
        >
          {(props) => (
            <Input
              {...props}
              type="number"
              min={1}
              max={perPage}
              value={settings.startAt}
              onChange={(event) => set({ startAt: numeric(event.target.value) })}
            />
          )}
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nudge right">
          {(props) => (
            <Input
              {...props}
              type="number"
              step={0.01}
              min={-0.5}
              max={0.5}
              value={settings.offsetX}
              onChange={(event) => set({ offsetX: numeric(event.target.value) })}
            />
          )}
        </Field>
        <Field label="Nudge down">
          {(props) => (
            <Input
              {...props}
              type="number"
              step={0.01}
              min={-0.5}
              max={0.5}
              value={settings.offsetY}
              onChange={(event) => set({ offsetY: numeric(event.target.value) })}
            />
          )}
        </Field>
      </div>
      <p className="text-muted-foreground text-[13px]">
        Inches. Use these if your printer feeds off-center.
      </p>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={settings.showItems}
          onChange={(event) => set({ showItems: event.target.checked })}
        />{" "}
        List the items
      </label>
      <label className="flex items-start gap-2 text-sm">
        <Checkbox
          className="mt-0.5"
          checked={settings.showQr}
          onChange={(event) => set({ showQr: event.target.checked })}
        />
        <span>
          QR code
          <span className="text-muted-foreground block text-[13px]">
            Holds only the slip code, no customer details.
          </span>
        </span>
      </label>
      <p className="text-muted-foreground text-[13px]">
        Print at 100% or “Actual size”, and test on plain paper first.
      </p>
      {problem && (
        <Notice tone="error" role="alert">
          {problem}
        </Notice>
      )}
    </div>
  );
}
