"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import {
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  FolderPlus,
  X,
} from "lucide-react";
import type { DriveStatusPayload } from "./ClientDrivePanel";

export function CreateSepButton({
  clients,
}: {
  clients: { id: string; name: string; domain?: string }[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-ghost"
      >
        <FolderPlus size={16} /> Create SEP
      </button>

      {open && (
        <CreateSepModal
          clients={clients}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function CreateSepModal({
  clients,
  onClose,
}: {
  clients: { id: string; name: string; domain?: string }[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"new" | "existing">(clients.length > 0 ? "new" : "new");
  const [selectedClientId, setSelectedClientId] = useState(clients[0]?.id ?? "");
  const [newName, setNewName] = useState("");
  const [newDomain, setNewDomain] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [status, setStatus] = useState<DriveStatusPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{
    clientId: string;
    clientName: string;
    folderUrl: string;
    spreadsheetUrl: string;
    title: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/google-drive?mode=status")
      .then((r) => (r.ok ? r.json() : null))
      .then((json: DriveStatusPayload | null) => {
        if (json) {
          setStatus(json);
          if (json.workspaceConfig?.masterSepTemplateId) {
            setTemplateId(json.workspaceConfig.masterSepTemplateId);
          }
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    let targetClientId = selectedClientId;
    let targetName =
      clients.find((c) => c.id === selectedClientId)?.name || "";
    let targetDomain =
      clients.find((c) => c.id === selectedClientId)?.domain || "";

    if (mode === "new") {
      if (!newName.trim()) {
        setError("Enter a client name.");
        return;
      }
      targetName = newName.trim();
      targetDomain = newDomain.trim();
    } else if (!targetClientId) {
      setError("Select a client.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "new") {
        const createRes = await fetch("/api/clients", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: targetName,
            domain: targetDomain || undefined,
            currency: "INR",
            retainer: 0,
            plannedHours: 40,
            hoursUsed: 0,
            monthlyTarget: 0,
          }),
        });
        const createJson = (await createRes.json()) as {
          client?: { id: string; name: string };
          error?: string;
        };
        if (!createRes.ok || !createJson.client) {
          throw new Error(createJson.error || "Could not create client.");
        }
        targetClientId = createJson.client.id;
        targetName = createJson.client.name;
      }

      const sepRes = await fetch("/api/google-drive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "provision_sep",
          clientId: targetClientId,
          clientName: targetName,
          domain: targetDomain || undefined,
          templateSpreadsheetId: templateId.trim() || undefined,
        }),
      });
      const sepJson = (await sepRes.json()) as {
        ok?: boolean;
        folderUrl?: string;
        spreadsheetUrl?: string;
        title?: string;
        error?: string;
      };
      if (!sepRes.ok || !sepJson.ok) {
        throw new Error(sepJson.error || "Could not create Drive folder & SEP sheet.");
      }

      setCreated({
        clientId: targetClientId,
        clientName: targetName,
        folderUrl: sepJson.folderUrl || "",
        spreadsheetUrl: sepJson.spreadsheetUrl || "",
        title: sepJson.title || `${targetName} - Master SEP`,
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const modal = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create Client Drive Folder and SEP Sheet"
        className="animate-pop-in w-full max-w-lg overflow-hidden rounded-2xl border-[1.5px] border-ink bg-white shadow-tactile"
      >
        <div className="flex items-center justify-between border-b border-paper-line px-6 py-4">
          <div>
            <div className="kicker">Google Drive + Master SEP</div>
            <h2 className="mt-0.5 text-lg font-extrabold tracking-[-0.03em] text-ink">
              Create client folder &amp; SEP sheet
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-paper-border p-1.5 text-ink-muted hover:border-ink hover:text-ink"
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6">
          {!status?.connected && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-paper-border bg-paper-soft p-3.5 text-xs">
              <span className="text-ink-soft">
                Connect your Google Account first so the tool can create the Drive folder &amp; SEP sheet.
              </span>
              {status?.oauthClientConfigured ? (
                <a href="/api/google-auth/authorize?next=/" className="btn-primary px-3 py-1.5 text-xs">
                  Connect Google Account <ExternalLink size={12} />
                </a>
              ) : (
                <Link href="/settings" className="btn-ghost px-3 py-1.5 text-xs">
                  Open Settings
                </Link>
              )}
            </div>
          )}

          {created ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#16A34A]/30 bg-[#DCFCE7]/50 p-4 text-xs text-ink">
                <div className="flex items-center gap-2 font-bold text-[#16A34A]">
                  <CheckCircle2 size={15} /> Created folder &amp; Master SEP for {created.clientName}
                </div>
                <p className="mt-1.5 text-ink-soft">
                  Your team can add more sheets or docs inside this folder and Account Pulse can read them anytime.
                </p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <a
                  href={created.folderUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-ghost justify-center py-2.5 text-xs"
                >
                  <FolderOpen size={14} /> Open Drive Folder <ExternalLink size={11} />
                </a>
                <a
                  href={created.spreadsheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-primary justify-center py-2.5 text-xs"
                >
                  <FileSpreadsheet size={14} /> Open SEP Sheet <ExternalLink size={11} />
                </a>
              </div>
              <div className="flex items-center justify-between border-t border-paper-line pt-4">
                <Link
                  href={`/clients/${created.clientId}`}
                  className="font-mono text-xs font-semibold text-ink underline underline-offset-4"
                >
                  Go to {created.clientName} →
                </Link>
                <button type="button" onClick={onClose} className="btn-ghost px-3.5 py-1.5 text-xs">
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-xl border-[1.5px] border-ink bg-paper-soft px-3.5 py-2.5 text-xs font-medium text-ink">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { key: "new", label: "New client" },
                    { key: "existing", label: "Existing client" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setMode(item.key)}
                    className={clsx(
                      "rounded-xl border px-3 py-2 text-xs font-semibold transition-all",
                      mode === item.key
                        ? "border-ink bg-ink text-white shadow-tactile-xs"
                        : "border-paper-border bg-paper-soft text-ink-muted hover:border-ink hover:text-ink"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {mode === "new" ? (
                <div className="space-y-3">
                  <label className="block">
                    <span className="mb-1 block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      New client name *
                    </span>
                    <input
                      className="inp"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g. Harbour Dental"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      Primary domain (optional)
                    </span>
                    <input
                      className="inp font-mono text-xs"
                      value={newDomain}
                      onChange={(e) => setNewDomain(e.target.value)}
                      placeholder="e.g. harbourdental.com"
                    />
                  </label>
                </div>
              ) : (
                <label className="block">
                  <span className="mb-1 block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Select client
                  </span>
                  <select
                    className="inp"
                    value={selectedClientId}
                    onChange={(e) => setSelectedClientId(e.target.value)}
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}{c.domain ? ` (${c.domain})` : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="block">
                <span className="mb-1 block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Master SEP template Sheet URL / ID (optional)
                </span>
                <input
                  className="inp font-mono text-xs"
                  value={templateId}
                  onChange={(e) => setTemplateId(e.target.value)}
                  placeholder="Leave blank to create a structured 5-tab SEP sheet"
                />
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-paper-line pt-4">
                <button type="button" onClick={onClose} className="btn-ghost px-3.5 py-2 text-xs">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !status?.connected}
                  className="btn-primary px-4 py-2 text-xs disabled:opacity-45"
                >
                  <FolderPlus size={14} />
                  {busy ? "Creating…" : "Create Drive Folder & SEP"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modal, document.body) : modal;
}
