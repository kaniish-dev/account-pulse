import { NextRequest, NextResponse } from "next/server";
import { getOAuthClientCredentials, OAUTH_FULL_SCOPES } from "@/lib/googleGaGsc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sanitizeReturnPath(raw: string | null): string {
  if (!raw) return "/settings";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/settings";
  return trimmed;
}

export async function GET(req: NextRequest) {
  const { clientId } = await getOAuthClientCredentials();
  const returnTo = sanitizeReturnPath(req.nextUrl.searchParams.get("next"));
  if (!clientId) {
    const sep = returnTo.includes("?") ? "&" : "?";
    return NextResponse.redirect(
      new URL(`${returnTo}${sep}ga_gsc_error=missing_oauth_client`, req.url)
    );
  }

  const origin = req.nextUrl.origin;
  const redirectUri = `${origin}/api/google-auth/callback`;

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", OAUTH_FULL_SCOPES);
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");
  authUrl.searchParams.set("include_granted_scopes", "true");
  authUrl.searchParams.set("state", returnTo);

  return NextResponse.redirect(authUrl.toString());
}
