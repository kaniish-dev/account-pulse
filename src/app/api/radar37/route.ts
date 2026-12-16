import { NextResponse } from "next/server";
import {
  callRadar37Tool,
  getRadar37Config,
  probeRadar37Mcp,
  saveRadar37Config,
} from "@/lib/radar37Mcp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  if (searchParams.get("probe")) {
    const res = await probeRadar37Mcp();
    return NextResponse.json(res);
  }
  const cfg = await getRadar37Config();
  return NextResponse.json({
    ok: true,
    url: cfg.url,
    hasToken: Boolean(cfg.token),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action?: "save_config" | "call_tool";
      url?: string;
      token?: string;
      toolName?: string;
      arguments?: Record<string, unknown>;
    };

    if (body.action === "call_tool") {
      if (!body.toolName) {
        return NextResponse.json({ error: "toolName is required" }, { status: 400 });
      }
      const result = await callRadar37Tool(body.toolName, body.arguments ?? {});
      return NextResponse.json({ ok: true, result });
    }

    const saved = await saveRadar37Config({
      url: body.url,
      token: body.token,
    });
    const probe = await probeRadar37Mcp();
    return NextResponse.json({
      ok: probe.ok,
      url: saved.url,
      hasToken: Boolean(saved.token),
      probe,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Radar37 MCP request failed." },
      { status: 500 }
    );
  }
}
