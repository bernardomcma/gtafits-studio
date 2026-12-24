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

export default function App() {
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
  const [mappedItems, setMappedItems] = useState<MappedItem[]>([]);
  const [character, setCharacter] = useState<CharacterKey>("lucia");
  const [selectedSlot, setSelectedSlot] = useState("");
  const [selectedLabel, setSelectedLabel] = useState(GENERIC_LABEL);
  const [allowSlotClash, setAllowSlotClash] = useState(false);
  const [applyBarber, setApplyBarber] = useState(false);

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

  const loadAll = useCallback(
    async (keepSaveDir?: string) => {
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
          const w = await getWardrobe(targetDir);
          setWardrobe(w);
          setSelectedSlot((prev) => {
            const cw = w.characters[character];
            if (prev && cw.slots.some((s) => s.slot === prev && !s.worn)) return prev;
            return pickDefaultSlot(cw.slots);
          });
        }
      } catch (err) {
        addToast({
          kind: "error",
          title: "Failed to load initial data",
          message: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setLoadingInit(false);
      }
    },
    [addToast, character]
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
      const w = await getWardrobe(dir);
      setWardrobe(w);
      setSelectedSlot(pickDefaultSlot(w.characters[character].slots));
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to open save",
        message: err instanceof Error ? err.message : String(err),
      });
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
        title: "Save folder added",
        message: `Found ${res.saves.length} save(s).`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Could not add save folder",
        message: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  };

  const handleSelectCharacter = (ch: CharacterKey) => {
    setCharacter(ch);
    setSelectedSlot(pickDefaultSlot(wardrobe?.characters[ch]?.slots));
  };

  const handleFetch = async (overrideUrl?: string, charOverride?: CharacterKey) => {
    const targetUrl = (overrideUrl ?? url).trim();
    if (!targetUrl || !selectedSaveDir) return;
    setFetching(true);
    setAllowSlotClash(false);
    setApplyBarber(false);
    try {
      const res = await fetchFit(targetUrl, selectedSaveDir, charOverride);
      setActiveFit(res.fit);
      setMappedItems(recalcClashes(res.mappedItems));
      setCharacter(res.character);
      setHistory(res.history);
      setSelectedLabel(GENERIC_LABEL);
      setSelectedSlot((prev) => {
        const slots = wardrobe?.characters[res.character]?.slots;
        if (!slots) return prev;
        if (charOverride && prev && slots.some((s) => s.slot === prev && !s.worn)) return prev;
        return pickDefaultSlot(slots);
      });
      if (!overrideUrl) setUrl(res.fit.url);
    } catch (err) {
      addToast({
        kind: "error",
        title: "Could not fetch fit",
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setFetching(false);
    }
  };

  const handleSwitchFitCharacter = (ch: CharacterKey) => {
    if (ch === character) return;
    setCharacter(ch);
    setSelectedSlot(pickDefaultSlot(wardrobe?.characters[ch]?.slots));
    if (activeFit) {
      handleFetch(activeFit.url, ch);
    }
  };

  const handleToggleItem = (index: number) => {
    setMappedItems((prev) => {
      const next = prev.map((it, i) => (i === index ? { ...it, enabled: !it.enabled } : it));
      return recalcClashes(next);
    });
  };

  const handleChangeState = (index: number, newState: string) => {
    setMappedItems((prev) =>
      prev.map((it, i) => (i === index ? { ...it, state: newState } : it))
    );
  };

  const handleChangeCandidate = (index: number, candidateId: string) => {
    setMappedItems((prev) => {
      const next = prev.map((it, i) => {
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
      return recalcClashes(next);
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
      });
      setWardrobe(res.wardrobe);
      const bks = await getBackups();
      setBackups(bks.backups || []);
      addToast({
        kind: "success",
        title: `Fit applied to Slot ${res.slotNumber} (${character === "lucia" ? "Lucia" : "Jason"})!`,
        message: `${enabledKits.length} pieces written with verified Save Game Header.`,
        undoBackupId: res.backup.id,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to write to save",
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setApplying(false);
    }
  };

  const handleClearSlot = async (slot: WardrobeSlot) => {
    if (!selectedSaveDir) return;
    try {
      const res = await clearSlot(selectedSaveDir, character, slot.slot);
      setWardrobe(res.wardrobe);
      const bks = await getBackups();
      setBackups(bks.backups || []);
      addToast({
        kind: "info",
        title: `Slot ${slot.number} cleared`,
        message: "Automatic backup saved before clearing.",
        undoBackupId: res.backup.id,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to clear slot",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleRestoreBackup = async (backupId: string, toastId?: string) => {
    try {
      const res = await restoreBackup(backupId);
      setWardrobe(res.wardrobe);
      const bks = await getBackups();
      setBackups(bks.backups || []);
      if (toastId) dismissToast(toastId);
      addToast({
        kind: "success",
        title: "Backup restored!",
        message: `Save reverted to ${res.restored.timestampDisplay}.`,
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to restore backup",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const handleCopyText = async (text: string, title: string) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast({ kind: "success", title, message: text.slice(0, 64) });
    } catch {
      addToast({ kind: "warning", title: "Could not copy to clipboard", message: text });
    }
  };

  const handleCopyCurrentSg2 = async () => {
    if (preview?.sg2Code) {
      await handleCopyText(preview.sg2Code, "SG2 code copied!");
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
      await handleCopyText(res.code, "SG2 code copied!");
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to generate SG2 code",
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
        title: ".sgoutfit.json downloaded!",
        message: "Ready to import in Save Garage's Outfit Editor.",
      });
    } catch (err) {
      addToast({
        kind: "error",
        title: "Failed to export file",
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
        title: "Could not open folder",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };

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
        gameRunning={gameRunning}
        backupCount={backups.length}
        loading={loadingInit}
        onRefresh={() => loadAll(selectedSaveDir)}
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
        />

        <div className="grid items-start gap-5 lg:grid-cols-12">
          <div className="lg:col-span-6 xl:col-span-6">
            <FitInspector
              fit={activeFit}
              character={character}
              onSwitchCharacter={handleSwitchFitCharacter}
              items={mappedItems}
              onToggleItem={handleToggleItem}
              onChangeState={handleChangeState}
              onChangeCandidate={handleChangeCandidate}
              allowSlotClash={allowSlotClash}
              onToggleAllowSlotClash={setAllowSlotClash}
              applyBarber={applyBarber}
              onToggleApplyBarber={setApplyBarber}
              selectedLabel={selectedLabel}
              onChangeLabel={setSelectedLabel}
              labels={labels}
              sg2Code={preview?.sg2Code || null}
              onCopySg2={handleCopyCurrentSg2}
              onDownloadSgoutfit={handleDownloadSgoutfit}
              onZoomImage={setZoomUrl}
              fetching={fetching}
            />
          </div>

          <div className="lg:col-span-6 xl:col-span-6">
            <WardrobeSlots
              character={character}
              onSelectCharacter={handleSelectCharacter}
              wardrobes={wardrobe?.characters || null}
              selectedSlot={selectedSlot}
              onSelectSlot={setSelectedSlot}
              hasFit={Boolean(activeFit)}
              preview={preview}
              previewLoading={previewLoading}
              applying={applying}
              onApply={handleApply}
              onClearSlot={handleClearSlot}
              onCopySlotSg2={(code, label) => handleCopyText(code, `${label} SG2 copied!`)}
              onCopyCurrentSg2={handleCopyCurrentSg2}
              onDownloadSgoutfit={handleDownloadSgoutfit}
              gameRunning={gameRunning}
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
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={dismissToast}
        onUndo={(backupId, toastId) => handleRestoreBackup(backupId, toastId)}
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
