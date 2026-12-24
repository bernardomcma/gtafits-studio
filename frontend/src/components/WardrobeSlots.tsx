import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Info,
  Loader2,
  Lock,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { fmt, type LangCode, type TranslationDict } from "../i18n";
import type {
  CharacterKey,
  CharacterWardrobe,
  PreviewResponse,
  WardrobeSlot,
} from "../types";

interface WardrobeSlotsProps {
  character: CharacterKey;
  onSelectCharacter: (ch: CharacterKey) => void;
  wardrobes: Record<CharacterKey, CharacterWardrobe> | null;
  selectedSlot: string;
  onSelectSlot: (slotHash: string) => void;
  hasFit: boolean;
  preview: PreviewResponse | null;
  previewLoading: boolean;
  applying: boolean;
  onApply: () => void;
  onClearSlot: (slot: WardrobeSlot) => void;
  onCopySlotSg2: (code: string, label: string) => void;
  onCopyCurrentSg2: () => void;
  onDownloadSgoutfit: () => void;
  gameRunning: string[];
  lang: LangCode;
  t: TranslationDict;
}

export function WardrobeSlots({
  character,
  onSelectCharacter,
  wardrobes,
  selectedSlot,
  onSelectSlot,
  hasFit,
  preview,
  previewLoading,
  applying,
  onApply,
  onClearSlot,
  onCopySlotSg2,
  onCopyCurrentSg2,
  onDownloadSgoutfit,
  gameRunning,
  lang,
  t,
}: WardrobeSlotsProps) {
  const [inspectSlot, setInspectSlot] = useState<WardrobeSlot | null>(null);
  const [confirmClear, setConfirmClear] = useState<WardrobeSlot | null>(null);

  const charW = wardrobes?.[character];
  const slots = charW?.slots || [];
  const usedCount = slots.filter((s) => !s.empty).length;
  const activeSlotObj = slots.find((s) => s.slot === selectedSlot);
  const hasUntestedRisk = Boolean(
    preview?.notes?.some((n) => n === "untested_state" || n === "unknown_state")
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="glass-panel rounded-2xl p-4 sm:p-5 shadow-xl shadow-black/25">
        {/* Character Tabs + Info */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex rounded-xl border border-white/[0.08] bg-black/35 p-1">
            {(["lucia", "jason"] as CharacterKey[]).map((ch) => {
              const cw = wardrobes?.[ch];
              const used = cw ? cw.slots.filter((s) => !s.empty).length : 0;
              const isAct = character === ch;
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => onSelectCharacter(ch)}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
                    isAct
                      ? ch === "lucia"
                        ? "bg-gradient-to-r from-rose-500/80 to-fuchsia-500/80 text-white shadow-md shadow-fuchsia-500/20"
                        : "bg-gradient-to-r from-sky-500/80 to-indigo-500/80 text-white shadow-md shadow-sky-500/20"
                      : "text-slate-400 hover:text-slate-100"
                  }`}
                >
                  <span className="capitalize">{ch}</span>
                  <span className="rounded-full bg-black/30 px-1.5 py-0.5 font-mono text-[10px]">
                    {used}/10
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            {charW && (
              <span className="rounded-lg border border-white/[0.06] bg-white/[0.03] px-2.5 py-1">
                {fmt(t.itemsInWardrobe, { n: charW.ownedCount.toLocaleString(lang) })}
              </span>
            )}
            <span
              title={t.slotsInfoTooltip}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.03] text-slate-400 cursor-help"
            >
              <Info className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>

        <div className="mb-3 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-300">
            {fmt(t.chooseTargetSlot, { used: usedCount })}
          </span>
          {activeSlotObj && (
            <span className="font-mono text-[11px] text-fuchsia-300">
              {fmt(t.slot, { n: activeSlotObj.number })} · #{activeSlotObj.slot}
            </span>
          )}
        </div>

        {/* 2x5 Slot Grid */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {slots.map((sl) => {
            const isSelected = sl.slot === selectedSlot;
            const disabled = sl.worn;
            const topPieces = sl.kits.slice(0, 2).map((k) => k.name);

            return (
              <div
                key={sl.slot}
                onClick={() => {
                  if (!disabled) onSelectSlot(sl.slot);
                }}
                role="button"
                tabIndex={disabled ? -1 : 0}
                onKeyDown={(e) => {
                  if (!disabled && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onSelectSlot(sl.slot);
                  }
                }}
                className={`group relative flex min-h-[108px] flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                  isSelected && !disabled
                    ? "sunset-ring"
                    : disabled
                    ? "border-amber-500/30 bg-amber-500/[0.05] opacity-80 cursor-not-allowed"
                    : sl.empty
                    ? "border-dashed border-white/[0.12] bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.05] cursor-pointer"
                    : "border-white/[0.09] bg-white/[0.04] hover:border-white/25 hover:bg-white/[0.07] cursor-pointer"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 text-[11px] font-extrabold ${
                        isSelected && !disabled
                          ? "sunset-gradient text-white"
                          : "bg-white/[0.08] text-slate-200"
                      }`}
                    >
                      {sl.number}
                    </span>
                    <span className="truncate text-xs font-bold text-white">
                      {sl.empty ? t.empty : sl.labelName || t.outfit}
                    </span>
                  </div>

                  {sl.worn ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      <Lock className="h-2.5 w-2.5" />
                      {t.worn}
                    </span>
                  ) : sl.empty ? (
                    <span className="rounded-full bg-teal-500/15 px-2 py-0.5 text-[10px] font-semibold text-teal-300">
                      {t.free}
                    </span>
                  ) : (
                    <span className="rounded-full bg-white/[0.08] px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                      {sl.pieces}p
                    </span>
                  )}
                </div>

                {/* Middle preview */}
                <div className="mt-2 min-h-[28px]">
                  {sl.empty ? (
                    <p className="text-[11px] text-slate-500">
                      {t.readyForFit}
                    </p>
                  ) : (
                    <div className="flex flex-col gap-0.5">
                      {topPieces.map((name, i) => (
                        <span key={i} className="truncate text-[11px] text-slate-300/90">
                          • {name}
                        </span>
                      ))}
                      {sl.pieces > 2 && (
                        <span className="text-[10px] text-slate-500">
                          {fmt(sl.pieces - 2 === 1 ? t.morePiece : t.morePieces, { n: sl.pieces - 2 })}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Hover Actions */}
                {!sl.empty && (
                  <div className="mt-2 flex items-center justify-end gap-1 opacity-85 transition group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInspectSlot(sl);
                      }}
                      title={t.inspectPieces}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] bg-black/40 text-slate-300 transition hover:bg-white/[0.12] hover:text-white cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    {sl.sg2Code && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCopySlotSg2(sl.sg2Code!, fmt(t.slot, { n: sl.number }));
                        }}
                        title={t.copySg2Code}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] bg-black/40 text-slate-300 transition hover:bg-white/[0.12] hover:text-fuchsia-300 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {!sl.worn && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmClear(sl);
                        }}
                        title={t.clearSlot}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] bg-black/40 text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Sticky Action Footer */}
      <div className="glass-panel-strong sticky bottom-4 z-20 rounded-2xl p-4 shadow-2xl shadow-black/50">
        {/* Preflight Banner */}
        {hasFit && (
          <div className="mb-3">
            {previewLoading ? (
              <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-xs text-slate-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-fuchsia-400" />
                <span>{t.validating}</span>
              </div>
            ) : preview?.ok ? (
              <div
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                  hasUntestedRisk
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                    : preview.targetSlotOccupied
                    ? "border-amber-500/35 bg-amber-500/10 text-amber-200"
                    : "border-teal-500/35 bg-teal-500/10 text-teal-200"
                }`}
              >
                {hasUntestedRisk ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <div>
                  {hasUntestedRisk ? (
                    <>
                      <span className="font-semibold">
                        {preview.targetSlotOccupied
                          ? fmt(t.untestedOverwriteWarning, { slot: preview.slotNumber ?? "—" })
                          : t.untestedWarning}
                      </span>
                      <p className="mt-0.5 text-[11px] opacity-85">
                        {t.untestedHint}
                      </p>
                    </>
                  ) : preview.targetSlotOccupied ? (
                    <span className="font-semibold">
                      {fmt(t.willOverwrite, {
                        slot: preview.slotNumber ?? "—",
                        n: preview.targetSlotPieces ?? 0,
                      })}
                    </span>
                  ) : (
                    <span className="font-semibold">
                      {fmt(t.readyToWrite, { slot: preview.slotNumber ?? "—" })}
                    </span>
                  )}
                  {preview.missingOwned.length > 0 && (
                    <p className="mt-0.5 text-[11px] opacity-85">
                      {fmt(t.missingItemsNote, { n: preview.missingOwned.length })}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span className="font-semibold">
                  {preview?.message || t.selectValidSlot}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            disabled={
              !hasFit ||
              !preview?.ok ||
              applying ||
              previewLoading ||
              gameRunning.length > 0
            }
            onClick={onApply}
            className="sunset-gradient flex h-12 flex-1 items-center justify-center gap-2 rounded-xl px-5 text-sm font-extrabold text-white shadow-lg shadow-fuchsia-500/25 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {applying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{t.writingToSave}</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>
                  {fmt(t.applyToSlot, {
                    slot: activeSlotObj?.number ?? "—",
                    char: character === "lucia" ? "Lucia" : "Jason",
                  })}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!hasFit || !preview?.sg2Code}
            onClick={onCopyCurrentSg2}
            className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.05] px-4 text-xs font-bold text-slate-200 transition hover:bg-white/[0.1] hover:text-white disabled:opacity-35 cursor-pointer"
          >
            <Copy className="h-4 w-4 text-fuchsia-300" />
            <span>SG2</span>
          </button>

          <button
            type="button"
            disabled={!hasFit || !preview?.sg2Code}
            onClick={onDownloadSgoutfit}
            className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.05] px-4 text-xs font-bold text-slate-200 transition hover:bg-white/[0.1] hover:text-white disabled:opacity-35 cursor-pointer"
          >
            <Download className="h-4 w-4 text-amber-300" />
            <span>.json</span>
          </button>
        </div>
      </div>

      {/* Inspect Slot Modal */}
      {inspectSlot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setInspectSlot(null)}
        >
          <div
            className="glass-panel-strong w-full max-w-lg rounded-2xl p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {fmt(t.slot, { n: inspectSlot.number })} · {inspectSlot.labelName || t.outfit}
                </h3>
                <p className="font-mono text-[11px] text-slate-400">
                  {character === "lucia" ? "Lucia" : "Jason"} · #{inspectSlot.slot} · {fmt(t.pieces, { n: inspectSlot.pieces })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectSlot(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-slate-300 hover:bg-white/[0.14] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[55vh] overflow-y-auto flex flex-col gap-1.5 pr-1">
              {inspectSlot.kits.map((k, i) => (
                <div
                  key={`${k.id}-${i}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{k.name}</div>
                    <div className="font-mono text-[10px] text-slate-500">#{k.id}</div>
                  </div>
                  <span className="shrink-0 rounded-md bg-white/[0.07] px-2 py-0.5 text-[10px] font-medium text-slate-300">
                    {k.stateName}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
              {inspectSlot.sg2Code && (
                <button
                  type="button"
                  onClick={() => onCopySlotSg2(inspectSlot.sg2Code!, fmt(t.slot, { n: inspectSlot.number }))}
                  className="flex items-center gap-1.5 rounded-lg border border-fuchsia-500/30 bg-fuchsia-500/15 px-3 py-2 text-xs font-bold text-fuchsia-200 hover:bg-fuchsia-500/25 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {t.copySg2Code}
                </button>
              )}
              {!inspectSlot.worn && (
                <button
                  type="button"
                  onClick={() => {
                    const s = inspectSlot;
                    setInspectSlot(null);
                    setConfirmClear(s);
                  }}
                  className="ml-auto flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.clearSlot}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Clear Modal */}
      {confirmClear && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setConfirmClear(null)}
        >
          <div
            className="glass-panel-strong w-full max-w-sm rounded-2xl p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold text-white">
              {fmt(t.clearSlotTitle, { slot: confirmClear.number })}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              {fmt(t.clearSlotConfirm, {
                label: confirmClear.labelName || t.outfit,
                n: confirmClear.pieces,
                char: character === "lucia" ? "Lucia" : "Jason",
              })}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(null)}
                className="rounded-lg border border-white/[0.1] bg-white/[0.05] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.1] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  const s = confirmClear;
                  setConfirmClear(null);
                  onClearSlot(s);
                }}
                className="rounded-lg bg-rose-500 px-4 py-2 text-xs font-bold text-white hover:bg-rose-400 cursor-pointer"
              >
                {t.yesClear}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
