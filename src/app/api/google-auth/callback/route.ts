import { NextRequest, NextResponse } from "next/server";
import {
  getOAuthClientCredentials,
  OAUTH_COOKIE_NAME,
  writeOAuthTokens,
  type GoogleOAuthTokenData,
} from "@/lib/googleGaGsc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const errorParam = req.nextUrl.searchParams.get("error");
  if (errorParam) {
    return NextResponse.redirect(
      new URL(`/settings?ga_gsc_error=${encodeURIComponent(errorParam)}`, req.url)
    );
  }

  const code = req.nextUrl.searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(new URL("/settings?ga_gsc_error=missing_code", req.url));
  }

  const { clientId, clientSecret } = await getOAuthClientCredentials();
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/settings?ga_gsc_error=missing_oauth_client", req.url));
  }

  const redirectUri = `${req.nextUrl.origin}/api/google-auth/callback`;
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });

  if (!tokenRes.ok) {
    return NextResponse.redirect(new URL("/settings?ga_gsc_error=token_exchange_failed", req.url));
  }

  const data = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) {
    return NextResponse.redirect(new URL("/settings?ga_gsc_error=no_access_token", req.url));
  }

  let email: string | undefined;
  try {
    const infoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${data.access_token}` },
      cache: "no-store",
    });
    if (infoRes.ok) {
      const info = (await infoRes.json()) as { email?: string };
      email = info.email;
    }
  } catch {}

  const tokenPayload: GoogleOAuthTokenData = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAtMs: Date.now() + (data.expires_in ?? 3500) * 1000,
    email,
  };
  await writeOAuthTokens(tokenPayload).catch(() => {});

  const response = NextResponse.redirect(new URL("/settings?ga_gsc=connected", req.url));
  response.cookies.set(
    OAUTH_COOKIE_NAME,
    Buffer.from(JSON.stringify(tokenPayload)).toString("base64url"),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    }
  );
  return response;
}
