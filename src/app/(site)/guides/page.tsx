import type { Metadata } from "next";
import Link from "next/link";
import { Wrap } from "@/components/site/chrome";
import { GUIDE_PAGES } from "@/content/guides";
import { GUIDES } from "@/content/nav";

export const metadata: Metadata = {
  title: "Guides for custom apparel orders",
  description:
    "Short guides to order spreadsheets, production worksheets, size breakdowns, uniforms and packing slips.",
  alternates: { canonical: "/guides" },
};

export default function Page() {
  return (
    <Wrap className="pt-14">
      <h1 className="text-4xl font-semibold tracking-tight">Guides</h1>
      <p className="text-muted-foreground mt-3 max-w-2xl text-lg">
        Practical notes on getting a group order from a spreadsheet to the right bags.
      </p>
      <ul className="mt-10 max-w-3xl border-t">
        {GUIDES.map(({ slug }) => (
          <li key={slug} className="border-b py-5">
            <Link href={`/guides/${slug}`} className="text-lg font-semibold hover:underline">
              {GUIDE_PAGES[slug].heading}
            </Link>
            <p className="text-muted-foreground mt-1">{GUIDE_PAGES[slug].lead}</p>
          </li>
        ))}
      </ul>
    </Wrap>
  );
}
