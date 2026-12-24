"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";
import { trackOnce } from "@/lib/analytics";
import { api } from "@/lib/http";
import { safeNext } from "@/lib/next-path";
import { authClient, authMessage } from "@/lib/supabase-browser";
import { reloadAt } from "@/lib/utils";

const GOOGLE = process.env.NEXT_PUBLIC_GOOGLE_LOGIN === "on";

const email = z.string().trim().pipe(z.email("Type an email such as name@example.com"));
const newPassword = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(72, "Use at most 72 characters");

export function AuthFrame({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {description && <p className="text-muted-foreground mt-1.5 text-sm">{description}</p>}
      <div className="mt-6">{children}</div>
      {footer && <p className="text-muted-foreground mt-6 text-sm">{footer}</p>}
    </div>
  );
}

const linkStyle = "text-primary underline underline-offset-2";
const useNext = () => {
  const value = useSearchParams().get("next");
  return typeof window === "undefined" ? "/dashboard" : safeNext(value, window.location.origin);
};
const withNext = (path: string, next: string | null) =>
  next ? `${path}?next=${encodeURIComponent(next)}` : path;

function FormError({ children }: { children?: string }) {
  return children ? (
    <Notice tone="error" role="alert">
      {children}
    </Notice>
  ) : null;
}

function GoogleButton() {
  const next = useNext();
  const [error, setError] = useState<string>();
  if (!GOOGLE) return null;
  return (
    <div className="mb-5 space-y-5">
      <Button
        variant="outline"
        className="w-full"
        onClick={() =>
          void authClient()
            .signInWithOAuth({
              provider: "google",
              options: {
                redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
              },
            })
            .then(({ error: problem }) => problem && setError(authMessage(problem)))
        }
      >
        Continue with Google
      </Button>
      <FormError>{error}</FormError>
      <div className="text-muted-foreground before:bg-border after:bg-border flex items-center gap-3 text-[13px] before:h-px before:flex-1 after:h-px after:flex-1">
        or
      </div>
    </div>
  );
}

const loginSchema = z.object({ email, password: z.string().min(1, "Type your password") });

export function LoginForm() {
  const next = useNext();
  const params = useSearchParams();
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async (values) => {
    const { error } = await authClient().signInWithPassword(values);
    if (error) form.setError("root", { message: authMessage(error) });
    else reloadAt(next);
  });
  return (
    <AuthFrame
      title="Log in"
      footer={
        <>
          New to OrderFold?{" "}
          <Link className={linkStyle} href={withNext("/signup", params.get("next"))}>
            Create an account
          </Link>
        </>
      }
    >
      {params.get("problem") === "link" && (
        <Notice tone="warning" className="mb-5" title="That login link didn't work">
          It may have been used already. Log in here instead.
        </Notice>
      )}
      <GoogleButton />
      <form method="post" noValidate className="space-y-4" onSubmit={(event) => void submit(event)}>
        <Field label="Email" error={errors.email?.message}>
          {(props) => (
            <Input {...props} {...form.register("email")} type="email" autoComplete="email" />
          )}
        </Field>
        <Field label="Password" error={errors.password?.message}>
          {(props) => (
            <Input
              {...props}
              {...form.register("password")}
              type="password"
              autoComplete="current-password"
            />
          )}
        </Field>
        <FormError>{errors.root?.message}</FormError>
        <Button type="submit" className="w-full" loading={isSubmitting}>
          Log in
        </Button>
        <p className="text-sm">
          <Link className={linkStyle} href="/forgot-password">
            Forgot your password?
          </Link>
        </p>
      </form>
    </AuthFrame>
  );
}

const signupSchema = z.object({
  business: z.string().trim().max(120),
  email,
  password: newPassword,
});

function CheckEmail({ address, children }: { address: string; children: ReactNode }) {
  return (
    <div role="status">
      <MailCheck className="text-primary size-7" aria-hidden />
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Check your email</h1>
      <p className="text-muted-foreground mt-1.5 text-sm">
        We sent a message to <span className="text-foreground font-medium">{address}</span>.{" "}
        {children}
      </p>
      <p className="text-muted-foreground mt-4 text-sm">
        Nothing after a few minutes? Look in your spam folder.
      </p>
    </div>
  );
}

export function SignupForm() {
  const next = useNext();
  const params = useSearchParams();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(signupSchema),
    defaultValues: { business: "", email: "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async (values) => {
    const { data, error } = await authClient().signUp({
      email: values.email,
      password: values.password,
      options: {
        data: { business_name: values.business },
        emailRedirectTo: `${window.location.origin}${next}`,
      },
    });
    if (error) return form.setError("root", { message: authMessage(error) });
    trackOnce({ name: "account_created" });
    if (data.session) reloadAt(next);
    else setSentTo(values.email);
  });
  if (sentTo)
    return (
      <CheckEmail address={sentTo}>
        Select the link in it to finish creating your account. If you already have an account, log
        in instead.
      </CheckEmail>
    );
  return (
    <AuthFrame
      title="Create an account"
      description="Save orders and open them from any computer. The Free plan needs no card."
      footer={
        <>
          Already have an account?{" "}
          <Link className={linkStyle} href={withNext("/login", params.get("next"))}>
            Log in
          </Link>
        </>
      }
    >
      <GoogleButton />
      <form method="post" noValidate className="space-y-4" onSubmit={(event) => void submit(event)}>
        <Field label="Business name (optional)" error={errors.business?.message}>
          {(props) => (
            <Input {...props} {...form.register("business")} autoComplete="organization" />
          )}
        </Field>
        <Field label="Email" error={errors.email?.message}>
          {(props) => (
            <Input {...props} {...form.register("email")} type="email" autoComplete="email" />
          )}
        </Field>
        <Field label="Password" hint="At least 10 characters." error={errors.password?.message}>
          {(props) => (
            <Input
              {...props}
              {...form.register("password")}
              type="password"
              autoComplete="new-password"
            />
          )}
        </Field>
        <FormError>{errors.root?.message}</FormError>
        <Button type="submit" className="w-full" loading={isSubmitting}>
          Create account
        </Button>
        <p className="text-muted-foreground text-[13px]">
          By creating an account you agree to the{" "}
          <Link className={linkStyle} href="/terms">
            terms
          </Link>{" "}
          and the{" "}
          <Link className={linkStyle} href="/privacy">
            privacy policy
          </Link>
          .
        </p>
      </form>
    </AuthFrame>
  );
}

const forgotSchema = z.object({ email });

export function ForgotForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });
  const { errors, isSubmitting } = form.formState;
  const submit = form.handleSubmit(async (values) => {
    const { error } = await authClient().resetPasswordForEmail(values.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) form.setError("root", { message: authMessage(error) });
    else setSentTo(values.email);
  });
  if (sentTo)
    return (
      <CheckEmail address={sentTo}>
        If that address has an account, the message has a link to choose a new password.
      </CheckEmail>
    );
  return (
    <AuthFrame
      title="Reset your password"
      description="We'll email you a link to choose a new one."
      footer={
        <Link className={linkStyle} href="/login">
          Back to log in
        </Link>
      }
    >
      <form method="post" noValidate className="space-y-4" onSubmit={(event) => void submit(event)}>
        <Field label="Email" error={errors.email?.message}>
          {(props) => (
            <Input {...props} {...form.register("email")} type="email" autoComplete="email" />
          )}
        </Field>
        <FormError>{errors.root?.message}</FormError>
        <Button type="submit" className="w-full" loading={isSubmitting}>
          Email me a link
        </Button>
      </form>
    </AuthFrame>
  );
}

const resetSchema = z.object({ password: newPassword });

export function ResetForm() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const form = useForm({ resolver: zodResolver(resetSchema), defaultValues: { password: "" } });
  const { errors, isSubmitting } = form.formState;
  useEffect(() => {
    void authClient()
      .getSession()
      .then(({ data }) => setSignedIn(data.session !== null));
  }, []);
  const submit = form.handleSubmit(async (values) => {
    const { error } = await authClient().updateUser({ password: values.password });
    if (error) return form.setError("root", { message: authMessage(error) });
    // Whoever knew the old password is logged out everywhere else.
    await authClient()
      .signOut({ scope: "others" })
      .catch(() => undefined);
    reloadAt("/dashboard");
  });
  if (signedIn === null) return <div className="h-60" />;
  if (!signedIn)
    return (
      <AuthFrame
        title="This link doesn't work anymore"
        description="Password links work once and expire after an hour."
      >
        <Button asChild>
          <Link href="/forgot-password">Get a new link</Link>
        </Button>
      </AuthFrame>
    );
  return (
    <AuthFrame title="Choose a new password" description="Your other devices will be logged out.">
      <form method="post" noValidate className="space-y-4" onSubmit={(event) => void submit(event)}>
        <Field label="New password" hint="At least 10 characters." error={errors.password?.message}>
          {(props) => (
            <Input
              {...props}
              {...form.register("password")}
              type="password"
              autoComplete="new-password"
            />
          )}
        </Field>
        <FormError>{errors.root?.message}</FormError>
        <Button type="submit" className="w-full" loading={isSubmitting}>
          Save password
        </Button>
      </form>
    </AuthFrame>
  );
}

/** Email scanners open links by themselves and would use up a one-time link, so a person selects a button. */
export function ConfirmForm() {
  const params = useSearchParams();
  const next = useNext();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const token = params.get("token_hash");
  const recovery = params.get("type") === "recovery";
  const confirm = async () => {
    setBusy(true);
    const { error: problem } = await authClient().verifyOtp({
      token_hash: token ?? "",
      type: recovery ? "recovery" : "email",
    });
    if (problem) {
      setError(authMessage(problem));
      setBusy(false);
    } else reloadAt(recovery ? "/reset-password" : next);
  };
  return (
    <AuthFrame
      title={recovery ? "Reset your password" : "Finish creating your account"}
      description={
        recovery
          ? "Continue to choose a new password."
          : "Confirm that this email address is yours."
      }
    >
      <div className="space-y-4">
        <FormError>
          {token ? error : "This link is incomplete. Open it again from the email."}
        </FormError>
        {error ? (
          <Button asChild variant="outline">
            <Link href={recovery ? "/forgot-password" : "/login"}>
              {recovery ? "Get a new link" : "Log in"}
            </Link>
          </Button>
        ) : (
          <Button
            className="w-full"
            disabled={!token}
            loading={busy}
            onClick={() => void confirm()}
          >
            {recovery ? "Continue" : "Confirm my email"}
          </Button>
        )}
      </div>
    </AuthFrame>
  );
}

const TOKEN_KEY = "orderfold:invite";

export function InviteForm() {
  const [state, setState] = useState<"loading" | "signed-out" | "ready">("loading");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // The token sits after the #, so it never reaches a server log. It is kept while someone signs up.
    const token = window.location.hash.slice(1);
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
      history.replaceState(null, "", "/invite");
    }
    void authClient()
      .getSession()
      .then(({ data }) => setState(data.session ? "ready" : "signed-out"));
  }, []);
  const accept = async () => {
    setBusy(true);
    try {
      await api("/api/team/accept", { json: { token: localStorage.getItem(TOKEN_KEY) ?? "" } });
      localStorage.removeItem(TOKEN_KEY);
      reloadAt("/dashboard");
    } catch (problem) {
      setError(
        problem instanceof Error ? problem.message : "The invite wasn't accepted. Try again.",
      );
      setBusy(false);
    }
  };
  if (state === "loading") return <div className="h-60" />;
  return (
    <AuthFrame
      title="Join a team on OrderFold"
      description="You'll share orders, import templates and business details with the person who invited you. Your own workspace stays private, and you can switch between the two from the menu."
    >
      <div className="space-y-4">
        <FormError>{error}</FormError>
        {state === "ready" ? (
          <Button className="w-full" loading={busy} onClick={() => void accept()}>
            Join the team
          </Button>
        ) : (
          <div className="flex flex-col gap-2">
            <Button asChild>
              <Link href="/signup?next=/invite">Create an account to join</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/login?next=/invite">Log in to join</Link>
            </Button>
          </div>
        )}
      </div>
    </AuthFrame>
  );
}
