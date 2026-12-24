import { ClipboardPaste, Heart, Link2, Loader2, Search, Sparkles } from "lucide-react";
import { proxyImageUrl } from "../api";
import type { TranslationDict } from "../i18n";
import type { HistoryEntry } from "../types";

interface FitUrlBarProps {
  url: string;
  onUrlChange: (val: string) => void;
  onFetch: (overrideUrl?: string) => void;
  fetching: boolean;
  history: HistoryEntry[];
  activeFitId?: string;
  t: TranslationDict;
}

const EXAMPLE_URL = "https://gtafits.com/outfit/2847745239";

export function FitUrlBar({
  url,
  onUrlChange,
  onFetch,
  fetching,
  history,
  activeFitId,
  t,
}: FitUrlBarProps) {
  const handlePaste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) {
        onUrlChange(text);
        if (text.includes("gtafits.com") || /^\d{5,15}$/.test(text)) {
          onFetch(text);
        }
      }
    } catch {
      // Clipboard denied — user can press Ctrl+V manually
    }
  };

  return (
    <section className="glass-panel rounded-2xl p-4 sm:p-5 shadow-2xl shadow-black/30">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onFetch();
        }}
        className="flex flex-col gap-3 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <Link2 className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={url}
            onChange={(e) => onUrlChange(e.target.value)}
            placeholder={t.urlPlaceholder}
            className="w-full rounded-xl border border-white/[0.1] bg-[#0b0d15]/90 py-3.5 pl-11 pr-24 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-fuchsia-500/60 focus:ring-2 focus:ring-fuchsia-500/20"
          />
          <button
            type="button"
            onClick={handlePaste}
            className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.06] px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.12] hover:text-white cursor-pointer"
          >
            <ClipboardPaste className="h-3.5 w-3.5 text-amber-300" />
            <span>{t.paste}</span>
          </button>
        </div>

        <button
          type="submit"
          disabled={fetching || !url.trim()}
          className="sunset-gradient flex h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl px-6 text-sm font-bold text-white shadow-lg shadow-fuchsia-500/25 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {fetching ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{t.fetching}</span>
            </>
          ) : (
            <>
              <Search className="h-4 w-4" />
              <span>{t.fetchFit}</span>
            </>
          )}
        </button>
      </form>

      {/* Quick chips: Example + History */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
          {history.length > 0 ? t.recent : t.example}
        </span>

        {history.length === 0 && (
          <button
            type="button"
            onClick={() => {
              onUrlChange(EXAMPLE_URL);
              onFetch(EXAMPLE_URL);
            }}
            className="flex items-center gap-1.5 rounded-full border border-fuchsia-500/30 bg-fuchsia-500/10 px-3 py-1 text-xs font-semibold text-fuchsia-200 transition hover:bg-fuchsia-500/20 cursor-pointer"
          >
            <Sparkles className="h-3 w-3 text-amber-300" />
            <span>@notrllysage's fit (#2847745239)</span>
          </button>
        )}

        {history.slice(0, 8).map((item) => {
          const isActive = item.id === activeFitId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onUrlChange(item.url);
                onFetch(item.url);
              }}
              className={`group flex items-center gap-2 rounded-full border px-2 py-1 pr-3 text-xs transition cursor-pointer ${
                isActive
                  ? "border-fuchsia-400/60 bg-fuchsia-500/15 text-white"
                  : "border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
              }`}
            >
              {item.imageUrl ? (
                <img
                  src={proxyImageUrl(item.imageUrl)}
                  alt=""
                  className="h-5 w-5 rounded-full object-cover ring-1 ring-white/15"
                />
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold uppercase">
                  {item.character[0]}
                </span>
              )}
              <span className="max-w-[140px] truncate font-medium">{item.title}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                  item.isDuo
                    ? "bg-gradient-to-r from-rose-500/25 to-sky-500/25 text-fuchsia-200"
                    : item.character === "lucia"
                    ? "bg-rose-500/20 text-rose-300"
                    : "bg-sky-500/20 text-sky-300"
                }`}
              >
                {item.isDuo ? "L+J" : item.character === "lucia" ? "L" : "J"}
              </span>
              {item.likes > 0 && (
                <span className="hidden items-center gap-0.5 text-[10px] text-slate-500 sm:flex">
                  <Heart className="h-2.5 w-2.5" />
                  {item.likes >= 1000 ? `${(item.likes / 1000).toFixed(1)}k` : item.likes}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
