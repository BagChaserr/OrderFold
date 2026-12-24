import type { Metadata } from "next";
import Link from "next/link";
import { Wrap } from "@/components/site/chrome";
import { TOOLS } from "@/content/nav";

export const metadata: Metadata = {
  title: "Free tools for custom apparel orders",
  description:
    "Size counters, a shirt quantity calculator, roster checks, order templates and packing slips. Free, with no account.",
  alternates: { canonical: "/tools" },
};

export default function Page() {
  return (
    <Wrap className="pt-14">
      <h1 className="text-4xl font-semibold tracking-tight">Free tools</h1>
      <p className="text-muted-foreground mt-3 max-w-2xl text-lg">
        For the small jobs around an apparel order. They run in your browser, and nothing you paste
        is uploaded.
      </p>
      <ul className="mt-10 grid border-t md:grid-cols-2 md:gap-x-12">
        {TOOLS.map((tool) => (
          <li key={tool.slug} className="border-b py-5">
            <Link href={`/tools/${tool.slug}`} className="font-semibold hover:underline">
              {tool.name}
            </Link>
            <p className="text-muted-foreground mt-1">{tool.summary}</p>
          </li>
        ))}
      </ul>
    </Wrap>
  );
}
