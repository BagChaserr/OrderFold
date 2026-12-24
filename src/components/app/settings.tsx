"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Notice, PageHeader, Skeleton } from "@/components/ui/misc";
import { useAccount } from "@/lib/account";
import { IS_LOCAL } from "@/lib/mode";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/settings/business", label: "Business details", cloud: false },
  { href: "/settings/billing", label: "Plan and billing", cloud: true },
  { href: "/settings/team", label: "Team", cloud: true },
  { href: "/settings/account", label: "Account and data", cloud: false },
];

export function SettingsFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Settings" />
      <nav aria-label="Settings" className="relative mb-7 flex gap-5 overflow-x-auto border-b">
        {TABS.filter((tab) => !tab.cloud || !IS_LOCAL).map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={pathname === tab.href ? "page" : undefined}
            className={cn(
              "text-muted-foreground hover:text-foreground -mb-px border-b-2 border-transparent py-2.5 text-sm whitespace-nowrap",
              pathname === tab.href && "border-primary text-foreground font-medium",
            )}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}

/** Shows its content only to people with an account, and asks everyone else to sign in. */
export function SignedIn({ what, children }: { what: string; children: ReactNode }) {
  const { account, loading, error } = useAccount();
  const pathname = usePathname();
  if (loading) return <Skeleton className="h-48" />;
  if (error)
    return (
      <Notice tone="error" role="alert">
        {error}
      </Notice>
    );
  if (!account.signedIn)
    return (
      <Notice
        title={IS_LOCAL ? "Not available in local mode" : `Log in to ${what}`}
        action={
          !IS_LOCAL && (
            <Button asChild size="sm">
              <Link href={`/login?next=${pathname}`}>Log in</Link>
            </Button>
          )
        }
      >
        {IS_LOCAL
          ? "Connect Supabase to use accounts, teams and billing. DEPLOYMENT.md has the steps."
          : null}
      </Notice>
    );
  return children;
}
