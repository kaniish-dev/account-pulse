import { NextResponse } from "next/server";
import { getSerpApiAccount, searchGoogleSerp, serpApiConfigured } from "@/lib/serpapi";
import { dataforseoConfigured } from "@/lib/dataforseo";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const includeAccount = searchParams.get("account") === "1";

  if (!includeAccount) {
    return NextResponse.json({
      serpApiConfigured,
      dataforseoConfigured,
    });
  }

  try {
    const account = await getSerpApiAccount();
    return NextResponse.json({
      serpApiConfigured,
      dataforseoConfigured,
      account,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to query SerpApi account." },
      { status: 502 }
    );
  }
}

export async function POST(req: Request) {
  let body: {
    query?: string;
    domain?: string;
    location?: string;
    gl?: string;
    hl?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.query || !body.query.trim()) {
    return NextResponse.json({ error: "Search query is required." }, { status: 400 });
  }

  try {
    const result = await searchGoogleSerp({
      query: body.query,
      domain: body.domain,
      location: body.location,
      gl: body.gl,
      hl: body.hl,
    });
    return NextResponse.json({ result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "SERP lookup failed." },
      { status: 502 }
    );
  }
}
