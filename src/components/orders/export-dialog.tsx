"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { UpgradePrompt } from "@/components/billing/upgrade-prompt";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, Select } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import { DOC_INFO, DOC_KINDS, type DocKind } from "@/core/documents/types";
import type { ExportFormat } from "@/core/export";
import { finalizeOrder } from "@/core/order";
import { useAccount } from "@/lib/account";
import { track } from "@/lib/analytics";
import { findUnprintable } from "@/lib/engine";
import { exportOrder } from "@/lib/export-order";
import { UpgradeError, type UpgradeInfo } from "@/lib/http";
import { useOrder } from "@/lib/order-context";
import { usePrintPrefs } from "@/lib/prefs";
import { useAsync } from "@/lib/use-async";
import { plural } from "@/lib/utils";

const FORMATS: { id: Exclude<ExportFormat, "zip">; label: string; hint: string }[] = [
  { id: "pdf", label: "PDF", hint: "Ready to print." },
  { id: "xlsx", label: "Excel (.xlsx)", hint: "One row per line. Keeps numbers such as 07." },
  {
    id: "csv",
    label: "CSV",
    hint: "For other software. Excel drops the zero in 07 when it opens a CSV.",
  },
  {
    id: "html",
    label: "Printable web page (.html)",
    hint: "Opens in any browser. Prints every alphabet your computer has.",
  },
];

export function useProfile(profileId: string | null) {
  const { repository, loading, limits } = useAccount();
  const load = useCallback(() => repository.listProfiles(), [repository]);
  const { data } = useAsync(load, !loading);
  if (!limits.branding || !data) return null;
  return (
    data.find((profile) => profile.id === profileId) ??
    data.find((profile) => profile.isDefault) ??
    data[0] ??
    null
  );
}

const kindFromPath = (pathname: string): DocKind | "all" => {
  const last = pathname.split("/").at(-1) ?? "";
  if (last === "report") return "discrepancy";
  return DOC_KINDS.find((kind) => kind === last) ?? "all";
};

export function ExportButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Download /> Export
      </Button>
      {open && <ExportDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function ExportDialog({ onClose }: { onClose: () => void }) {
  const { order, review, counts, update, flush } = useOrder();
  const { account, repository, refresh } = useAccount();
  const pathname = usePathname();
  const [prefs, setPrefs] = usePrintPrefs();
  const [kind, setKind] = useState<DocKind | "all">(() => kindFromPath(pathname));
  const [format, setFormat] = useState<Exclude<ExportFormat, "zip">>("pdf");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upgrade, setUpgrade] = useState<UpgradeInfo | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const branding = useProfile(order.businessProfileId);
  const blocked = review.errors.length + review.openWarnings.length > 0 || !counts.ok;
  // The report exists to be shared while problems are still open.
  const allowed = !blocked || kind === "discrepancy";
  const chosen: ExportFormat = kind === "all" ? "zip" : format;

  useEffect(() => {
    let current = true;
    findUnprintable(order).then(
      (characters) => current && setMissing(characters),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [order]);

  const run = async () => {
    setBusy(true);
    setError(null);
    setUpgrade(null);
    try {
      let target = order;
      if (!blocked && !order.finalizedAt) {
        target = finalizeOrder(order);
        update(() => target);
        track({ name: "validation_completed" });
      }
      await flush();
      await exportOrder({
        order: target,
        kind,
        format: chosen,
        options: prefs,
        branding,
        repository,
        signedIn: account.signedIn,
      });
      toast.success("Download started");
      void refresh();
      onClose();
    } catch (problem) {
      if (problem instanceof UpgradeError) setUpgrade(problem.info);
      else setError(problem instanceof Error ? problem.message : "The export failed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => !next && !busy && onClose()}
      title="Export documents"
      description={
        allowed ? `Every document counts ${plural(counts.expected, "garment")}.` : undefined
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void run()} loading={busy} disabled={!allowed}>
            {busy ? "Preparing" : "Download"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!allowed && (
          <Notice
            tone="warning"
            title="Review this order first"
            action={
              <Button size="sm" variant="outline" asChild>
                <Link href={`/orders/${order.id}`} onClick={onClose}>
                  Review
                </Link>
              </Button>
            }
          >
            {[
              review.errors.length > 0 ? `${plural(review.errors.length, "error")} to fix` : "",
              review.openWarnings.length > 0
                ? `${plural(review.openWarnings.length, "warning")} to check`
                : "",
              counts.ok ? "" : "the counts don't match",
            ]
              .filter(Boolean)
              .join(" and ")}
            . The discrepancy report can be exported now.
          </Notice>
        )}
        <Field label="Document">
          {(props) => (
            <Select
              {...props}
              value={kind}
              onChange={(event) => setKind(event.target.value as DocKind | "all")}
            >
              <option value="all">Everything in one ZIP</option>
              {DOC_KINDS.map((entry) => (
                <option key={entry} value={entry}>
                  {DOC_INFO[entry].title}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {kind === "all" ? (
          <p className="text-muted-foreground text-sm">
            A PDF of each document, plus one Excel workbook with all the data.
          </p>
        ) : (
          <Field label="Format" hint={FORMATS.find((entry) => entry.id === format)?.hint}>
            {(props) => (
              <Select
                {...props}
                value={format}
                onChange={(event) => setFormat(event.target.value as typeof format)}
              >
                {FORMATS.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {(kind === "all" || (format !== "csv" && format !== "xlsx")) && kind !== "labels" && (
          <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
            <Field label="Paper" className="w-40">
              {(props) => (
                <Select
                  {...props}
                  value={prefs.paper}
                  onChange={(event) => setPrefs({ paper: event.target.value as "letter" | "a4" })}
                >
                  <option value="letter">US Letter</option>
                  <option value="a4">A4</option>
                </Select>
              )}
            </Field>
            <label className="flex h-9 items-center gap-2 text-sm">
              <Checkbox
                checked={prefs.blackAndWhite}
                onChange={(event) => setPrefs({ blackAndWhite: event.target.checked })}
              />
              No shading (saves toner)
            </label>
          </div>
        )}
        {missing.length > 0 && (kind === "all" || format === "pdf") && (
          <Notice tone="warning" title="Some characters won't print in the PDF">
            The PDF font has no {missing.slice(0, 8).join(" ")}, so “?” is printed instead. Choose
            the printable web page to keep them.
          </Notice>
        )}
        {error && (
          <Notice tone="error" role="alert">
            {error}
          </Notice>
        )}
        {upgrade && (
          <UpgradePrompt
            info={upgrade}
            orderId={account.signedIn && !order.isSample ? order.id : undefined}
          />
        )}
      </div>
    </Dialog>
  );
}
