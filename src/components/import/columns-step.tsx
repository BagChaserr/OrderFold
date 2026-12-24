"use client";

import { Check } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { Badge, Notice } from "@/components/ui/misc";
import { buildItems, type BuildResult } from "@/core/build/build-order";
import {
  columnLetter,
  describesProduct,
  detectImport,
  matchSizeHeader,
  readHeaders,
  sheetWidth,
  type Detection,
} from "@/core/build/detect";
import { FIELDS, LAYOUT_INFO } from "@/core/build/fields";
import { sumQuantity } from "@/core/aggregate";
import type { ImportTemplate } from "@/core/schema";
import type {
  ColumnRole,
  FieldKey,
  ImportConfig,
  LayoutKind,
  ParsedFile,
  ProductAttr,
  RawSheet,
} from "@/core/types";
import { useAccount } from "@/lib/account";
import { cn, plural } from "@/lib/utils";

const FIELD_GROUPS: { label: string; fields: FieldKey[] }[] = [
  {
    label: "Customer",
    fields: [
      "name",
      "firstName",
      "lastName",
      "orderRef",
      "email",
      "phone",
      "household",
      "team",
      "group",
      "department",
    ],
  },
  { label: "Garment", fields: ["product", "size", "color", "quantity", "brand", "style", "sku"] },
  {
    label: "Decoration",
    fields: [
      "design",
      "method",
      "location",
      "design2",
      "method2",
      "location2",
      "design3",
      "method3",
      "location3",
    ],
  },
  { label: "Personalization", fields: ["printedName", "number"] },
  { label: "Other", fields: ["notes", "paid", "pickup", "shipping", "rowTotal"] },
];

const PRODUCT_ATTRS: { attr: ProductAttr; label: string }[] = [
  { attr: "size", label: "A product's size" },
  { attr: "quantity", label: "A product's quantity" },
  { attr: "color", label: "A product's color" },
  { attr: "design", label: "A product's design" },
];

const roleValue = (role: ColumnRole): string =>
  role.kind === "field"
    ? `field:${role.field}`
    : role.kind === "product"
      ? `product:${role.attr}`
      : role.kind;

function parseRole(value: string, header: string, index: number, previous: ColumnRole): ColumnRole {
  const label = header || `Column ${columnLetter(index)}`;
  if (value === "ignore") return { kind: "ignore" };
  if (value === "custom") return { kind: "custom", label };
  if (value === "size") return { kind: "size", size: matchSizeHeader(header) ?? label };
  if (value.startsWith("product:")) {
    const attr = value.slice(8) as ProductAttr;
    const product =
      previous.kind === "product"
        ? previous.product
        : label.replace(/\s*(sizes?|qty|quantity|colou?r)$/i, "") || label;
    return { kind: "product", product, attr };
  }
  return { kind: "field", field: value.slice(6) as FieldKey };
}

export interface ColumnsResult {
  sheet: RawSheet;
  config: ImportConfig;
  name: string;
  customer: string;
  dueDate: string;
}

const PREVIEW_ROWS = 8;

export function ColumnsStep({
  file,
  preset,
  templates,
  onBack,
  onDone,
}: {
  file: ParsedFile;
  /** Starting values for a built-in sample. */
  preset?: { config: ImportConfig; customer: string };
  templates: ImportTemplate[];
  onBack: () => void;
  onDone: (result: ColumnsResult) => Promise<void>;
}) {
  const { repository, limits } = useAccount();
  const [sheetIndex, setSheetIndex] = useState(0);
  const sheet = file.sheets[sheetIndex]!;
  const [detection, setDetection] = useState<Detection>(() => detectImport(sheet));
  const [config, setConfig] = useState<ImportConfig>(preset?.config ?? detection.config);
  const [touched, setTouched] = useState<Set<number>>(new Set());
  const [name, setName] = useState(
    file.kind === "paste" ? "" : file.fileName.replace(/\.[^.]+$/, ""),
  );
  const [customer, setCustomer] = useState(preset?.customer ?? "");
  const [dueDate, setDueDate] = useState("");
  const [templateName, setTemplateName] = useState<string | null>(null);
  const [usedTemplate, setUsedTemplate] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const headers = useMemo(() => readHeaders(sheet, config.headerRow), [sheet, config.headerRow]);
  const width = sheetWidth(sheet);

  const redetect = (next: RawSheet, forced?: { headerRow?: number; layout?: LayoutKind }) => {
    const found = detectImport(next, forced);
    setDetection(found);
    setConfig({ ...found.config, defaults: config.defaults });
    setTouched(new Set());
    setUsedTemplate(null);
  };
  const patch = (change: Partial<ImportConfig>) =>
    setConfig((current) => ({ ...current, ...change }));
  const setRole = (index: number, role: ColumnRole) => {
    setTouched((current) => new Set(current).add(index));
    setConfig((current) => ({
      ...current,
      // A field belongs to one column, so choosing it again moves it.
      columns: current.columns.map((existing, at) => {
        if (at === index) return role;
        if (role.kind === "field" && existing.kind === "field" && existing.field === role.field) {
          return { kind: "custom", label: headers[at] || `Column ${columnLetter(at)}` };
        }
        return existing;
      }),
    }));
  };

  const matching = templates.filter(
    (template) =>
      template.headers.join("\u0001").toLowerCase() === headers.join("\u0001").toLowerCase(),
  );
  const result = useMemo<{ built: BuildResult | null; problem: string | null }>(() => {
    try {
      return { built: buildItems(sheet, config), problem: null };
    } catch (problem) {
      return {
        built: null,
        problem:
          problem instanceof Error ? problem.message : "These settings don't work with this sheet.",
      };
    }
  }, [sheet, config]);

  const hasProduct = describesProduct(config);
  const productNames = [
    ...new Set(config.columns.flatMap((role) => (role.kind === "product" ? [role.product] : []))),
  ];
  const hasPersonalization = config.columns.some(
    (role) => role.kind === "field" && (role.field === "number" || role.field === "printedName"),
  );
  const unsure = config.columns
    .map((role, index) => ({ role, index }))
    .filter(
      ({ index }) =>
        detection.guesses[index]?.confidence === "none" && !touched.has(index) && !usedTemplate,
    );
  const mapped = (field: FieldKey) =>
    config.columns.some((role) => role.kind === "field" && role.field === field);
  const sizeless =
    config.layout === "matrix" ? !config.columns.some((role) => role.kind === "size") : false;
  const garments = result.built ? sumQuantity(result.built.items) : 0;
  const previewRows = sheet.rows
    .map((row, index) => ({ row, index }))
    .filter(({ row, index }) => index > config.headerRow && row.some((cell) => cell.text !== ""))
    .slice(0, PREVIEW_ROWS);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (templateName?.trim()) {
        await repository.saveTemplate({
          id: crypto.randomUUID(),
          name: templateName.trim(),
          headers,
          config,
          updatedAt: new Date().toISOString(),
        });
        toast.success("Template saved");
        setTemplateName(null);
      }
      await onDone({ sheet, config, name, customer, dueDate });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "The order couldn't be created.");
      setBusy(false);
    }
  };

  return (
    <form
      className="space-y-7"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {error && (
        <Notice tone="error" role="alert">
          {error}
        </Notice>
      )}

      {matching.length > 0 && !usedTemplate && (
        <Notice
          tone="accent"
          title="You've mapped this layout before"
          action={
            <div className="flex flex-wrap gap-2">
              {matching.slice(0, 3).map((template) => (
                <Button
                  key={template.id}
                  size="sm"
                  onClick={() => {
                    setConfig({ ...template.config, headerRow: config.headerRow });
                    setUsedTemplate(template.name);
                  }}
                >
                  Use “{template.name}”
                </Button>
              ))}
            </div>
          }
        >
          The columns match a saved template.
        </Notice>
      )}
      {usedTemplate && (
        <Notice tone="success">
          Using your “{usedTemplate}” template. You can still change any column.
        </Notice>
      )}

      <section aria-labelledby="layout-heading">
        <h2 id="layout-heading" className="font-semibold">
          How is this sheet laid out?
        </h2>
        <div
          role="radiogroup"
          aria-labelledby="layout-heading"
          className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4"
        >
          {(Object.keys(LAYOUT_INFO) as LayoutKind[]).map((layout) => {
            const active = config.layout === layout;
            return (
              <label
                key={layout}
                className={cn(
                  "has-focus-visible:outline-ring flex cursor-pointer gap-2.5 rounded-md border p-3 text-sm has-focus-visible:outline-2",
                  active ? "border-primary bg-accent" : "hover:bg-muted",
                )}
              >
                <input
                  type="radio"
                  name="layout"
                  className="accent-primary mt-0.5"
                  checked={active}
                  onChange={() => redetect(sheet, { headerRow: config.headerRow, layout })}
                />
                <span>
                  <span className="font-medium">{LAYOUT_INFO[layout].label}</span>
                  {detection.config.layout === layout && active && !usedTemplate && (
                    <span className="sr-only"> (detected)</span>
                  )}
                  <span className="text-muted-foreground mt-0.5 block text-[13px]">
                    {LAYOUT_INFO[layout].description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-4">
          {file.sheets.length > 1 && (
            <Field label="Worksheet" className="w-60">
              {(props) => (
                <Select
                  {...props}
                  value={sheetIndex}
                  onChange={(event) => {
                    const index = Number(event.target.value);
                    setSheetIndex(index);
                    redetect(file.sheets[index]!);
                  }}
                >
                  {file.sheets.map((entry, index) => (
                    <option key={entry.name} value={index}>
                      {entry.name} ({plural(entry.rows.length, "row")}
                      {entry.hidden ? ", hidden" : ""})
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <Field label="Column names are in" className="w-60">
            {(props) => (
              <Select
                {...props}
                value={config.headerRow}
                onChange={(event) => redetect(sheet, { headerRow: Number(event.target.value) })}
              >
                <option value={-1}>No header row</option>
                {sheet.rows.slice(0, 25).map((row, index) =>
                  row.some((cell) => cell.text) ? (
                    <option key={index} value={index}>
                      Row {index + 1}:{" "}
                      {row
                        .map((cell) => cell.text)
                        .filter(Boolean)
                        .join(", ")
                        .slice(0, 40)}
                    </option>
                  ) : null,
                )}
              </Select>
            )}
          </Field>
        </div>
      </section>

      <section aria-labelledby="columns-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="columns-heading" className="font-semibold">
            Check what each column means
          </h2>
          <p className="text-muted-foreground text-sm">
            {unsure.length === 0
              ? "Every column is matched."
              : `${plural(unsure.length, "column")} not recognized. ${unsure.length === 1 ? "It is" : "They are"} kept as extra information unless you choose a field.`}
          </p>
        </div>
        {detection.reasons.length > 0 && !usedTemplate && (
          <Notice tone="warning" className="mt-3">
            <ul className="space-y-1">
              {detection.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </Notice>
        )}
        <div
          className="relative mt-3 overflow-x-auto rounded-lg border"
          tabIndex={0}
          role="region"
          aria-label="Columns and first rows"
        >
          <table className="text-left text-[13px]">
            <thead>
              <tr>
                <th
                  scope="col"
                  className="bg-panel text-muted-foreground border-b px-2 py-2 text-xs font-normal"
                >
                  Row
                </th>
                {Array.from({ length: width }, (_, index) => {
                  const role = config.columns[index] ?? { kind: "ignore" };
                  const header = headers[index] || `Column ${columnLetter(index)}`;
                  const confidence =
                    touched.has(index) || usedTemplate
                      ? "sure"
                      : detection.guesses[index]?.confidence;
                  return (
                    <th
                      key={index}
                      scope="col"
                      className={cn(
                        "bg-panel min-w-46 border-b border-l p-2 align-top font-normal",
                        role.kind === "ignore" && "opacity-60",
                      )}
                    >
                      <span className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="truncate font-medium" title={header}>
                          {header}
                        </span>
                        {confidence === "none" ? (
                          <Badge tone="warning">Check</Badge>
                        ) : confidence === "likely" ? (
                          <Badge tone="accent">Likely</Badge>
                        ) : (
                          <Check className="text-success size-3.5" aria-label="Matched" />
                        )}
                      </span>
                      <Select
                        aria-label={`Meaning of ${header}`}
                        className="h-8 text-[13px]"
                        value={roleValue(role)}
                        onChange={(event) =>
                          setRole(
                            index,
                            parseRole(event.target.value, headers[index] ?? "", index, role),
                          )
                        }
                      >
                        {config.layout === "matrix" && (
                          <option value="size">Quantity for one size</option>
                        )}
                        {(config.layout === "multi" || config.layout === "roster") && (
                          <optgroup label="A product column">
                            {PRODUCT_ATTRS.map(({ attr, label }) => (
                              <option key={attr} value={`product:${attr}`}>
                                {label}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {FIELD_GROUPS.map((group) => (
                          <optgroup key={group.label} label={group.label}>
                            {group.fields.map((field) => (
                              <option key={field} value={`field:${field}`}>
                                {FIELDS[field].label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                        <option value="custom">Extra information</option>
                        <option value="ignore">Don&apos;t import</option>
                      </Select>
                      {role.kind === "product" && (
                        <Input
                          aria-label={`Product name for ${header}`}
                          className="mt-1.5 h-8 text-[13px]"
                          value={role.product}
                          onChange={(event) =>
                            setRole(index, { ...role, product: event.target.value })
                          }
                        />
                      )}
                      {role.kind === "size" && (
                        <Input
                          aria-label={`Size for ${header}`}
                          className="mt-1.5 h-8 text-[13px]"
                          value={role.size}
                          onChange={(event) =>
                            setRole(index, { ...role, size: event.target.value })
                          }
                        />
                      )}
                      {role.kind === "field" && (
                        <span className="text-muted-foreground mt-1.5 block text-xs leading-snug">
                          {FIELDS[role.field].help}
                        </span>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {previewRows.map(({ row, index }) => (
                <tr key={index} className="border-b last:border-0">
                  <th scope="row" className="tabular text-muted-foreground px-2 py-1.5 font-normal">
                    {index + 1}
                  </th>
                  {Array.from({ length: width }, (_, column) => (
                    <td
                      key={column}
                      className={cn(
                        "max-w-64 truncate border-l px-2 py-1.5",
                        config.columns[column]?.kind === "ignore" && "opacity-45",
                      )}
                    >
                      {row[column]?.text}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="same-heading" className="space-y-4">
        <h2 id="same-heading" className="font-semibold">
          Same for every row
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {!config.columns.some((role) => role.kind === "product") && !mapped("product") && (
            <Field
              label="Product"
              hint="Needed, because no column names the garment."
              error={hasProduct ? undefined : "Type a product, such as T-Shirt."}
            >
              {(props) => (
                <Input
                  {...props}
                  value={config.defaults.product ?? ""}
                  onChange={(event) =>
                    patch({ defaults: { ...config.defaults, product: event.target.value } })
                  }
                />
              )}
            </Field>
          )}
          {(["color", "design", "method", "location"] as const).map((field) =>
            mapped(field) ||
            (field === "color" &&
              config.columns.some(
                (role) => role.kind === "product" && role.attr === "color",
              )) ? null : (
              <Field key={field} label={`${FIELDS[field].label} (optional)`}>
                {(props) => (
                  <Input
                    {...props}
                    value={config.defaults[field] ?? ""}
                    onChange={(event) =>
                      patch({ defaults: { ...config.defaults, [field]: event.target.value } })
                    }
                  />
                )}
              </Field>
            ),
          )}
        </div>
        {detection.fillDownSuggestion.length > 0 && (
          <label className="flex items-start gap-2.5 text-sm">
            <Checkbox
              className="mt-0.5"
              checked={config.fillDown.length > 0}
              onChange={(event) =>
                patch({ fillDown: event.target.checked ? detection.fillDownSuggestion : [] })
              }
            />
            <span>
              A blank{" "}
              {detection.fillDownSuggestion
                .map((field) => FIELDS[field].label.toLowerCase())
                .join(", ")}{" "}
              means “same as the row above”
              <span className="text-muted-foreground block text-[13px]">
                Some rows leave it blank under a filled one. Turn this on only if that is what your
                sheet means.
              </span>
            </span>
          </label>
        )}
        {hasPersonalization && productNames.length > 1 && (
          <fieldset className="text-sm">
            <legend className="font-medium">Which garments get the name and number?</legend>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
              {productNames.map((product) => {
                const chosen = config.personalizedProducts ?? productNames;
                return (
                  <label key={product} className="flex items-center gap-2">
                    <Checkbox
                      checked={chosen.includes(product)}
                      onChange={(event) =>
                        patch({
                          personalizedProducts: event.target.checked
                            ? [...chosen, product]
                            : chosen.filter((entry) => entry !== product),
                        })
                      }
                    />
                    {product}
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
      </section>

      <section aria-labelledby="details-heading" className="space-y-4">
        <h2 id="details-heading" className="font-semibold">
          Order details
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Order name">
            {(props) => (
              <Input
                {...props}
                value={name}
                maxLength={200}
                placeholder="Fall spirit wear"
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </Field>
          <Field label="Customer or organization (optional)">
            {(props) => (
              <Input
                {...props}
                value={customer}
                maxLength={200}
                onChange={(event) => setCustomer(event.target.value)}
              />
            )}
          </Field>
          <Field label="Due date (optional)">
            {(props) => (
              <Input
                {...props}
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            )}
          </Field>
        </div>
        {limits.templates && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex h-9 items-center gap-2 text-sm">
              <Checkbox
                checked={templateName !== null}
                onChange={(event) =>
                  setTemplateName(event.target.checked ? name || "My template" : null)
                }
              />
              Remember these columns for next time
            </label>
            {templateName !== null && (
              <Input
                aria-label="Template name"
                className="w-64"
                value={templateName}
                maxLength={100}
                onChange={(event) => setTemplateName(event.target.value)}
              />
            )}
          </div>
        )}
      </section>

      <div className="bg-background sticky bottom-0 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <p className="text-sm" aria-live="polite">
          {result.problem ? (
            <span className="text-destructive">{result.problem}</span>
          ) : sizeless ? (
            <span className="text-destructive">
              Choose “Quantity for one size” for at least one column.
            </span>
          ) : (
            <>
              Found <strong className="tabular">{plural(garments, "garment")}</strong> on{" "}
              {plural(result.built?.items.length ?? 0, "line")}.
            </>
          )}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onBack} disabled={busy}>
            Back
          </Button>
          <Button
            type="submit"
            loading={busy}
            disabled={!result.built || result.built.items.length === 0 || !hasProduct || sizeless}
          >
            Check this order
          </Button>
        </div>
      </div>
    </form>
  );
}
