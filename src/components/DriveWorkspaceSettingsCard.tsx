"use client";

import { useEffect, useState } from "react";
import { Check, FolderOpen, Save, Search } from "lucide-react";
import type { DriveFileSummary } from "@/lib/googleDriveLive";
import type { DriveStatusPayload } from "./ClientDrivePanel";

export function DriveWorkspaceSettingsCard() {
  const [status, setStatus] = useState<DriveStatusPayload | null>(null);
  const [rootFolderId, setRootFolderId] = useState("");
  const [rootFolderName, setRootFolderName] = useState("");
  const [masterSepTemplateId, setMasterSepTemplateId] = useState("");
  const [folders, setFolders] = useState<DriveFileSummary[] | null>(null);
  const [folderQuery, setFolderQuery] = useState("");
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/google-drive?mode=status")
      .then((r) => (r.ok ? r.json() : null))
      .then((json: DriveStatusPayload | null) => {
        if (!json) return;
        setStatus(json);
        setRootFolderId(json.workspaceConfig?.rootFolderId ?? "");
        setRootFolderName(json.workspaceConfig?.rootFolderName ?? "");
        setMasterSepTemplateId(json.workspaceConfig?.masterSepTemplateId ?? "");
      })
      .catch(() => {});
  }, []);

  async function browseFolders() {
    setLoadingFolders(true);
    setError("");
    try {
      const qs = new URLSearchParams({ mode: "folders" });
      if (folderQuery.trim()) qs.set("q", folderQuery.trim());
      const res = await fetch(`/api/google-drive?${qs.toString()}`);
      const json = (await res.json()) as {
        ok?: boolean;
        folders?: DriveFileSummary[];
        error?: string;
      };
      if (!res.ok || !json.ok) throw new Error(json.error || "Could not list Drive folders.");
      setFolders(json.folders ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to browse Drive folders.");
    } finally {
      setLoadingFolders(false);
    }
  }

  async function saveConfig() {
    setSaving(true);
    setError("");
    setToast("");
    try {
      const res = await fetch("/api/google-drive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_workspace_config",
          rootFolderId: rootFolderId.trim() || null,
          rootFolderName: rootFolderName.trim() || null,
          masterSepTemplateId: masterSepTemplateId.trim() || null,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || "Failed to save Drive config.");
      setToast("Google Drive workspace scoping saved.");
      setTimeout(() => setToast(""), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[#E2E2E2] bg-white p-6 shadow-card sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-paper-line pb-4">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg border border-paper-border bg-paper-soft text-ink">
            <FolderOpen size={16} />
          </span>
          <div>
            <div className="kicker">03C // Google Drive Scoping &amp; SEP Template</div>
            <h3 className="mt-0.5 text-lg font-bold tracking-[-0.03em]">
              Client Drive Root Folder &amp; Master SEP Template
            </h3>
            <p className="mt-1 text-xs text-ink-faint">
              Keep personal Drive files untouched: optionally lock Drive discovery and new client folder creation to one shared &ldquo;Clients&rdquo; folder, and set a Master SEP template sheet to clone for new clients.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={saveConfig}
          disabled={saving}
          className="btn-primary px-4 py-2 text-xs disabled:opacity-45"
        >
          {toast ? <Check size={13} /> : <Save size={13} />}
          {saving ? "Saving…" : toast ? "Saved" : "Save Drive Defaults"}
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border-[1.5px] border-ink bg-paper-soft px-3.5 py-2 text-xs font-medium text-ink">
          {error}
        </div>
      )}
      {toast && (
        <div className="mt-4 rounded-xl border border-[#16A34A]/25 bg-[#DCFCE7]/50 px-3.5 py-2 text-xs font-medium text-[#16A34A]">
          {toast}
        </div>
      )}

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div>
          <label className="block">
            <span className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Agency Root Clients Folder URL / ID (optional)
            </span>
            <input
              className="inp font-mono text-xs"
              value={rootFolderId}
              onChange={(e) => {
                setRootFolderId(e.target.value);
                if (!e.target.value.trim()) setRootFolderName("");
              }}
              placeholder="Paste Google Drive folder URL or ID (leave blank to search by client name)"
            />
          </label>
          {rootFolderName && (
            <div className="mt-1 font-mono text-[11px] text-ink-faint">
              Selected folder: <strong className="text-ink">{rootFolderName}</strong>
            </div>
          )}
        </div>

        <div>
          <label className="block">
            <span className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Master SEP Template Sheet URL / ID (optional)
            </span>
            <input
              className="inp font-mono text-xs"
              value={masterSepTemplateId}
              onChange={(e) => setMasterSepTemplateId(e.target.value)}
              placeholder="Paste Master SEP Google Sheet URL or ID to clone for new clients"
            />
          </label>
          <div className="mt-1 text-[11px] text-ink-faint">
            Leave blank to auto-create a structured 5-tab SEP spreadsheet when provisioning new clients.
          </div>
        </div>
      </div>

      {/* Folder Browser */}
      <div className="mt-4 rounded-xl border border-paper-border bg-paper-soft/50 p-3.5">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              className="inp pl-8 text-xs"
              value={folderQuery}
              onChange={(e) => setFolderQuery(e.target.value)}
              placeholder="Search folders in My Drive & Shared Drives…"
            />
          </div>
          <button
            type="button"
            onClick={browseFolders}
            disabled={loadingFolders || !status?.connected}
            className="btn-ghost shrink-0 justify-center px-3.5 py-2 text-xs disabled:opacity-45"
          >
            <FolderOpen size={13} />
            {loadingFolders ? "Loading…" : "Browse Drive Folders"}
          </button>
        </div>
        {folders && folders.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {folders.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setRootFolderId(f.id);
                  setRootFolderName(f.name);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-paper-border bg-white px-2.5 py-1 font-mono text-[11px] font-medium text-ink hover:border-ink"
              >
                <FolderOpen size={11} />
                {f.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
