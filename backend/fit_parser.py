"""GTA Fits Studio — gtafits.com SSR parser & Save Garage catalogue mapper."""
from __future__ import annotations

import html as html_lib
import json
import os
import re
import sys
import urllib.error
import urllib.parse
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
try:
    import garmentnames_i18n  # noqa: E402
except ImportError:
    garmentnames_i18n = None
import itemcatalog  # noqa: E402
import outfiteditor  # noqa: E402
import outfitshare  # noqa: E402

SUPPORTED_LANGS: dict[str, tuple[str, str | None]] = {
    # app_code: (gtafits_url_prefix, garmentnames_i18n_key)
    "en": ("", None),
    "pt-BR": ("pt-br", "pt-BR"),
    "es": ("es", "es"),
    "fr": ("fr", "fr"),
    "de": ("de", "de"),
    "it": ("it", "it"),
    "pl": ("pl", "pl"),
    "ru": ("ru", "ru"),
    "ja": ("ja", "ja"),
    "ko": ("ko", "ko"),
    "zh-CN": ("zh-hans", "zh-CN"),
    "zh-TW": ("zh-hant", "zh-TW"),
}
_LANG_ALIASES: dict[str, str] = {
    code.lower(): code for code in SUPPORTED_LANGS
}
_LANG_ALIASES.update({
    "pt": "pt-BR",
    "pt-br": "pt-BR",
    "zh-hans": "zh-CN",
    "zh-cn": "zh-CN",
    "zh-hant": "zh-TW",
    "zh-tw": "zh-TW",
})
_I18N_NAMES_CACHE: dict[str, dict[str, str]] = {}

GTS_RE = re.compile(
    r"(?:gtafits\.com/(?:[a-z]{2}(?:-[a-z]{2,4})?/)?outfit/)?(\d{5,15})",
    re.I,
)
LD_JSON_RE = re.compile(
    r'<script\s+type="application/ld\+json">(.*?)</script>',
    re.S | re.I,
)
TABLE_ROW_RE = re.compile(r"<tr[^>]*>(.*?)</tr>", re.S | re.I)
ITEM_HASH_RE = re.compile(r"cdn\.gtafits\.com/gta6/items/[^\"']+/([0-9a-fA-F]{8})\.\w+", re.I)
ITEM_LINK_RE = re.compile(r'<a\s+href="(/(?:[a-z]{2}(?:-[a-z]{2,4})?/)?items/[^"]+)"[^>]*>([^<]+)</a>', re.I)
STORE_LINK_RE = re.compile(r'<a\s+href="(/(?:[a-z]{2}(?:-[a-z]{2,4})?/)?stores/[^"]+)"[^>]*>([^<]+)</a>', re.I)
LOCALE_PREFIX_RE = re.compile(r"^/[a-z]{2}(?:-[a-z]{2,4})?(?=/items/)", re.I)
TATTOO_STORE_RE = re.compile(r"\b(tattoo|ink)\b", re.I)
VARIANT_SUFFIX_RE = re.compile(r"\s+#\d+\b")
NON_ALNUM_RE = re.compile(r"[^a-z0-9]+")

BASE_STATE = "44e21c90"
EXTRA_STATE_NAMES = {
    "1e2f0834": "footwear_alt (1e2f0834)",
    "84ad9a62": "necklace_alt (84ad9a62)",
    "69b66474": "necklace_alt2 (69b66474)",
    "cb0c56d7": "shirt_alt (cb0c56d7)",
}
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


def normalize_lang(lang: str | None) -> str:
    raw = (lang or "en").strip().lower()
    return _LANG_ALIASES.get(raw, "en")


def get_i18n_names(lang: str) -> dict[str, str]:
    code = normalize_lang(lang)
    sg_key = SUPPORTED_LANGS[code][1]
    if not sg_key or garmentnames_i18n is None:
        return {}
    if code not in _I18N_NAMES_CACHE:
        try:
            raw = garmentnames_i18n.names(sg_key)
            _I18N_NAMES_CACHE[code] = {str(k).lower(): str(v) for k, v in raw.items() if v}
        except Exception:
            _I18N_NAMES_CACHE[code] = {}
    return _I18N_NAMES_CACHE[code]


def localized_garment_name(gid: str, lang: str = "en") -> str | None:
    code = normalize_lang(lang)
    if code == "en":
        return None
    return get_i18n_names(code).get(str(gid).lower())


def _item_display_name(item: dict[str, Any], lang: str = "en") -> str:
    gid = item["id"]
    loc = localized_garment_name(gid, lang)
    if loc:
        return loc.strip()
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
        gid = item["id"].lower()
        wardrobe_by_id[gid] = item
        names: list[str] = []
        if item.get("t"):
            names.append(str(item["t"]))
        row = garmentnames.LABELS.get(item["id"])
        if row and row[0]:
            names.append(str(row[0]))
        extra = also_map.get(item["id"])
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
    barber_by_id: dict[str, dict[str, dict[str, Any]]] = {"lucia": {}, "jason": {}}

    def register_barber(who: str, bkind: str, hid: str, hname: str, can_apply: bool) -> None:
        hid_low = hid.lower()
        clean_name = hname.strip()
        existing = barber_by_id[who].get(hid_low)
        if existing and existing.get("canApply") and not can_apply:
            return
        rec = {
            "id": hid_low,
            "name": clean_name or (existing["name"] if existing else hid_low),
            "barberKind": bkind,
            "canApply": bool(can_apply),
        }
        barber_by_id[who][hid_low] = rec
        low = rec["name"].lower()
        for bucket in (
            barber_exact[who].setdefault(low, []),
            barber_norm[who].setdefault(_norm_key(low), []),
        ):
            replaced = False
            for i, prev in enumerate(bucket):
                if prev["id"] == hid_low:
                    bucket[i] = rec
                    replaced = True
                    break
            if not replaced:
                bucket.append(rec)

    dict_sources = [
        ("style", getattr(barberdata, "STYLES", {})),
        ("colour", getattr(barberdata, "COLOURS", {})),
    ]
    for bkind, table in dict_sources:
        if not isinstance(table, dict):
            continue
        for who in ("lucia", "jason"):
            rows = table.get(who) or ()
            avail = {k.lower() for k in barber.BY_ID.get(who, {}).get(bkind, {}).keys()}
            for entry in rows:
                if not isinstance(entry, (list, tuple)) or len(entry) < 2:
                    continue
                hid, hname = str(entry[0]).lower(), str(entry[1]).strip()
                register_barber(who, bkind, hid, hname, hid in avail)

    tuple_sources = [
        ("jason", "beard", getattr(barberdata, "BEARDS", ())),
        ("jason", "beardColour", getattr(barberdata, "BEARD_COLOURS", ())),
    ]
    for who, bkind, rows in tuple_sources:
        if not isinstance(rows, (list, tuple)):
            continue
        avail = {k.lower() for k in barber.BY_ID.get(who, {}).get(bkind, {}).keys()}
        for entry in rows:
            if not isinstance(entry, (list, tuple)) or len(entry) < 2:
                continue
            hid, hname = str(entry[0]).lower(), str(entry[1]).strip()
            register_barber(who, bkind, hid, hname, hid in avail)

    # Also register every offer from barber.BY_ID (adds Lucia brows/lashes & extra styles/beards)
    for who, kinds_dict in (barber.BY_ID or {}).items():
        if who not in ("lucia", "jason") or not isinstance(kinds_dict, dict):
            continue
        for bkind, offers in kinds_dict.items():
            if not isinstance(offers, dict):
                continue
            for hid, meta in offers.items():
                hname = str((meta or {}).get("name") or getattr(barberdata, "NAMES", {}).get(hid) or hid)
                register_barber(who, bkind, str(hid), hname, True)

    _CATALOG_INDEX = {
        "wardrobeExact": wardrobe_exact,
        "wardrobeNorm": wardrobe_norm,
        "wardrobeById": wardrobe_by_id,
        "barberExact": barber_exact,
        "barberNorm": barber_norm,
        "barberById": barber_by_id,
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


def _extract_html_items(page_html: str) -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]]]:
    by_key: dict[str, dict[str, Any]] = {}
    ordered: list[dict[str, Any]] = []
    for row_html in TABLE_ROW_RE.findall(page_html):
        link_m = ITEM_LINK_RE.search(row_html)
        if not link_m:
            continue
        slug = link_m.group(1).strip()
        name = html_lib.unescape(link_m.group(2)).strip()
        hash_m = ITEM_HASH_RE.search(row_html)
        item_hash = hash_m.group(1).lower() if hash_m else None
        store_matches = STORE_LINK_RE.findall(row_html)
        stores = [html_lib.unescape(sname).strip() for _shref, sname in store_matches if sname.strip()]
        is_tattoo = any(
            TATTOO_STORE_RE.search(shref) or TATTOO_STORE_RE.search(html_lib.unescape(sname))
            for shref, sname in store_matches
        )
        slug_stripped = LOCALE_PREFIX_RE.sub("", slug)
        meta = {
            "slug": slug,
            "name": name,
            "url": f"https://gtafits.com{slug}",
            "hash": item_hash,
            "stores": stores,
            "isTattooStore": is_tattoo,
        }
        ordered.append(meta)
        by_key[slug.lower()] = meta
        by_key[slug_stripped.lower()] = meta
        nk = _norm_key(name)
        if nk and nk not in by_key:
            by_key[nk] = meta
    return by_key, ordered


def _detect_item_owner_chars(raw_item: dict[str, Any], idx: dict[str, Any]) -> set[str]:
    h = str(raw_item.get("hash") or "").strip().lower()
    if h:
        owners: set[str] = set()
        if h in idx["wardrobeById"]:
            owners |= _item_chars(idx["wardrobeById"][h])
        for who in ("lucia", "jason"):
            if h in idx["barberById"][who]:
                owners.add(who)
        if owners:
            return owners

    name = str(raw_item.get("name") or "").strip()
    low = name.lower()
    nk = _norm_key(low)
    owners = set()
    w_matches = (
        idx["wardrobeExact"].get(low)
        or idx["wardrobeExact"].get(_strip_variant(low))
        or idx["wardrobeNorm"].get(nk)
        or []
    )
    for m in w_matches:
        owners |= _item_chars(m)
    for who in ("lucia", "jason"):
        if idx["barberExact"].get(who, {}).get(low) or idx["barberNorm"].get(who, {}).get(nk):
            owners.add(who)
    return owners


def _fetch_outfit_page(canonical_url: str, accept_lang: str) -> str:
    req = urllib.request.Request(
        canonical_url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": f"{accept_lang},en;q=0.8",
        },
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return resp.read().decode("utf-8", "replace")


def _extract_creative_work(html: str) -> dict[str, Any] | None:
    for block in LD_JSON_RE.findall(html):
        try:
            data = json.loads(block)
        except json.JSONDecodeError:
            continue
        if isinstance(data, dict) and data.get("@type") == "CreativeWork":
            return data
    return None


def fetch_gtafits_outfit(url_or_id: str, lang: str = "en") -> dict[str, Any]:
    outfit_id = parse_outfit_id(url_or_id)
    norm_lang = normalize_lang(lang)
    prefix = SUPPORTED_LANGS[norm_lang][0]
    en_url = f"https://gtafits.com/outfit/{outfit_id}"
    canonical_url = f"https://gtafits.com/{prefix}/outfit/{outfit_id}" if prefix else en_url

    html = ""
    creative_work: dict[str, Any] | None = None
    urls_to_try = [canonical_url] if canonical_url == en_url else [canonical_url, en_url]

    for idx_try, target_url in enumerate(urls_to_try):
        try:
            html = _fetch_outfit_page(target_url, norm_lang if idx_try == 0 else "en-US")
        except urllib.error.HTTPError as exc:
            if exc.code == 404 and idx_try + 1 < len(urls_to_try):
                continue
            if exc.code == 404:
                raise ValueError(f"Outfit #{outfit_id} was not found on gtafits.com.") from exc
            raise ValueError(f"HTTP {exc.code} error while fetching gtafits.com.") from exc
        except urllib.error.URLError as exc:
            raise ValueError(f"Connection error while reaching gtafits.com: {exc.reason}") from exc

        if "Attention Required! | Cloudflare" in html or "cf-challenge" in html:
            raise ValueError(
                "gtafits.com returned an anti-bot challenge (Cloudflare). Please try again later."
            )

        creative_work = _extract_creative_work(html)
        if creative_work:
            canonical_url = target_url
            break

    if not creative_work:
        raise ValueError(
            f"Could not find outfit #{outfit_id} metadata on the page."
        )

    raw_keywords = str(creative_work.get("keywords") or "")
    keywords = [k.strip() for k in raw_keywords.split(",") if k.strip()]
    kw_low = {k.lower() for k in keywords}

    html_map, html_rows = _extract_html_items(html)

    items: list[dict[str, Any]] = []
    for part in creative_work.get("hasPart") or []:
        if not isinstance(part, dict) or not part.get("name"):
            continue
        item_name = str(part["name"]).strip()
        item_url = str(part.get("url") or "").strip()
        url_path = urllib.parse.urlparse(item_url).path.lower() if item_url else ""
        url_path_stripped = LOCALE_PREFIX_RE.sub("", url_path) if url_path else ""
        meta = html_map.get(url_path) or html_map.get(url_path_stripped) or html_map.get(_norm_key(item_name)) or {}
        items.append(
            {
                "name": item_name,
                "url": item_url or meta.get("url") or "",
                "hash": meta.get("hash"),
                "stores": list(meta.get("stores") or []),
                "isTattooStore": bool(meta.get("isTattooStore")),
            }
        )

    if not items and html_rows:
        for row in html_rows:
            items.append(
                {
                    "name": row["name"],
                    "url": row["url"],
                    "hash": row.get("hash"),
                    "stores": list(row.get("stores") or []),
                    "isTattooStore": bool(row.get("isTattooStore")),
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
            owners = _detect_item_owner_chars(it, idx)
            for ch in owners:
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
        "lang": norm_lang,
        "items": items,
    }


def _state_name(state_hex: str) -> str:
    low = state_hex.lower()
    try:
        val = int(low, 16)
    except ValueError:
        return state_hex
    return equip.STATES.get(val) or EXTRA_STATE_NAMES.get(low) or state_hex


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


def _candidate_states(
    gid: str,
    char_ed: dict[str, Any],
    who: str = "",
    slot_hex: str = "",
) -> list[dict[str, str]]:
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

    if who and slot_hex:
        try:
            slot_int = int(slot_hex, 16)
            seen_by = equip.STATES_SEEN_BY.get(who, {}).get(slot_int) or {}
            for st_hex, _cnt in sorted(seen_by.items(), key=lambda kv: (-kv[1], kv[0])):
                push(st_hex)
        except ValueError:
            pass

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
    raw_item: dict[str, Any] | str,
    who: str,
    idx: dict[str, Any],
) -> list[dict[str, Any]]:
    if isinstance(raw_item, dict):
        name = str(raw_item.get("name") or "").strip()
        h = str(raw_item.get("hash") or "").strip().lower()
    else:
        name = raw_item.strip()
        h = ""

    if h:
        if h in idx["wardrobeById"]:
            it = idx["wardrobeById"][h]
            return [it] if who in _item_chars(it) else []
        if h in idx["barberById"]["lucia"] or h in idx["barberById"]["jason"]:
            return []

    low = name.lower()
    exact = idx["wardrobeExact"].get(low) or idx["wardrobeExact"].get(_strip_variant(low)) or []
    filtered = [it for it in exact if who in _item_chars(it)]
    if filtered:
        return filtered
    nk = _norm_key(low)
    norm = idx["wardrobeNorm"].get(nk) or []
    return [it for it in norm if who in _item_chars(it)]


def _match_barber(
    raw_item: dict[str, Any] | str,
    who: str,
    idx: dict[str, Any],
) -> list[dict[str, Any]]:
    if isinstance(raw_item, dict):
        name = str(raw_item.get("name") or "").strip()
        h = str(raw_item.get("hash") or "").strip().lower()
    else:
        name = raw_item.strip()
        h = ""

    if h:
        if h in idx["barberById"][who]:
            return [idx["barberById"][who][h]]
        other = "jason" if who == "lucia" else "lucia"
        if h in idx["barberById"][other]:
            return []

    low = name.lower()
    hits = idx["barberExact"].get(who, {}).get(low) or []
    if hits:
        return hits
    return idx["barberNorm"].get(who, {}).get(_norm_key(low)) or []


def map_fit_to_save(
    fit: dict[str, Any],
    jsav: bytes,
    character_override: str | None = None,
    lang: str = "en",
) -> dict[str, Any]:
    lang = normalize_lang(lang)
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

        w_matches = _match_wardrobe(raw_item, who, idx)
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
                c_slot = str(cand.get("s") or "")
                c_states = _candidate_states(cid, char_ed, who, c_slot)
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
                        "name": _item_display_name(cand, lang),
                        "category": str(cand.get("cat") or ""),
                        "slotHash": str(cand.get("s") or ""),
                        "owned": cid in owned_set,
                        "tags": list(cand.get("tg") or []),
                        "defaultState": def_st,
                        "availableStates": c_states,
                        "untested": bool(
                            (cid in untested_set)
                            or ("untested_state" in c_notes)
                            or ("unknown_state" in c_notes)
                        ),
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
                chosen_slot = str(chosen.get("s") or "")
                chosen_states = _candidate_states(cid, char_ed, who, chosen_slot)
                mapped_items.append(
                    {
                        "name": name,
                        "url": item_url,
                        "kind": "wardrobe",
                        "enabled": enabled,
                        "id": cid,
                        "displayName": _item_display_name(chosen, lang),
                        "category": str(chosen.get("cat") or ""),
                        "slotHash": chosen_slot,
                        "owned": cid in owned_set,
                        "untested": bool(
                            (cid in untested_set)
                            or ("untested_state" in chosen_notes)
                            or ("unknown_state" in chosen_notes)
                        ),
                        "state": chosen_state,
                        "availableStates": chosen_states,
                        "warnings": chosen_notes,
                        "candidates": cand_summaries,
                        "duplicate": not enabled,
                    }
                )
                continue
            else:
                b_matches = _match_barber(raw_item, who, idx)
                if b_matches:
                    bm = b_matches[0]
                    mapped_items.append(
                        {
                            "name": name,
                            "url": item_url,
                            "kind": "barber",
                            "barberKind": bm["barberKind"],
                            "id": bm["id"],
                            "displayName": localized_garment_name(bm["id"], lang) or bm["name"],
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

        b_matches = _match_barber(raw_item, who, idx)
        if b_matches:
            bm = b_matches[0]
            mapped_items.append(
                {
                    "name": name,
                    "url": item_url,
                    "kind": "barber",
                    "barberKind": bm["barberKind"],
                    "id": bm["id"],
                    "displayName": localized_garment_name(bm["id"], lang) or bm["name"],
                    "canApply": bm["canApply"],
                    "reason": (
                        "Can be applied via Barber (changes character globally)"
                        if bm["canApply"]
                        else "Unavailable in Barber editor — apply in-game."
                    ),
                }
            )
            continue

        other = "jason" if who == "lucia" else "lucia"
        if _match_wardrobe(raw_item, other, idx) or _match_barber(raw_item, other, idx):
            mapped_items.append(
                {
                    "name": name,
                    "url": item_url,
                    "kind": "other_character",
                    "otherCharacter": other,
                    "id": raw_item.get("hash"),
                    "reason": f"Belongs to {other.title()}.",
                }
            )
            continue

        if raw_item.get("isTattooStore"):
            mapped_items.append(
                {
                    "name": name,
                    "url": item_url,
                    "kind": "unsupported",
                    "id": raw_item.get("hash"),
                    "category": "tattoo",
                    "reason": "Tattoo — apply at a tattoo parlor in-game.",
                    "errorCode": "tattoo",
                }
            )
            continue

        mapped_items.append(
            {
                "name": name,
                "url": item_url,
                "kind": "unsupported",
                "id": raw_item.get("hash"),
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
        "lang": lang,
        "mappedItems": mapped_items,
        "preflight": preflight,
        "counts": {
            "total": sum(1 for x in mapped_items if x["kind"] != "other_character"),
            "wardrobe": sum(1 for x in mapped_items if x["kind"] == "wardrobe"),
            "wardrobeEnabled": len(enabled_kits),
            "barber": sum(1 for x in mapped_items if x["kind"] == "barber"),
            "unsupported": sum(1 for x in mapped_items if x["kind"] == "unsupported"),
            "otherCharacter": sum(1 for x in mapped_items if x["kind"] == "other_character"),
            "missingOwned": sum(1 for x in mapped_items if x["kind"] == "wardrobe" and not x.get("owned")),
        },
    }


def map_fit_both_characters(
    fit: dict[str, Any],
    jsav: bytes,
    character_override: str | None = None,
    lang: str = "en",
) -> dict[str, Any]:
    lang = normalize_lang(lang)
    idx = build_catalog_index()
    res_lucia = map_fit_to_save(fit, jsav, "lucia", lang=lang)
    res_jason = map_fit_to_save(fit, jsav, "jason", lang=lang)

    items = fit.get("items") or []
    lucia_excl = sum(1 for it in items if _detect_item_owner_chars(it, idx) == {"lucia"})
    jason_excl = sum(1 for it in items if _detect_item_owner_chars(it, idx) == {"jason"})

    kw_low = {k.lower() for k in (fit.get("keywords") or [])}
    l_active = res_lucia["counts"]["wardrobe"] + res_lucia["counts"]["barber"]
    j_active = res_jason["counts"]["wardrobe"] + res_jason["counts"]["barber"]
    is_duo = bool(
        (lucia_excl > 0 and jason_excl > 0)
        or (("couple" in kw_low or ("lucia" in kw_low and "jason" in kw_low)) and l_active > 0 and j_active > 0)
    )

    override = (character_override or "").strip().lower()
    if override in ("lucia", "jason"):
        chosen_char = override
    elif res_jason["counts"]["wardrobe"] > res_lucia["counts"]["wardrobe"]:
        chosen_char = "jason"
    elif res_lucia["counts"]["wardrobe"] > res_jason["counts"]["wardrobe"]:
        chosen_char = "lucia"
    elif jason_excl > lucia_excl:
        chosen_char = "jason"
    else:
        chosen_char = "lucia"

    by_char = {"lucia": res_lucia, "jason": res_jason}
    active = by_char[chosen_char]
    return {
        "fit": {**fit, "character": chosen_char, "isDuo": is_duo, "lang": lang},
        "character": chosen_char,
        "lang": lang,
        "isDuo": is_duo,
        "mappedItems": active["mappedItems"],
        "preflight": active["preflight"],
        "counts": active["counts"],
        "byCharacter": {
            "lucia": {
                "mappedItems": res_lucia["mappedItems"],
                "preflight": res_lucia["preflight"],
                "counts": res_lucia["counts"],
            },
            "jason": {
                "mappedItems": res_jason["mappedItems"],
                "preflight": res_jason["preflight"],
                "counts": res_jason["counts"],
            },
        },
    }
