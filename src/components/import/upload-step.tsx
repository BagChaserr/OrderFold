"use client";

import { ClipboardPaste, FileUp } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import { IMPORT_LIMITS } from "@/core/import/limits";
import type { ParsedFile } from "@/core/types";
import { parseText, parseUpload } from "@/lib/engine";
import { cn } from "@/lib/utils";

export function UploadStep({ onParsed }: { onParsed: (file: ParsedFile) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");

  const run = async (label: string, work: () => Promise<ParsedFile>) => {
    setBusy(label);
    setError(null);
    try {
      onParsed(await work());
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "This file couldn't be read.");
    } finally {
      setBusy(null);
    }
  };
  const upload = (file: File | undefined) => {
    if (!file) return;
    if (file.size > IMPORT_LIMITS.maxFileBytes) {
      setError(
        `${file.name} is larger than ${IMPORT_LIMITS.maxFileBytes / 1024 / 1024} MB. Remove images or extra sheets, or save the order's sheet as CSV.`,
      );
      return;
    }
    void run(`Reading ${file.name}`, () => parseUpload(file));
  };

  return (
    <div className="space-y-5">
      {error && (
        <Notice tone="error" role="alert" title="That didn't import">
          {error}
        </Notice>
      )}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          upload(event.dataTransfer.files[0]);
        }}
        className={cn(
          "flex flex-col items-center rounded-lg border-2 border-dashed px-6 py-14 text-center",
          dragging ? "border-primary bg-accent" : "border-input/50 bg-panel",
        )}
      >
        <FileUp className="text-muted-foreground size-8" strokeWidth={1.5} aria-hidden />
        <p className="mt-3 text-lg font-medium">
          {dragging ? "Drop it here" : "Drag your order spreadsheet here"}
        </p>
        <p className="text-muted-foreground mt-1 text-sm">
          Excel (.xlsx), CSV or TSV, up to {IMPORT_LIMITS.maxFileBytes / 1024 / 1024} MB. From
          Google Sheets, download it as .xlsx or .csv first.
        </p>
        <input
          ref={input}
          id="order-file"
          type="file"
          accept=".csv,.tsv,.txt,.xlsx,.xlsm,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          aria-label="Order spreadsheet"
          tabIndex={-1}
          onChange={(event) => {
            upload(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button size="lg" onClick={() => input.current?.click()} loading={busy !== null}>
            {busy ?? "Choose a file"}
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={() => setPasting(!pasting)}
            aria-expanded={pasting}
          >
            <ClipboardPaste /> Paste cells
          </Button>
        </div>
      </div>
      {pasting && (
        <div className="space-y-3 rounded-lg border p-4">
          <Field
            label="Pasted cells"
            hint="Select the cells in your spreadsheet, headers included, then copy and paste them here."
          >
            {(props) => (
              <Textarea
                {...props}
                rows={8}
                value={text}
                onChange={(event) => setText(event.target.value)}
                className="font-mono text-[13px]"
                spellCheck={false}
              />
            )}
          </Field>
          <Button
            onClick={() => void run("Reading cells", () => parseText(text))}
            disabled={text.trim() === ""}
            loading={busy !== null}
          >
            Use these cells
          </Button>
        </div>
      )}
      <p className="text-muted-foreground text-sm">
        Your spreadsheet is read in this browser and the file itself is never uploaded. No
        spreadsheet handy?{" "}
        <Link href="/demo" className="text-primary underline underline-offset-2">
          Try a sample order
        </Link>{" "}
        or{" "}
        <Link
          href="/tools/order-spreadsheet-template"
          className="text-primary underline underline-offset-2"
        >
          download a template
        </Link>
        .
      </p>
    </div>
  );
}
