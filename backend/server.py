"""GTA Fits Studio — Local HTTP API + static SPA server (127.0.0.1 only)."""
from __future__ import annotations

import argparse
import json
import mimetypes
import os
import sys
import threading
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import fit_parser  # noqa: E402
import save_service  # noqa: E402

FRONTEND_DIST = BACKEND_DIR.parent / "frontend" / "dist"
IMAGE_CACHE: dict[str, tuple[bytes, str]] = {}
IMAGE_CACHE_LOCK = threading.Lock()
MAX_IMAGE_CACHE = 64

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)


class AppHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return

    def _send_json(self, status: int, data: Any) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _send_bytes(self, status: int, body: bytes, content_type: str, cache: str = "no-store") -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length") or "0")
        if length <= 0:
            return {}
        if length > 2 * 1024 * 1024:
            raise ValueError("Payload too large.")
        raw = self.rfile.read(length)
        data = json.loads(raw.decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError("Invalid JSON body.")
        return data

    def do_GET(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        try:
            if path == "/api/status":
                saves = save_service.discover_saves()
                backups = save_service.list_backups()
                running = save_service.is_game_running()
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "app": "GTA Fits Studio",
                        "keysPresent": save_service.keys_present(),
                        "gameRunning": running,
                        "defaultSave": saves[0] if saves else None,
                        "saveCount": len(saves),
                        "backupCount": len(backups),
                    },
                )
                return

            if path == "/api/saves":
                self._send_json(200, {"saves": save_service.discover_saves()})
                return

            if path == "/api/wardrobe":
                save_dir = (qs.get("saveDir") or [""])[0]
                lang = (qs.get("lang") or ["en"])[0]
                if not save_dir:
                    saves = save_service.discover_saves()
                    if not saves:
                        self._send_json(404, {"error": "No saves found."})
                        return
                    save_dir = saves[0]["dir"]
                self._send_json(200, save_service.read_wardrobe(save_dir, lang=lang))
                return

            if path == "/api/history":
                self._send_json(200, {"history": save_service.load_history()})
                return

            if path == "/api/backups":
                self._send_json(200, {"backups": save_service.list_backups()})
                return

            if path == "/api/proxy-image":
                self._handle_proxy_image((qs.get("url") or [""])[0])
                return

            if path.startswith("/api/"):
                self._send_json(404, {"error": f"Endpoint not found: {path}"})
                return

            self._serve_static(path)
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
        except Exception as exc:
            self._send_json(500, {"error": str(exc)})

    def do_POST(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        try:
            body = self._read_json()

            if path == "/api/custom-save-dir":
                save_service.add_custom_dir(str(body.get("path") or ""))
                self._send_json(200, {"ok": True, "saves": save_service.discover_saves()})
                return

            if path == "/api/fetch-fit":
                url = str(body.get("url") or "")
                save_dir = str(body.get("saveDir") or "")
                char_override = body.get("character")
                lang = str(body.get("lang") or "en")
                if not save_dir:
                    saves = save_service.discover_saves()
                    if not saves:
                        self._send_json(404, {"error": "No saves found."})
                        return
                    save_dir = saves[0]["dir"]
                fit = fit_parser.fetch_gtafits_outfit(url, lang=lang)
                _, jsav, _ = save_service.load_save(save_dir)
                mapped = fit_parser.map_fit_both_characters(fit, jsav, char_override, lang=lang)
                history = save_service.record_history(mapped["fit"])
                self._send_json(200, {**mapped, "history": history})
                return

            if path == "/api/preview-import":
                save_dir = str(body.get("saveDir") or "")
                result = save_service.preview_import(save_dir, body)
                self._send_json(200, result)
                return

            if path == "/api/import-fit":
                save_dir = str(body.get("saveDir") or "")
                result = save_service.apply_import(save_dir, body)
                self._send_json(200, result)
                return

            if path == "/api/clear-slot":
                save_dir = str(body.get("saveDir") or "")
                character = str(body.get("character") or "lucia")
                slot = str(body.get("slot") or "")
                lang = str(body.get("lang") or "en")
                result = save_service.clear_slot(save_dir, character, slot, lang=lang)
                self._send_json(200, result)
                return

            if path == "/api/export-sg2":
                result = save_service.export_sg2(
                    character=str(body.get("character") or "lucia"),
                    kits=body.get("kits") or [],
                    label=str(body.get("label") or save_service.GENERIC_LABEL),
                    name=str(body.get("name") or "Outfit"),
                    flag=int(body.get("flag") or 0),
                )
                self._send_json(200, result)
                return

            if path == "/api/restore-backup":
                backup_id = str(body.get("backupId") or "")
                lang = str(body.get("lang") or "en")
                result = save_service.restore_backup(backup_id, lang=lang)
                self._send_json(200, result)
                return

            if path == "/api/open-folder":
                target = str(body.get("target") or "backups")
                if target == "backups":
                    save_service.BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
                    folder = save_service.BACKUPS_DIR
                elif target == "save":
                    save_dir = str(body.get("saveDir") or "")
                    if save_dir:
                        folder = Path(save_dir).resolve()
                    else:
                        saves = save_service.discover_saves()
                        folder = Path(saves[0]["dir"]) if saves else save_service.BACKUPS_DIR
                else:
                    raise ValueError("Invalid folder target.")
                if not folder.is_dir():
                    raise ValueError("Folder not found.")
                os.startfile(str(folder))  # noqa: S606
                self._send_json(200, {"ok": True, "path": str(folder)})
                return

            self._send_json(404, {"error": f"Endpoint not found: {path}"})
        except RuntimeError as exc:
            msg = str(exc)
            status = 409 if "Close the game" in msg else 500
            self._send_json(status, {"error": msg})
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
        except Exception as exc:
            self._send_json(500, {"error": str(exc)})

    def _handle_proxy_image(self, url: str) -> None:
        if not url or not url.startswith("https://cdn.gtafits.com/"):
            self._send_json(400, {"error": "Image URL is not allowed."})
            return

        with IMAGE_CACHE_LOCK:
            cached = IMAGE_CACHE.get(url)
        if cached:
            self._send_bytes(200, cached[0], cached[1], "public, max-age=86400")
            return

        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": USER_AGENT,
                "Referer": "https://gtafits.com/",
                "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = resp.read()
                ctype = resp.headers.get("Content-Type") or "image/jpeg"
                if not ctype.startswith("image/"):
                    self._send_json(400, {"error": "Response is not an image."})
                    return
                with IMAGE_CACHE_LOCK:
                    if len(IMAGE_CACHE) >= MAX_IMAGE_CACHE:
                        IMAGE_CACHE.pop(next(iter(IMAGE_CACHE)))
                    IMAGE_CACHE[url] = (data, ctype)
                self._send_bytes(200, data, ctype, "public, max-age=86400")
        except urllib.error.HTTPError as exc:
            self._send_json(exc.code, {"error": f"HTTP {exc.code} error fetching image."})
        except Exception as exc:
            self._send_json(502, {"error": f"Failed to fetch image: {exc}"})

    def _serve_static(self, req_path: str) -> None:
        if not FRONTEND_DIST.is_dir():
            self._send_bytes(
                503,
                b"<h1>GTA Fits Studio</h1><p>Frontend is not built yet. Run <code>npm install && npm run build</code> inside <code>frontend/</code>.</p>",
                "text/html; charset=utf-8",
            )
            return

        rel = req_path.lstrip("/") or "index.html"
        target = (FRONTEND_DIST / rel).resolve()
        dist_root = FRONTEND_DIST.resolve()
        if dist_root not in target.parents and target != dist_root:
            self._send_json(403, {"error": "Access denied."})
            return

        if not target.is_file():
            target = FRONTEND_DIST / "index.html"

        ctype, _ = mimetypes.guess_type(str(target))
        if not ctype:
            ctype = "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype = f"{ctype}; charset=utf-8"
        cache = "public, max-age=31536000, immutable" if "/assets/" in req_path else "no-cache"
        self._send_bytes(200, target.read_bytes(), ctype, cache)


class LocalHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = os.name != "nt"


def main() -> None:
    parser = argparse.ArgumentParser(description="GTA Fits Studio local server")
    parser.add_argument("--port", type=int, default=18420)
    args = parser.parse_args()

    save_service._ensure_dirs()
    server = LocalHTTPServer(("127.0.0.1", args.port), AppHandler)
    print(f"GTA Fits Studio listening on http://127.0.0.1:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
