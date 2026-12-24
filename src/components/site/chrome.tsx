import { Menu } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { ThemeMenu } from "@/components/theme";
import { Button } from "@/components/ui/button";
import { GUIDES, TOOLS } from "@/content/nav";
import { IS_LOCAL } from "@/lib/mode";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
  { href: "/tools", label: "Free tools" },
  { href: "/guides", label: "Guides" },
  { href: "/help", label: "Help" },
];

export const Wrap = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cn("mx-auto w-full max-w-6xl px-4 sm:px-6", className)}>{children}</div>
);

export function SiteHeader() {
  return (
    <header className="bg-background sticky top-0 z-30 border-b">
      <Wrap className="flex h-16 items-center gap-8">
        <Link href="/" aria-label="OrderFold home">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="hidden gap-6 text-sm md:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-muted-foreground hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeMenu />
          {!IS_LOCAL && (
            <Button asChild variant="ghost" className="hidden sm:inline-flex">
              <Link href="/login">Log in</Link>
            </Button>
          )}
          <Button asChild className="hidden sm:inline-flex">
            <Link href="/orders/new">Process an order</Link>
          </Button>
          <details className="group md:hidden">
            <summary
              aria-label="Menu"
              className="hover:bg-muted grid size-9 cursor-pointer list-none place-items-center rounded-md [&::-webkit-details-marker]:hidden"
            >
              <Menu className="size-5" aria-hidden />
            </summary>
            <nav
              aria-label="Menu"
              className="bg-background absolute inset-x-0 top-16 border-b px-4 py-3"
            >
              {[
                ...NAV,
                { href: "/orders/new", label: "Process an order" },
                ...(IS_LOCAL ? [] : [{ href: "/login", label: "Log in" }]),
              ].map((item) => (
                <Link key={item.href} href={item.href} className="block py-2.5">
                  {item.label}
                </Link>
              ))}
            </nav>
          </details>
        </div>
      </Wrap>
    </header>
  );
}

const Column = ({ title, links }: { title: string; links: { href: string; label: string }[] }) => (
  <div>
    <h2 className="text-sm font-medium">{title}</h2>
    <ul className="text-muted-foreground mt-3 space-y-2 text-sm">
      {links.map((link) => (
        <li key={link.href}>
          <Link href={link.href} className="hover:text-foreground hover:underline">
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  </div>
);

export function SiteFooter() {
  return (
    <footer className="bg-panel mt-24 border-t">
      <Wrap className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1.3fr_1.3fr]">
        <div className="text-muted-foreground text-sm">
          <Wordmark className="text-foreground" />
          <p className="mt-4 max-w-56">
            Production paperwork from the order spreadsheet you already have.
          </p>
          <p className="mt-4">© {new Date().getFullYear()} Nexovo Software LLC</p>
        </div>
        <Column
          title="Product"
          links={[
            { href: "/features", label: "Features" },
            { href: "/pricing", label: "Pricing" },
            { href: "/demo", label: "Sample orders" },
            { href: "/help", label: "Help" },
            { href: "/contact", label: "Contact" },
            { href: "/privacy", label: "Privacy" },
            { href: "/terms", label: "Terms" },
          ]}
        />
        <Column
          title="Free tools"
          links={TOOLS.map((tool) => ({ href: `/tools/${tool.slug}`, label: tool.name }))}
        />
        <Column
          title="Guides"
          links={GUIDES.map((guide) => ({ href: `/guides/${guide.slug}`, label: guide.name }))}
        />
      </Wrap>
    </footer>
  );
}

export const JsonLd = ({ data }: { data: object }) => (
  <script
    type="application/ld+json"
    dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
  />
);

export function FinalCta({
  title = "Your next order is probably already in a spreadsheet.",
}: {
  title?: string;
}) {
  return (
    <section className="bg-panel mt-24 border-y">
      <Wrap className="flex flex-col items-start justify-between gap-6 py-14 md:flex-row md:items-center">
        <h2 className="max-w-xl text-3xl font-semibold tracking-tight">{title}</h2>
        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href="/orders/new">Process an Order Free</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/demo">Try a Sample Order</Link>
          </Button>
        </div>
      </Wrap>
    </section>
  );
}
