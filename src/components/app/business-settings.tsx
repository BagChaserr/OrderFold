"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ImageUp, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Notice, Skeleton } from "@/components/ui/misc";
import { profileSchema } from "@/core/schema";
import type { BusinessProfile } from "@/core/types";
import { useAccount } from "@/lib/account";
import { logoFromFile } from "@/lib/logo";
import { useAsync } from "@/lib/use-async";

const emptyProfile = (isDefault: boolean): BusinessProfile => ({
  id: crypto.randomUUID(),
  name: "",
  address: "",
  phone: "",
  email: "",
  website: "",
  logo: null,
  packingMessage: "",
  isDefault,
});

export function BusinessSettings() {
  const { repository, loading, limits } = useAccount();
  const load = useCallback(() => repository.listProfiles(), [repository]);
  const { data, error, reload } = useAsync(load, !loading);
  const [chosen, setChosen] = useState<string | null>(null);
  const [draft, setDraft] = useState<BusinessProfile | null>(null);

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
  if (!data) return <Skeleton className="h-96" />;
  const profile =
    draft ??
    data.find((entry) => entry.id === chosen) ??
    data.find((entry) => entry.isDefault) ??
    data[0] ??
    null;

  return (
    <div className="space-y-6">
      {!limits.branding && (
        <Notice
          tone="accent"
          title="Your details print on documents with Professional"
          action={
            <Button asChild size="sm">
              <Link href="/pricing">Compare plans</Link>
            </Button>
          }
        >
          You can fill them in now. Sample orders show how they look.
        </Notice>
      )}
      {(data.length > 1 || limits.businessProfiles > 1) && data.length > 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Business profile" className="w-64">
            {(props) => (
              <Select
                {...props}
                value={draft ? "new" : (profile?.id ?? "")}
                onChange={(event) => {
                  setDraft(null);
                  setChosen(event.target.value);
                }}
              >
                {data.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                    {entry.isDefault ? " (default)" : ""}
                  </option>
                ))}
                {draft && <option value="new">New profile</option>}
              </Select>
            )}
          </Field>
          <Button
            variant="outline"
            disabled={draft !== null || data.length >= limits.businessProfiles}
            onClick={() => setDraft(emptyProfile(false))}
          >
            <Plus /> Add profile
          </Button>
        </div>
      )}
      <ProfileForm
        key={profile?.id ?? "first"}
        profile={profile}
        saved={draft === null && profile !== null}
        onSaved={(id) => {
          setDraft(null);
          setChosen(id);
          reload();
        }}
        onDeleted={() => {
          setChosen(null);
          reload();
        }}
        onCancel={draft ? () => setDraft(null) : undefined}
      />
    </div>
  );
}

function ProfileForm({
  profile,
  saved,
  onSaved,
  onDeleted,
  onCancel,
}: {
  profile: BusinessProfile | null;
  saved: boolean;
  onSaved: (id: string) => void;
  onDeleted: () => void;
  onCancel?: () => void;
}) {
  const { repository } = useAccount();
  const [initial] = useState(() => profile ?? emptyProfile(true));
  const { register, handleSubmit, control, setValue, setError, formState } =
    useForm<BusinessProfile>({ resolver: zodResolver(profileSchema), defaultValues: initial });
  const logo = useWatch({ control, name: "logo" });
  const { errors, isSubmitting } = formState;
  const [confirming, setConfirming] = useState(false);

  const save = handleSubmit(async (values) => {
    try {
      await repository.saveProfile(values);
      toast.success("Business details saved");
      onSaved(values.id);
    } catch (error) {
      setError("root", {
        message: error instanceof Error ? error.message : "Your details weren't saved. Try again.",
      });
    }
  });

  return (
    <form onSubmit={(event) => void save(event)} noValidate className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Business name" error={errors.name?.message}>
          {(props) => <Input {...props} {...register("name")} autoComplete="organization" />}
        </Field>
        <Field label="Phone" error={errors.phone?.message}>
          {(props) => <Input {...props} {...register("phone")} type="tel" autoComplete="tel" />}
        </Field>
        <Field label="Email" error={errors.email?.message}>
          {(props) => <Input {...props} {...register("email")} type="email" autoComplete="email" />}
        </Field>
        <Field label="Website" error={errors.website?.message}>
          {(props) => <Input {...props} {...register("website")} autoComplete="url" />}
        </Field>
        <Field label="Address" className="sm:col-span-2" error={errors.address?.message}>
          {(props) => (
            <Textarea {...props} {...register("address")} rows={2} autoComplete="street-address" />
          )}
        </Field>
        <Field
          label="Message on packing slips"
          hint="Printed at the bottom of each customer's slip."
          className="sm:col-span-2"
          error={errors.packingMessage?.message}
        >
          {(props) => <Textarea {...props} {...register("packingMessage")} rows={2} />}
        </Field>
      </div>
      <Field
        label="Logo"
        hint="PNG or JPEG. Large images are resized in your browser."
        error={errors.logo?.message}
      >
        {(props) => (
          <div className="flex flex-wrap items-center gap-3">
            {logo && (
              // The logo is a data URL that the user picked, so image optimization has nothing to do.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logo}
                alt="Your logo"
                className="h-14 max-w-48 rounded border bg-white object-contain p-1"
              />
            )}
            <label className="focus-within:outline-ring hover:bg-muted inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-medium focus-within:outline-2 focus-within:outline-offset-2">
              <ImageUp className="size-4" aria-hidden /> {logo ? "Replace logo" : "Choose logo"}
              <input
                {...props}
                type="file"
                accept="image/png,image/jpeg"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  logoFromFile(file).then(
                    (value) => setValue("logo", value, { shouldValidate: true, shouldDirty: true }),
                    (problem: unknown) =>
                      setError("logo", {
                        message:
                          problem instanceof Error
                            ? problem.message
                            : "That image couldn't be read.",
                      }),
                  );
                }}
              />
            </label>
            {logo && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setValue("logo", null, { shouldDirty: true })}
              >
                Remove
              </Button>
            )}
          </div>
        )}
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox {...register("isDefault")} /> Use on documents by default
      </label>
      {errors.root && (
        <Notice tone="error" role="alert">
          {errors.root.message}
        </Notice>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={isSubmitting}>
          Save details
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        {saved && (
          <Button type="button" variant="ghost" onClick={() => setConfirming(true)}>
            <Trash2 /> Delete profile
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete these business details?"
        description="New documents will print without them."
        confirmLabel="Delete profile"
        onConfirm={() => {
          setConfirming(false);
          repository
            .deleteProfile(initial.id)
            .then(onDeleted, (problem: unknown) =>
              toast.error(
                problem instanceof Error ? problem.message : "The profile wasn't deleted.",
              ),
            );
        }}
      />
    </form>
  );
}
