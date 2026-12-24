"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Breadcrumbs } from "@/components/app/shell";
import { Notice, PageHeader } from "@/components/ui/misc";
import { createOrder } from "@/core/order";
import { findSample, rowsToSheet, sampleImport, type Sample } from "@/core/samples";
import type { ParsedFile } from "@/core/types";
import { useAccount } from "@/lib/account";
import { track } from "@/lib/analytics";
import { UpgradeError } from "@/lib/http";
import { localRepository } from "@/lib/store/local";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import { ColumnsStep, type ColumnsResult } from "./columns-step";
import { UploadStep } from "./upload-step";

const STEPS = ["Upload", "Columns", "Review", "Documents"];

export function Steps({ current }: { current: number }) {
  return (
    <ol className="mb-7 flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label="Progress">
      {STEPS.map((step, index) => (
        <li
          key={step}
          aria-current={index === current ? "step" : undefined}
          className={cn(
            "border-t-2 pt-2 pr-8",
            index <= current ? "border-primary font-medium" : "border-border text-muted-foreground",
          )}
        >
          {step}
        </li>
      ))}
    </ol>
  );
}

const sampleFile = (sample: Sample): ParsedFile => ({
  fileName: sample.fileName,
  kind: "csv",
  sheets: [rowsToSheet(sample.fileName, sample.rows)],
  notes: [],
});

export function NewOrder({ sampleId }: { sampleId?: string }) {
  const sample = sampleId ? findSample(sampleId) : undefined;
  const router = useRouter();
  const { repository, loading } = useAccount();
  const [started] = useState(() => (sample ? sampleFile(sample) : null));
  const [file, setFile] = useState<ParsedFile | null>(started);
  // Going back and uploading a file of your own makes it a real order.
  const isSample = sample !== undefined && file === started;
  const loadTemplates = useCallback(() => repository.listTemplates(), [repository]);
  const templates = useAsync(loadTemplates, !loading);

  const finish = async ({ sheet, config, name, customer, dueDate }: ColumnsResult) => {
    const order = createOrder({
      sheet,
      config,
      name: name || file!.fileName.replace(/\.[^.]+$/, ""),
      sourceName: file!.fileName,
      customer,
      dueDate,
      sampleId: sample && isSample ? sample.id : null,
    });
    try {
      await repository.saveOrder(order);
    } catch (error) {
      if (!(error instanceof UpgradeError)) throw error;
      // The plan's saved orders are full. The work is kept in this browser rather than lost.
      await localRepository.saveOrder(order);
    }
    track({ name: "upload_completed", kind: file!.kind, layout: config.layout });
    router.push(`/orders/${order.id}`);
  };

  return (
    <div className="mx-auto max-w-6xl">
      <Breadcrumbs items={[{ label: "Orders", href: "/orders" }, { label: "New order" }]} />
      <PageHeader
        title="New order"
        description={
          file
            ? `From ${file.fileName}`
            : "Bring in the spreadsheet you already have. You can fix anything before documents are made."
        }
      />
      {isSample && (
        <Notice tone="accent" className="mb-5">
          This is a sample order with made-up people. It never counts toward a plan.
        </Notice>
      )}
      <Steps current={file ? 1 : 0} />
      {file ? (
        <ColumnsStep
          key={file.fileName}
          file={file}
          preset={
            sample && isSample
              ? { config: sampleImport(sample).config, customer: sample.customer }
              : undefined
          }
          templates={templates.data ?? []}
          onBack={() => setFile(null)}
          onDone={finish}
        />
      ) : (
        <UploadStep onParsed={setFile} />
      )}
    </div>
  );
}
