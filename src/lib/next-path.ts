/** Where to go after logging in. Anything that isn't a page of this site becomes the dashboard. */
export function safeNext(
  value: string | null | undefined,
  origin: string,
  fallback = "/dashboard",
): string {
  if (!value) return fallback;
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin || url.pathname.startsWith("//") || url.pathname.startsWith("/auth/"))
      return fallback;
    return `${url.pathname}${url.search}`;
  } catch {
    return fallback;
  }
}
