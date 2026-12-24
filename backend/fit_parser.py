"""GTA Fits Studio — gtafits.com SSR parser & Save Garage catalogue mapper."""
from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any


def resolve_save_garage_engine() -> Path:
    candidates: list[Path] = []
    env_dir = os.environ.get("SAVE_GARAGE_ENGINE")
    if env_dir:
        candidates.append(Path(env_dir))
    local_app = os.environ.get("LOCALAPPDATA")
    if local_app:
        candidates.append(Path(local_app) / "Programs" / "Save Garage" / "app" / "engine")
    prog_files = os.environ.get("ProgramFiles")
    if prog_files:
        candidates.append(Path(prog_files) / "Save Garage" / "app" / "engine")
    for p in candidates:
        if p.is_dir():
            return p
    return candidates[0] if candidates else Path("engine")


SAVE_GARAGE_ENGINE = str(resolve_save_garage_engine())
if SAVE_GARAGE_ENGINE not in sys.path:
    sys.path.insert(0, SAVE_GARAGE_ENGINE)

import barber  # noqa: E402
import barberdata  # noqa: E402
import equip  # noqa: E402
import featurelib as fl  # noqa: E402
import garmentnames  # noqa: E402
import itemcatalog  # noqa: E402
import outfiteditor  # noqa: E402
import outfitshare  # noqa: E402

GTS_RE = re.compile(
    r"(?:gtafits\.com/(?:[a-z]{2}(?:-[a-z]{2})?/)?outfit/)?(\d{5,15})",
    re.I,
)
LD_JSON_RE = re.compile(
    r'<script\s+type="application/ld\+json">(.*?)</script>',
    re.S | re.I,
)
VARIANT_SUFFIX_RE = re.compile(r"\s+#\d+\b")
NON_ALNUM_RE = re.compile(r"[^a-z0-9]+")

BASE_STATE = "44e21c90"
GENERIC_LABEL = "cbe62f7c"
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

_CATALOG_INDEX: dict[str, Any] | None = None


def _norm_key(name: str) -> str:
    s = name.lower().replace("&", " and ")
    return NON_ALNUM_RE.sub("", s)


def _strip_variant(name: str) -> str:
    return VARIANT_SUFFIX_RE.sub("", name).strip()


def _item_display_name(item: dict[str, Any]) -> str:
    gid = item["id"]
    row = garmentnames.LABELS.get(gid)
    if row and row[0]:
        return str(row[0]).strip()
    if item.get("t"):
        return str(item["t"]).strip()
    return str(garmentnames.label(gid) or gid).strip()


def _item_chars(item: dict[str, Any]) -> set[str]:
    c = str(item.get("c") or "").upper()
    out: set[str] = set()
    if "L" in c:
        out.add("lucia")
    if "J" in c:
        out.add("jason")
    return out


def build_catalog_index() -> dict[str, Any]:
    global _CATALOG_INDEX
    if _CATALOG_INDEX is not None:
        return _CATALOG_INDEX

    wardrobe_exact: dict[str, list[dict[str, Any]]] = {}
    wardrobe_norm: dict[str, list[dict[str, Any]]] = {}
    wardrobe_by_id: dict[str, dict[str, Any]] = {}

    def add_key(table: dict[str, list[dict[str, Any]]], key: str, item: dict[str, Any]) -> None:
        if not key:
            return
        bucket = table.setdefault(key, [])
        if all(x["id"] != item["id"] for x in bucket):
            bucket.append(item)

    also_map = getattr(garmentnames, "ALSO", {}) or {}

    for item in itemcatalog.ITEMS:
        gid = item["id"]
        wardrobe_by_id[gid] = item
        names: list[str] = []
        if item.get("t"):
            names.append(str(item["t"]))
        row = garmentnames.LABELS.get(gid)
        if row and row[0]:
            names.append(str(row[0]))
        extra = also_map.get(gid)
        if isinstance(extra, (list, tuple)):
            names.extend(str(x) for x in extra if x)
        elif isinstance(extra, str) and extra:
            names.append(extra)

        for nm in names:
            low = nm.strip().lower()
            stripped = _strip_variant(low)
            add_key(wardrobe_exact, low, item)
            add_key(wardrobe_exact, stripped, item)
            add_key(wardrobe_norm, _norm_key(low), item)
            add_key(wardrobe_norm, _norm_key(stripped), item)

    # Barber indices per character
    barber_exact: dict[str, dict[str, list[dict[str, Any]]]] = {"lucia": {}, "jason": {}}
    barber_norm: dict[str, dict[str, list[dict[str, Any]]]] = {"lucia": {}, "jason": {}}

    sources = [
        ("style", getattr(barberdata, "STYLES", {})),
        ("colour", getattr(barberdata, "COLOURS", {})),
        ("beard", getattr(barberdata, "BEARDS", {})),
        ("beardColour", getattr(barberdata, "BEARD_COLOURS", {})),
    ]

    for bkind, table in sources:
        if not isinstance(table, dict):
            continue
        for who in ("lucia", "jason"):
            rows = table.get(who) or ()
            avail = set(barber.BY_ID.get(who, {}).get(bkind, {}).keys())
            for entry in rows:
                if not isinstance(entry, (list, tuple)) or len(entry) < 2:
                    continue
                hid, hname = str(entry[0]).lower(), str(entry[1]).strip()
                rec = {
                    "id": hid,
                    "name": hname,
                    "barberKind": bkind,
                    "canApply": hid in avail,
                }
                low = hname.lower()
                barber_exact[who].setdefault(low, [])
                if all(x["id"] != hid for x in barber_exact[who][low]):
                    barber_exact[who][low].append(rec)
                nk = _norm_key(low)
                barber_norm[who].setdefault(nk, [])
                if all(x["id"] != hid for x in barber_norm[who][nk]):
                    barber_norm[who][nk].append(rec)

    _CATALOG_INDEX = {
        "wardrobeExact": wardrobe_exact,
        "wardrobeNorm": wardrobe_norm,
        "wardrobeById": wardrobe_by_id,
        "barberExact": barber_exact,
        "barberNorm": barber_norm,
    }
    return _CATALOG_INDEX


def parse_outfit_id(url_or_id: str) -> str:
    raw = (url_or_id or "").strip()
    if not raw:
        raise ValueError("Paste a gtafits.com outfit link or numeric ID.")
    if re.fullmatch(r"\d{5,15}", raw):
        return raw
    m = GTS_RE.search(raw)
    if not m:
        raise ValueError(
            "Invalid link. Use something like https://gtafits.com/outfit/2847745239 or just the numeric ID."
        )
    return m.group(1)


def fetch_gtafits_outfit(url_or_id: str) -> dict[str, Any]:
    outfit_id = parse_outfit_id(url_or_id)
    canonical_url = f"https://gtafits.com/outfit/{outfit_id}"
    req = urllib.request.Request(
        canonical_url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            html = resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            raise ValueError(f"Outfit #{outfit_id} was not found on gtafits.com.") from exc
        raise ValueError(f"HTTP {exc.code} error while fetching gtafits.com.") from exc
    except urllib.error.URLError as exc:
        raise ValueError(f"Connection error while reaching gtafits.com: {exc.reason}") from exc

    if "Attention Required! | Cloudflare" in html or "cf-challenge" in html:
        raise ValueError(
            "gtafits.com returned an anti-bot challenge (Cloudflare). Please try again later."
        )

    creative_work: dict[str, Any] | None = None
    for block in LD_JSON_RE.findall(html):
        try:
            data = json.loads(block)
        except json.JSONDecodeError:
            continue
        if isinstance(data, dict) and data.get("@type") == "CreativeWork":
            creative_work = data
            break

    if not creative_work:
        raise ValueError(
            f"Could not find outfit #{outfit_id} metadata on the page."
        )

    raw_keywords = str(creative_work.get("keywords") or "")
    keywords = [k.strip() for k in raw_keywords.split(",") if k.strip()]
    kw_low = {k.lower() for k in keywords}

    items: list[dict[str, Any]] = []
    for part in creative_work.get("hasPart") or []:
        if not isinstance(part, dict) or not part.get("name"):
            continue
        items.append(
            {
                "name": str(part["name"]).strip(),
                "url": str(part.get("url") or "").strip(),
            }
        )

    author_obj = creative_work.get("author") or {}
    image_obj = creative_work.get("image") or {}
    stat_obj = creative_work.get("interactionStatistic") or {}
    likes = stat_obj.get("userInteractionCount")
    try:
        likes_int = int(likes) if likes is not None else 0
    except (ValueError, TypeError):
        likes_int = 0

    character = "lucia"
    if "jason" in kw_low and "lucia" not in kw_low:
        character = "jason"
    elif "lucia" in kw_low and "jason" not in kw_low:
        character = "lucia"
    else:
        idx = build_catalog_index()
        counts = {"lucia": 0, "jason": 0}
        for it in items:
            low = it["name"].lower()
            matches = idx["wardrobeExact"].get(low) or idx["wardrobeNorm"].get(_norm_key(low)) or []
            for m in matches:
                for ch in _item_chars(m):
                    counts[ch] += 1
        character = "jason" if counts["jason"] > counts["lucia"] else "lucia"

    return {
        "id": outfit_id,
        "url": canonical_url,
        "title": str(creative_work.get("name") or f"Fit #{outfit_id}").strip(),
        "description": str(creative_work.get("description") or "").strip(),
        "author": str(author_obj.get("name") or "").strip(),
        "authorUrl": str(author_obj.get("url") or "").strip(),
        "imageUrl": str(image_obj.get("url") or "").strip(),
        "likes": likes_int,
        "commentCount": int(creative_work.get("commentCount") or 0),
        "keywords": keywords,
        "character": character,
        "items": items,
    }


def _state_name(state_hex: str) -> str:
    try:
        val = int(state_hex, 16)
    except ValueError:
        return state_hex
    return equip.STATES.get(val) or state_hex


def _format_feature_error(err_code: str, cat: str | None = None) -> str:
    code = (err_code or "").lower()
    if code == "unverified_garment":
        if cat == "cosmetics":
            return "Cosmetic/makeup — apply at the in-game wardrobe or barber."
        if cat == "piercings":
            return "Facial piercing not supported in saved outfits — apply in-game."
        return "Piece not verified for saved outfits — apply manually in-game."
    if code == "hides_outfit":
        return "Known to hide the entire outfit in-game."
    if code == "garment_dropped":
        return "Dropped by the game on save reload."
    if code == "not_compatible":
        return "Incompatible with this character."
    if code == "not_shown":
        return "Not rendered by the game on this character."
    if code == "slot_clash":
        return "Two pieces share the same wardrobe slot."
    return f"Not allowed in saved outfits ({err_code})."


def _candidate_states(gid: str, char_ed: dict[str, Any]) -> list[dict[str, str]]:
    ordered: list[str] = []

    def push(st: Any) -> None:
        if isinstance(st, str) and re.fullmatch(r"[0-9a-fA-F]{8}", st):
            low = st.lower()
            if low not in ordered:
                ordered.append(low)

    for src in (
        char_ed["shown"].get(gid),
        char_ed["modelStates"].get(gid),
    ):
        if isinstance(src, list):
            for s in src:
                push(s)
        elif isinstance(src, str):
            push(src)

    guess = char_ed["guessStates"].get(gid)
    if isinstance(guess, list):
        for s in guess:
            push(s)
    elif isinstance(guess, str):
        push(guess)

    push(BASE_STATE)
    return [{"hash": st, "name": _state_name(st)} for st in ordered]


def _pick_dummy_slot(char_ed: dict[str, Any]) -> str:
    worn_slot = (char_ed.get("current") or {}).get("slot")
    for sl in char_ed.get("slots") or []:
        if sl.get("listed") and sl.get("slot") != worn_slot:
            return sl["slot"]
    for sl in char_ed.get("slots") or []:
        if sl.get("listed"):
            return sl["slot"]
    return "563e915a"


def _rank_candidates(
    candidates: list[dict[str, Any]],
    owned_set: set[str],
) -> list[dict[str, Any]]:
    def score(it: dict[str, Any]) -> tuple[int, int, int, str]:
        gid = it["id"]
        is_owned = 0 if gid in owned_set else 1
        tg = set(it.get("tg") or [])
        is_game = 0 if "game" in tg else 1
        is_not_edited = 0 if "edited" not in tg else 1
        return (is_owned, is_game, is_not_edited, gid)

    return sorted(candidates, key=score)


def _match_wardrobe(
    name: str,
    who: str,
    idx: dict[str, Any],
) -> list[dict[str, Any]]:
    low = name.strip().lower()
    exact = idx["wardrobeExact"].get(low) or idx["wardrobeExact"].get(_strip_variant(low)) or []
    filtered = [it for it in exact if who in _item_chars(it)]
    if filtered:
        return filtered
    nk = _norm_key(low)
    norm = idx["wardrobeNorm"].get(nk) or []
    return [it for it in norm if who in _item_chars(it)]


def _match_barber(
    name: str,
    who: str,
    idx: dict[str, Any],
) -> list[dict[str, Any]]:
    low = name.strip().lower()
    hits = idx["barberExact"].get(who, {}).get(low) or []
    if hits:
        return hits
    return idx["barberNorm"].get(who, {}).get(_norm_key(low)) or []


def map_fit_to_save(
    fit: dict[str, Any],
    jsav: bytes,
    character_override: str | None = None,
) -> dict[str, Any]:
    idx = build_catalog_index()
    who = (character_override or fit.get("character") or "lucia").strip().lower()
    if who not in ("lucia", "jason"):
        who = "lucia"

    ed = outfiteditor.read(jsav)
    char_ed = next(c for c in ed["characters"] if c["key"] == who)
    owned_set = set(char_ed.get("owned") or [])
    untested_set = set(char_ed.get("untested") or [])
    dummy_slot = _pick_dummy_slot(char_ed)

    mapped_items: list[dict[str, Any]] = []
    seen_enabled_ids: set[str] = set()

    for raw_item in fit.get("items") or []:
        name = str(raw_item.get("name") or "").strip()
        item_url = str(raw_item.get("url") or "").strip()
        if not name:
            continue

        w_matches = _match_wardrobe(name, who, idx)
        if w_matches:
            ranked = _rank_candidates(w_matches, owned_set)
            chosen = ranked[0]
            chosen_ok = False
            chosen_notes: list[str] = []
            chosen_error: str | None = None
            chosen_state = BASE_STATE
            cand_summaries: list[dict[str, Any]] = []

            for cand in ranked:
                cid = cand["id"]
                c_states = _candidate_states(cid, char_ed)
                def_st = c_states[0]["hash"] if c_states else BASE_STATE
                test_edit = {
                    "xbox": True,
                    who: {
                        "slots": {
                            dummy_slot: {
                                "kits": [[cid, def_st]],
                                "label": GENERIC_LABEL,
                                "flag": 0,
                            }
                        },
                        "allowUntested": True,
                        "acknowledgeUnverified": True,
                    },
                }
                c_ok = False
                c_notes: list[str] = []
                c_err: str | None = None
                try:
                    chk = outfiteditor.check(jsav, test_edit)
                    c_ok = True
                    c_notes = list(chk.get(who, {}).get(dummy_slot) or [])
                except fl.FeatureError as exc:
                    c_err = str(exc)

                cand_summaries.append(
                    {
                        "id": cid,
                        "name": _item_display_name(cand),
                        "category": str(cand.get("cat") or ""),
                        "slotHash": str(cand.get("s") or ""),
                        "owned": cid in owned_set,
                        "tags": list(cand.get("tg") or []),
                        "defaultState": def_st,
                        "availableStates": c_states,
                        "untested": cid in untested_set,
                        "valid": c_ok,
                        "notes": c_notes,
                        "error": c_err,
                    }
                )
                if c_ok and not chosen_ok:
                    chosen = cand
                    chosen_ok = True
                    chosen_notes = c_notes
                    chosen_error = None
                    chosen_state = def_st
                elif not chosen_ok and chosen_error is None:
                    chosen_error = c_err
                    chosen_state = def_st

            if chosen_ok:
                cid = chosen["id"]
                enabled = cid not in seen_enabled_ids
                if enabled:
                    seen_enabled_ids.add(cid)
                chosen_states = _candidate_states(cid, char_ed)
                mapped_items.append(
                    {
                        "name": name,
                        "url": item_url,
                        "kind": "wardrobe",
                        "enabled": enabled,
                        "id": cid,
                        "displayName": _item_display_name(chosen),
                        "category": str(chosen.get("cat") or ""),
                        "slotHash": str(chosen.get("s") or ""),
                        "owned": cid in owned_set,
                        "untested": cid in untested_set,
                        "state": chosen_state,
                        "availableStates": chosen_states,
                        "warnings": chosen_notes,
                        "candidates": cand_summaries,
                        "duplicate": not enabled,
                    }
                )
                continue
            else:
                b_matches = _match_barber(name, who, idx)
                if b_matches and chosen.get("cat") == "cosmetics":
                    bm = b_matches[0]
                    mapped_items.append(
                        {
                            "name": name,
                            "url": item_url,
                            "kind": "barber",
                            "barberKind": bm["barberKind"],
                            "id": bm["id"],
                            "displayName": bm["name"],
                            "canApply": bm["canApply"],
                            "reason": (
                                "Can be applied via Barber (changes character globally)"
                                if bm["canApply"]
                                else "Unavailable in Barber editor — apply in-game."
                            ),
                        }
                    )
                    continue

                mapped_items.append(
                    {
                        "name": name,
                        "url": item_url,
                        "kind": "unsupported",
                        "id": chosen["id"],
                        "category": str(chosen.get("cat") or ""),
                        "reason": _format_feature_error(chosen_error or "", str(chosen.get("cat") or "")),
                        "errorCode": chosen_error or "unverified_garment",
                    }
                )
                continue

        b_matches = _match_barber(name, who, idx)
        if b_matches:
            bm = b_matches[0]
            mapped_items.append(
                {
                    "name": name,
                    "url": item_url,
                    "kind": "barber",
                    "barberKind": bm["barberKind"],
                    "id": bm["id"],
                    "displayName": bm["name"],
                    "canApply": bm["canApply"],
                    "reason": (
                        "Can be applied via Barber (changes character globally)"
                        if bm["canApply"]
                        else "Unavailable in Barber editor — apply in-game."
                    ),
                }
            )
            continue

        mapped_items.append(
            {
                "name": name,
                "url": item_url,
                "kind": "unsupported",
                "id": None,
                "category": "",
                "reason": "Item not found in Save Garage catalogue for this character.",
                "errorCode": "not_found",
            }
        )

    slot_counts: dict[str, list[str]] = {}
    for mi in mapped_items:
        if mi["kind"] == "wardrobe" and mi.get("enabled") and mi.get("slotHash"):
            slot_counts.setdefault(mi["slotHash"], []).append(mi["id"])
    for mi in mapped_items:
        if mi["kind"] == "wardrobe":
            sh = mi.get("slotHash") or ""
            mi["clash"] = bool(sh and len(slot_counts.get(sh, [])) > 1)

    enabled_kits = [
        [mi["id"], mi["state"]]
        for mi in mapped_items
        if mi["kind"] == "wardrobe" and mi.get("enabled")
    ]

    preflight: dict[str, Any] = {
        "ok": True,
        "error": None,
        "errorDetail": None,
        "notes": [],
        "sg2Code": None,
    }
    if enabled_kits:
        try:
            chk = outfiteditor.check(
                jsav,
                {
                    "xbox": True,
                    who: {
                        "slots": {
                            dummy_slot: {
                                "kits": enabled_kits,
                                "label": GENERIC_LABEL,
                                "flag": 0,
                            }
                        },
                        "allowUntested": True,
                        "acknowledgeUnverified": True,
                    },
                },
            )
            preflight["notes"] = list(chk.get(who, {}).get(dummy_slot) or [])
        except fl.FeatureError as exc:
            preflight["ok"] = False
            preflight["error"] = str(exc)
            preflight["errorDetail"] = getattr(exc, "detail", None)
        try:
            preflight["sg2Code"] = outfitshare.encode(who, enabled_kits, GENERIC_LABEL, 0)
        except Exception:
            preflight["sg2Code"] = None

    return {
        "fit": {**fit, "character": who},
        "character": who,
        "mappedItems": mapped_items,
        "preflight": preflight,
        "counts": {
            "total": len(mapped_items),
            "wardrobe": sum(1 for x in mapped_items if x["kind"] == "wardrobe"),
            "wardrobeEnabled": len(enabled_kits),
            "barber": sum(1 for x in mapped_items if x["kind"] == "barber"),
            "unsupported": sum(1 for x in mapped_items if x["kind"] == "unsupported"),
            "missingOwned": sum(1 for x in mapped_items if x["kind"] == "wardrobe" and not x.get("owned")),
        },
    }
