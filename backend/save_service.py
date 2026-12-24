"""GTA Fits Studio — Save discovery, wardrobe reader, backup manager & safe injector."""
from __future__ import annotations

import datetime as dt
import json
import os
import re
import shutil
import sys
import uuid
from pathlib import Path
from typing import Any

import psutil

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fit_parser import EXTRA_STATE_NAMES, localized_garment_name, normalize_lang, resolve_save_garage_engine  # noqa: E402

SAVE_GARAGE_ENGINE = str(resolve_save_garage_engine())
if SAVE_GARAGE_ENGINE not in sys.path:
    sys.path.insert(0, SAVE_GARAGE_ENGINE)

import barber  # noqa: E402
import equip  # noqa: E402
import featurelib as fl  # noqa: E402
import garmentnames  # noqa: E402
import outfiteditor  # noqa: E402
import outfitshare  # noqa: E402
import xboxsave  # noqa: E402

APP_ROOT = Path(__file__).resolve().parent.parent
BACKUPS_DIR = APP_ROOT / "backups"
DATA_DIR = APP_ROOT / "data"
HISTORY_PATH = DATA_DIR / "history.json"
CONFIG_PATH = DATA_DIR / "config.json"

KEYS_PATH = Path(os.path.expandvars(r"%LOCALAPPDATA%\SaveGarage\xbox\keys.json"))
TITLE_ID = "7952987A"

GAME_PROCESSES = {
    "larp.exe",
    "larp-znver5.exe",
    "tequila.exe",
    "vodka.exe",
    "game_scarlett_master.exe",
}

GENERIC_LABEL = "cbe62f7c"
BACKUP_ID_RE = re.compile(r"^[A-Za-z0-9._-]{4,120}$")
VER_RE = re.compile(r"^v(\d+)$", re.I)

_CACHED_KEYS: Any = None


def _ensure_dirs() -> None:
    BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)


def get_custom_dirs() -> list[str]:
    _ensure_dirs()
    if not CONFIG_PATH.is_file():
        return []
    try:
        cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        dirs = cfg.get("customDirs")
        return [str(d) for d in dirs if isinstance(d, str) and d.strip()] if isinstance(dirs, list) else []
    except Exception:
        return []


def add_custom_dir(raw_path: str) -> list[str]:
    _ensure_dirs()
    cleaned = (raw_path or "").strip().strip('"')
    if not cleaned:
        raise ValueError("Enter a valid save folder path.")
    p = Path(cleaned).expanduser().resolve()
    if not p.is_dir():
        raise ValueError(f"Folder not found: {p}")

    dirs = get_custom_dirs()
    p_str = str(p)
    if p_str not in dirs:
        dirs.insert(0, p_str)
        cfg = {}
        if CONFIG_PATH.is_file():
            try:
                cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
            except Exception:
                cfg = {}
        cfg["customDirs"] = dirs
        CONFIG_PATH.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8")
    return dirs


def remove_custom_dir(raw_path: str) -> list[str]:
    _ensure_dirs()
    target = str(Path(raw_path).resolve()) if raw_path else ""
    dirs = [d for d in get_custom_dirs() if d != target and d != raw_path]
    cfg = {}
    if CONFIG_PATH.is_file():
        try:
            cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        except Exception:
            cfg = {}
    cfg["customDirs"] = dirs
    CONFIG_PATH.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8")
    return dirs


def get_keys() -> Any:
    global _CACHED_KEYS
    if _CACHED_KEYS is None:
        env_keys = os.environ.get("SAVE_GARAGE_KEYS")
        kpath = Path(env_keys) if env_keys else KEYS_PATH
        if not kpath.is_file():
            raise RuntimeError(
                f"Xbox/larp save keys not found at {kpath}. "
                "Open Save Garage and configure your save keys once."
            )
        _CACHED_KEYS = xboxsave.parse_keys(kpath.read_bytes())
    return _CACHED_KEYS


def keys_present() -> bool:
    env_keys = os.environ.get("SAVE_GARAGE_KEYS")
    return (Path(env_keys) if env_keys else KEYS_PATH).is_file()


def is_game_running() -> list[str]:
    found: list[str] = []
    for proc in psutil.process_iter(["name"]):
        try:
            name = (proc.info.get("name") or "").lower()
            if name in GAME_PROCESSES and name not in found:
                found.append(name)
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    return found


def _validate_save_dir(save_dir: str) -> Path:
    if not save_dir:
        raise ValueError("No save folder selected.")
    p = Path(save_dir).resolve()
    if not p.is_dir():
        raise ValueError(f"Save folder not found: {p}")
    if not (p / "0").is_file() or not (p / "1").is_file():
        raise ValueError(f"Invalid save folder (missing 0/1 blob files): {p}")
    return p


def _collect_scan_roots() -> list[tuple[str, Path]]:
    roots: list[tuple[str, Path]] = []
    seen_roots: set[Path] = set()

    def push(label: str, path: Path) -> None:
        try:
            resolved = path.resolve()
        except OSError:
            return
        if resolved in seen_roots or not resolved.is_dir():
            return
        seen_roots.add(resolved)
        roots.append((label, resolved))

    # 1. User-configured custom directories (data/config.json)
    for raw in get_custom_dirs():
        p = Path(raw)
        push("custom", p)

    # 2. Optional environment variable (semicolon-separated)
    env_dirs = os.environ.get("GTAFITS_SAVES_DIRS", "")
    for part in env_dirs.split(";"):
        part = part.strip()
        if part:
            p = Path(part)
            push(p.name or "custom", p)

    # 3. Sibling runner/save folders next to APP_ROOT
    parent = APP_ROOT.parent
    if parent.is_dir():
        try:
            for sibling in sorted(parent.iterdir()):
                if not sibling.is_dir() or sibling.resolve() == APP_ROOT.resolve():
                    continue
                for rel in (Path("data") / TITLE_ID / "saves", Path(TITLE_ID) / "saves"):
                    cand = sibling / rel
                    if cand.is_dir():
                        push(sibling.name, cand)
        except OSError:
            pass

    # 4. Standard Windows AppData locations
    local_app = os.environ.get("LOCALAPPDATA")
    if local_app:
        la = Path(local_app)
        for sub in ("larp", "larp-more-better", "LarpMoreBetter", "vodka", "tequila"):
            cand = la / sub / "data" / TITLE_ID / "saves"
            if cand.is_dir():
                push(sub, cand)

    roaming_app = os.environ.get("APPDATA")
    if roaming_app:
        ra = Path(roaming_app)
        cand = ra / "app.tequila.launcher" / "data" / TITLE_ID / "saves"
        if cand.is_dir():
            push("tequila", cand)

    return roots


def _entry_from_version_dir(source: str, sarc_name: str, ver_dir: Path) -> dict[str, Any]:
    data_path = ver_dir / "0"
    hdr_path = ver_dir / "1"
    stat = data_path.stat()
    mtime = stat.st_mtime
    slot_type = (
        "Manual"
        if sarc_name.startswith("SARC0000")
        else "Autosave"
        if sarc_name.startswith("SARC0015")
        else sarc_name.split("~")[0]
    )
    return {
        "id": f"{source}:{sarc_name}:{ver_dir.name}",
        "source": source,
        "slotType": slot_type,
        "container": sarc_name,
        "version": ver_dir.name,
        "dir": str(ver_dir),
        "dataPath": str(data_path),
        "headerPath": str(hdr_path),
        "size": stat.st_size,
        "mtime": mtime,
        "mtimeDisplay": dt.datetime.fromtimestamp(mtime).strftime("%Y-%m-%d %H:%M:%S"),
    }


def _scan_sarc_dir(source: str, sarc: Path) -> dict[str, Any] | None:
    versions: list[tuple[int, Path]] = []
    for child in sarc.iterdir():
        if not child.is_dir():
            continue
        m = VER_RE.match(child.name)
        if not m:
            continue
        if (child / "0").is_file() and (child / "1").is_file():
            versions.append((int(m.group(1)), child))
    if not versions:
        return None
    versions.sort(key=lambda x: x[0], reverse=True)
    return _entry_from_version_dir(source, sarc.name, versions[0][1])


def discover_saves() -> list[dict[str, Any]]:
    saves: list[dict[str, Any]] = []
    seen_dirs: set[Path] = set()

    for source, root in _collect_scan_roots():
        # Case A: root is directly a v<N> folder holding 0 and 1
        if (root / "0").is_file() and (root / "1").is_file() and VER_RE.match(root.name):
            resolved = root.resolve()
            if resolved not in seen_dirs:
                seen_dirs.add(resolved)
                saves.append(_entry_from_version_dir(source, root.parent.name, resolved))
            continue

        # Case B: root is directly a SARC* container folder
        if root.name.startswith("SARC"):
            entry = _scan_sarc_dir(source, root)
            if entry:
                resolved = Path(entry["dir"]).resolve()
                if resolved not in seen_dirs:
                    seen_dirs.add(resolved)
                    saves.append(entry)
            continue

        # Case C: root is a saves parent directory
        try:
            for sarc in root.rglob("SARC*"):
                if not sarc.is_dir():
                    continue
                if not (sarc.name.startswith("SARC0000") or sarc.name.startswith("SARC0015")):
                    continue
                entry = _scan_sarc_dir(source, sarc)
                if entry:
                    resolved = Path(entry["dir"]).resolve()
                    if resolved not in seen_dirs:
                        seen_dirs.add(resolved)
                        saves.append(entry)
        except OSError:
            continue

    saves.sort(key=lambda x: x["mtime"], reverse=True)
    return saves


def load_save(save_dir: str) -> tuple[bytes, bytes, Any]:
    p = _validate_save_dir(save_dir)
    raw = (p / "0").read_bytes()
    keys = get_keys()
    jsav, hdr = xboxsave.decode(raw, keys)
    return raw, jsav, hdr


def _friendly_state(state_hex: str) -> str:
    low = state_hex.lower()
    try:
        return equip.STATES.get(int(low, 16)) or EXTRA_STATE_NAMES.get(low) or state_hex
    except ValueError:
        return state_hex


def _friendly_garment(gid: str, lang: str = "en") -> str:
    loc = localized_garment_name(gid, lang)
    if loc:
        return loc
    return garmentnames.label(gid) or gid


def read_wardrobe(save_dir: str, lang: str = "en") -> dict[str, Any]:
    lang = normalize_lang(lang)
    raw, jsav, _ = load_save(save_dir)
    ed = outfiteditor.read(jsav)
    barber_data = barber.read(jsav)
    barber_by_char = {c["key"]: c for c in barber_data.get("characters", [])}

    characters: dict[str, Any] = {}
    for ch in ed["characters"]:
        who = ch["key"]
        current_slot = (ch.get("current") or {}).get("slot")
        slots_out: list[dict[str, Any]] = []
        listed_idx = 0
        for sl in ch.get("slots") or []:
            if not sl.get("listed"):
                continue
            listed_idx += 1
            kits_out: list[dict[str, Any]] = []
            raw_pairs: list[list[str]] = []
            for k in sl.get("kits") or []:
                gid = str(k["id"]).lower()
                st = str(k["state"]).lower()
                raw_pairs.append([gid, st])
                kits_out.append(
                    {
                        "id": gid,
                        "name": _friendly_garment(gid, lang),
                        "state": st,
                        "stateName": _friendly_state(st),
                    }
                )
            sg2_code = None
            label_hex = str(sl.get("label") or "00000000").lower()
            if raw_pairs and label_hex != "00000000":
                try:
                    sg2_code = outfitshare.encode(who, raw_pairs, label_hex, int(sl.get("flag") or 0))
                except Exception:
                    sg2_code = None

            slots_out.append(
                {
                    "number": listed_idx,
                    "slot": sl["slot"],
                    "empty": bool(sl.get("empty")),
                    "leftover": bool(sl.get("leftover")),
                    "unknown": bool(sl.get("unknown")),
                    "worn": sl["slot"] == current_slot,
                    "pieces": len(kits_out),
                    "label": label_hex,
                    "labelName": sl.get("labelName") or ("Outfit" if label_hex == GENERIC_LABEL else None),
                    "flag": int(sl.get("flag") or 0),
                    "kits": kits_out,
                    "sg2Code": sg2_code,
                }
            )

        labels = list(ch.get("labels") or [])
        labels.sort(
            key=lambda x: (
                0 if str(x.get("hash") or "").lower() == GENERIC_LABEL else 1,
                x.get("name") is None,
                str(x.get("name") or "").lower(),
                str(x.get("hash") or ""),
            )
        )
        if all(str(x.get("hash") or "").lower() != GENERIC_LABEL for x in labels):
            labels.insert(0, {"hash": GENERIC_LABEL, "name": "Outfit"})

        b_char = barber_by_char.get(who) or {}
        characters[who] = {
            "key": who,
            "name": "Lucia" if who == "lucia" else "Jason",
            "problem": ch.get("problem"),
            "problemDetail": ch.get("problemDetail"),
            "currentSlot": current_slot,
            "ownedCount": len(ch.get("owned") or []),
            "slots": slots_out,
            "labels": labels,
            "states": ch.get("states") or [],
            "barber": {
                "problem": b_char.get("problem"),
                "current": b_char.get("current"),
            },
        }

    p = Path(save_dir)
    return {
        "saveDir": str(p),
        "saveSize": len(raw),
        "lang": lang,
        "characters": characters,
    }


def _atomic_write(path: Path, data: bytes) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(data)
    os.replace(tmp, path)


def create_backup(save_dir: str, meta: dict[str, Any]) -> dict[str, Any]:
    _ensure_dirs()
    src = _validate_save_dir(save_dir)
    now = dt.datetime.now()
    ts = now.strftime("%Y%m%d-%H%M%S")
    slot_type = "Manual" if "SARC0000" in str(src) else "Autosave" if "SARC0015" in str(src) else "Save"
    ver = src.name
    short_id = uuid.uuid4().hex[:6]
    backup_id = f"{ts}_{slot_type}_{ver}_{short_id}"
    dest = BACKUPS_DIR / backup_id
    dest.mkdir(parents=True, exist_ok=True)

    for fname in ("0", "1", "manifest"):
        fp = src / fname
        if fp.is_file():
            shutil.copy2(fp, dest / fname)

    size_bytes = (dest / "0").stat().st_size
    record = {
        "id": backup_id,
        "sourceDir": str(src),
        "slotType": slot_type,
        "version": ver,
        "timestamp": now.isoformat(),
        "timestampDisplay": now.strftime("%Y-%m-%d %H:%M:%S"),
        "size": size_bytes,
        "fitTitle": str(meta.get("fitTitle") or ""),
        "fitUrl": str(meta.get("fitUrl") or ""),
        "character": str(meta.get("character") or ""),
        "targetSlotNumber": meta.get("targetSlotNumber"),
        "targetSlotHash": str(meta.get("targetSlotHash") or ""),
        "action": str(meta.get("action") or "import"),
    }
    (dest / "meta.json").write_text(json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")
    return record


def list_backups() -> list[dict[str, Any]]:
    _ensure_dirs()
    out: list[dict[str, Any]] = []
    for d in BACKUPS_DIR.iterdir():
        if not d.is_dir() or not BACKUP_ID_RE.match(d.name):
            continue
        meta_path = d / "meta.json"
        if not meta_path.is_file() or not (d / "0").is_file() or not (d / "1").is_file():
            continue
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
        except Exception:
            continue
        out.append(meta)
    out.sort(key=lambda x: x.get("timestamp") or "", reverse=True)
    return out


def restore_backup(backup_id: str, lang: str = "en") -> dict[str, Any]:
    running = is_game_running()
    if running:
        raise RuntimeError(
            f"Close the game before restoring ({', '.join(running)} running)."
        )
    if not BACKUP_ID_RE.match(backup_id or ""):
        raise ValueError("Invalid backup ID.")
    bdir = (BACKUPS_DIR / backup_id).resolve()
    if not bdir.is_dir() or bdir.parent != BACKUPS_DIR.resolve():
        raise ValueError("Backup not found.")
    meta_path = bdir / "meta.json"
    if not meta_path.is_file():
        raise ValueError("Backup metadata is missing.")
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    target_dir = Path(meta["sourceDir"])
    if not target_dir.is_dir():
        raise ValueError(f"Target save directory no longer exists: {target_dir}")

    b_raw = (bdir / "0").read_bytes()
    b_hdr = (bdir / "1").read_bytes()
    if not xboxsave.check_save_game_header(b_hdr, b_raw):
        raise RuntimeError("Backup failed Save Game Header checksum verification.")

    safety = None
    if (target_dir / "0").is_file() and (target_dir / "1").is_file():
        safety = create_backup(
            str(target_dir),
            {
                "action": "pre-restore",
                "fitTitle": f"Before restoring {backup_id}",
                "character": meta.get("character") or "",
                "targetSlotNumber": meta.get("targetSlotNumber"),
                "targetSlotHash": meta.get("targetSlotHash") or "",
            },
        )

    _atomic_write(target_dir / "0", b_raw)
    _atomic_write(target_dir / "1", b_hdr)
    if (bdir / "manifest").is_file():
        _atomic_write(target_dir / "manifest", (bdir / "manifest").read_bytes())

    return {
        "ok": True,
        "restored": meta,
        "safetyBackup": safety,
        "wardrobe": read_wardrobe(str(target_dir), lang=lang),
    }


def _normalize_kits(kits: list[Any]) -> list[list[str]]:
    out: list[list[str]] = []
    seen: set[str] = set()
    for pair in kits or []:
        if not isinstance(pair, (list, tuple)) or len(pair) != 2:
            continue
        gid = str(pair[0]).strip().lower()
        st = str(pair[1]).strip().lower()
        if not re.fullmatch(r"[0-9a-f]{8}", gid) or not re.fullmatch(r"[0-9a-f]{8}", st):
            continue
        if gid in seen:
            continue
        seen.add(gid)
        out.append([gid, st])
    return out


def _build_edit(
    who: str,
    slot_hash: str,
    kits: list[list[str]],
    label: str,
    allow_slot_clash: bool,
    slot_flag: int = 0,
) -> dict[str, Any]:
    edit: dict[str, Any] = {
        "xbox": True,
        who: {
            "slots": {
                slot_hash: {
                    "kits": kits,
                    "label": label,
                    "flag": slot_flag,
                }
            },
            "allowUntested": True,
            "acknowledgeUnverified": True,
        },
    }
    if allow_slot_clash:
        edit["allowSlotClash"] = True
    return edit


def _friendly_error_message(code: str, detail: Any = None) -> str:
    d = f" ({detail})" if detail else ""
    mapping = {
        "slot_clash": f"Two pieces share the same wardrobe slot{d}. Uncheck one of them or enable 'Allow slot clash (experimental)'.",
        "slot_worn": "This slot is currently worn in-game. Put on a different outfit and save before overwriting it.",
        "unverified_garment": f"Piece not verified for saved outfits{d}.",
        "hides_outfit": f"Known to hide the entire outfit in-game{d}.",
        "garment_dropped": f"Dropped by the game on save reload{d}.",
        "not_compatible": f"Piece incompatible with this character{d}.",
        "not_shown": f"Piece not rendered by the game on this character{d}.",
        "unknown_label": f"Outfit label not verified{d}.",
        "bad_label": f"Invalid outfit label{d}.",
        "unnamed_outfit": "Choose a name/label for the outfit.",
        "too_many_kits": "Maximum limit is 60 pieces per outfit.",
        "outfits_layout": f"Incompatible PlayerAppearance layout{d}.",
        "verify_failed": "Post-write verification failed; nothing was changed.",
    }
    return mapping.get(code, f"Validation error: {code}{d}")


def preview_import(save_dir: str, payload: dict[str, Any]) -> dict[str, Any]:
    _, jsav, _ = load_save(save_dir)
    who = str(payload.get("character") or "lucia").lower()
    if who not in ("lucia", "jason"):
        raise ValueError("Invalid character.")
    slot_hash = str(payload.get("slot") or "").strip().lower()
    kits = _normalize_kits(payload.get("kits") or [])
    label = str(payload.get("label") or GENERIC_LABEL).strip().lower()
    allow_slot_clash = bool(payload.get("allowSlotClash", False))
    apply_barber = bool(payload.get("applyBarber", False))
    barber_picks = payload.get("barberPicks") or {}

    ed = outfiteditor.read(jsav)
    char_ed = next(c for c in ed["characters"] if c["key"] == who)
    owned_set = set(char_ed.get("owned") or [])
    current_slot = (char_ed.get("current") or {}).get("slot")

    listed_slots = [s for s in (char_ed.get("slots") or []) if s.get("listed")]
    target_slot_obj = next((s for s in listed_slots if s["slot"] == slot_hash), None)
    slot_number = listed_slots.index(target_slot_obj) + 1 if target_slot_obj else None

    if not target_slot_obj:
        return {
            "ok": False,
            "error": "invalid_slot",
            "message": "Select a valid listed slot (1–10).",
            "notes": [],
            "missingOwned": [],
            "targetSlotOccupied": False,
            "targetSlotWorn": False,
            "slotNumber": None,
            "sg2Code": None,
        }

    if slot_hash == current_slot:
        return {
            "ok": False,
            "error": "slot_worn",
            "message": _friendly_error_message("slot_worn"),
            "notes": [],
            "missingOwned": [],
            "targetSlotOccupied": not target_slot_obj.get("empty"),
            "targetSlotWorn": True,
            "slotNumber": slot_number,
            "sg2Code": None,
        }

    if not kits:
        return {
            "ok": False,
            "error": "empty_outfit",
            "message": "Select at least one wardrobe piece to import.",
            "notes": [],
            "missingOwned": [],
            "targetSlotOccupied": not target_slot_obj.get("empty"),
            "targetSlotWorn": False,
            "slotNumber": slot_number,
            "sg2Code": None,
        }

    edit = _build_edit(who, slot_hash, kits, label, allow_slot_clash, 0)
    missing_owned = [g for g, _ in kits if g not in owned_set]
    sg2_code = None
    try:
        sg2_code = outfitshare.encode(who, kits, label, 0)
    except Exception:
        sg2_code = None

    notes: list[str] = []
    ok = True
    err_code = None
    err_detail = None
    message = None

    try:
        chk = outfiteditor.check(jsav, edit)
        notes = list(chk.get(who, {}).get(slot_hash) or [])
    except fl.FeatureError as exc:
        ok = False
        err_code = str(exc)
        err_detail = getattr(exc, "detail", None)
        message = _friendly_error_message(err_code, err_detail)

    barber_preview = None
    if apply_barber and isinstance(barber_picks, dict):
        allowed_kinds = tuple(barber.KINDS.get(who, ("style", "colour", "beard", "beardColour")))
        clean_bp = {
            k: str(v).lower()
            for k, v in barber_picks.items()
            if k in allowed_kinds and v
        }
        if clean_bp:
            try:
                barber_preview = barber.preview(jsav, {who: clean_bp})
            except Exception as exc:
                notes.append(f"barber_warning:{exc}")

    running = is_game_running()
    if running and ok:
        ok = False
        err_code = "game_running"
        message = f"Close the game before writing to the save ({', '.join(running)} running)."

    return {
        "ok": ok,
        "error": err_code,
        "errorDetail": err_detail,
        "message": message,
        "notes": notes,
        "missingOwned": missing_owned,
        "targetSlotOccupied": not target_slot_obj.get("empty"),
        "targetSlotPieces": len(target_slot_obj.get("kits") or []),
        "targetSlotWorn": False,
        "slotNumber": slot_number,
        "sg2Code": sg2_code,
        "barberPreview": barber_preview,
        "gameRunning": running,
    }


def apply_import(save_dir: str, payload: dict[str, Any]) -> dict[str, Any]:
    running = is_game_running()
    if running:
        raise RuntimeError(
            f"Close the game before writing to the save ({', '.join(running)} running)."
        )

    pre = preview_import(save_dir, payload)
    if not pre["ok"]:
        raise ValueError(pre["message"] or _friendly_error_message(pre["error"] or "bad_request"))

    src = _validate_save_dir(save_dir)
    raw, jsav, _ = load_save(str(src))
    who = str(payload.get("character") or "lucia").lower()
    slot_hash = str(payload.get("slot") or "").strip().lower()
    kits = _normalize_kits(payload.get("kits") or [])
    label = str(payload.get("label") or GENERIC_LABEL).strip().lower()
    allow_slot_clash = bool(payload.get("allowSlotClash", False))
    apply_barber = bool(payload.get("applyBarber", False))
    barber_picks = payload.get("barberPicks") or {}

    backup = create_backup(
        str(src),
        {
            "action": "import",
            "fitTitle": str(payload.get("fitTitle") or ""),
            "fitUrl": str(payload.get("fitUrl") or ""),
            "character": who,
            "targetSlotNumber": pre.get("slotNumber"),
            "targetSlotHash": slot_hash,
        },
    )

    edit = _build_edit(who, slot_hash, kits, label, allow_slot_clash, 0)
    new_jsav, outfit_log = outfiteditor.apply(jsav, edit)
    combined_log = list(outfit_log)

    if apply_barber and isinstance(barber_picks, dict):
        allowed_kinds = tuple(barber.KINDS.get(who, ("style", "colour", "beard", "beardColour")))
        clean_bp = {
            k: str(v).lower()
            for k, v in barber_picks.items()
            if k in allowed_kinds and v
        }
        if clean_bp:
            new_jsav, b_log = barber.apply(new_jsav, {who: clean_bp})
            combined_log.extend(b_log)

    keys = get_keys()
    new_raw = xboxsave.encode(new_jsav, raw, keys)
    new_hdr = xboxsave.save_game_header(new_raw)

    chk_jsav, _ = xboxsave.decode(new_raw, keys)
    if not xboxsave.check_save_game_header(new_hdr, new_raw):
        raise RuntimeError("Save Game Header verification failed after re-encoding.")
    chk_ed = outfiteditor.read(chk_jsav)
    chk_char = next(c for c in chk_ed["characters"] if c["key"] == who)
    if chk_char.get("problem") is not None:
        raise RuntimeError(f"Post-edit verification failed: {chk_char['problem']}")

    _atomic_write(src / "0", new_raw)
    _atomic_write(src / "1", new_hdr)

    return {
        "ok": True,
        "backup": backup,
        "log": combined_log,
        "sg2Code": pre.get("sg2Code"),
        "slotNumber": pre.get("slotNumber"),
        "slot": slot_hash,
        "wardrobe": read_wardrobe(str(src), lang=str(payload.get("lang") or "en")),
    }


def clear_slot(save_dir: str, character: str, slot_hash: str, lang: str = "en") -> dict[str, Any]:
    running = is_game_running()
    if running:
        raise RuntimeError(
            f"Close the game before clearing the slot ({', '.join(running)} running)."
        )

    src = _validate_save_dir(save_dir)
    raw, jsav, _ = load_save(str(src))
    who = character.strip().lower()
    sh = slot_hash.strip().lower()

    ed = outfiteditor.read(jsav)
    char_ed = next(c for c in ed["characters"] if c["key"] == who)
    current_slot = (char_ed.get("current") or {}).get("slot")
    listed_slots = [s for s in (char_ed.get("slots") or []) if s.get("listed")]
    target_slot_obj = next((s for s in listed_slots if s["slot"] == sh), None)
    if not target_slot_obj:
        raise ValueError("Invalid slot.")
    if sh == current_slot:
        raise ValueError(_friendly_error_message("slot_worn"))
    slot_num = listed_slots.index(target_slot_obj) + 1

    backup = create_backup(
        str(src),
        {
            "action": "clear",
            "fitTitle": f"Before clearing Slot {slot_num}",
            "character": who,
            "targetSlotNumber": slot_num,
            "targetSlotHash": sh,
        },
    )

    new_jsav, log = outfiteditor.apply(jsav, {"xbox": True, who: {"slots": {sh: None}}})
    keys = get_keys()
    new_raw = xboxsave.encode(new_jsav, raw, keys)
    new_hdr = xboxsave.save_game_header(new_raw)

    chk_jsav, _ = xboxsave.decode(new_raw, keys)
    if not xboxsave.check_save_game_header(new_hdr, new_raw):
        raise RuntimeError("Save Game Header verification failed while clearing slot.")
    chk_char = next(c for c in outfiteditor.read(chk_jsav)["characters"] if c["key"] == who)
    if chk_char.get("problem") is not None:
        raise RuntimeError(f"Post-clear verification failed: {chk_char['problem']}")

    _atomic_write(src / "0", new_raw)
    _atomic_write(src / "1", new_hdr)

    return {
        "ok": True,
        "backup": backup,
        "log": log,
        "wardrobe": read_wardrobe(str(src), lang=lang),
    }


def export_sg2(
    character: str,
    kits: list[Any],
    label: str = GENERIC_LABEL,
    name: str = "Outfit",
    flag: int = 0,
) -> dict[str, Any]:
    who = character.strip().lower()
    if who not in ("lucia", "jason"):
        raise ValueError("Invalid character.")
    clean_kits = _normalize_kits(kits)
    if not clean_kits:
        raise ValueError("No pieces selected to export.")
    lbl = (label or GENERIC_LABEL).strip().lower()
    code = outfitshare.encode(who, clean_kits, lbl, int(flag))
    pieces_map = {g: _friendly_garment(g) for g, _ in clean_kits}
    file_doc = {
        "format": "save-garage-outfits",
        "version": 1,
        "outfits": [
            {
                "character": who,
                "label": lbl,
                "flag": int(flag),
                "kits": clean_kits,
                "name": str(name or "Outfit")[:100],
                "pieces": pieces_map,
            }
        ],
    }
    return {"code": code, "sgoutfitJson": file_doc}


def load_history() -> list[dict[str, Any]]:
    _ensure_dirs()
    if not HISTORY_PATH.is_file():
        return []
    try:
        data = json.loads(HISTORY_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def record_history(fit: dict[str, Any]) -> list[dict[str, Any]]:
    _ensure_dirs()
    items = load_history()
    fid = str(fit.get("id") or "")
    if not fid:
        return items
    entry = {
        "id": fid,
        "url": fit.get("url") or f"https://gtafits.com/outfit/{fid}",
        "title": fit.get("title") or f"Fit #{fid}",
        "author": fit.get("author") or "",
        "imageUrl": fit.get("imageUrl") or "",
        "character": fit.get("character") or "lucia",
        "isDuo": bool(fit.get("isDuo")),
        "likes": int(fit.get("likes") or 0),
        "itemCount": len(fit.get("items") or []),
        "fetchedAt": dt.datetime.now().isoformat(),
    }
    items = [x for x in items if str(x.get("id")) != fid]
    items.insert(0, entry)
    items = items[:16]
    HISTORY_PATH.write_text(json.dumps(items, indent=2, ensure_ascii=False), encoding="utf-8")
    return items
