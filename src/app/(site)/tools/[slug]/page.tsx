import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd, Wrap } from "@/components/site/chrome";
import { Tool } from "@/components/tools/tools";
import { GUIDES, TOOLS, type ToolSlug } from "@/content/nav";
import { TOOL_PAGES } from "@/content/tools";
import { SITE_URL } from "@/lib/mode";

export const dynamicParams = false;
export const generateStaticParams = () => TOOLS.map(({ slug }) => ({ slug }));

type Props = PageProps<"/tools/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = TOOL_PAGES[slug as ToolSlug];
  return page
    ? {
        title: page.title,
        description: page.description,
        alternates: { canonical: `/tools/${slug}` },
      }
    : {};
}

export default async function Page({ params }: Props) {
  const slug = (await params).slug as ToolSlug;
  const page = TOOL_PAGES[slug];
  if (!page) notFound();
  const guide = GUIDES.find((entry) => entry.slug === page.guide)!;
  return (
    <Wrap className="pt-10">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: page.title,
          description: page.description,
          url: `${SITE_URL}/tools/${slug}`,
          applicationCategory: "BusinessApplication",
          operatingSystem: "Web",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        }}
      />
      <Link href="/tools" className="text-muted-foreground text-sm hover:underline">
        Free tools
      </Link>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">{page.title}</h1>
      <p className="text-muted-foreground mt-3 mb-8 max-w-2xl text-lg">{page.intro}</p>
      <Tool slug={slug} />
      <div className="prose-page mt-4">{page.body}</div>
      <p className="mt-10 border-t pt-6">
        Related guide:{" "}
        <Link href={`/guides/${guide.slug}`} className="text-primary underline underline-offset-2">
          {guide.name}
        </Link>
      </p>
    </Wrap>
  );
}
