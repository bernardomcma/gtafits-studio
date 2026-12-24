import type {
  BackupRecord,
  CharacterKey,
  FetchFitResponse,
  HistoryEntry,
  PreviewResponse,
  SaveEntry,
  StatusInfo,
  WardrobeData,
} from "./types";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `HTTP Error ${res.status}`);
  }
  return data as T;
}

export function proxyImageUrl(url: string): string {
  if (!url) return "";
  return `/api/proxy-image?url=${encodeURIComponent(url)}`;
}

export function getStatus(): Promise<StatusInfo> {
  return request<StatusInfo>("/api/status");
}

export function getSaves(): Promise<{ saves: SaveEntry[] }> {
  return request<{ saves: SaveEntry[] }>("/api/saves");
}

export function addCustomSaveDir(path: string): Promise<{ ok: boolean; saves: SaveEntry[] }> {
  return request<{ ok: boolean; saves: SaveEntry[] }>("/api/custom-save-dir", {
    method: "POST",
    body: JSON.stringify({ path }),
  });
}

export function getWardrobe(saveDir: string, lang = "en"): Promise<WardrobeData> {
  return request<WardrobeData>(
    `/api/wardrobe?saveDir=${encodeURIComponent(saveDir)}&lang=${encodeURIComponent(lang)}`
  );
}

export function getHistory(): Promise<{ history: HistoryEntry[] }> {
  return request<{ history: HistoryEntry[] }>("/api/history");
}

export function getBackups(): Promise<{ backups: BackupRecord[] }> {
  return request<{ backups: BackupRecord[] }>("/api/backups");
}

export function fetchFit(
  url: string,
  saveDir: string,
  character?: CharacterKey,
  lang = "en"
): Promise<FetchFitResponse> {
  return request<FetchFitResponse>("/api/fetch-fit", {
    method: "POST",
    body: JSON.stringify({ url, saveDir, character, lang }),
  });
}

export interface ImportPayload {
  saveDir: string;
  character: CharacterKey;
  slot: string;
  kits: [string, string][];
  label: string;
  allowSlotClash: boolean;
  applyBarber: boolean;
  barberPicks: Record<string, string>;
  fitTitle?: string;
  fitUrl?: string;
  lang?: string;
}

export function previewImport(payload: ImportPayload): Promise<PreviewResponse> {
  return request<PreviewResponse>("/api/preview-import", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function applyImport(payload: ImportPayload): Promise<{
  ok: boolean;
  backup: BackupRecord;
  log: unknown[];
  sg2Code: string | null;
  slotNumber: number;
  slot: string;
  wardrobe: WardrobeData;
}> {
  return request("/api/import-fit", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function clearSlot(
  saveDir: string,
  character: CharacterKey,
  slot: string,
  lang = "en"
): Promise<{ ok: boolean; backup: BackupRecord; wardrobe: WardrobeData }> {
  return request("/api/clear-slot", {
    method: "POST",
    body: JSON.stringify({ saveDir, character, slot, lang }),
  });
}

export function exportSg2(payload: {
  character: CharacterKey;
  kits: [string, string][];
  label: string;
  name: string;
  flag?: number;
}): Promise<{ code: string; sgoutfitJson: Record<string, unknown> }> {
  return request("/api/export-sg2", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function restoreBackup(
  backupId: string,
  lang = "en"
): Promise<{
  ok: boolean;
  restored: BackupRecord;
  wardrobe: WardrobeData;
}> {
  return request("/api/restore-backup", {
    method: "POST",
    body: JSON.stringify({ backupId, lang }),
  });
}

export function openFolder(target: "backups" | "save", saveDir?: string): Promise<{ ok: boolean }> {
  return request("/api/open-folder", {
    method: "POST",
    body: JSON.stringify({ target, saveDir }),
  });
}
