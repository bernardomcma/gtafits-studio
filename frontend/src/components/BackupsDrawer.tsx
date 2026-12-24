import { useState } from "react";
import { FolderOpen, History, RotateCcw, X } from "lucide-react";
import type { BackupRecord } from "../types";

interface BackupsDrawerProps {
  open: boolean;
  onClose: () => void;
  backups: BackupRecord[];
  onRestore: (backupId: string) => void;
  onOpenFolder: () => void;
  gameRunning: string[];
}

export function BackupsDrawer({
  open,
  onClose,
  backups,
  onRestore,
  onOpenFolder,
  gameRunning,
}: BackupsDrawerProps) {
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (!open) return null;

  const formatKb = (bytes: number) => `${Math.round(bytes / 1024)} KB`;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <aside
        className="glass-panel-strong flex h-full w-full max-w-md flex-col border-l border-white/[0.1] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <History className="h-5 w-5 text-fuchsia-400" />
            <div>
              <h2 className="text-base font-extrabold text-white">Automatic Backups</h2>
              <p className="text-[11px] text-slate-400">
                Created before every write or slot clear
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-slate-300 hover:bg-white/[0.14] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2.5">
          {backups.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.1] text-center p-6">
              <History className="h-7 w-7 text-slate-600 mb-2" />
              <p className="text-xs font-medium text-slate-400">
                No backups yet. Every time you import a fit or clear a slot, an automatic snapshot
                appears here.
              </p>
            </div>
          ) : (
            backups.map((b) => (
              <div
                key={b.id}
                className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5 transition hover:border-white/[0.16]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-white">
                      {b.fitTitle || (b.action === "clear" ? "Slot clear" : "Manual backup")}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                      <span className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-slate-300">
                        {b.slotType} · {b.version}
                      </span>
                      {b.character && (
                        <span className="capitalize text-fuchsia-300">
                          {b.character}
                          {b.targetSlotNumber ? ` · Slot ${b.targetSlotNumber}` : ""}
                        </span>
                      )}
                      <span>• {formatKb(b.size)}</span>
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-slate-500">
                      {b.timestampDisplay}
                    </div>
                  </div>

                  {confirmId === b.id ? (
                    <div className="flex shrink-0 flex-col gap-1">
                      <button
                        type="button"
                        disabled={gameRunning.length > 0}
                        onClick={() => {
                          setConfirmId(null);
                          onRestore(b.id);
                        }}
                        className="rounded-lg bg-amber-500 px-2.5 py-1 text-[10px] font-bold text-black hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmId(null)}
                        className="rounded-lg bg-white/[0.08] px-2.5 py-1 text-[10px] font-semibold text-slate-300 hover:bg-white/[0.15] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={gameRunning.length > 0}
                      onClick={() => setConfirmId(b.id)}
                      className="flex shrink-0 items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:border-amber-400/40 hover:bg-amber-500/15 hover:text-amber-200 disabled:opacity-40 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restore
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="border-t border-white/[0.08] p-4">
          <button
            type="button"
            onClick={onOpenFolder}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.05] py-2.5 text-xs font-bold text-slate-200 transition hover:bg-white/[0.1] hover:text-white cursor-pointer"
          >
            <FolderOpen className="h-4 w-4 text-amber-300" />
            Open backups folder
          </button>
        </div>
      </aside>
    </div>
  );
}
