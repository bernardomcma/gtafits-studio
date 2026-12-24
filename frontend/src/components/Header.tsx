import { useState } from "react";
import {
  AlertTriangle,
  Database,
  FolderOpen,
  FolderPlus,
  Globe,
  History,
  Plus,
  RefreshCw,
  Shirt,
  X,
} from "lucide-react";
import { fmt, LANGUAGES, type LangCode, type TranslationDict } from "../i18n";
import type { SaveEntry } from "../types";

interface HeaderProps {
  saves: SaveEntry[];
  selectedSaveDir: string;
  onSelectSave: (dir: string) => void;
  onAddCustomDir: (path: string) => Promise<void>;
  lang: LangCode;
  onChangeLang: (lang: LangCode) => void;
  t: TranslationDict;
  gameRunning: string[];
  backupCount: number;
  loading: boolean;
  onRefresh: () => void;
  onOpenBackups: () => void;
  onOpenSaveFolder: () => void;
}

export function Header({
  saves,
  selectedSaveDir,
  onSelectSave,
  onAddCustomDir,
  lang,
  onChangeLang,
  t,
  gameRunning,
  backupCount,
  loading,
  onRefresh,
  onOpenBackups,
  onOpenSaveFolder,
}: HeaderProps) {
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [customPath, setCustomPath] = useState("");
  const [adding, setAdding] = useState(false);

  const formatKb = (bytes: number) => `${Math.round(bytes / 1024)} KB`;

  const handleSubmitPath = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPath.trim()) return;
    setAdding(true);
    try {
      await onAddCustomDir(customPath.trim());
      setCustomPath("");
      setAddModalOpen(false);
    } finally {
      setAdding(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#08090e]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="sunset-gradient flex h-10 w-10 items-center justify-center rounded-xl shadow-lg shadow-fuchsia-500/25">
              <Shirt className="h-5 w-5 text-white" strokeWidth={2.2} />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight leading-none">
                <span className="text-white">GTA Fits</span>{" "}
                <span className="sunset-text">Studio</span>
              </h1>
              <p className="mt-1 text-[11px] font-medium tracking-wide text-slate-400">
                {t.subtitle}
              </p>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-1 flex-wrap lg:flex-nowrap items-center justify-end gap-2 min-w-0">
            {gameRunning.length > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 animate-pulse">
                <AlertTriangle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                <span>{fmt(t.gameRunning, { procs: gameRunning.join(", ") })}</span>
              </div>
            )}

            {/* Save Selector */}
            <div className="flex items-center gap-2 rounded-xl border border-white/[0.09] bg-[#11131e]/90 px-3 py-1.5">
              <Database className="h-4 w-4 text-teal-400 shrink-0" />
              <div className="flex flex-col min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 leading-none">
                  {t.activeSave}
                </span>
                <select
                  value={selectedSaveDir}
                  onChange={(e) => onSelectSave(e.target.value)}
                  className="bg-transparent pr-2 text-xs font-semibold text-slate-100 outline-none cursor-pointer max-w-[260px] truncate"
                >
                  {saves.length === 0 && (
                    <option value="" className="bg-[#11131e]">
                      {t.noSaves}
                    </option>
                  )}
                  {saves.map((s) => (
                    <option key={s.id} value={s.dir} className="bg-[#11131e] text-slate-100">
                      {s.source} · {s.slotType} ({s.version}) · {s.mtimeDisplay} · {formatKb(s.size)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                title={t.addCustomSaveTooltip}
                className="ml-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.04] text-slate-300 transition hover:border-teal-400/40 hover:bg-teal-500/15 hover:text-teal-200 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Language Selector */}
            <div
              className="flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.09] bg-[#11131e]/90 px-2.5"
              title={t.languageLabel}
            >
              <Globe className="h-3.5 w-3.5 text-fuchsia-400 shrink-0" />
              <select
                value={lang}
                aria-label={t.languageLabel}
                onChange={(e) => onChangeLang(e.target.value as LangCode)}
                className="bg-transparent text-xs font-semibold text-slate-100 outline-none cursor-pointer max-w-[115px]"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-[#11131e] text-slate-100">
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={onOpenSaveFolder}
              title={t.openSaveFolderTooltip}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.04] text-slate-300 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white cursor-pointer"
            >
              <FolderOpen className="h-4 w-4" />
            </button>

            <button
              onClick={onRefresh}
              disabled={loading}
              title={t.reloadTooltip}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.04] text-slate-300 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>

            <button
              onClick={onOpenBackups}
              className="flex h-10 shrink-0 items-center gap-2 rounded-xl border border-white/[0.09] bg-white/[0.04] px-2.5 text-xs font-semibold text-slate-200 transition hover:border-fuchsia-400/40 hover:bg-fuchsia-500/10 hover:text-white cursor-pointer whitespace-nowrap"
            >
              <History className="h-4 w-4 text-fuchsia-400" />
              <span>{t.backups}</span>
              <span className="rounded-full bg-white/[0.1] px-2 py-0.5 text-[11px] font-bold text-slate-100">
                {backupCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Add Custom Save Folder Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setAddModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitPath}
            className="glass-panel-strong w-full max-w-md rounded-2xl p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FolderPlus className="h-4 w-4 text-teal-400" />
                <h3 className="text-sm font-extrabold text-white">{t.addFolderTitle}</h3>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.06] text-slate-300 hover:bg-white/[0.14] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              {t.addFolderDesc}
            </p>
            <input
              type="text"
              value={customPath}
              onChange={(e) => setCustomPath(e.target.value)}
              placeholder="C:\Games\larp-more-better\data\7952987A\saves"
              className="mt-3 w-full rounded-xl border border-white/[0.12] bg-[#0b0d15] px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-slate-600 outline-none focus:border-teal-400/60"
              autoFocus
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-lg border border-white/[0.1] bg-white/[0.05] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.1] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={adding || !customPath.trim()}
                className="sunset-gradient rounded-lg px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-45 cursor-pointer"
              >
                {adding ? t.adding : t.addFolder}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
