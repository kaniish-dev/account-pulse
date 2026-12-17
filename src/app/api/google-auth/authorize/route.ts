import { NextRequest, NextResponse } from "next/server";
import { getOAuthClientCredentials, OAUTH_FULL_SCOPES } from "@/lib/googleGaGsc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { clientId } = await getOAuthClientCredentials();
  if (!clientId) {
    return NextResponse.redirect(new URL("/settings?ga_gsc_error=missing_oauth_client", req.url));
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

  return NextResponse.redirect(authUrl.toString());
}
