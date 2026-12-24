import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  addCustomSaveDir,
  applyImport,
  clearSlot,
  exportSg2,
  fetchFit,
  getBackups,
  getHistory,
  getSaves,
  getStatus,
  getWardrobe,
  openFolder,
  previewImport,
  restoreBackup,
} from "./api";
import { BackupsDrawer } from "./components/BackupsDrawer";
import { FitInspector } from "./components/FitInspector";
import { FitUrlBar } from "./components/FitUrlBar";
import { Header } from "./components/Header";
import { ToastContainer } from "./components/ToastContainer";
import { WardrobeSlots } from "./components/WardrobeSlots";
import { fmt, getInitialLang, getT, STORAGE_KEY, type LangCode } from "./i18n";
import type {
  BackupRecord,
  CharacterKey,
  FitMeta,
  HistoryEntry,
  MappedItem,
  PreviewResponse,
  SaveEntry,
  ToastItem,
  WardrobeData,
  WardrobeSlot,
} from "./types";

const GENERIC_LABEL = "cbe62f7c";

function pickDefaultSlot(slots: WardrobeSlot[] | undefined): string {
  if (!slots || slots.length === 0) return "";
  const firstFree = slots.find((s) => s.empty && !s.worn);
  if (firstFree) return firstFree.slot;
  const firstNonWorn = slots.find((s) => !s.worn);
  return firstNonWorn?.slot || slots[0].slot;
}

function recalcClashes(list: MappedItem[]): MappedItem[] {
  const counts: Record<string, number> = {};
  for (const item of list) {
    if (item.kind === "wardrobe" && item.enabled && item.slotHash) {
      counts[item.slotHash] = (counts[item.slotHash] || 0) + 1;
    }
  }
  return list.map((item) => {
    if (item.kind !== "wardrobe") return item;
    return {
      ...item,
      clash: Boolean(item.enabled && item.slotHash && counts[item.slotHash] > 1),
    };
  });
}

interface PerCharFitState {
  mappedItems: MappedItem[];
  selectedSlot: string;
  selectedLabel: string;
  allowSlotClash: boolean;
  applyBarber: boolean;
  appliedSlotNumber: number | null;
}

function makeEmptyCharState(slot = ""): PerCharFitState {
  return {
    mappedItems: [],
    selectedSlot: slot,
    selectedLabel: GENERIC_LABEL,
    allowSlotClash: false,
    applyBarber: false,
    appliedSlotNumber: null,
  };
}

export default function App() {
  const [lang, setLang] = useState<LangCode>(() => getInitialLang());
  const t = useMemo(() => getT(lang), [lang]);

  const [saves, setSaves] = useState<SaveEntry[]>([]);
  const [selectedSaveDir, setSelectedSaveDir] = useState("");
  const [wardrobe, setWardrobe] = useState<WardrobeData | null>(null);
  const [gameRunning, setGameRunning] = useState<string[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [backupsOpen, setBackupsOpen] = useState(false);

  const [url, setUrl] = useState("");
  const [fetching, setFetching] = useState(false);
  const [loadingInit, setLoadingInit] = useState(true);

  const [activeFit, setActiveFit] = useState<FitMeta | null>(null);
  const [isDuoFit, setIsDuoFit] = useState(false);
  const [character, setCharacter] = useState<CharacterKey>("lucia");
  const [perCharState, setPerCharState] = useState<Record<CharacterKey, PerCharFitState>>({
    lucia: makeEmptyCharState(),
    jason: makeEmptyCharState(),
  });

  const currentCharState = perCharState[character];
  const mappedItems = currentCharState.mappedItems;
  const selectedSlot = currentCharState.selectedSlot;
  const selectedLabel = currentCharState.selectedLabel;
  const allowSlotClash = currentCharState.allowSlotClash;
  const applyBarber = currentCharState.applyBarber;

  const updateCharState = useCallback(
    (ch: CharacterKey, updater: (prev: PerCharFitState) => PerCharFitState) => {
      setPerCharState((prev) => ({
        ...prev,
        [ch]: updater(prev[ch]),
      }));
    },
    []
  );

  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [applying, setApplying] = useState(false);

  const [zoomUrl, setZoomUrl] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const previewSeq = useRef(0);

  const addToast = useCallback(
    (toast: Omit<ToastItem, "id">, duration = 6000) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, toast.undoBackupId ? 11000 : duration);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const loadAll = useCallback(
    async (keepSaveDir?: string, langOverride?: LangCode) => {
      const activeLang = langOverride || lang;
      setLoadingInit(true);
      try {
        const [st, sv, hist, bks] = await Promise.all([
          getStatus(),
          getSaves(),
          getHistory(),
          getBackups(),
        ]);
        setGameRunning(st.gameRunning || []);
        setSaves(sv.saves || []);
        setHistory(hist.history || []);
        setBackups(bks.backups || []);

        const targetDir =
          keepSaveDir && sv.saves.some((s) => s.dir === keepSaveDir)
            ? keepSaveDir
            : sv.saves[0]?.dir || "";
        setSelectedSaveDir(targetDir);
        if (targetDir) {
          const w = await getWardrobe(targetDir, activeLang);
          setWardrobe(w);
          setPerCharState((prev) => {
            const next = { ...prev };
            for (const ch of ["lucia", "jason"] as CharacterKey[]) {
              const cw = w.characters[ch];
              const prevSlot = prev[ch].selectedSlot;
              const valid = prevSlot && cw.slots.some((s) => s.slot === prevSlot && !s.worn);
              next[ch] = {
                ...prev[ch],
                selectedSlot: valid ? prevSlot : pickDefaultSlot(cw.slots),
              };
            }
            return next;
          });
        }
      } catch (err) {
        addToast({
          kind: "error",
          title: t.initError,
          message: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setLoadingInit(false);
      }
    },
    [addToast, lang, t.initError]
  );

  useEffect(() => {
    loadAll();
    const timer = window.setInterval(async () => {
      try {
        const st = await getStatus();
        setGameRunning(st.gameRunning || []);
      } catch {
        // ignore transient poll failures
      }
    }, 8000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectSave = async (dir: string) => {
    setSelectedSaveDir(dir);
    try {
      const w = await getWardrobe(dir, lang);
      setWardrobe(w);
      setPerCharState((prev) => ({
        lucia: {
          ...prev.lucia,
          selectedSlot: pickDefaultSlot(w.characters.lucia.slots),
          appliedSlotNumber: null,
        },
        jason: {
          ...prev.jason,
          selectedSlot: pickDefaultSlot(w.characters.jason.slots),
          appliedSlotNumber: null,
        },
      }));
      if (activeFit) {
        await handleFetch(activeFit.url, character, dir, w, lang);
      }
    } catch (err) {
      addToast({
        kind: "error",
        title: t.openSaveError,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleChangeLang = async (nextLang: LangCode) => {
    setLang(nextLang);
    try {
      window.localStorage.setItem(STORAGE_KEY, nextLang);
    } catch {
      // ignore storage errors
    }
    const nt = getT(nextLang);
    if (selectedSaveDir) {
      try {
        const w = await getWardrobe(selectedSaveDir, nextLang);
        setWardrobe(w);
        if (activeFit) {
          await handleFetch(activeFit.url, character, selectedSaveDir, w, nextLang);
        }
      } catch (err) {
        addToast({
          kind: "error",
          title: nt.openSaveError,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
  };

  const handleAddCustomDir = async (path: string) => {
    try {
      const res = await addCustomSaveDir(path);
      setSaves(res.saves || []);
      if (res.saves.length > 0) {
        const first = res.saves[0].dir;
        await handleSelectSave(first);
      }
      addToast({
        kind: "success",
        title: t.folderAdded,
        message: fmt(t.folderAddedMsg, { n: res.saves.length }),
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: t.folderAddError,
        message: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  };

  const handleSelectCharacter = (ch: CharacterKey) => {
    if (ch === character) return;
    setCharacter(ch);
    const cwSlots = wardrobe?.characters[ch]?.slots;
    if (cwSlots) {
      updateCharState(ch, (prev) => {
        const valid = prev.selectedSlot && cwSlots.some((s) => s.slot === prev.selectedSlot && !s.worn);
        return valid ? prev : { ...prev, selectedSlot: pickDefaultSlot(cwSlots) };
      });
    }
  };

  const handleFetch = async (
    overrideUrl?: string,
    charOverride?: CharacterKey,
    saveDirOverride?: string,
    wardrobeOverride?: WardrobeData,
    langOverride?: LangCode
  ) => {
    const targetUrl = (overrideUrl ?? url).trim();
    const targetSaveDir = saveDirOverride || selectedSaveDir;
    const activeWardrobe = wardrobeOverride || wardrobe;
    const activeLang = langOverride || lang;
    if (!targetUrl || !targetSaveDir) return;
    setFetching(true);
    try {
      const res = await fetchFit(targetUrl, targetSaveDir, charOverride, activeLang);
      setActiveFit(res.fit);
      setIsDuoFit(Boolean(res.isDuo ?? res.fit.isDuo));
      setCharacter(res.character);
      setHistory(res.history);

      const luciaRaw = res.byCharacter?.lucia?.mappedItems || (res.character === "lucia" ? res.mappedItems : []);
      const jasonRaw = res.byCharacter?.jason?.mappedItems || (res.character === "jason" ? res.mappedItems : []);

      setPerCharState({
        lucia: {
          mappedItems: recalcClashes(luciaRaw),
          selectedSlot: pickDefaultSlot(activeWardrobe?.characters.lucia?.slots),
          selectedLabel: GENERIC_LABEL,
          allowSlotClash: false,
          applyBarber: false,
          appliedSlotNumber: null,
        },
        jason: {
          mappedItems: recalcClashes(jasonRaw),
          selectedSlot: pickDefaultSlot(activeWardrobe?.characters.jason?.slots),
          selectedLabel: GENERIC_LABEL,
          allowSlotClash: false,
          applyBarber: false,
          appliedSlotNumber: null,
        },
      });
      if (!overrideUrl) setUrl(res.fit.url);
    } catch (err) {
      addToast({
        kind: "error",
        title: getT(activeLang).fetchError,
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setFetching(false);
    }
  };

  const handleSwitchFitCharacter = (ch: CharacterKey) => {
    handleSelectCharacter(ch);
  };

  const handleToggleItem = (index: number) => {
    updateCharState(character, (prev) => {
      const next = prev.mappedItems.map((it, i) => (i === index ? { ...it, enabled: !it.enabled } : it));
      return { ...prev, mappedItems: recalcClashes(next) };
    });
  };

  const handleUncheckUntested = () => {
    updateCharState(character, (prev) => {
      const next = prev.mappedItems.map((it) =>
        it.kind === "wardrobe" && it.untested ? { ...it, enabled: false } : it
      );
      return { ...prev, mappedItems: recalcClashes(next) };
    });
  };

  const handleChangeState = (index: number, newState: string) => {
    updateCharState(character, (prev) => ({
      ...prev,
      mappedItems: prev.mappedItems.map((it, i) => (i === index ? { ...it, state: newState } : it)),
    }));
  };

  const handleChangeCandidate = (index: number, candidateId: string) => {
    updateCharState(character, (prev) => {
      const next = prev.mappedItems.map((it, i) => {
        if (i !== index || !it.candidates) return it;
        const cand = it.candidates.find((c) => c.id === candidateId);
        if (!cand) return it;
        return {
          ...it,
          id: cand.id,
          displayName: cand.name,
          category: cand.category,
          slotHash: cand.slotHash,
          owned: cand.owned,
          untested: cand.untested,
          state: cand.defaultState,
          availableStates: cand.availableStates,
          warnings: cand.notes,
        };
      });
      return { ...prev, mappedItems: recalcClashes(next) };
    });
  };

  const enabledKits = useMemo<[string, string][]>(() => {
    const out: [string, string][] = [];
    const seen = new Set<string>();
    for (const mi of mappedItems) {
      if (mi.kind === "wardrobe" && mi.enabled && mi.id && mi.state && !seen.has(mi.id)) {
        seen.add(mi.id);
        out.push([mi.id, mi.state]);
      }
    }
    return out;
  }, [mappedItems]);

  const barberPicks = useMemo<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const mi of mappedItems) {
      if (mi.kind === "barber" && mi.canApply && mi.barberKind && mi.id) {
        out[mi.barberKind] = mi.id;
      }
    }
    return out;
  }, [mappedItems]);

  useEffect(() => {
    if (!activeFit || !selectedSaveDir || !selectedSlot) {
      setPreview(null);
      return;
    }
    const seq = ++previewSeq.current;
    setPreviewLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await previewImport({
          saveDir: selectedSaveDir,
          character,
          slot: selectedSlot,
          kits: enabledKits,
          label: selectedLabel,
          allowSlotClash,
          applyBarber,
          barberPicks,
        });
        if (previewSeq.current === seq) {
          setPreview(res);
          if (res.gameRunning) setGameRunning(res.gameRunning);
        }
      } catch (err) {
        if (previewSeq.current === seq) {
          setPreview({
            ok: false,
            error: "preview_failed",
            errorDetail: null,
            message: err instanceof Error ? err.message : String(err),
            notes: [],
            missingOwned: [],
            targetSlotOccupied: false,
            targetSlotWorn: false,
            slotNumber: null,
            sg2Code: null,
          });
        }
      } finally {
        if (previewSeq.current === seq) setPreviewLoading(false);
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [
    activeFit,
    selectedSaveDir,
    character,
    selectedSlot,
    enabledKits,
    selectedLabel,
    allowSlotClash,
    applyBarber,
    barberPicks,
  ]);

  const handleApply = async () => {
    if (!activeFit || !selectedSaveDir || !selectedSlot || !preview?.ok) return;
    setApplying(true);
    try {
      const res = await applyImport({
        saveDir: selectedSaveDir,
        character,
        slot: selectedSlot,
        kits: enabledKits,
        label: selectedLabel,
        allowSlotClash,
        applyBarber,
        barberPicks,
        fitTitle: activeFit.title,
        fitUrl: activeFit.url,
        lang,
      });
      setWardrobe(res.wardrobe);
      updateCharState(character, (prev) => ({ ...prev, appliedSlotNumber: res.slotNumber }));
      const bks = await getBackups();
      setBackups(bks.backups || []);
      const partner: CharacterKey = character === "lucia" ? "jason" : "lucia";
      const partnerWardrobeCount = perCharState[partner].mappedItems.filter((x) => x.kind === "wardrobe").length;
      const partnerPending = isDuoFit && partnerWardrobeCount > 0 && perCharState[partner].appliedSlotNumber === null;
      const partnerHint = partnerPending
        ? fmt(t.appliedPartnerHint, {
            char: partner === "lucia" ? "Lucia" : "Jason",
            n: partnerWardrobeCount,
          })
        : "";
      addToast({
        kind: "success",
        title: fmt(t.appliedTitle, {
          slot: res.slotNumber,
          char: character === "lucia" ? "Lucia" : "Jason",
        }),
        message: `${fmt(t.appliedMsg, { n: enabledKits.length })}${partnerHint}`,
        undoBackupId: res.backup.id,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: t.writeError,
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setApplying(false);
    }
  };

  const handleClearSlot = async (slot: WardrobeSlot) => {
    if (!selectedSaveDir) return;
    try {
      const res = await clearSlot(selectedSaveDir, character, slot.slot, lang);
      setWardrobe(res.wardrobe);
      const bks = await getBackups();
      setBackups(bks.backups || []);
      addToast({
        kind: "info",
        title: fmt(t.slotClearedTitle, { slot: slot.number }),
        message: t.slotClearedMsg,
        undoBackupId: res.backup.id,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: t.clearError,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleRestoreBackup = async (backupId: string, toastId?: string) => {
    try {
      const res = await restoreBackup(backupId, lang);
      setWardrobe(res.wardrobe);
      const bks = await getBackups();
      setBackups(bks.backups || []);
      if (toastId) dismissToast(toastId);
      addToast({
        kind: "success",
        title: t.backupRestoredTitle,
        message: fmt(t.backupRestoredMsg, { time: res.restored.timestampDisplay }),
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: t.restoreError,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleCopyText = async (text: string, title: string) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast({ kind: "success", title, message: text.slice(0, 64) });
    } catch {
      addToast({ kind: "warning", title: t.clipboardFailed, message: text });
    }
  };

  const handleCopyCurrentSg2 = async () => {
    if (preview?.sg2Code) {
      await handleCopyText(preview.sg2Code, t.sg2Copied);
      return;
    }
    if (enabledKits.length === 0) return;
    try {
      const res = await exportSg2({
        character,
        kits: enabledKits,
        label: selectedLabel,
        name: activeFit?.title || "Outfit",
      });
      await handleCopyText(res.code, t.sg2Copied);
    } catch (err) {
      addToast({
        kind: "error",
        title: t.sg2Error,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleDownloadSgoutfit = async () => {
    if (enabledKits.length === 0) return;
    try {
      const res = await exportSg2({
        character,
        kits: enabledKits,
        label: selectedLabel,
        name: activeFit?.title || "Outfit",
      });
      const blob = new Blob([JSON.stringify(res.sgoutfitJson, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const a = document.createElement("a");
      const slug = (activeFit?.id || "outfit").replace(/[^a-z0-9_-]/gi, "");
      a.href = URL.createObjectURL(blob);
      a.download = `gtafits-${slug}-${character}.sgoutfit.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      addToast({
        kind: "success",
        title: t.jsonDownloaded,
        message: t.jsonDownloadedMsg,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: t.exportError,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleOpenFolder = async (target: "backups" | "save") => {
    try {
      await openFolder(target, selectedSaveDir);
    } catch (err) {
      addToast({
        kind: "error",
        title: t.openFolderError,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const duoSummary = useMemo(() => {
    if (!activeFit) return null;
    const summarize = (ch: CharacterKey) => ({
      wardrobe: perCharState[ch].mappedItems.filter((x) => x.kind === "wardrobe").length,
      barber: perCharState[ch].mappedItems.filter((x) => x.kind === "barber").length,
      appliedSlot: perCharState[ch].appliedSlotNumber,
    });
    return {
      lucia: summarize("lucia"),
      jason: summarize("jason"),
    };
  }, [activeFit, perCharState]);

  const labels = wardrobe?.characters[character]?.labels || [
    { hash: GENERIC_LABEL, name: "Outfit" },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        saves={saves}
        selectedSaveDir={selectedSaveDir}
        onSelectSave={handleSelectSave}
        onAddCustomDir={handleAddCustomDir}
        lang={lang}
        onChangeLang={handleChangeLang}
        t={t}
        gameRunning={gameRunning}
        backupCount={backups.length}
        loading={loadingInit}
        onRefresh={() => loadAll(selectedSaveDir, lang)}
        onOpenBackups={() => setBackupsOpen(true)}
        onOpenSaveFolder={() => handleOpenFolder("save")}
      />

      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-5 py-6">
        <FitUrlBar
          url={url}
          onUrlChange={setUrl}
          onFetch={(ov) => handleFetch(ov)}
          fetching={fetching}
          history={history}
          activeFitId={activeFit?.id}
          t={t}
        />

        <div className="grid items-start gap-5 lg:grid-cols-12">
          <div className="lg:col-span-6 xl:col-span-6">
            <FitInspector
              fit={activeFit}
              isDuo={isDuoFit}
              duoSummary={duoSummary}
              character={character}
              onSwitchCharacter={handleSwitchFitCharacter}
              items={mappedItems}
              onToggleItem={handleToggleItem}
              onUncheckUntested={handleUncheckUntested}
              onChangeState={handleChangeState}
              onChangeCandidate={handleChangeCandidate}
              allowSlotClash={allowSlotClash}
              onToggleAllowSlotClash={(val) => updateCharState(character, (prev) => ({ ...prev, allowSlotClash: val }))}
              applyBarber={applyBarber}
              onToggleApplyBarber={(val) => updateCharState(character, (prev) => ({ ...prev, applyBarber: val }))}
              selectedLabel={selectedLabel}
              onChangeLabel={(hash) => updateCharState(character, (prev) => ({ ...prev, selectedLabel: hash }))}
              labels={labels}
              sg2Code={preview?.sg2Code || null}
              onCopySg2={handleCopyCurrentSg2}
              onDownloadSgoutfit={handleDownloadSgoutfit}
              onZoomImage={setZoomUrl}
              fetching={fetching}
              lang={lang}
              t={t}
            />
          </div>

          <div className="lg:col-span-6 xl:col-span-6">
            <WardrobeSlots
              character={character}
              onSelectCharacter={handleSelectCharacter}
              wardrobes={wardrobe?.characters || null}
              selectedSlot={selectedSlot}
              onSelectSlot={(slotHash) => updateCharState(character, (prev) => ({ ...prev, selectedSlot: slotHash }))}
              hasFit={Boolean(activeFit)}
              preview={preview}
              previewLoading={previewLoading}
              applying={applying}
              onApply={handleApply}
              onClearSlot={handleClearSlot}
              onCopySlotSg2={(code, label) => handleCopyText(code, fmt(t.slotSg2Copied, { label }))}
              onCopyCurrentSg2={handleCopyCurrentSg2}
              onDownloadSgoutfit={handleDownloadSgoutfit}
              gameRunning={gameRunning}
              lang={lang}
              t={t}
            />
          </div>
        </div>
      </main>

      <BackupsDrawer
        open={backupsOpen}
        onClose={() => setBackupsOpen(false)}
        backups={backups}
        onRestore={(id) => handleRestoreBackup(id)}
        onOpenFolder={() => handleOpenFolder("backups")}
        gameRunning={gameRunning}
        t={t}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={dismissToast}
        onUndo={(backupId, toastId) => handleRestoreBackup(backupId, toastId)}
        t={t}
      />

      {/* Fullscreen Image Lightbox */}
      {zoomUrl && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-6 backdrop-blur-md cursor-zoom-out"
          onClick={() => setZoomUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomUrl(null)}
            className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={zoomUrl}
            alt="Outfit preview"
            className="max-h-[90vh] max-w-[90vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
