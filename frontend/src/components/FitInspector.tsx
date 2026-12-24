import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Heart,
  Info,
  Maximize2,
  Scissors,
  Shirt,
  Sparkles,
  Tag,
  Users,
} from "lucide-react";
import { proxyImageUrl } from "../api";
import { fmt, type LangCode, type TranslationDict } from "../i18n";
import type { CharacterKey, FitMeta, MappedItem, OutfitLabel } from "../types";

interface FitInspectorProps {
  fit: FitMeta | null;
  isDuo: boolean;
  duoSummary: Record<CharacterKey, { wardrobe: number; barber: number; appliedSlot: number | null }> | null;
  character: CharacterKey;
  onSwitchCharacter: (ch: CharacterKey) => void;
  items: MappedItem[];
  onToggleItem: (index: number) => void;
  onUncheckUntested: () => void;
  onChangeState: (index: number, newState: string) => void;
  onChangeCandidate: (index: number, candidateId: string) => void;
  allowSlotClash: boolean;
  onToggleAllowSlotClash: (val: boolean) => void;
  applyBarber: boolean;
  onToggleApplyBarber: (val: boolean) => void;
  selectedLabel: string;
  onChangeLabel: (hash: string) => void;
  labels: OutfitLabel[];
  sg2Code: string | null;
  onCopySg2: () => void;
  onDownloadSgoutfit: () => void;
  onZoomImage: (url: string) => void;
  fetching: boolean;
  lang: LangCode;
  t: TranslationDict;
}

function getCategoryLabel(cat: string | undefined, t: TranslationDict): string {
  const key = `cat_${cat || "other"}` as keyof TranslationDict;
  return (t[key] as string) || cat || t.cat_other;
}

function getBarberLabel(kind: string | undefined, t: TranslationDict): string {
  const key = `barber_${kind || "other"}` as keyof TranslationDict;
  return (t[key] as string) || t.barber_other;
}

function getUnsupportedReason(ui: MappedItem, t: TranslationDict): string {
  const code = (ui.errorCode || "").toLowerCase();
  if (code === "tattoo" || ui.category === "tattoo") return t.reason_tattoo;
  if (code === "not_found") return t.reason_not_found;
  if (code === "unverified_garment") {
    if (ui.category === "cosmetics") return t.reason_cosmetics;
    if (ui.category === "piercings") return t.reason_piercings;
    return t.reason_unverified_garment;
  }
  if (code === "hides_outfit") return t.reason_hides_outfit;
  if (code === "garment_dropped") return t.reason_garment_dropped;
  if (code === "not_compatible") return t.reason_not_compatible;
  if (code === "not_shown") return t.reason_not_shown;
  if (code === "slot_clash") return t.reason_slot_clash;
  return ui.reason || t.reason_unverified_garment;
}

export function FitInspector({
  fit,
  isDuo,
  duoSummary,
  character,
  onSwitchCharacter,
  items,
  onToggleItem,
  onUncheckUntested,
  onChangeState,
  onChangeCandidate,
  allowSlotClash,
  onToggleAllowSlotClash,
  applyBarber,
  onToggleApplyBarber,
  selectedLabel,
  onChangeLabel,
  labels,
  sg2Code,
  onCopySg2,
  onDownloadSgoutfit,
  onZoomImage,
  fetching,
  lang,
  t,
}: FitInspectorProps) {
  if (fetching) {
    return (
      <div className="glass-panel flex min-h-[420px] flex-col items-center justify-center rounded-2xl p-8 text-center">
        <div className="sunset-gradient mb-4 h-12 w-12 animate-spin rounded-full p-0.5">
          <div className="h-full w-full rounded-full bg-[#0f111c]" />
        </div>
        <h3 className="text-base font-bold text-white">{t.extractingTitle}</h3>
        <p className="mt-1.5 max-w-sm text-xs text-slate-400">
          {t.extractingDesc}
        </p>
      </div>
    );
  }

  if (!fit) {
    return (
      <div className="glass-panel flex min-h-[420px] flex-col items-center justify-center rounded-2xl border-dashed border-white/[0.12] p-10 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.04]">
          <Sparkles className="h-7 w-7 text-fuchsia-400" />
        </div>
        <h2 className="text-xl font-bold text-white">{t.emptyTitle}</h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">
          {t.emptyDesc}
        </p>
        <div className="mt-6 grid w-full max-w-md grid-cols-3 gap-2.5 text-left">
          {[
            { label: t.liveValidation, desc: "outfiteditor.check" },
            { label: t.safeBackup, desc: "Header 0 + 1" },
            { label: t.sg2Export, desc: "Share ready" },
          ].map((b) => (
            <div
              key={b.label}
              className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5"
            >
              <div className="text-xs font-bold text-slate-100">{b.label}</div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-400">{b.desc}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const wardrobeItems = items
    .map((item, idx) => ({ item, idx }))
    .filter((x) => x.item.kind === "wardrobe");
  const barberItems = items.filter((x) => x.kind === "barber");
  const unsupportedItems = items.filter((x) => x.kind === "unsupported");
  const enabledCount = wardrobeItems.filter((x) => x.item.enabled).length;
  const enabledUntestedCount = wardrobeItems.filter((x) => x.item.enabled && x.item.untested).length;
  const hasClash = wardrobeItems.some((x) => x.item.enabled && x.item.clash);
  const canApplyAnyBarber = barberItems.some((x) => x.canApply);
  const partner: CharacterKey = character === "lucia" ? "jason" : "lucia";
  const partnerInfo = duoSummary?.[partner];

  return (
    <div className="flex flex-col gap-4">
      {/* Fit Hero Card */}
      <div className="glass-panel overflow-hidden rounded-2xl shadow-xl shadow-black/25">
        <div className="flex flex-col sm:flex-row">
          {/* Preview Image */}
          <div className="relative h-64 w-full shrink-0 overflow-hidden bg-[#0c0e17] sm:h-auto sm:w-52">
            {fit.imageUrl ? (
              <button
                type="button"
                onClick={() => onZoomImage(proxyImageUrl(fit.imageUrl))}
                className="group relative h-full w-full block cursor-zoom-in"
              >
                <img
                  src={proxyImageUrl(fit.imageUrl)}
                  alt={fit.title}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 transition group-hover:opacity-100" />
                <span className="absolute bottom-2.5 right-2.5 flex items-center gap-1 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-semibold text-white opacity-0 backdrop-blur transition group-hover:opacity-100">
                  <Maximize2 className="h-3 w-3" />
                  {t.zoom}
                </span>
              </button>
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-600">
                <Shirt className="h-12 w-12" />
              </div>
            )}
          </div>

          {/* Info */}
          <div className="flex min-w-0 flex-1 flex-col justify-between p-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {isDuo ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-full bg-gradient-to-r from-rose-500/25 to-sky-500/25 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-fuchsia-200 ring-1 ring-fuchsia-400/35">
                      <Users className="h-3 w-3" />
                      {t.coupleFit}
                    </span>
                  ) : (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                        character === "lucia"
                          ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/30"
                          : "bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/30"
                      }`}
                    >
                      {character === "lucia" ? "Lucia" : "Jason"}
                    </span>
                  )}
                  <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 font-mono text-[11px] text-slate-300">
                    #{fit.id}
                  </span>
                  {fit.likes > 0 && (
                    <span className="flex items-center gap-1 text-xs font-medium text-rose-300">
                      <Heart className="h-3.5 w-3.5 fill-rose-400/40" />
                      {fit.likes.toLocaleString(lang)}
                    </span>
                  )}
                </div>

                {/* Single-character remap toggle */}
                {!isDuo && (
                  <div className="flex rounded-lg border border-white/[0.08] bg-black/30 p-0.5 text-[11px] font-semibold">
                    {(["lucia", "jason"] as CharacterKey[]).map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => onSwitchCharacter(ch)}
                        className={`rounded-md px-2.5 py-1 capitalize transition cursor-pointer ${
                          character === ch
                            ? "bg-white/[0.14] text-white"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {isDuo && duoSummary && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-fuchsia-500/25 bg-gradient-to-r from-rose-500/[0.08] via-fuchsia-500/[0.06] to-sky-500/[0.08] p-1.5">
                  {(["lucia", "jason"] as CharacterKey[]).map((ch) => {
                    const info = duoSummary[ch];
                    const isAct = character === ch;
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => onSwitchCharacter(ch)}
                        className={`flex flex-1 min-w-[120px] items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                          isAct
                            ? ch === "lucia"
                              ? "bg-gradient-to-r from-rose-500/80 to-fuchsia-500/80 text-white shadow-md shadow-rose-500/20"
                              : "bg-gradient-to-r from-sky-500/80 to-indigo-500/80 text-white shadow-md shadow-sky-500/20"
                            : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
                        }`}
                      >
                        <span className="capitalize">{ch}</span>
                        <span className="rounded-full bg-black/30 px-1.5 py-0.5 font-mono text-[10px]">
                          {info.wardrobe}p
                        </span>
                        {info.appliedSlot !== null && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-teal-500/30 px-1.5 py-0.5 text-[10px] text-teal-200">
                            <Check className="h-2.5 w-2.5" strokeWidth={3} />
                            Slot {info.appliedSlot}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {isDuo && partnerInfo && duoSummary?.[character]?.appliedSlot !== null && partnerInfo.wardrobe > 0 && partnerInfo.appliedSlot === null && (
                <button
                  type="button"
                  onClick={() => onSwitchCharacter(partner)}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-teal-500/30 bg-teal-500/10 px-2.5 py-1 text-[11px] font-semibold text-teal-200 transition hover:bg-teal-500/20 cursor-pointer"
                >
                  <Users className="h-3 w-3" />
                  <span>
                    {fmt(t.switchToPartner, {
                      char: partner === "lucia" ? "Lucia" : "Jason",
                      n: partnerInfo.wardrobe,
                    })}
                  </span>
                </button>
              )}

              <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-white">
                {fit.title}
              </h2>

              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                {fit.author && (
                  <a
                    href={fit.authorUrl || fit.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-fuchsia-300 hover:text-fuchsia-200"
                  >
                    @{fit.author}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                <a
                  href={fit.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                >
                  {t.openOnGtafits}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              {/* Summary badges */}
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-teal-500/25 bg-teal-500/10 px-2.5 py-1 text-[11px] font-semibold text-teal-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {fmt(enabledCount === 1 ? t.readyPiece : t.readyPieces, { n: enabledCount })}
                </span>
                {barberItems.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                    <Scissors className="h-3.5 w-3.5" />
                    {fmt(t.barberCount, { n: barberItems.length })}
                  </span>
                )}
                {unsupportedItems.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-500/30 bg-slate-500/15 px-2.5 py-1 text-[11px] font-semibold text-slate-300">
                    <Info className="h-3.5 w-3.5" />
                    {fmt(t.inGameOnly, { n: unsupportedItems.length })}
                  </span>
                )}
              </div>
            </div>

            {/* Quick export */}
            <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={onCopySg2}
                disabled={enabledCount === 0}
                className="flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.1] hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5 text-fuchsia-300" />
                {t.copySg2}
              </button>
              <button
                type="button"
                onClick={onDownloadSgoutfit}
                disabled={enabledCount === 0}
                className="flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.1] hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-amber-300" />
                .sgoutfit.json
              </button>
              {sg2Code && (
                <span
                  className="ml-auto hidden truncate max-w-[180px] font-mono text-[10px] text-slate-500 xl:block"
                  title={sg2Code}
                >
                  {sg2Code}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Wardrobe pieces */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shirt className="h-4 w-4 text-teal-400" />
            <h3 className="text-sm font-bold text-white">{t.wardrobePieces}</h3>
            <span className="rounded-full bg-white/[0.08] px-2 py-0.5 text-[11px] font-bold text-slate-300">
              {enabledCount}/{wardrobeItems.length}
            </span>
            {enabledUntestedCount > 0 && (
              <button
                type="button"
                onClick={onUncheckUntested}
                title={t.skipUntestedTooltip}
                className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 transition hover:bg-amber-500/25 hover:text-amber-100 cursor-pointer"
              >
                <AlertTriangle className="h-3 w-3 text-amber-300" />
                <span>{fmt(t.skipUntested, { n: enabledUntestedCount })}</span>
              </button>
            )}
          </div>

          {/* Label picker */}
          <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-black/30 px-2.5 py-1">
            <Tag className="h-3.5 w-3.5 text-amber-300 shrink-0" />
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {t.nameLabel}
            </span>
            <select
              value={selectedLabel}
              onChange={(e) => onChangeLabel(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-100 outline-none max-w-[160px] cursor-pointer"
            >
              {labels.map((lbl) => (
                <option key={lbl.hash} value={lbl.hash} className="bg-[#11131e] text-slate-100">
                  {lbl.name || lbl.hash} ({lbl.hash.slice(0, 4)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {wardrobeItems.length === 0 && (
            <div className="rounded-xl border border-dashed border-white/[0.1] p-5 text-center text-xs text-slate-400">
              {fmt(t.noCompatiblePieces, { char: character === "lucia" ? "Lucia" : "Jason" })}
            </div>
          )}

          {wardrobeItems.map(({ item, idx }) => {
            const validCandidates = (item.candidates || []).filter((c) => c.valid);
            const showStates = (item.availableStates || []).length > 1;
            const catName = getCategoryLabel(item.category, t);

            return (
              <div
                key={`${item.name}-${idx}`}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition ${
                  item.enabled
                    ? item.clash
                      ? "border-rose-500/45 bg-rose-500/10"
                      : item.untested
                      ? "border-amber-500/35 bg-amber-500/[0.06]"
                      : "border-white/[0.09] bg-white/[0.04]"
                    : "border-white/[0.04] bg-white/[0.015] opacity-55"
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleItem(idx)}
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition cursor-pointer ${
                      item.enabled
                        ? "border-fuchsia-400 bg-fuchsia-500 text-white"
                        : "border-white/25 bg-black/40 text-transparent hover:border-white/40"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-white">
                        {item.name || item.displayName}
                      </span>
                      <span className="rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                        {catName}
                      </span>
                      {item.owned ? (
                        <span className="rounded-md bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-teal-300">
                          {t.owned}
                        </span>
                      ) : (
                        <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          {t.autoAdd}
                        </span>
                      )}
                      {item.untested && (
                        <span
                          title={t.untestedStateTooltip}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 cursor-help"
                        >
                          <AlertTriangle className="h-2.5 w-2.5 text-amber-300" />
                          {t.untestedState}
                        </span>
                      )}
                      {item.enabled && item.clash && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                          <AlertTriangle className="h-3 w-3" />
                          {t.slotClash}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-slate-500">
                      <span>#{item.id}</span>
                      {item.displayName &&
                        item.name &&
                        item.displayName.trim().toLowerCase() !== item.name.trim().toLowerCase() && (
                          <span className="font-sans text-slate-400">
                            • {fmt(t.saveGarageLabel, { name: item.displayName })}
                          </span>
                        )}
                      {item.warnings && item.warnings.length > 0 && (
                        <span className="font-sans text-amber-300/90">
                          • {item.warnings.join(", ")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Variant / State selects */}
                <div className="flex flex-wrap items-center gap-2">
                  {validCandidates.length > 1 && (
                    <select
                      value={item.id || ""}
                      onChange={(e) => onChangeCandidate(idx, e.target.value)}
                      className="rounded-lg border border-white/[0.1] bg-[#0c0e17] px-2 py-1 font-mono text-[11px] text-slate-200 outline-none cursor-pointer"
                    >
                      {validCandidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          #{c.id} {c.owned ? "(owned)" : ""}
                        </option>
                      ))}
                    </select>
                  )}

                  {showStates ? (
                    <select
                      value={item.state || "44e21c90"}
                      onChange={(e) => onChangeState(idx, e.target.value)}
                      className="rounded-lg border border-white/[0.1] bg-[#0c0e17] px-2 py-1 text-[11px] font-medium text-slate-200 outline-none cursor-pointer"
                    >
                      {(item.availableStates || []).map((st) => (
                        <option key={st.hash} value={st.hash}>
                          {st.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="rounded-lg border border-white/[0.06] bg-black/25 px-2 py-1 text-[11px] text-slate-400">
                      {item.availableStates?.[0]?.name || "base"}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Experimental clash toggle — only shown when clash exists */}
        {hasClash && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <div>
                <div className="text-xs font-bold text-rose-200">
                  {t.allowSlotClashTitle}
                </div>
                <p className="text-[11px] text-rose-200/75">
                  {t.allowSlotClashDesc}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onToggleAllowSlotClash(!allowSlotClash)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition cursor-pointer ${
                allowSlotClash ? "bg-rose-500" : "bg-white/15"
              }`}
            >
              <span
                className={`block h-4 w-4 translate-x-1 rounded-full bg-white transition ${
                  allowSlotClash ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        )}
      </div>

      {/* Appearance / Barber & In-game only */}
      {(barberItems.length > 0 || unsupportedItems.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          {barberItems.length > 0 && (
            <div className="glass-panel rounded-2xl p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Scissors className="h-4 w-4 text-amber-300" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                    {t.hairAndBarber}
                  </h3>
                </div>

                {canApplyAnyBarber && (
                  <button
                    type="button"
                    onClick={() => onToggleApplyBarber(!applyBarber)}
                    className={`flex items-center gap-2 rounded-full px-2.5 py-1 text-[10px] font-bold transition cursor-pointer ${
                      applyBarber
                        ? "bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50"
                        : "bg-white/[0.06] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <span>{applyBarber ? t.applyTogetherOn : t.applyTogetherOff}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-2">
                {barberItems.map((bi, i) => (
                  <div
                    key={`${bi.name}-${i}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/15 bg-amber-500/[0.05] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-amber-100">
                        {bi.displayName || bi.name}
                      </div>
                      <div className="text-[10px] text-amber-300/75">
                        {getBarberLabel(bi.barberKind, t)} • #{bi.id}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                      {bi.canApply ? (applyBarber ? t.willApply : t.optional) : t.inGame}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-2.5 text-[11px] leading-snug text-slate-400">
                {t.barberFootnote}
              </p>
            </div>
          )}

          {unsupportedItems.length > 0 && (
            <div className="glass-panel rounded-2xl p-4">
              <div className="mb-3 flex items-center gap-2">
                <Info className="h-4 w-4 text-slate-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  {t.applyInGame}
                </h3>
              </div>

              <div className="flex flex-col gap-2">
                {unsupportedItems.map((ui, i) => (
                  <div
                    key={`${ui.name}-${i}`}
                    className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-slate-200">
                        {ui.name}
                      </span>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          ui.category === "tattoo"
                            ? "bg-violet-500/20 text-violet-300"
                            : "bg-slate-500/20 text-slate-300"
                        }`}
                      >
                        {ui.category === "tattoo" ? t.tattoo : t.inGame}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">{getUnsupportedReason(ui, t)}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
