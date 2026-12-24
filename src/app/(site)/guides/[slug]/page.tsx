import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FinalCta, JsonLd, Wrap } from "@/components/site/chrome";
import { GUIDE_PAGES } from "@/content/guides";
import { GUIDES, TOOLS, type GuideSlug } from "@/content/nav";
import { SITE_URL } from "@/lib/mode";

export const dynamicParams = false;
export const generateStaticParams = () => GUIDES.map(({ slug }) => ({ slug }));

type Props = PageProps<"/guides/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = GUIDE_PAGES[slug as GuideSlug];
  return page
    ? {
        title: page.title,
        description: page.description,
        alternates: { canonical: `/guides/${slug}` },
        openGraph: { type: "article", title: page.title, description: page.description },
      }
    : {};
}

export default async function Page({ params }: Props) {
  const slug = (await params).slug as GuideSlug;
  const page = GUIDE_PAGES[slug];
  if (!page) notFound();
  const tool = TOOLS.find((entry) => entry.slug === page.tool)!;
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Guides", item: `${SITE_URL}/guides` },
            {
              "@type": "ListItem",
              position: 2,
              name: page.title,
              item: `${SITE_URL}/guides/${slug}`,
            },
          ],
        }}
      />
      <Wrap className="grid gap-12 pt-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <article className="min-w-0">
          <Link href="/guides" className="text-muted-foreground text-sm hover:underline">
            Guides
          </Link>
          <h1 className="mt-3 max-w-[22ch] text-4xl font-semibold tracking-tight">
            {page.heading}
          </h1>
          <p className="text-muted-foreground mt-4 max-w-[60ch] text-lg">{page.lead}</p>
          <div className="prose-page">{page.body}</div>
        </article>
        <aside className="space-y-8 lg:pt-10">
          {page.sample && (
            <a href={`/samples/${page.sample.file}.pdf`} className="group block">
              <span className="block aspect-[85/110] max-w-72 overflow-hidden rounded border bg-white">
                <Image
                  src={`/samples/${page.sample.file}.png`}
                  alt=""
                  width={935}
                  height={1210}
                  sizes="300px"
                  className="h-full w-full object-cover object-top"
                />
              </span>
              <span className="mt-2 block text-sm group-hover:underline">
                {page.sample.caption} (PDF)
              </span>
            </a>
          )}
          <div className="border-t pt-5">
            <h2 className="text-muted-foreground text-sm">Free tool</h2>
            <Link href={`/tools/${tool.slug}`} className="mt-1 block font-semibold hover:underline">
              {tool.name}
            </Link>
            <p className="text-muted-foreground mt-1 text-sm">{tool.summary}</p>
          </div>
        </aside>
      </Wrap>
      <FinalCta title="Have the spreadsheet already? Skip the sorting." />
    </>
  );
}
