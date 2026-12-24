"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import { useAccount } from "@/lib/account";
import { api } from "@/lib/http";
import { IS_LOCAL } from "@/lib/mode";
import { clearLocalData } from "@/lib/store/local";
import { downloadBytes, reloadAt } from "@/lib/utils";

export function AccountSettings() {
  const { account, repository, refresh } = useAccount();
  const [clearing, setClearing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const exportData = async () => {
    setExporting(true);
    try {
      const [list, templates, profiles, exports] = await Promise.all([
        repository.listOrders(),
        repository.listTemplates(),
        repository.listProfiles(),
        repository.listExports(),
      ]);
      const orders = [];
      for (const { id } of list) orders.push(await repository.getOrder(id));
      downloadBytes(
        JSON.stringify(
          { exportedAt: new Date().toISOString(), orders, templates, profiles, exports },
          null,
          2,
        ),
        "orderfold-data.json",
        "application/json",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Your data didn't download. Try again.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="divide-y [&>section]:py-6 [&>section:first-child]:pt-0">
      {account.signedIn && (
        <section>
          <h2 className="font-semibold">Login</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            You&apos;re logged in as <span className="text-foreground">{account.email}</span>.
          </p>
          <Button asChild variant="outline" size="sm" className="mt-3">
            <a href="/reset-password">Change password</a>
          </Button>
        </section>
      )}
      <section>
        <h2 className="font-semibold">Download your data</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Every order, template and business profile, in one JSON file.
        </p>
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => void exportData()}
          loading={exporting}
        >
          Download data
        </Button>
      </section>
      <section>
        <h2 className="font-semibold">Orders in this browser</h2>
        <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
          {IS_LOCAL || !account.signedIn
            ? "Orders, templates and business details are stored on this computer, in this browser."
            : "Sample orders, and any order you haven't moved to your account, are stored in this browser."}{" "}
          Clear them if you share this computer.
        </p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => setClearing(true)}>
          Clear this browser
        </Button>
      </section>
      {account.signedIn && (
        <section>
          <h2 className="font-semibold">Delete account</h2>
          <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
            Deletes your login and everything in the workspaces you own, and cancels any
            subscription right away.
          </p>
          <Button
            variant="destructive"
            size="sm"
            className="mt-3"
            onClick={() => setDeleting(true)}
          >
            Delete account
          </Button>
        </section>
      )}
      <ConfirmDialog
        open={clearing}
        onOpenChange={setClearing}
        title="Clear orders from this browser?"
        description="Orders, templates and business details stored here are deleted for good. Anything in an account stays there."
        confirmLabel="Clear this browser"
        onConfirm={() => {
          setClearing(false);
          clearLocalData().then(
            () => {
              toast.success("This browser is cleared");
              void refresh();
            },
            () =>
              toast.error(
                "The browser didn't clear its storage. Close other OrderFold tabs and try again.",
              ),
          );
        }}
      />
      {deleting && account.email && (
        <DeleteAccount email={account.email} onClose={() => setDeleting(false)} />
      )}
    </div>
  );
}

function DeleteAccount({ email, onClose }: { email: string; onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/account", { method: "DELETE", json: { email: typed, password } });
      await clearLocalData().catch(() => undefined);
      reloadAt("/?deleted=1");
    } catch (problem) {
      setError(
        problem instanceof Error ? problem.message : "Your account wasn't deleted. Try again.",
      );
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="Delete your account?"
      description="This can't be undone. Download your data first if you need it."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Keep account
          </Button>
          <Button
            type="submit"
            form="delete-account"
            variant="destructive"
            loading={busy}
            disabled={typed.trim().toLowerCase() !== email.toLowerCase()}
          >
            Delete account
          </Button>
        </>
      }
    >
      <form
        id="delete-account"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Field label={`Type ${email} to confirm`}>
          {(props) => (
            <Input
              {...props}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
            />
          )}
        </Field>
        <Field label="Password" hint="Leave it empty if you log in with Google.">
          {(props) => (
            <Input
              {...props}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          )}
        </Field>
        {error && (
          <Notice tone="error" role="alert">
            {error}
          </Notice>
        )}
      </form>
    </Dialog>
  );
}
