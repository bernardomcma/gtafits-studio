export type CharacterKey = "lucia" | "jason";

export interface SaveEntry {
  id: string;
  source: string;
  slotType: "Manual" | "Autosave" | string;
  container: string;
  version: string;
  dir: string;
  dataPath: string;
  headerPath: string;
  size: number;
  mtime: number;
  mtimeDisplay: string;
}

export interface StatusInfo {
  ok: boolean;
  app: string;
  keysPresent: boolean;
  gameRunning: string[];
  defaultSave: SaveEntry | null;
  saveCount: number;
  backupCount: number;
}

export interface WardrobeKit {
  id: string;
  name: string;
  state: string;
  stateName: string;
}

export interface WardrobeSlot {
  number: number;
  slot: string;
  empty: boolean;
  leftover: boolean;
  unknown: boolean;
  worn: boolean;
  pieces: number;
  label: string;
  labelName: string | null;
  flag: number;
  kits: WardrobeKit[];
  sg2Code: string | null;
}

export interface OutfitLabel {
  hash: string;
  name: string | null;
}

export interface StateOption {
  hash: string;
  name: string | null;
}

export interface BarberCurrentItem {
  id: string;
  name: string;
}

export interface CharacterWardrobe {
  key: CharacterKey;
  name: string;
  problem: string | null;
  problemDetail: string | null;
  currentSlot: string | null;
  ownedCount: number;
  slots: WardrobeSlot[];
  labels: OutfitLabel[];
  states: StateOption[];
  barber: {
    problem: string | null;
    current: Record<string, BarberCurrentItem | null> | null;
  };
}

export interface WardrobeData {
  saveDir: string;
  saveSize: number;
  characters: Record<CharacterKey, CharacterWardrobe>;
}

export interface FitMeta {
  id: string;
  url: string;
  title: string;
  description: string;
  author: string;
  authorUrl: string;
  imageUrl: string;
  likes: number;
  commentCount: number;
  keywords: string[];
  character: CharacterKey;
  isDuo?: boolean;
  items: { name: string; url: string; hash?: string | null }[];
}

export interface ItemCandidate {
  id: string;
  name: string;
  category: string;
  slotHash: string;
  owned: boolean;
  tags: string[];
  defaultState: string;
  availableStates: { hash: string; name: string }[];
  untested: boolean;
  valid: boolean;
  notes: string[];
  error: string | null;
}

export interface MappedItem {
  name: string;
  url: string;
  kind: "wardrobe" | "barber" | "unsupported" | "other_character";
  otherCharacter?: CharacterKey;
  enabled?: boolean;
  id?: string | null;
  displayName?: string;
  category?: string;
  slotHash?: string;
  owned?: boolean;
  untested?: boolean;
  state?: string;
  availableStates?: { hash: string; name: string }[];
  warnings?: string[];
  candidates?: ItemCandidate[];
  duplicate?: boolean;
  clash?: boolean;
  barberKind?: "style" | "colour" | "beard" | "beardColour" | "brows" | "lashes";
  canApply?: boolean;
  reason?: string;
  errorCode?: string;
}

export interface CharacterFitMapping {
  mappedItems: MappedItem[];
  preflight: {
    ok: boolean;
    error: string | null;
    errorDetail: string | null;
    notes: string[];
    sg2Code: string | null;
  };
  counts: {
    total: number;
    wardrobe: number;
    wardrobeEnabled: number;
    barber: number;
    unsupported: number;
    otherCharacter?: number;
    missingOwned: number;
  };
}

export interface FetchFitResponse {
  fit: FitMeta;
  character: CharacterKey;
  isDuo?: boolean;
  mappedItems: MappedItem[];
  preflight: {
    ok: boolean;
    error: string | null;
    errorDetail: string | null;
    notes: string[];
    sg2Code: string | null;
  };
  counts: {
    total: number;
    wardrobe: number;
    wardrobeEnabled: number;
    barber: number;
    unsupported: number;
    otherCharacter?: number;
    missingOwned: number;
  };
  byCharacter?: Record<CharacterKey, CharacterFitMapping>;
  history: HistoryEntry[];
}

export interface HistoryEntry {
  id: string;
  url: string;
  title: string;
  author: string;
  imageUrl: string;
  character: CharacterKey;
  isDuo?: boolean;
  likes: number;
  itemCount: number;
  fetchedAt: string;
}

export interface PreviewResponse {
  ok: boolean;
  error: string | null;
  errorDetail: string | null;
  message: string | null;
  notes: string[];
  missingOwned: string[];
  targetSlotOccupied: boolean;
  targetSlotPieces?: number;
  targetSlotWorn: boolean;
  slotNumber: number | null;
  sg2Code: string | null;
  barberPreview?: unknown;
  gameRunning?: string[];
}

export interface BackupRecord {
  id: string;
  sourceDir: string;
  slotType: string;
  version: string;
  timestamp: string;
  timestampDisplay: string;
  size: number;
  fitTitle: string;
  fitUrl: string;
  character: string;
  targetSlotNumber: number | null;
  targetSlotHash: string;
  action: string;
}

export interface ToastItem {
  id: string;
  kind: "success" | "error" | "info" | "warning";
  title: string;
  message?: string;
  undoBackupId?: string;
}
