import { createBrowserClient } from "@supabase/ssr";

/**
 * Used only for logging in, so the login service sees each person's own address when it limits
 * attempts. Orders never go through this client.
 */
export const authClient = () =>
  createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: { detectSessionInUrl: false },
    },
  ).auth;

const MESSAGES: Record<string, string> = {
  invalid_credentials: "That email and password don't match. Check them, or reset your password.",
  email_not_confirmed: "Confirm your email first. We sent you a link when you signed up.",
  weak_password: "Choose a longer or less common password.",
  same_password: "Choose a password that's different from your current one.",
  over_request_rate_limit: "Too many attempts. Wait a few minutes and try again.",
  over_email_send_rate_limit:
    "We just sent you an email. Wait a few minutes before asking for another.",
  signup_disabled: "New accounts are closed right now.",
  otp_expired: "This link was already used or has expired. Ask for a new one.",
  session_not_found: "Your session ended. Log in again.",
};

export function authMessage(error: { code?: string; name?: string }): string {
  if (error.name === "AuthRetryableFetchError")
    return "We couldn't reach the login service. Check your connection and try again.";
  return MESSAGES[error.code ?? ""] ?? "That didn't work. Try again in a moment.";
}
