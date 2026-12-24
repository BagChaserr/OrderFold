import { NextResponse } from "next/server";
import { IS_LOCAL, SITE_URL } from "@/lib/mode";
import { safeNext } from "@/lib/next-path";
import { userClient } from "@/server/supabase";

/** Google sends people back here with a one-time code. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (!IS_LOCAL && code) {
    const { error } = await (await userClient()).auth.exchangeCodeForSession(code);
    if (!error)
      return NextResponse.redirect(
        `${SITE_URL}${safeNext(url.searchParams.get("next"), SITE_URL)}`,
      );
  }
  return NextResponse.redirect(`${SITE_URL}/login?problem=link`);
}
