"use client";

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import {
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FolderPlus,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import type { DriveFileSummary } from "@/lib/googleDriveLive";

export interface DriveStatusPayload {
  ok: boolean;
  connected: boolean;
  oauthClientConfigured: boolean;
  oauthSignedIn: boolean;
  oauthEmail: string | null;
  serviceAccountConfigured: boolean;
  serviceAccountEmail: string | null;
  workspaceConfig?: {
    rootFolderId?: string | null;
    rootFolderName?: string | null;
    masterSepTemplateId?: string | null;
  };
}

export interface LinkedDriveValue {
  driveFolderId: string | null;
  driveFolderUrl: string | null;
  sheet: string | null;
  sheetId: string | null;
  sheetUrl: string | null;
}

export function ClientDrivePanel({
  clientId,
  clientName,
  clientDomain,
  value,
  returnPath,
  onChange,
  onSynced,
}: {
  clientId?: string;
  clientName: string;
  clientDomain?: string;
  value: LinkedDriveValue;
  returnPath: string;
  onChange: (next: LinkedDriveValue) => void;
  onSynced?: (summary: string) => void;
}) {
  const [status, setStatus] = useState<DriveStatusPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [searching, setSearching] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [query, setQuery] = useState("");
  const [manualFolderInput, setManualFolderInput] = useState("");
  const [manualSheetInput, setManualSheetInput] = useState("");
  const [searchResults, setSearchResults] = useState<DriveFileSummary[] | null>(null);
  const [folderFiles, setFolderFiles] = useState<DriveFileSummary[] | null>(null);
  const [preview, setPreview] = useState<{
    title: string;
    kind: string;
    tabs?: string[];
    rows?: string[][];
    text?: string;
  } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/google-drive?mode=status");
      if (res.ok) {
        const json = (await res.json()) as DriveStatusPayload;
        setStatus(json);
      }
    } catch {}
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const loadFolderFiles = useCallback(
    async (folderId: string) => {
      if (!folderId) return;
      setLoadingFiles(true);
      try {
        const qs = new URLSearchParams({ mode: "client_files", folderId });
        if (clientId) qs.set("clientId", clientId);
        const res = await fetch(`/api/google-drive?${qs.toString()}`);
        const json = (await res.json()) as {
          ok?: boolean;
          files?: DriveFileSummary[];
          error?: string;
        };
        if (res.ok && json.ok) {
          setFolderFiles(json.files ?? []);
        } else {
          setMessage({ ok: false, text: json.error || "Could not list client folder files." });
        }
      } finally {
        setLoadingFiles(false);
      }
    },
    [clientId]
  );

  useEffect(() => {
    if (value.driveFolderId && status?.connected) {
      loadFolderFiles(value.driveFolderId);
    }
  }, [value.driveFolderId, status?.connected, loadFolderFiles]);

  async function handleProvisionSep() {
    if (!clientName.trim()) {
      setMessage({ ok: false, text: "Enter a client name first before creating a Drive folder & SEP." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/google-drive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "provision_sep",
          clientId,
          clientName: clientName.trim(),
          domain: clientDomain,
          existingFolderId: value.driveFolderId || undefined,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        folderId?: string;
        folderUrl?: string;
        spreadsheetId?: string;
        spreadsheetUrl?: string;
        title?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not create Drive folder & SEP sheet.");
      }
      onChange({
        driveFolderId: json.folderId ?? null,
        driveFolderUrl: json.folderUrl ?? null,
        sheet: json.title ?? `${clientName.trim()} - Master SEP`,
        sheetId: json.spreadsheetId ?? null,
        sheetUrl: json.spreadsheetUrl ?? null,
      });
      setMessage({
        ok: true,
        text: `Created folder & SEP "${json.title}" in Google Drive.`,
      });
      if (json.folderId) {
        loadFolderFiles(json.folderId);
      }
    } catch (err) {
      setMessage({
        ok: false,
        text: err instanceof Error ? err.message : "Provisioning failed.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleSearchRelevant() {
    setSearching(true);
    setMessage(null);
    try {
      const qs = new URLSearchParams({ mode: "client_search" });
      if (clientName.trim()) qs.set("clientName", clientName.trim());
      if (clientDomain?.trim()) qs.set("domain", clientDomain.trim());
      if (query.trim()) qs.set("q", query.trim());
      const res = await fetch(`/api/google-drive?${qs.toString()}`);
      const json = (await res.json()) as {
        ok?: boolean;
        files?: DriveFileSummary[];
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Drive search failed.");
      }
      setSearchResults(json.files ?? []);
      if ((json.files ?? []).length === 0) {
        setMessage({
          ok: true,
          text: "No matching client folders or sheets found (personal unrelated files are hidden).",
        });
      }
    } catch (err) {
      setMessage({
        ok: false,
        text: err instanceof Error ? err.message : "Could not search Drive.",
      });
    } finally {
      setSearching(false);
    }
  }

  async function linkResource(opts: { folderId?: string; folderUrl?: string; sheetId?: string; sheetUrl?: string; sheetTitle?: string }) {
    const next: LinkedDriveValue = {
      driveFolderId: opts.folderId ?? value.driveFolderId,
      driveFolderUrl:
        opts.folderUrl ??
        (opts.folderId ? `https://drive.google.com/drive/folders/${opts.folderId}` : value.driveFolderUrl),
      sheetId: opts.sheetId ?? value.sheetId,
      sheetUrl:
        opts.sheetUrl ??
        (opts.sheetId ? `https://docs.google.com/spreadsheets/d/${opts.sheetId}/edit` : value.sheetUrl),
      sheet: opts.sheetTitle ?? value.sheet,
    };

    if (clientId) {
      setBusy(true);
      try {
        const res = await fetch("/api/google-drive", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "link_client_drive",
            clientId,
            existingFolderId: next.driveFolderId,
            spreadsheetId: next.sheetId,
            spreadsheetTitle: next.sheet,
          }),
        });
        const json = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !json.ok) throw new Error(json.error || "Failed to link Drive resource.");
      } catch (err) {
        setMessage({ ok: false, text: err instanceof Error ? err.message : "Link failed." });
        setBusy(false);
        return;
      } finally {
        setBusy(false);
      }
    }

    onChange(next);
    setMessage({ ok: true, text: "Linked Google Drive resource to client." });
    if (next.driveFolderId) loadFolderFiles(next.driveFolderId);
  }

  async function handleSyncSheet() {
    if (!clientId || !value.sheetId) return;
    setSyncing(true);
    setMessage(null);
    try {
      const res = await fetch("/api/google-sheets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync_client",
          clientId,
          spreadsheetId: value.sheetId,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        title?: string;
        counts?: { tabs: number; wowKpis: number; tasks: number; keywords: number };
        error?: string;
      };
      if (!res.ok || !json.ok) throw new Error(json.error || "Live Sheet sync failed.");
      const summary = `Synced "${json.title}" (${json.counts?.tabs ?? 0} tabs · ${json.counts?.wowKpis ?? 0} KPIs · ${json.counts?.tasks ?? 0} tasks · ${json.counts?.keywords ?? 0} keywords).`;
      setMessage({ ok: true, text: summary });
      onSynced?.(summary);
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Sync failed." });
    } finally {
      setSyncing(false);
    }
  }

  async function handlePreviewFile(file: DriveFileSummary) {
    setMessage(null);
    try {
      const qs = new URLSearchParams({
        mode: "read_file",
        fileId: file.id,
        mimeType: file.mimeType,
      });
      const res = await fetch(`/api/google-drive?${qs.toString()}`);
      const json = (await res.json()) as {
        ok?: boolean;
        preview?: { title: string; kind: string; tabs?: string[]; rows?: string[][]; text?: string };
        error?: string;
      };
      if (!res.ok || !json.ok || !json.preview) {
        throw new Error(json.error || "Could not read file.");
      }
      setPreview(json.preview);
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Preview failed." });
    }
  }

  const connectedIdentity = status?.oauthSignedIn
    ? `Google OAuth (${status.oauthEmail || "Connected"})`
    : status?.serviceAccountConfigured
      ? `Service Account (${status.serviceAccountEmail})`
      : null;

  return (
    <div className="rounded-2xl border border-[#E2E2E2] bg-white p-6 shadow-card sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-paper-line pb-4">
        <div>
          <div className="kicker">Google Drive &amp; Master SEP (Scoped)</div>
          <h3 className="mt-1 text-base font-bold tracking-[-0.02em] text-ink">
            Client Drive Folder &amp; Live SEP Sheet
          </h3>
          <p className="mt-1 max-w-2xl text-xs text-ink-faint">
            Only folders and files matching this client or inside its linked Drive folder are read — unrelated personal Drive files are never surfaced.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {connectedIdentity ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#16A34A]/25 bg-[#DCFCE7] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#16A34A]">
              <CheckCircle2 size={12} /> {connectedIdentity}
            </span>
          ) : status?.oauthClientConfigured ? (
            <a
              href={`/api/google-auth/authorize?next=${encodeURIComponent(returnPath)}`}
              className="btn-primary px-3 py-1.5 text-xs"
            >
              Connect Google Account <ExternalLink size={12} />
            </a>
          ) : (
            <a href="/settings" className="btn-ghost px-3 py-1.5 text-xs">
              Configure Google in Settings
            </a>
          )}
        </div>
      </div>

      {message && (
        <div
          className={clsx(
            "mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-medium",
            message.ok
              ? "border-paper-border bg-paper-soft text-ink"
              : "border-ink bg-white text-ink shadow-tactile-xs"
          )}
        >
          {message.text}
        </div>
      )}

      {/* Current Linked Status + Primary Actions */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-paper-border bg-paper-soft/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <FolderOpen size={13} /> Client Drive Folder
            </span>
            {value.driveFolderUrl && (
              <a
                href={value.driveFolderUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
              >
                Open folder <ExternalLink size={11} />
              </a>
            )}
          </div>
          <div className="mt-2 font-mono text-xs text-ink">
            {value.driveFolderId ? (
              <span className="break-all font-semibold">Folder ID: {value.driveFolderId}</span>
            ) : (
              <span className="text-ink-faint">Not linked yet — create one or link an existing folder below.</span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-paper-border bg-paper-soft/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <FileSpreadsheet size={13} /> Master SEP Sheet
            </span>
            {value.sheetUrl && (
              <a
                href={value.sheetUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
              >
                Open sheet <ExternalLink size={11} />
              </a>
            )}
          </div>
          <div className="mt-2 font-mono text-xs text-ink">
            {value.sheetId ? (
              <span className="font-semibold">{value.sheet || value.sheetId}</span>
            ) : (
              <span className="text-ink-faint">No live SEP Google Sheet linked yet.</span>
            )}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleProvisionSep}
          disabled={busy || !status?.connected}
          className="btn-primary px-3.5 py-2 text-xs disabled:opacity-45"
        >
          <FolderPlus size={14} />
          {busy
            ? "Creating in Drive…"
            : value.driveFolderId
              ? "Create new SEP in this folder"
              : "Create Drive Folder & SEP Sheet"}
        </button>

        {clientId && value.sheetId && (
          <button
            type="button"
            onClick={handleSyncSheet}
            disabled={syncing || !status?.connected}
            className="btn-ghost px-3.5 py-2 text-xs disabled:opacity-45"
          >
            <RefreshCw size={13} className={clsx(syncing && "animate-spin")} />
            {syncing ? "Syncing…" : "Sync Live SEP Now"}
          </button>
        )}

        {value.driveFolderId && (
          <button
            type="button"
            onClick={() => loadFolderFiles(value.driveFolderId!)}
            disabled={loadingFiles || !status?.connected}
            className="btn-ghost px-3.5 py-2 text-xs disabled:opacity-45"
          >
            <FolderOpen size={13} />
            {loadingFiles ? "Reading folder…" : "Refresh folder files"}
          </button>
        )}
      </div>

      {/* Client-Scoped Drive Search / Manual URL Link */}
      <div className="mt-5 rounded-xl border border-paper-border bg-paper-soft/40 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Link existing Drive folder or SEP sheet (client-filtered)
          </span>
          {status?.workspaceConfig?.rootFolderName && (
            <span className="font-mono text-[10px] text-ink-faint">
              Scoped to: {status.workspaceConfig.rootFolderName}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSearchRelevant();
                }
              }}
              placeholder={`Search Drive folders/sheets for ${clientName || "this client"}…`}
              className="inp pl-8 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={handleSearchRelevant}
            disabled={searching || !status?.connected}
            className="btn-ghost shrink-0 justify-center px-3.5 py-2 text-xs disabled:opacity-45"
          >
            <Sparkles size={13} />
            {searching ? "Searching…" : "Find client folders & sheets"}
          </button>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="flex gap-1.5">
            <input
              type="text"
              value={manualFolderInput}
              onChange={(e) => setManualFolderInput(e.target.value)}
              placeholder="Or paste Drive Folder URL / ID"
              className="inp flex-1 font-mono text-[11px]"
            />
            <button
              type="button"
              disabled={!manualFolderInput.trim() || busy}
              onClick={() => {
                const match = manualFolderInput.trim().match(/\/folders\/([a-zA-Z0-9-_]+)/);
                const id = match?.[1] || manualFolderInput.trim();
                linkResource({ folderId: id });
                setManualFolderInput("");
              }}
              className="btn-ghost px-2.5 py-1.5 text-[11px] disabled:opacity-40"
            >
              Link Folder
            </button>
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={manualSheetInput}
              onChange={(e) => setManualSheetInput(e.target.value)}
              placeholder="Or paste Google Sheet URL / ID"
              className="inp flex-1 font-mono text-[11px]"
            />
            <button
              type="button"
              disabled={!manualSheetInput.trim() || busy}
              onClick={() => {
                const match = manualSheetInput.trim().match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
                const id = match?.[1] || manualSheetInput.trim();
                linkResource({ sheetId: id, sheetTitle: `${clientName || "Client"} Sheet` });
                setManualSheetInput("");
              }}
              className="btn-ghost px-2.5 py-1.5 text-[11px] disabled:opacity-40"
            >
              Link Sheet
            </button>
          </div>
        </div>

        {searchResults && searchResults.length > 0 && (
          <ul className="mt-3 divide-y divide-paper-line rounded-xl border border-paper-border bg-white">
            {searchResults.map((item) => {
              const isFolder = item.kindLabel === "Folder";
              const isSheet = item.kindLabel === "Google Sheet";
              return (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    {isFolder ? (
                      <FolderOpen size={14} className="shrink-0 text-ink" />
                    ) : (
                      <FileSpreadsheet size={14} className="shrink-0 text-ink" />
                    )}
                    <span className="truncate font-semibold text-ink">{item.name}</span>
                    <span className="rounded bg-paper-soft px-1.5 py-0.5 font-mono text-[10px] text-ink-faint">
                      {item.kindLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isFolder && (
                      <button
                        type="button"
                        onClick={() => linkResource({ folderId: item.id, folderUrl: item.webViewLink })}
                        className="btn-primary px-2.5 py-1 text-[11px]"
                      >
                        Use folder
                      </button>
                    )}
                    {isSheet && (
                      <button
                        type="button"
                        onClick={() =>
                          linkResource({
                            sheetId: item.id,
                            sheetUrl: item.webViewLink,
                            sheetTitle: item.name,
                          })
                        }
                        className="btn-primary px-2.5 py-1 text-[11px]"
                      >
                        Use sheet
                      </button>
                    )}
                    <a
                      href={item.webViewLink}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded p-1 text-ink-faint hover:text-ink"
                      aria-label={`Open ${item.name}`}
                    >
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Files Inside Linked Client Folder */}
      {folderFiles && (
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Files inside client folder ({folderFiles.length})
            </span>
          </div>
          {folderFiles.length === 0 ? (
            <div className="rounded-xl border border-dashed border-paper-border bg-paper-soft/50 px-4 py-3 text-xs text-ink-faint">
              Folder is empty. Any Google Sheets, Excel/CSV workbooks, or Docs your team creates in this folder will appear here automatically.
            </div>
          ) : (
            <ul className="divide-y divide-paper-line rounded-xl border border-paper-border bg-white">
              {folderFiles.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    {f.kindLabel === "Folder" ? (
                      <FolderOpen size={14} className="shrink-0 text-ink" />
                    ) : f.kindLabel === "Google Sheet" || f.kindLabel === "Excel / CSV" ? (
                      <FileSpreadsheet size={14} className="shrink-0 text-ink" />
                    ) : (
                      <FileText size={14} className="shrink-0 text-ink" />
                    )}
                    <span className="truncate font-semibold text-ink">{f.name}</span>
                    <span className="rounded bg-paper-soft px-1.5 py-0.5 font-mono text-[10px] text-ink-faint">
                      {f.kindLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {f.kindLabel === "Google Sheet" && value.sheetId !== f.id && (
                      <button
                        type="button"
                        onClick={() =>
                          linkResource({
                            sheetId: f.id,
                            sheetUrl: f.webViewLink,
                            sheetTitle: f.name,
                          })
                        }
                        className="btn-ghost px-2 py-1 text-[11px]"
                      >
                        Set as SEP
                      </button>
                    )}
                    {f.kindLabel !== "Folder" && (
                      <button
                        type="button"
                        onClick={() => handlePreviewFile(f)}
                        className="btn-ghost px-2 py-1 text-[11px]"
                      >
                        Read
                      </button>
                    )}
                    <a
                      href={f.webViewLink}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded p-1 text-ink-faint hover:text-ink"
                      aria-label={`Open ${f.name}`}
                    >
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* File Content Preview */}
      {preview && (
        <div className="mt-4 rounded-xl border border-paper-border bg-paper-soft p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="font-mono text-xs font-bold text-ink">
              Preview: {preview.title}
              {preview.tabs && preview.tabs.length > 0 && (
                <span className="ml-2 font-normal text-ink-faint">
                  ({preview.tabs.length} tabs)
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="font-mono text-[11px] text-ink-faint hover:text-ink"
            >
              Close
            </button>
          </div>
          {preview.text && (
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-paper-border bg-white p-3 font-mono text-[11px] text-ink">
              {preview.text}
            </pre>
          )}
          {preview.rows && preview.rows.length > 0 && (
            <div className="max-h-56 overflow-auto rounded-lg border border-paper-border bg-white">
              <table className="w-full text-left font-mono text-[11px]">
                <tbody>
                  {preview.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="border-b border-paper-line last:border-b-0">
                      {row.slice(0, 8).map((cell, cIdx) => (
                        <td key={cIdx} className="px-2.5 py-1.5 text-ink">
                          {cell || "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
