"use client";

import {
  CircleHelp,
  FileSpreadsheet,
  LayoutDashboard,
  LayoutTemplate,
  LogIn,
  LogOut,
  Menu as MenuIcon,
  Plus,
  Settings,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Wordmark } from "@/components/brand";
import { ThemeMenu } from "@/components/theme";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";
import { PLANS } from "@/core/billing/plans";
import { AccountProvider, useAccount } from "@/lib/account";
import { IS_LOCAL } from "@/lib/mode";
import { api } from "@/lib/http";
import { cn, reloadAt } from "@/lib/utils";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/orders", label: "Orders", icon: FileSpreadsheet },
  { href: "/templates", label: "Import templates", icon: LayoutTemplate },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/help", label: "Help", icon: CircleHelp },
];

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="App" className="space-y-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "text-muted-foreground hover:bg-muted hover:text-foreground flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm",
              active && "bg-muted text-foreground font-medium",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function WorkspaceName() {
  const { account } = useAccount();
  const [busy, setBusy] = useState(false);
  if (account.workspaces.length < 2)
    return (
      <p className="truncate font-medium" title={account.workspace?.name}>
        {account.workspace?.name}
      </p>
    );
  const change = async (id: string) => {
    setBusy(true);
    try {
      await api("/api/account/workspace", { method: "PUT", json: { id } });
      reloadAt("/dashboard");
    } catch (problem) {
      toast.error(problem instanceof Error ? problem.message : "The workspace didn't change.");
      setBusy(false);
    }
  };
  return (
    <Select
      aria-label="Workspace"
      value={account.workspace?.id}
      disabled={busy}
      onChange={(event) => void change(event.target.value)}
    >
      {account.workspaces.map(({ id, name, role }) => (
        <option key={id} value={id}>
          {name}
          {role === "owner" ? " (yours)" : ""}
        </option>
      ))}
    </Select>
  );
}

function AccountPanel() {
  const { account, loading } = useAccount();
  if (IS_LOCAL) {
    return (
      <div className="text-muted-foreground px-2.5 text-[13px]">
        <Badge>Local mode</Badge>
        <p className="mt-1.5">No account or billing. Orders stay in this browser.</p>
      </div>
    );
  }
  if (loading) return <div className="h-10" />;
  if (!account.signedIn) {
    return (
      <div className="text-muted-foreground space-y-2 px-2.5 text-[13px]">
        <p>Orders are saved only in this browser.</p>
        <Button asChild variant="outline" size="sm" className="w-full">
          <Link href="/signup">Create an account</Link>
        </Button>
        <Link href="/login" className="hover:text-foreground flex items-center gap-1.5 py-1">
          <LogIn className="size-3.5" aria-hidden /> Log in
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-1 px-2.5 text-[13px]">
      <WorkspaceName />
      <p className="text-muted-foreground truncate" title={account.email ?? ""}>
        {account.email}
      </p>
      <div className="flex items-center justify-between pt-1">
        <Link href="/settings/billing" className="text-primary hover:underline">
          {PLANS[account.plan].name} plan
        </Link>
        <form action="/auth/logout" method="post">
          <button
            type="submit"
            className="text-muted-foreground hover:text-foreground flex items-center gap-1 py-1"
          >
            <LogOut className="size-3.5" aria-hidden /> Log out
          </button>
        </form>
      </div>
    </div>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const side = (
    <>
      <div className="px-2">
        <Button asChild className="w-full">
          <Link href="/orders/new" onClick={() => setOpen(false)}>
            <Plus /> New order
          </Link>
        </Button>
      </div>
      <Navigation onNavigate={() => setOpen(false)} />
      <div className="mt-auto border-t pt-4">
        <AccountPanel />
      </div>
    </>
  );
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="bg-panel sticky top-0 hidden h-dvh flex-col gap-4 border-r px-3 py-4 lg:flex">
        <div className="flex items-center justify-between pl-2">
          <Link href="/" aria-label="OrderFold home">
            <Wordmark />
          </Link>
          <ThemeMenu />
        </div>
        {side}
      </aside>
      <header className="bg-background sticky top-0 z-30 flex h-14 items-center justify-between border-b px-4 lg:hidden">
        <Link href="/" aria-label="OrderFold home">
          <Wordmark />
        </Link>
        <div className="flex items-center gap-1">
          <ThemeMenu />
          <Button
            variant="ghost"
            size="icon"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <MenuIcon />}
          </Button>
        </div>
      </header>
      {open && (
        <div
          id="mobile-menu"
          className="bg-background fixed inset-x-0 top-14 bottom-0 z-30 flex flex-col gap-4 overflow-y-auto px-3 py-4 lg:hidden"
        >
          {side}
        </div>
      )}
      <main id="main" className="min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
        {children}
      </main>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <AccountProvider>
      <Frame>{children}</Frame>
    </AccountProvider>
  );
}

export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-2">
      <ol className="text-muted-foreground flex min-w-0 flex-wrap items-center gap-1.5 text-[13px]">
        {items.map((item, index) => (
          <li key={item.label} className="flex min-w-0 items-center gap-1.5">
            {index > 0 && <span aria-hidden>/</span>}
            {item.href ? (
              <Link href={item.href} className="hover:text-foreground hover:underline">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-foreground max-w-[40ch] truncate">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
