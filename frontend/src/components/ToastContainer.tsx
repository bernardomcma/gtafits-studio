import { AlertTriangle, CheckCircle2, Info, RotateCcw, X } from "lucide-react";
import type { TranslationDict } from "../i18n";
import type { ToastItem } from "../types";

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  onUndo: (backupId: string, toastId: string) => void;
  t: TranslationDict;
}

export function ToastContainer({ toasts, onDismiss, onUndo, t: tr }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[60] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0">
      {toasts.map((t) => {
        const icon =
          t.kind === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400" />
          ) : t.kind === "error" ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          ) : t.kind === "warning" ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-sky-400" />
          );

        const border =
          t.kind === "success"
            ? "border-teal-500/35"
            : t.kind === "error"
            ? "border-rose-500/40"
            : t.kind === "warning"
            ? "border-amber-500/35"
            : "border-white/[0.12]";

        return (
          <div
            key={t.id}
            className={`glass-panel-strong flex items-start gap-3 rounded-xl border ${border} p-3.5 shadow-2xl shadow-black/50`}
          >
            <div className="mt-0.5">{icon}</div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white">{t.title}</div>
              {t.message && <div className="mt-0.5 text-[11px] text-slate-300">{t.message}</div>}
              {t.undoBackupId && (
                <button
                  type="button"
                  onClick={() => onUndo(t.undoBackupId!, t.id)}
                  className="mt-2 inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-[10px] font-bold text-amber-200 transition hover:bg-amber-500/25 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  {tr.undoRestore}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="text-slate-500 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
