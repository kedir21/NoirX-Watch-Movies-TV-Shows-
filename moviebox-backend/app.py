import ipaddress
import os
import re
import socket
import time
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

import httpx
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse

from moviebox_client import MovieBoxEngine

ALLOWED_ORIGINS_RAW = os.getenv("ALLOWED_ORIGINS", "")
ALLOWED_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in ALLOWED_ORIGINS_RAW.split(",")
    if origin.strip()
]

UPSTREAM_TIMEOUT_SEC = float(os.getenv("MOVIEBOX_TIMEOUT_SEC", "10"))
STREAM_PROBE_TIMEOUT_SEC = float(os.getenv("MOVIEBOX_PROBE_TIMEOUT_SEC", "5"))
CACHE_TTL_SEC = int(os.getenv("MOVIEBOX_CACHE_TTL_SEC", "600"))
CIRCUIT_COOLDOWN_SEC = int(os.getenv("MOVIEBOX_CIRCUIT_COOLDOWN_SEC", "60"))

ALLOWED_SUBTITLE_HOST_SUFFIXES = (
    ".hakunaymatata.com",
    ".aoneroom.com",
)

app = FastAPI(
    title="NoirX MovieBox Adapter API",
    description="Hardened MovieBox adapter backend for NoirX (deployable on Railway/Render/Fly.io).",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS if ALLOWED_ORIGINS else ["*"],
    allow_credentials=False,
    allow_methods=["GET", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)

engine = MovieBoxEngine.get_instance()

_cache: Dict[str, Tuple[float, Any]] = {}
_circuit_open_until: float = 0.0
_circuit_reason: Optional[str] = None


def _cache_get(key: str) -> Optional[Any]:
    entry = _cache.get(key)
    if not entry:
        return None
    expires_at, value = entry
    if time.monotonic() > expires_at:
        _cache.pop(key, None)
        return None
    return value


def _cache_set(key: str, value: Any, ttl: int = CACHE_TTL_SEC) -> None:
    if len(_cache) > 400:
        now = time.monotonic()
        expired = [k for k, (exp, _) in _cache.items() if now > exp]
        for k in expired:
            _cache.pop(k, None)
        if len(_cache) > 400:
            _cache.clear()
    _cache[key] = (time.monotonic() + ttl, value)


def _mark_unavailable(reason: str) -> None:
    global _circuit_open_until, _circuit_reason
    _circuit_open_until = time.monotonic() + CIRCUIT_COOLDOWN_SEC
    _circuit_reason = reason


def _is_circuit_open() -> Tuple[bool, Optional[str]]:
    if time.monotonic() < _circuit_open_until:
        return True, _circuit_reason
    return False, None


def _normalize_title(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9\s]", " ", (text or "").lower().replace("&", " and "))
    return re.sub(r"\s+", " ", cleaned).strip()


def _extract_year(date_str: Optional[str]) -> Optional[int]:
    if not date_str:
        return None
    m = re.match(r"^(\d{4})", str(date_str).strip())
    return int(m.group(1)) if m else None


def _score_candidate(
    item: Dict[str, Any],
    media_type: str,
    title: str,
    original_title: Optional[str],
    year: Optional[int],
) -> float:
    expected_subject_type = 2 if media_type == "tv" else 1
    if item.get("subject_type") != expected_subject_type:
        return -1000.0

    cand_norm = _normalize_title(item.get("title") or "")
    if not cand_norm:
        return -1000.0

    target_norms = [_normalize_title(title)]
    if original_title:
        orig_norm = _normalize_title(original_title)
        if orig_norm and orig_norm not in target_norms:
            target_norms.append(orig_norm)

    best_title_score = 0.0
    for target in target_norms:
        if not target:
            continue
        if cand_norm == target:
            best_title_score = max(best_title_score, 100.0)
        elif cand_norm.startswith(target + " ") or target.startswith(cand_norm + " "):
            best_title_score = max(best_title_score, 55.0)
        else:
            t_words = set(target.split())
            c_words = set(cand_norm.split())
            if t_words and c_words:
                overlap = len(t_words & c_words) / len(t_words | c_words)
                best_title_score = max(best_title_score, overlap * 70.0)

    if best_title_score < 50.0:
        return -500.0

    cand_year = _extract_year(item.get("release_date"))
    year_score = 0.0
    if year and cand_year:
        diff = abs(year - cand_year)
        if diff == 0:
            year_score = 40.0
        elif diff == 1:
            year_score = 20.0
        elif diff <= 2:
            year_score = -15.0
        else:
            return -500.0

    return best_title_score + year_score


def _is_safe_public_https_url(raw_url: str, allowed_suffixes: Optional[Tuple[str, ...]] = None) -> bool:
    try:
        parsed = urlparse(raw_url)
    except Exception:
        return False
    if parsed.scheme != "https":
        return False
    host = (parsed.hostname or "").lower()
    if not host or host in ("localhost", "127.0.0.1", "::1", "0.0.0.0"):
        return False
    if allowed_suffixes and not any(host.endswith(suffix) or host == suffix.lstrip(".") for suffix in allowed_suffixes):
        return False
    try:
        ip = ipaddress.ip_address(host)
        return not (ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast)
    except ValueError:
        try:
            infos = socket.getaddrinfo(host, None)
            if not infos:
                return False
            for info in infos:
                ip = ipaddress.ip_address(info[4][0])
                if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                    return False
            return True
        except Exception:
            return False


def _check_direct_stream_playable(url: str) -> bool:
    if not _is_safe_public_https_url(url):
        return False
    try:
        with httpx.Client(timeout=STREAM_PROBE_TIMEOUT_SEC, follow_redirects=True) as client:
            resp = client.get(
                url,
                headers={"User-Agent": "Mozilla/5.0", "Range": "bytes=0-1"},
            )
            if resp.status_code in (200, 206):
                ct = (resp.headers.get("content-type") or "").lower()
                return "video/" in ct or "octet-stream" in ct or ct == ""
            return False
    except Exception:
        return False


def _convert_srt_to_vtt(srt_text: str) -> str:
    cleaned = srt_text.replace("\r\n", "\n").replace("\r", "\n").lstrip("\ufeff").strip()
    if cleaned.startswith("WEBVTT"):
        return cleaned + "\n"
    converted = re.sub(
        r"(\d{2}:\d{2}:\d{2}),(\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}),(\d{3})",
        r"\1.\2 --> \3.\4",
        cleaned,
    )
    return f"WEBVTT\n\n{converted}\n"


@app.get("/health")
def health():
    is_open, reason = _is_circuit_open()
    return {
        "status": "degraded" if is_open else "ok",
        "provider": "MovieBox",
        "available": not is_open,
        "reason": reason,
    }


@app.get("/search")
def search(q: str = Query(..., min_length=1), page: int = 1, per_page: int = 20):
    is_open, reason = _is_circuit_open()
    if is_open:
        raise HTTPException(status_code=503, detail=reason or "MovieBox temporarily unavailable")
    cache_key = f"search:{q.lower()}:{page}:{per_page}"
    cached = _cache_get(cache_key)
    if cached is not None:
        return cached
    try:
        results = engine.search(q, page=page, per_page=per_page, timeout=UPSTREAM_TIMEOUT_SEC)
        payload = {"query": q, "page": page, "results": results}
        _cache_set(cache_key, payload)
        return payload
    except HTTPException as exc:
        if exc.status_code in (401, 403, 407, 429, 502):
            _mark_unavailable(exc.detail)
        raise
    except Exception as exc:
        _mark_unavailable(str(exc))
        raise HTTPException(status_code=502, detail="MovieBox upstream search unavailable") from exc


@app.get("/episodes/{subject_id}")
def get_episodes(subject_id: str):
    is_open, reason = _is_circuit_open()
    if is_open:
        raise HTTPException(status_code=503, detail=reason or "MovieBox temporarily unavailable")
    cache_key = f"episodes:{subject_id}"
    cached = _cache_get(cache_key)
    if cached is not None:
        return cached
    try:
        seasons = engine.get_episodes(subject_id, timeout=UPSTREAM_TIMEOUT_SEC)
        payload = {"subject_id": subject_id, "seasons": seasons}
        _cache_set(cache_key, payload)
        return payload
    except HTTPException as exc:
        if exc.status_code in (401, 403, 407, 429, 502):
            _mark_unavailable(exc.detail)
        raise
    except Exception as exc:
        _mark_unavailable(str(exc))
        raise HTTPException(status_code=502, detail="MovieBox upstream episodes unavailable") from exc


@app.get("/api/stream/{subject_id}")
def get_streams(subject_id: str, se: int = 0, ep: int = 0, detail_path: Optional[str] = None):
    is_open, reason = _is_circuit_open()
    if is_open:
        raise HTTPException(status_code=503, detail=reason or "MovieBox temporarily unavailable")
    try:
        streams = engine.get_streams(
            subject_id,
            season=se,
            episode=ep,
            detail_path=detail_path,
            timeout=UPSTREAM_TIMEOUT_SEC,
        )
        return {
            "subject_id": subject_id,
            "season": se,
            "episode": ep,
            "count": len(streams),
            "streams": streams,
        }
    except HTTPException as exc:
        if exc.status_code in (401, 403, 407, 429, 502):
            _mark_unavailable(exc.detail)
        raise
    except Exception as exc:
        _mark_unavailable(str(exc))
        raise HTTPException(status_code=502, detail="MovieBox stream resolution failed") from exc


@app.get("/api/stream/{subject_id}/captions")
def get_captions(subject_id: str, se: int = 0, ep: int = 0, stream_id: Optional[str] = None):
    is_open, reason = _is_circuit_open()
    if is_open:
        raise HTTPException(status_code=503, detail=reason or "MovieBox temporarily unavailable")
    try:
        subs = engine.get_subtitles(
            subject_id,
            stream_id=stream_id,
            season=se,
            episode=ep,
            timeout=UPSTREAM_TIMEOUT_SEC,
        )
        return {
            "subject_id": subject_id,
            "season": se,
            "episode": ep,
            "count": len(subs),
            "captions": subs,
        }
    except HTTPException as exc:
        if exc.status_code in (401, 403, 407, 429, 502):
            _mark_unavailable(exc.detail)
        raise
    except Exception as exc:
        _mark_unavailable(str(exc))
        raise HTTPException(status_code=502, detail="MovieBox captions fetch failed") from exc


@app.get("/api/moviebox/subtitle", response_class=PlainTextResponse)
def convert_subtitle(url: str = Query(..., min_length=10)):
    if not _is_safe_public_https_url(url, ALLOWED_SUBTITLE_HOST_SUFFIXES):
        raise HTTPException(status_code=400, detail="Unsupported subtitle host")
    try:
        with httpx.Client(timeout=UPSTREAM_TIMEOUT_SEC, follow_redirects=False) as client:
            resp = client.get(url, headers={"User-Agent": "Mozilla/5.0"})
            if resp.status_code != 200:
                raise HTTPException(status_code=404, detail="Subtitle unavailable")
            vtt = _convert_srt_to_vtt(resp.text)
            return PlainTextResponse(content=vtt, media_type="text/vtt; charset=utf-8")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Failed to fetch subtitle") from exc


@app.get("/api/moviebox/resolve")
def resolve_media(
    mediaType: str = Query(..., pattern="^(movie|tv)$"),
    title: str = Query(..., min_length=1),
    originalTitle: Optional[str] = None,
    year: Optional[int] = None,
    season: int = 1,
    episode: int = 1,
):
    is_open, reason = _is_circuit_open()
    if is_open:
        return {
            "provider": "MovieBox",
            "success": False,
            "unavailable": True,
            "error": reason or "MovieBox is currently unavailable.",
            "sources": [],
        }

    search_cache_key = f"match:{mediaType}:{title.lower()}:{year or ''}"
    matched = _cache_get(search_cache_key)

    if matched is None:
        try:
            candidates = engine.search(title, page=1, per_page=20, timeout=UPSTREAM_TIMEOUT_SEC)
        except HTTPException as exc:
            _mark_unavailable(exc.detail)
            return {
                "provider": "MovieBox",
                "success": False,
                "unavailable": True,
                "error": f"MovieBox upstream blocked or unavailable ({exc.detail}).",
                "sources": [],
            }
        except Exception:
            _mark_unavailable("MovieBox search request timed out or failed.")
            return {
                "provider": "MovieBox",
                "success": False,
                "unavailable": True,
                "error": "MovieBox upstream request failed.",
                "sources": [],
            }

        best_item = None
        best_score = -1.0
        for item in candidates:
            score = _score_candidate(item, mediaType, title, originalTitle, year)
            if score > best_score:
                best_score = score
                best_item = item

        if not best_item or best_score < 60.0:
            return {
                "provider": "MovieBox",
                "success": False,
                "unavailable": False,
                "error": f"No confident MovieBox match found for '{title}'.",
                "sources": [],
            }
        matched = best_item
        _cache_set(search_cache_key, matched)

    subject_id = str(matched["subject_id"])
    se = max(1, season) if mediaType == "tv" else 0
    ep = max(1, episode) if mediaType == "tv" else 0

    if mediaType == "tv":
        ep_cache_key = f"episodes:{subject_id}"
        seasons = _cache_get(ep_cache_key)
        if seasons is None:
            try:
                seasons = engine.get_episodes(subject_id, timeout=UPSTREAM_TIMEOUT_SEC)
                _cache_set(ep_cache_key, seasons)
            except Exception as exc:
                return {
                    "provider": "MovieBox",
                    "success": False,
                    "unavailable": True,
                    "error": f"Unable to verify TV season/episode availability ({exc}).",
                    "sources": [],
                }
        season_info = next((s for s in seasons if int(s.get("season", 0)) == se), None)
        if not season_info or ep > int(season_info.get("episode_count", 0)):
            return {
                "provider": "MovieBox",
                "success": False,
                "unavailable": False,
                "error": f"Season {se} Episode {ep} is not available on MovieBox.",
                "sources": [],
            }

    try:
        raw_streams = engine.get_streams(
            subject_id,
            season=se,
            episode=ep,
            detail_path=matched.get("detail_path"),
            timeout=UPSTREAM_TIMEOUT_SEC,
        )
    except HTTPException as exc:
        _mark_unavailable(exc.detail)
        return {
            "provider": "MovieBox",
            "success": False,
            "unavailable": True,
            "error": f"MovieBox stream lookup failed ({exc.detail}).",
            "sources": [],
        }

    playable_streams = []
    for st in raw_streams:
        fmt = str(st.get("format") or "").lower()
        url = str(st.get("url") or "")
        if not url or fmt == "dash":
            continue
        if _check_direct_stream_playable(url):
            playable_streams.append(
                {
                    "quality": st.get("quality") or "1080p",
                    "format": "mp4",
                    "url": url,
                }
            )

    if not playable_streams:
        return {
            "provider": "MovieBox",
            "success": False,
            "unavailable": True,
            "error": "MovieBox returned no browser-playable authorized streams for this title.",
            "sources": [],
        }

    subtitles: List[Dict[str, str]] = []
    try:
        raw_subs = engine.get_subtitles(subject_id, season=se, episode=ep, timeout=UPSTREAM_TIMEOUT_SEC)
        for sub in raw_subs[:25]:
            sub_url = str(sub.get("url") or "")
            if sub_url and _is_safe_public_https_url(sub_url, ALLOWED_SUBTITLE_HOST_SUFFIXES):
                subtitles.append(
                    {
                        "language": str(sub.get("language") or "English"),
                        "code": str(sub.get("code") or "en"),
                        "format": "srt",
                        "url": sub_url,
                    }
                )
    except Exception:
        subtitles = []

    sources = [
        {
            "quality": s["quality"],
            "format": s["format"],
            "url": s["url"],
            "subtitles": subtitles,
        }
        for s in playable_streams
    ]

    return {
        "provider": "MovieBox",
        "success": True,
        "unavailable": False,
        "matched": {
            "subject_id": subject_id,
            "title": matched.get("title"),
            "release_date": matched.get("release_date"),
            "type": matched.get("type"),
        },
        "sources": sources,
    }
