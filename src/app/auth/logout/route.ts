import { NextResponse } from "next/server";
import { IS_LOCAL, SITE_URL } from "@/lib/mode";
import { userClient } from "@/server/supabase";

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (!IS_LOCAL && (!site || site === "same-origin"))
    await (await userClient()).auth.signOut({ scope: "local" });
  return NextResponse.redirect(`${SITE_URL}/login`, { status: 303 });
}
