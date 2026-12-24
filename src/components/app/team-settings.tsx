"use client";

import { Copy, UserPlus } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form";
import { Notice, Skeleton } from "@/components/ui/misc";
import { useAccount } from "@/lib/account";
import { api } from "@/lib/http";
import { reloadAt } from "@/lib/utils";
import { useAsync } from "@/lib/use-async";

interface Team {
  members: { userId: string; email: string; role: "owner" | "member" }[];
  invitations: { id: string; createdAt: string; expiresAt: string }[];
}

export function TeamSettings() {
  const { account, limits } = useAccount();
  const load = useCallback(async () => (await (await api("/api/team")).json()) as Team, []);
  const { data, error, reload } = useAsync(load);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Team["members"][number] | null>(null);
  const owner = account.workspace?.role === "owner";

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
      reload();
    } catch (problem) {
      toast.error(problem instanceof Error ? problem.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (error)
    return (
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
    );
  if (!data) return <Skeleton className="h-48" />;
  const seats = data.members.length + data.invitations.length;

  return (
    <div className="space-y-6">
      {limits.members === 1 && (
        <Notice
          tone="accent"
          title="Working with other people comes with Business"
          action={
            <Button asChild size="sm">
              <Link href="/pricing">Compare plans</Link>
            </Button>
          }
        >
          Up to 10 people share the same orders, templates and business details.
        </Notice>
      )}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Members</h2>
          {owner && limits.members > 1 && (
            <Button
              size="sm"
              loading={busy}
              disabled={seats >= limits.members}
              onClick={() =>
                void act(async () => {
                  const { token } = (await (
                    await api("/api/team", { method: "POST", json: {} })
                  ).json()) as { token: string };
                  setLink(`${window.location.origin}/invite#${token}`);
                })
              }
            >
              {!busy && <UserPlus />} Create invite link
            </Button>
          )}
        </div>
        {link && (
          <Notice tone="success" title="Send this link to one person" className="mb-3">
            <p>
              It works once and expires in 7 days. You won&apos;t see it again after you leave this
              page.
            </p>
            <div className="mt-2 flex gap-2">
              <Input
                readOnly
                value={link}
                aria-label="Invite link"
                onFocus={(event) => event.target.select()}
              />
              <Button
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(link).then(
                    () => toast.success("Link copied"),
                    () => toast.error("The link wasn't copied. Select it and copy it yourself."),
                  );
                }}
              >
                <Copy /> Copy
              </Button>
            </div>
          </Notice>
        )}
        <ul className="divide-y rounded-lg border">
          {data.members.map((member) => (
            <li
              key={member.userId}
              className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <span className="min-w-0 truncate">{member.email}</span>
              <span className="text-muted-foreground flex shrink-0 items-center gap-3">
                {member.role === "owner" ? "Owner" : "Member"}
                {member.role !== "owner" && (owner || member.email === account.email) && (
                  <Button size="sm" variant="ghost" onClick={() => setRemoving(member)}>
                    {member.email === account.email ? "Leave" : "Remove"}
                    <span className="sr-only"> {member.email}</span>
                  </Button>
                )}
              </span>
            </li>
          ))}
          {data.invitations.map((invitation) => (
            <li
              key={invitation.id}
              className="text-muted-foreground flex items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              Unused invite link, expires{" "}
              {new Date(invitation.expiresAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })}
              {owner && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    void act(
                      async () =>
                        void (await api(`/api/team?invitation=${invitation.id}`, {
                          method: "DELETE",
                        })),
                    )
                  }
                >
                  Cancel invite
                </Button>
              )}
            </li>
          ))}
        </ul>
      </section>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={
          removing?.email === account.email
            ? "Leave this workspace?"
            : `Remove ${removing?.email ?? ""}?`
        }
        description="They lose access to this workspace's orders. Orders they made stay here."
        confirmLabel={removing?.email === account.email ? "Leave workspace" : "Remove member"}
        onConfirm={() => {
          const target = removing!;
          setRemoving(null);
          void act(async () => {
            await api(`/api/team?member=${target.userId}`, { method: "DELETE" });
            if (target.email === account.email) reloadAt("/dashboard");
          });
        }}
      />
    </div>
  );
}
