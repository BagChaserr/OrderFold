"use client";

import { LayoutTemplate, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { EmptyState, Notice, PageHeader, Skeleton } from "@/components/ui/misc";
import { LAYOUT_INFO } from "@/core/build/fields";
import { TemplateDownloads } from "@/components/tools/template-downloads";
import type { ImportTemplate } from "@/core/schema";
import { useAccount } from "@/lib/account";
import { useAsync } from "@/lib/use-async";

export function TemplatesPage() {
  const { repository, loading, limits } = useAccount();
  const load = useCallback(() => repository.listTemplates(), [repository]);
  const { data, error, reload } = useAsync(load, !loading);
  const [deleting, setDeleting] = useState<ImportTemplate | null>(null);

  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <section>
        <PageHeader
          title="Import templates"
          description="Save how a spreadsheet's columns are matched, and use it again when the same layout comes back."
        />
        {!limits.templates && (
          <Notice
            tone="accent"
            title="Saved templates come with Professional"
            action={
              <Button asChild size="sm">
                <Link href="/pricing">Compare plans</Link>
              </Button>
            }
          >
            Columns are still matched automatically on every plan.
          </Notice>
        )}
        {error && (
          <Notice
            tone="error"
            role="alert"
            action={
              <Button size="sm" variant="outline" onClick={reload}>
                Try again
              </Button>
            }
          >
            {error}
          </Notice>
        )}
        {!data && !error && <Skeleton className="h-32" />}
        {data?.length === 0 && limits.templates && (
          <div className="rounded-lg border">
            <EmptyState
              icon={<LayoutTemplate />}
              title="No saved templates"
              action={
                <Button asChild>
                  <Link href="/orders/new">Upload a spreadsheet</Link>
                </Button>
              }
            >
              When you match columns for an order, tick “Remember these columns for next time”.
            </EmptyState>
          </div>
        )}
        {data && data.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {data.map((template) => (
              <li key={template.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{template.name}</p>
                  <p className="text-muted-foreground truncate text-[13px]">
                    {LAYOUT_INFO[template.config.layout].label}:{" "}
                    {template.headers.filter(Boolean).join(", ")}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Delete ${template.name}`}
                  onClick={() => setDeleting(template)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2 className="mb-1 font-semibold">Blank spreadsheets to start from</h2>
        <p className="text-muted-foreground mb-4 text-sm">
          One for each layout OrderFold reads, with example rows to replace.
        </p>
        <TemplateDownloads />
      </section>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete “${deleting?.name ?? ""}”?`}
        description="Orders you already imported with it don't change."
        confirmLabel="Delete template"
        onConfirm={() => {
          const target = deleting!;
          setDeleting(null);
          repository.deleteTemplate(target.id).then(
            () => {
              toast.success("Template deleted");
              reload();
            },
            (problem: unknown) =>
              toast.error(
                problem instanceof Error ? problem.message : "The template wasn't deleted.",
              ),
          );
        }}
      />
    </div>
  );
}
