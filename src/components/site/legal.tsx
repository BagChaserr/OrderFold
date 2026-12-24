import type { ReactNode } from "react";
import { Notice } from "@/components/ui/misc";
import { Wrap } from "./chrome";

export function Legal({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <Wrap className="prose-page pt-14">
      <h1 className="text-4xl font-semibold tracking-tight">{title}</h1>
      <p className="text-muted-foreground mt-2 text-sm">Last changed {updated}</p>
      <Notice tone="warning" className="mt-6 max-w-[70ch]" title="Draft">
        A lawyer hasn&apos;t reviewed this yet. It describes how OrderFold works today.
      </Notice>
      {children}
    </Wrap>
  );
}
