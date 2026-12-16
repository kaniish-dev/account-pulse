/**
 * Radar 37 Streamable HTTP MCP Client (https://app.aham37.com/mcp)
 *
 * Uses JSON-RPC 2.0 over Streamable HTTP and supports Bearer token
 * authentication via `RADAR37_MCP_TOKEN` or `.data/radar37.json` (gitignored).
 */
import fs from "fs/promises";
import path from "path";
import { dataFilePath } from "./runtimeData";

const DEFAULT_RADAR37_URL = "https://app.aham37.com/mcp";
const CONFIG_FILE = dataFilePath("radar37.json");

export interface Radar37McpConfig {
  url: string;
  token?: string;
}

export interface Radar37ProbeResult {
  ok: boolean;
  url: string;
  requiresAuth: boolean;
  hasToken: boolean;
  oauthIssuer?: string;
  oauthAuthorizeEndpoint?: string;
  scopes?: string[];
  tools?: { name: string; description?: string }[];
  message: string;
}

export async function getRadar37Config(): Promise<Radar37McpConfig> {
  const envUrl = process.env.RADAR37_MCP_URL?.trim() || DEFAULT_RADAR37_URL;
  const envToken = process.env.RADAR37_MCP_TOKEN?.trim() || "";
  try {
    const raw = await fs.readFile(CONFIG_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<Radar37McpConfig>;
    return {
      url: parsed.url?.trim() || envUrl,
      token: parsed.token?.trim() || envToken || undefined,
    };
  } catch {
    return {
      url: envUrl,
      token: envToken || undefined,
    };
  }
}

export async function saveRadar37Config(cfg: Partial<Radar37McpConfig>): Promise<Radar37McpConfig> {
  const current = await getRadar37Config();
  const next: Radar37McpConfig = {
    url: cfg.url?.trim() || current.url || DEFAULT_RADAR37_URL,
    token: cfg.token !== undefined ? cfg.token.trim() || undefined : current.token,
  };
  await fs.mkdir(path.dirname(CONFIG_FILE), { recursive: true });
  await fs.writeFile(CONFIG_FILE, JSON.stringify(next, null, 2), "utf8");
  return next;
}

async function parseMcpResponse(res: Response): Promise<unknown> {
  const ct = res.headers.get("content-type") || "";
  const text = await res.text();
  if (ct.includes("text/event-stream")) {
    const dataLines = text
      .split(/\r?\n/)
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trim())
      .filter(Boolean);
    for (let i = dataLines.length - 1; i >= 0; i--) {
      try {
        return JSON.parse(dataLines[i]);
      } catch {
        // continue
      }
    }
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

export async function probeRadar37Mcp(): Promise<Radar37ProbeResult> {
  const cfg = await getRadar37Config();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (cfg.token) {
    headers.Authorization = `Bearer ${cfg.token}`;
  }

  try {
    const initRes = await fetch(cfg.url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "account-pulse", version: "1.0.0" },
        },
      }),
      cache: "no-store",
    });

    if (initRes.status === 401) {
      // Discover OAuth protected-resource metadata for actionable sign-in details
      const prmUrl = new URL("/.well-known/oauth-protected-resource/mcp", cfg.url).toString();
      const prm = (await fetch(prmUrl, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)) as {
        authorization_servers?: string[];
        scopes_supported?: string[];
      } | null;
      const issuer = prm?.authorization_servers?.[0];
      const asMeta = issuer
        ? ((await fetch(`${issuer.replace(/\/$/, "")}/.well-known/oauth-authorization-server`, {
            cache: "no-store",
          })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null)) as { authorization_endpoint?: string } | null)
        : null;

      return {
        ok: false,
        url: cfg.url,
        requiresAuth: true,
        hasToken: Boolean(cfg.token),
        oauthIssuer: issuer,
        oauthAuthorizeEndpoint: asMeta?.authorization_endpoint,
        scopes: prm?.scopes_supported,
        message: cfg.token
          ? "Radar37 MCP rejected token (401 Unauthorized) — refresh Bearer token or re-authorize via MCP Servers."
          : `Radar37 MCP reachable (${cfg.url}) — OAuth sign-in / Bearer token required (${issuer || "aham37"}).`,
      };
    }

    if (!initRes.ok) {
      return {
        ok: false,
        url: cfg.url,
        requiresAuth: false,
        hasToken: Boolean(cfg.token),
        message: `Radar37 MCP returned HTTP ${initRes.status}.`,
      };
    }

    const sessionId = initRes.headers.get("mcp-session-id");
    const listHeaders: Record<string, string> = { ...headers };
    if (sessionId) listHeaders["mcp-session-id"] = sessionId;

    const listRes = await fetch(cfg.url, {
      method: "POST",
      headers: listHeaders,
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
      cache: "no-store",
    });

    const listJson = (await parseMcpResponse(listRes)) as {
      result?: { tools?: { name: string; description?: string }[] };
    } | null;
    const tools = listJson?.result?.tools ?? [];

    return {
      ok: true,
      url: cfg.url,
      requiresAuth: true,
      hasToken: Boolean(cfg.token),
      tools,
      message: `Connected to Radar37 MCP (${cfg.url}) · ${tools.length} tool(s) discovered.`,
    };
  } catch (err) {
    return {
      ok: false,
      url: cfg.url,
      requiresAuth: true,
      hasToken: Boolean(cfg.token),
      message: err instanceof Error ? err.message : "Failed to reach Radar37 MCP endpoint.",
    };
  }
}

export async function callRadar37Tool(
  toolName: string,
  args: Record<string, unknown>
): Promise<unknown> {
  const cfg = await getRadar37Config();
  if (!cfg.token) {
    throw new Error("Radar37 Bearer token is required before invoking MCP tools from the web app.");
  }
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    Authorization: `Bearer ${cfg.token}`,
  };

  const initRes = await fetch(cfg.url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "account-pulse", version: "1.0.0" },
      },
    }),
    cache: "no-store",
  });
  if (!initRes.ok) {
    throw new Error(`Radar37 MCP initialize failed (${initRes.status}).`);
  }
  const sessionId = initRes.headers.get("mcp-session-id");
  const callHeaders: Record<string, string> = { ...headers };
  if (sessionId) callHeaders["mcp-session-id"] = sessionId;

  const res = await fetch(cfg.url, {
    method: "POST",
    headers: callHeaders,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: toolName, arguments: args },
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Radar37 MCP tool call failed (${res.status}).`);
  }
  return parseMcpResponse(res);
}
