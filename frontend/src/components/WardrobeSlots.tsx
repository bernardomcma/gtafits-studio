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
                {charW.ownedCount.toLocaleString("en-US")} items in wardrobe
              </span>
            )}
            <span
              title="The game shows 10 wardrobe slots (hidden internal slot a1205245 is automatically skipped)."
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.03] text-slate-400 cursor-help"
            >
              <Info className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>

        <div className="mb-3 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-300">
            Choose target slot ({usedCount}/10 used)
          </span>
          {activeSlotObj && (
            <span className="font-mono text-[11px] text-fuchsia-300">
              Slot {activeSlotObj.number} · #{activeSlotObj.slot}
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
                      {sl.empty ? "Empty" : sl.labelName || "Outfit"}
                    </span>
                  </div>

                  {sl.worn ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      <Lock className="h-2.5 w-2.5" />
                      Worn
                    </span>
                  ) : sl.empty ? (
                    <span className="rounded-full bg-teal-500/15 px-2 py-0.5 text-[10px] font-semibold text-teal-300">
                      Free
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
                      Ready for a gtafits.com fit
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
                          +{sl.pieces - 2} more piece{sl.pieces - 2 === 1 ? "" : "s"}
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
                      title="Inspect pieces"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] bg-black/40 text-slate-300 transition hover:bg-white/[0.12] hover:text-white cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    {sl.sg2Code && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCopySlotSg2(sl.sg2Code!, `Slot ${sl.number}`);
                        }}
                        title="Copy SG2 code"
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
                        title="Clear slot"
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
                <span>Validating combination against save...</span>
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
                          ? `Will overwrite Slot ${preview.slotNumber} — untested piece(s) enabled, GTA VI may hide this outfit in-game`
                          : "Untested piece(s) enabled — GTA VI may hide this outfit in-game"}
                      </span>
                      <p className="mt-0.5 text-[11px] opacity-85">
                        Click &lsquo;Skip untested&rsquo; on the left for a guaranteed-visible outfit, or try another wear state (e.g. footwear_alt / necklace_alt).
                      </p>
                    </>
                  ) : preview.targetSlotOccupied ? (
                    <span className="font-semibold">
                      Will overwrite Slot {preview.slotNumber} ({preview.targetSlotPieces} pieces) — automatic backup will be created first.
                    </span>
                  ) : (
                    <span className="font-semibold">
                      Ready to write to Slot {preview.slotNumber} (Free) with automatic backup!
                    </span>
                  )}
                  {preview.missingOwned.length > 0 && (
                    <p className="mt-0.5 text-[11px] opacity-85">
                      {preview.missingOwned.length} missing item(s) will be automatically added to the wardrobe.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span className="font-semibold">
                  {preview?.message || "Select a valid slot and at least one piece."}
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
                <span>Writing to save...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>
                  Apply to Slot {activeSlotObj?.number ?? "—"} ({character === "lucia" ? "Lucia" : "Jason"})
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
                  Slot {inspectSlot.number} · {inspectSlot.labelName || "Outfit"}
                </h3>
                <p className="font-mono text-[11px] text-slate-400">
                  {character === "lucia" ? "Lucia" : "Jason"} · #{inspectSlot.slot} · {inspectSlot.pieces} pieces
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
                  onClick={() => onCopySlotSg2(inspectSlot.sg2Code!, `Slot ${inspectSlot.number}`)}
                  className="flex items-center gap-1.5 rounded-lg border border-fuchsia-500/30 bg-fuchsia-500/15 px-3 py-2 text-xs font-bold text-fuchsia-200 hover:bg-fuchsia-500/25 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy SG2 code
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
                  Clear Slot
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
              Clear Slot {confirmClear.number}?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              This will empty{" "}
              <span className="font-semibold text-white">{confirmClear.labelName || "Outfit"}</span> (
              {confirmClear.pieces} pieces) for {character === "lucia" ? "Lucia" : "Jason"}. An
              automatic backup will be created first.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(null)}
                className="rounded-lg border border-white/[0.1] bg-white/[0.05] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.1] cursor-pointer"
              >
                Cancel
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
                Yes, clear
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
