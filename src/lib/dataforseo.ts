import * as dfs from "dataforseo-client";
import fs from "fs";
import path from "path";
import { dataFilePath } from "./runtimeData";

const BASE_URL = "https://api.dataforseo.com";
const OVERRIDE_FILE = dataFilePath("dataforseo.json");

function readOverride(): { login?: string; password?: string } {
  try {
    const raw = fs.readFileSync(OVERRIDE_FILE, "utf8");
    return JSON.parse(raw) as { login?: string; password?: string };
  } catch {
    return {};
  }
}

export function saveDataForSeoOverride(login: string, password: string): void {
  const dir = path.dirname(OVERRIDE_FILE);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    OVERRIDE_FILE,
    JSON.stringify({ login: login.trim(), password: password.trim() }, null, 2),
    "utf8"
  );
}

export function getActiveDataForSeoLogin(): string | null {
  const ov = readOverride();
  return ov.login?.trim() || process.env.DATAFORSEO_LOGIN?.trim() || null;
}

function getBasicToken(): string | null {
  const ov = readOverride();
  const login = ov.login?.trim() || process.env.DATAFORSEO_LOGIN?.trim();
  const password = ov.password?.trim() || process.env.DATAFORSEO_PASSWORD?.trim();
  if (login && password) {
    return Buffer.from(`${login}:${password}`).toString("base64");
  }
  const token = process.env.DATAFORSEO_BASE64?.trim();
  return token || null;
}

export const dataforseoConfigured = Boolean(getBasicToken());

/** Authenticated fetch wrapper for DataForSEO REST APIs (server-only). */
export function getDataForSeoFetch(): ((url: RequestInfo, init?: RequestInit) => Promise<Response>) | null {
  const token = getBasicToken();
  if (!token) return null;
  return (url: RequestInfo, init?: RequestInit): Promise<Response> => {
    const headers = new Headers(init?.headers);
    headers.set("Authorization", `Basic ${token}`);
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    return fetch(url, { ...init, headers });
  };
}

export function getAppendixApi() {
  const http = getDataForSeoFetch();
  return http ? new dfs.AppendixApi(BASE_URL, { fetch: http }) : null;
}

export function getSerpApi() {
  const http = getDataForSeoFetch();
  return http ? new dfs.SerpApi(BASE_URL, { fetch: http }) : null;
}

export function getLabsApi() {
  const http = getDataForSeoFetch();
  return http ? new dfs.DataforseoLabsApi(BASE_URL, { fetch: http }) : null;
}

export function getBacklinksApi() {
  const http = getDataForSeoFetch();
  return http ? new dfs.BacklinksApi(BASE_URL, { fetch: http }) : null;
}

export function getOnPageApi() {
  const http = getDataForSeoFetch();
  return http ? new dfs.OnPageApi(BASE_URL, { fetch: http }) : null;
}

export function getKeywordsDataApi() {
  const http = getDataForSeoFetch();
  return http ? new dfs.KeywordsDataApi(BASE_URL, { fetch: http }) : null;
}
