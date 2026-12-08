"""Serve local asset files with Content-Type derived from Asset.extension or magic bytes.

PlanarAlly stores assets by SHA-1 hash without a file extension. Stock static
serving therefore labels videos as application/octet-stream, which breaks
HTMLVideoElement playback. This handler restores a usable MIME type.
"""

from __future__ import annotations

import mimetypes
from pathlib import Path

from aiohttp import web

from ...db.models.asset import Asset
from ...storage.local import LocalStorageBackend

_EXT_TYPES = {
    "webm": "video/webm",
    "mp4": "video/mp4",
    "m4v": "video/mp4",
    "mov": "video/quicktime",
    "ogv": "video/ogg",
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "webp": "image/webp",
    "gif": "image/gif",
    "svg": "image/svg+xml",
}


def _sniff_content_type(path: Path) -> str | None:
    try:
        with open(path, "rb") as handle:
            head = handle.read(16)
    except OSError:
        return None
    if head.startswith(b"\x1a\x45\xdf\xa3"):
        return "video/webm"
    if len(head) >= 8 and head[4:8] == b"ftyp":
        return "video/mp4"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if head[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if head.startswith(b"RIFF") and head[8:12] == b"WEBP":
        return "image/webp"
    return None


def _content_type_for(path: Path, file_hash: str | None) -> str:
    if file_hash:
        asset = Asset.get_or_none(Asset.file_hash == file_hash)
        if asset and asset.extension:
            mapped = _EXT_TYPES.get(asset.extension.lower().lstrip("."))
            if mapped:
                return mapped
            guessed, _ = mimetypes.guess_type(f"file.{asset.extension}")
            if guessed:
                return guessed
    sniffed = _sniff_content_type(path)
    if sniffed:
        return sniffed
    guessed, _ = mimetypes.guess_type(path.name)
    return guessed or "application/octet-stream"


def register_asset_routes(app: web.Application, storage: LocalStorageBackend, subpath: str) -> None:
    assets_dir = storage.assets_dir.resolve()

    async def serve_asset(request: web.Request) -> web.StreamResponse:
        rel = request.match_info["path"]
        # Disallow path escape.
        candidate = (assets_dir / rel).resolve()
        if not str(candidate).startswith(str(assets_dir)) or not candidate.is_file():
            raise web.HTTPNotFound()

        file_hash = None
        parts = Path(rel).parts
        if len(parts) >= 3:
            name = parts[-1]
            # Hash file or hash.thumb.webp
            file_hash = name.split(".", 1)[0]

        headers = {"Content-Type": _content_type_for(candidate, file_hash)}
        return web.FileResponse(candidate, headers=headers)

    app.router.add_get(f"{subpath}/static/assets/{{path:.+}}", serve_asset)
