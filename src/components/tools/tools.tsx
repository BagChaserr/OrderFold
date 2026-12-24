"use client";

import { Copy, Download, Plus, Printer, Trash2 } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import type { DataTable } from "@/core/documents/types";
import { DEFAULT_LABEL_SETTINGS } from "@/core/documents/types";
import { buildDocument } from "@/core/documents/build";
import { MIME } from "@/core/export";
import { renderCsv } from "@/core/export/sheets";
import { detectImport } from "@/core/build/detect";
import { createOrder, updateSettings } from "@/core/order";
import { rowsToSheet } from "@/core/samples";
import {
  findNumberClashes,
  freeNumbers,
  readRoster,
  sortRoster,
  type RosterSort,
} from "@/core/tools/roster";
import { planShirts, tallySizes } from "@/core/tools/sizes";
import type { ToolSlug } from "@/content/nav";
import { DocumentView } from "@/components/site/document-view";
import { renderExport } from "@/lib/engine";
import { cn, downloadBytes, plural } from "@/lib/utils";
import { TemplateDownloads } from "./template-downloads";

const Panel = ({ left, right }: { left: ReactNode; right: ReactNode }) => (
  <div className="grid overflow-hidden rounded-lg border lg:grid-cols-2">
    <div className="min-w-0 space-y-4 p-5">{left}</div>
    <div className="bg-panel min-w-0 border-t p-5 lg:border-t-0 lg:border-l" aria-live="polite">
      {right}
    </div>
  </div>
);

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground py-10 text-center text-sm">{children}</p>
);

const TH = "border-b px-3 py-2 text-left font-medium";
const TD = "border-b px-3 py-2";

function copy(text: string) {
  navigator.clipboard.writeText(text).then(
    () => toast.success("Copied. Paste it into a spreadsheet."),
    () => toast.error("The table wasn't copied. Select it and copy it yourself."),
  );
}

function SizeTable({ sizes, total }: { sizes: { size: string; count: number }[]; total: number }) {
  return (
    <>
      <table className="bg-background w-full text-sm">
        <thead>
          <tr>
            <th scope="col" className={TH}>
              Size
            </th>
            <th scope="col" className={cn(TH, "text-right")}>
              Shirts
            </th>
          </tr>
        </thead>
        <tbody>
          {sizes.map((entry) => (
            <tr key={entry.size}>
              <td className={TD}>{entry.size}</td>
              <td className={cn(TD, "tabular text-right")}>{entry.count}</td>
            </tr>
          ))}
          <tr className="font-semibold">
            <td className={TD}>Total</td>
            <td className={cn(TD, "tabular text-right")}>{total}</td>
          </tr>
        </tbody>
      </table>
      <Button
        variant="outline"
        size="sm"
        className="mt-4"
        onClick={() =>
          copy(
            [...sizes.map((entry) => `${entry.size}\t${entry.count}`), `Total\t${total}`].join(
              "\n",
            ),
          )
        }
      >
        <Copy /> Copy table
      </Button>
    </>
  );
}

function SizeCounter() {
  const [text, setText] = useState("Large\nM\nMedium\nXXL\nYouth L\nS x 4\n2XL\nlg");
  const tally = tallySizes(text);
  return (
    <Panel
      left={
        <Field label="Sizes" hint="One per line, or separated by commas. “L x 12” counts as 12.">
          {(props) => (
            <Textarea
              {...props}
              rows={12}
              value={text}
              maxLength={200_000}
              spellCheck={false}
              onChange={(event) => setText(event.target.value)}
              className="font-mono"
            />
          )}
        </Field>
      }
      right={
        <>
          {tally.unclear.length > 0 && (
            <Notice
              tone="warning"
              className="mb-4"
              title={`${plural(tally.unclear.length, "entry isn't", "entries aren't")} counted`}
            >
              {tally.unclear
                .slice(0, 5)
                .map((entry) =>
                  entry.suggestion
                    ? `“${entry.text}” may mean ${entry.suggestion}`
                    : `“${entry.text}”`,
                )
                .join(", ")}
              . Correct {tally.unclear.length === 1 ? "it" : "them"} in the list.
            </Notice>
          )}
          {tally.total > 0 ? (
            <SizeTable sizes={tally.sizes} total={tally.total} />
          ) : (
            <Empty>Your counts appear here.</Empty>
          )}
        </>
      }
    />
  );
}

const CURVE = [
  { size: "S", share: 15 },
  { size: "M", share: 28 },
  { size: "L", share: 28 },
  { size: "XL", share: 18 },
  { size: "2XL", share: 8 },
  { size: "3XL", share: 3 },
];

function QuantityPlanner() {
  const [people, setPeople] = useState("75");
  const [extra, setExtra] = useState("5");
  const [curve, setCurve] = useState(CURVE);
  const whole = (text: string, max: number) =>
    Math.min(max, Math.max(0, Math.floor(Number(text) || 0)));
  const plan = planShirts(
    whole(people, 100_000),
    Math.min(100, Math.max(0, Number(extra) || 0)),
    curve,
  );
  const sum = curve.reduce((total, entry) => total + entry.share, 0);
  return (
    <Panel
      left={
        <>
          <div className="grid grid-cols-2 gap-4">
            <Field label="People">
              {(props) => (
                <Input
                  {...props}
                  inputMode="numeric"
                  value={people}
                  onChange={(event) => setPeople(event.target.value)}
                />
              )}
            </Field>
            <Field label="Extras (%)" hint="Late orders and misprints">
              {(props) => (
                <Input
                  {...props}
                  inputMode="decimal"
                  value={extra}
                  onChange={(event) => setExtra(event.target.value)}
                />
              )}
            </Field>
          </div>
          <fieldset>
            <legend className="text-sm font-medium">How your group splits by size</legend>
            <p className="text-muted-foreground mt-1 text-[13px]">
              These numbers are only a starting point, not survey data. Change them to match your
              group&apos;s last order.
            </p>
            <div className="mt-3 grid grid-cols-3 gap-3">
              {curve.map((entry, index) => (
                <Field key={entry.size} label={entry.size}>
                  {(props) => (
                    <Input
                      {...props}
                      inputMode="decimal"
                      value={entry.share}
                      onChange={(event) =>
                        setCurve(
                          curve.map((other, at) =>
                            at === index
                              ? {
                                  ...other,
                                  share: Math.min(
                                    1000,
                                    Math.max(0, Number(event.target.value) || 0),
                                  ),
                                }
                              : other,
                          ),
                        )
                      }
                    />
                  )}
                </Field>
              ))}
            </div>
            {sum !== 100 && (
              <p className="text-muted-foreground mt-2 text-[13px]">
                These add up to {sum}. That&apos;s fine: only their proportions matter.
              </p>
            )}
          </fieldset>
        </>
      }
      right={
        plan.total > 0 && sum > 0 ? (
          <>
            <p className="mb-4 text-sm">
              <span className="text-3xl font-semibold tracking-tight">
                {plan.total.toLocaleString("en-US")}
              </span>{" "}
              shirts, including {plural(plan.extras, "extra")}
            </p>
            <SizeTable sizes={plan.sizes} total={plan.total} />
          </>
        ) : (
          <Empty>Type how many people need a shirt.</Empty>
        )
      }
    />
  );
}

const ROSTER =
  "Player\tTeam\tNumber\tSize\nCaleb Foster\tHawks\t07\tYouth M\nDiego Marin\tHawks\t12\tYouth M\nEli Watanabe\tHawks\t00\tYouth L\nMateo Silva\tHawks\t12\tYouth L\nTheo Brandt\tHawks\t7\tYouth M";

const RosterInput = ({ text, onChange }: { text: string; onChange: (text: string) => void }) => (
  <Field
    label="Roster"
    hint="Paste cells from a spreadsheet, or type one player per line, such as “12 Maya Torres”."
  >
    {(props) => (
      <Textarea
        {...props}
        rows={12}
        value={text}
        maxLength={500_000}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        className="font-mono"
      />
    )}
  </Field>
);

function useRoster() {
  const [text, setText] = useState(ROSTER);
  let players: ReturnType<typeof readRoster> = [];
  let error: string | null = null;
  try {
    players = readRoster(text);
  } catch (problem) {
    error = problem instanceof Error ? problem.message : "That roster couldn't be read.";
  }
  return { text, setText, players, error };
}

function NumberChecker() {
  const { text, setText, players, error } = useRoster();
  const clashes = findNumberClashes(players);
  const missing = players.filter((player) => player.number === "");
  return (
    <Panel
      left={<RosterInput text={text} onChange={setText} />}
      right={
        error || players.length === 0 ? (
          <Empty>{error ?? "Paste a roster to check it."}</Empty>
        ) : (
          <div className="space-y-4">
            {clashes.length === 0 ? (
              <Notice tone="success" title="No repeated numbers">
                {plural(players.length, "player")} checked.
              </Notice>
            ) : (
              <>
                <h2 className="font-semibold">{plural(clashes.length, "repeated number")}</h2>
                <ul className="bg-background divide-y rounded-md border">
                  {clashes.map((clash) => (
                    <li key={`${clash.team}${clash.number}`} className="px-4 py-3 text-sm">
                      <p className="font-medium">
                        Number {clash.number}
                        {clash.team && `, ${clash.team}`}
                      </p>
                      <p className="mt-1">
                        {clash.players
                          .map((player) => `${player.name || "No name"} (${player.number})`)
                          .join(", ")}
                      </p>
                      <p className="text-muted-foreground mt-1 text-[13px]">
                        Free on this team: {freeNumbers(players, clash.team).join(", ")}
                      </p>
                    </li>
                  ))}
                </ul>
                <p className="text-muted-foreground text-[13px]">
                  7 and 07 count as a repeat because they&apos;re hard to tell apart on a field. 0
                  and 00 don&apos;t.
                </p>
              </>
            )}
            {missing.length > 0 && (
              <Notice
                tone="warning"
                title={`${plural(missing.length, "player has", "players have")} no number`}
              >
                {missing
                  .slice(0, 8)
                  .map((player) => player.name)
                  .join(", ")}
              </Notice>
            )}
          </div>
        )
      }
    />
  );
}

function RosterOrganizer() {
  const { text, setText, players, error } = useRoster();
  const [by, setBy] = useState<RosterSort>("number");
  const sorted = sortRoster(players, by);
  const table: DataTable = {
    name: "Roster",
    columns: ["Team", "Number", "Player", "Size"].map((label) => ({ label, type: "text" })),
    rows: sorted.map((player) => [player.team, player.number, player.name, player.size]),
  };
  return (
    <Panel
      left={<RosterInput text={text} onChange={setText} />}
      right={
        error || players.length === 0 ? (
          <Empty>{error ?? "Paste a roster to sort it."}</Empty>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <Field label="Sort each team by" className="w-40">
                {(props) => (
                  <Select
                    {...props}
                    value={by}
                    onChange={(event) => setBy(event.target.value as RosterSort)}
                  >
                    <option value="number">Number</option>
                    <option value="name">Name</option>
                    <option value="size">Size</option>
                  </Select>
                )}
              </Field>
              <Button
                variant="outline"
                size="sm"
                onClick={() => downloadBytes(renderCsv(table) as BlobPart, "roster.csv", MIME.csv)}
              >
                <Download /> Download CSV
              </Button>
            </div>
            <div
              className="relative max-h-[420px] overflow-auto"
              tabIndex={0}
              role="group"
              aria-label="Sorted roster"
            >
              <table className="bg-background w-full text-sm">
                <thead>
                  <tr>
                    {table.columns.map((column) => (
                      <th key={column.label} scope="col" className={TH}>
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row, index) => (
                    <tr key={index}>
                      {row.map((value, at) => (
                        <td key={at} className={cn(TD, at === 1 && "tabular")}>
                          {value}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )
      }
    />
  );
}

interface SlipItem {
  key: string;
  product: string;
  size: string;
  quantity: string;
}

const SLIP_ID = "00000000-0000-4000-8000-000000000001";
const SLIP_DATE = new Date("2026-01-01T12:00:00Z");

function SlipGenerator() {
  const id = useId();
  const [job, setJob] = useState("Fall spirit wear");
  const [person, setPerson] = useState("Maya Torres");
  const [business, setBusiness] = useState("");
  const [message, setMessage] = useState("Thank you for your order!");
  const [blackAndWhite, setBlackAndWhite] = useState(false);
  const [items, setItems] = useState<SlipItem[]>([
    { key: "1", product: "Navy hoodie", size: "M", quantity: "1" },
    { key: "2", product: "Navy tee", size: "M", quantity: "2" },
  ]);
  const [busy, setBusy] = useState(false);
  const change = (key: string, patch: Partial<SlipItem>) =>
    setItems(items.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  const filled = items.filter((item) => item.product.trim() !== "");
  const bad = filled.find((item) => !/^[1-9]\d{0,4}$/.test(item.quantity.trim()));
  const sheet = rowsToSheet("Slip", [
    ["Name", "Product", "Size", "Quantity"],
    ...filled.map((item) => [person.trim() || "Customer", item.product, item.size, item.quantity]),
  ]);
  const built = createOrder({
    sheet,
    config: detectImport(sheet, { headerRow: 0, layout: "rows" }).config,
    name: job.trim() || "Order",
    sourceName: "Packing slip",
    id: SLIP_ID,
    now: SLIP_DATE,
  });
  // Every line is for the one customer in the form.
  const order = updateSettings(built, { sameName: "combine" });
  const branding =
    business.trim() || message.trim()
      ? {
          id: SLIP_ID,
          name: business.trim(),
          address: "",
          phone: "",
          email: "",
          website: "",
          logo: null,
          packingMessage: message.trim(),
          isDefault: true,
        }
      : null;
  const options = {
    paper: "letter" as const,
    blackAndWhite,
    purchasingView: "matrix" as const,
    slipsPerPage: "one" as const,
    labels: DEFAULT_LABEL_SETTINGS,
    branding,
  };
  const ready = filled.length > 0 && !bad;

  const save = async () => {
    setBusy(true);
    try {
      const file = await renderExport({ order, kind: "packing", format: "pdf", options });
      downloadBytes(file.bytes as BlobPart, "packing-slip.pdf", file.mime);
    } catch {
      toast.error("The PDF wasn't made. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      left={
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Customer">
              {(props) => (
                <Input
                  {...props}
                  value={person}
                  maxLength={120}
                  onChange={(event) => setPerson(event.target.value)}
                />
              )}
            </Field>
            <Field label="Order name">
              {(props) => (
                <Input
                  {...props}
                  value={job}
                  maxLength={120}
                  onChange={(event) => setJob(event.target.value)}
                />
              )}
            </Field>
            <Field label="Your business (optional)">
              {(props) => (
                <Input
                  {...props}
                  value={business}
                  maxLength={120}
                  onChange={(event) => setBusiness(event.target.value)}
                />
              )}
            </Field>
            <Field label="Message (optional)">
              {(props) => (
                <Input
                  {...props}
                  value={message}
                  maxLength={300}
                  onChange={(event) => setMessage(event.target.value)}
                />
              )}
            </Field>
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Items</legend>
            <div className="space-y-2">
              {items.map((item, index) => (
                <div key={item.key} className="flex gap-2">
                  <Input
                    aria-label={`Item ${index + 1}`}
                    placeholder="Item"
                    value={item.product}
                    maxLength={120}
                    onChange={(event) => change(item.key, { product: event.target.value })}
                  />
                  <Input
                    aria-label={`Size of item ${index + 1}`}
                    placeholder="Size"
                    className="w-20"
                    value={item.size}
                    maxLength={20}
                    onChange={(event) => change(item.key, { size: event.target.value })}
                  />
                  <Input
                    aria-label={`Quantity of item ${index + 1}`}
                    placeholder="Qty"
                    inputMode="numeric"
                    className="w-16"
                    value={item.quantity}
                    maxLength={5}
                    onChange={(event) => change(item.key, { quantity: event.target.value })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove item ${index + 1}`}
                    onClick={() => setItems(items.filter((other) => other.key !== item.key))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
            </div>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={items.length >= 60}
              onClick={() =>
                setItems([
                  ...items,
                  { key: `${id}${Date.now()}`, product: "", size: "", quantity: "1" },
                ])
              }
            >
              <Plus /> Add item
            </Button>
          </fieldset>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={blackAndWhite}
              onChange={(event) => setBlackAndWhite(event.target.checked)}
            />{" "}
            Black and white
          </label>
        </>
      }
      right={
        <>
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-destructive text-sm">
              {bad ? `Type a whole number for ${bad.product}.` : ""}
            </p>
            <Button onClick={() => void save()} loading={busy} disabled={!ready}>
              {!busy && <Printer />} Download PDF
            </Button>
          </div>
          {ready ? (
            <div className="bg-white p-5">
              {branding?.name && (
                <p className="mb-3 text-sm font-semibold text-[#15171c]">{branding.name}</p>
              )}
              <DocumentView model={buildDocument(order, "packing", options)} />
            </div>
          ) : (
            <Empty>Add an item to see the slip.</Empty>
          )}
        </>
      }
    />
  );
}

export function Tool({ slug }: { slug: ToolSlug }) {
  switch (slug) {
    case "t-shirt-size-breakdown-calculator":
      return <SizeCounter />;
    case "shirt-quantity-calculator":
      return <QuantityPlanner />;
    case "jersey-number-duplicate-checker":
      return <NumberChecker />;
    case "team-roster-organizer":
      return <RosterOrganizer />;
    case "packing-slip-generator":
      return <SlipGenerator />;
    case "order-spreadsheet-template":
      return <TemplateDownloads />;
  }
}
