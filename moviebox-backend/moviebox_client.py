import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any, Dict, List, Optional
from urllib.parse import urlsplit

from fastapi import HTTPException

try:
    from curl_cffi import requests as cr
except ImportError:
    cr = None
    import httpx

SECRET_KEY_DEFAULT_B64 = "NzZpUmwwN3MweFNOOWpxbUVXQXQ3OUVCSlp1bElRSXNWNjRGWnIyTw=="
SECRET_KEY_ALT_B64 = "WHFuMm5uTzQxL0w5Mm8xaXVYaFNMSFRiWHZZNFo1Wlo2Mm04bVNMQQ=="
MODERN_USER_AGENT = "com.community.mbox.in/50020130 (Linux; U; Android 14; en_IN; Pixel 8; Build/UD1A.230803.041; Cronet/145.0.7582.0)"
NATIVE_API_BASE = "https://api3.aoneroom.com"
BOOTSTRAP_HOST = "https://apig.inmoviebox.com"
BOOTSTRAP_URL = f"{BOOTSTRAP_HOST}/wefeed-mobile-bff/tab/ranking-list?tabId=0&categoryType=4516404531735022304&page=1&perPage=1"


def _b64decode(s: str) -> bytes:
    s = s.replace("-", "+").replace("_", "/")
    s += "=" * (-len(s) % 4)
    return base64.b64decode(s)


def _get_secret_bytes(use_alt_key: bool = False) -> bytes:
    outer = SECRET_KEY_ALT_B64 if use_alt_key else SECRET_KEY_DEFAULT_B64
    inner = _b64decode(outer).decode("utf-8")
    return _b64decode(inner)


def _md5_hex(data: bytes) -> str:
    return hashlib.md5(data).hexdigest()


def _generate_x_client_token(timestamp: int) -> str:
    ts_str = str(timestamp)
    return f"{ts_str},{_md5_hex(ts_str[::-1].encode('utf-8'))}"


def _generate_client_info(device_id: str) -> str:
    return json.dumps(
        {
            "package_name": "com.community.mbox.in",
            "version_name": "4.0.03.0920.03",
            "version_code": 50020130,
            "os": "android",
            "os_version": "14",
            "device_id": device_id,
            "install_store": "official",
            "gaid": "1b2212c1-dadf-43c3-a0c8-bd6ce48ae22d",
            "brand": "Google",
            "model": "Pixel 8",
            "system_language": "en",
            "net": "NETWORK_WIFI",
            "region": "IN",
            "timezone": "Asia/Calcutta",
            "sp_code": "",
        },
        separators=(",", ":"),
    )


def _build_canonical_string(
    method: str,
    accept: Optional[str],
    content_type: Optional[str],
    url: str,
    body: Optional[str],
    timestamp: int,
) -> str:
    parsed = urlsplit(url)
    path = parsed.path or "/"
    if parsed.query:
        pairs = []
        for segment in parsed.query.split("&"):
            if not segment:
                continue
            pieces = segment.split("=", 1)
            pairs.append((pieces[0], pieces[1] if len(pieces) > 1 else ""))
        pairs.sort(key=lambda kv: kv[0])
        canonical_url = f"{path}?{'&'.join(f'{k}={v}' for k, v in pairs)}"
    else:
        canonical_url = path

    body_bytes = body.encode("utf-8") if body is not None else None
    if body_bytes:
        body_length = str(len(body_bytes))
        body_hash = _md5_hex(body_bytes[:102400])
    else:
        body_length = ""
        body_hash = ""

    return "\n".join(
        [
            method.upper(),
            accept or "",
            content_type or "",
            body_length,
            str(timestamp),
            body_hash,
            canonical_url,
        ]
    )


def _generate_signature(
    method: str,
    accept: Optional[str],
    content_type: Optional[str],
    url: str,
    body: Optional[str],
    timestamp: int,
    use_alt_key: bool = False,
) -> str:
    canonical = _build_canonical_string(method, accept, content_type, url, body, timestamp)
    digest = hmac.new(_get_secret_bytes(use_alt_key), canonical.encode("utf-8"), hashlib.md5).digest()
    return f"{timestamp}|2|{base64.b64encode(digest).decode('ascii')}"


def _build_auth_headers(
    method: str,
    url: str,
    body: Optional[str] = None,
    token: Optional[str] = None,
    device_id: Optional[str] = None,
) -> Dict[str, str]:
    ts = int(time.time() * 1000)
    dev_id = device_id or secrets.token_hex(16)
    accept = "application/json"
    content_type = "application/json"
    headers = {
        "user-agent": MODERN_USER_AGENT,
        "accept": accept,
        "content-type": content_type,
        "connection": "keep-alive",
        "x-client-token": _generate_x_client_token(ts),
        "x-tr-signature": _generate_signature(method, accept, content_type, url, body, ts),
        "x-client-info": _generate_client_info(dev_id),
        "x-client-status": "0",
    }
    if token:
        headers["authorization"] = f"Bearer {token}"
    return headers


class MovieBoxEngine:
    _instance = None

    def __init__(self) -> None:
        self.device_id = secrets.token_hex(16)
        self.bearer_token: Optional[str] = None
        if cr:
            self.session = cr.Session(impersonate="chrome120")
        else:
            self.session = httpx.Client(timeout=10, follow_redirects=True)

    @classmethod
    def get_instance(cls) -> "MovieBoxEngine":
        if cls._instance is None:
            cls._instance = MovieBoxEngine()
        return cls._instance

    def bootstrap_token(self, force: bool = False, timeout: float = 10.0) -> str:
        if self.bearer_token and not force:
            return self.bearer_token
        headers = _build_auth_headers("GET", BOOTSTRAP_URL, device_id=self.device_id)
        resp = self.session.get(BOOTSTRAP_URL, headers=headers, timeout=timeout)
        x_user = resp.headers.get("x-user")
        if not x_user:
            raise HTTPException(status_code=502, detail="Failed to initialize MovieBox session")
        token = json.loads(x_user).get("token")
        if not token:
            raise HTTPException(status_code=502, detail="Empty MovieBox token response")
        self.bearer_token = token
        return token

    def api_request(
        self,
        method: str,
        path_or_url: str,
        body_dict: Optional[Dict[str, Any]] = None,
        retry_auth: bool = True,
        timeout: float = 10.0,
    ) -> Dict[str, Any]:
        full_url = (
            path_or_url
            if path_or_url.startswith("http://") or path_or_url.startswith("https://")
            else f"{NATIVE_API_BASE}{path_or_url}"
        )
        if not self.bearer_token:
            self.bootstrap_token(timeout=timeout)
        body_str = json.dumps(body_dict, separators=(",", ":")) if body_dict is not None else None
        headers = _build_auth_headers(
            method=method,
            url=full_url,
            body=body_str,
            token=self.bearer_token,
            device_id=self.device_id,
        )
        data_bytes = body_str.encode("utf-8") if body_str is not None else None
        if method.upper() == "POST":
            resp = self.session.post(full_url, headers=headers, data=data_bytes, timeout=timeout)
        else:
            resp = self.session.get(full_url, headers=headers, timeout=timeout)
        if resp.status_code in (401, 441) and retry_auth:
            self.bootstrap_token(force=True, timeout=timeout)
            return self.api_request(method, path_or_url, body_dict, retry_auth=False, timeout=timeout)
        if resp.status_code != 200:
            raise HTTPException(status_code=resp.status_code if resp.status_code in (403, 407, 429) else 502, detail=f"MovieBox upstream HTTP {resp.status_code}")
        return resp.json()

    def search(self, query: str, page: int = 1, per_page: int = 20, timeout: float = 10.0) -> List[Dict[str, Any]]:
        payload = {"keyword": query, "page": page, "perPage": per_page}
        data = self.api_request("POST", "/wefeed-mobile-bff/subject-api/search", body_dict=payload, timeout=timeout).get("data", {})
        raw_items = data.get("items", []) or data.get("list", [])
        results: List[Dict[str, Any]] = []
        for item in raw_items:
            sub = item.get("subject", item)
            results.append(
                {
                    "subject_id": str(sub.get("subjectId")),
                    "title": sub.get("title"),
                    "type": "Movie" if sub.get("subjectType") == 1 else "Series",
                    "subject_type": sub.get("subjectType"),
                    "release_date": sub.get("releaseDate"),
                    "imdb_rating": sub.get("imdbRatingValue"),
                    "cover": sub.get("cover", {}).get("url") if isinstance(sub.get("cover"), dict) else None,
                    "detail_path": sub.get("detailPath"),
                }
            )
        return results

    def get_episodes(self, subject_id: str, timeout: float = 10.0) -> List[Dict[str, Any]]:
        res = self.api_request("GET", f"/wefeed-mobile-bff/subject-api/season-info?subjectId={subject_id}", timeout=timeout)
        seasons = res.get("data", {}).get("seasons", [])
        return [
            {
                "season": s.get("se", 1),
                "episode_count": s.get("maxEp", 1),
                "resolutions": s.get("resolutions", []),
            }
            for s in seasons
        ]

    def get_streams(
        self,
        subject_id: str,
        season: int = 0,
        episode: int = 0,
        detail_path: Optional[str] = None,
        timeout: float = 10.0,
    ) -> List[Dict[str, Any]]:
        native_data = self.api_request(
            "GET",
            f"/wefeed-mobile-bff/subject-api/play-info?subjectId={subject_id}&se={season}&ep={episode}",
            timeout=timeout,
        ).get("data", {})

        streams: List[Dict[str, Any]] = []
        seen = set()
        for st in native_data.get("streams", []):
            raw_url = st.get("url")
            if (
                not raw_url
                or "b164fbfb4347792950bdfbfb563d39d9" in raw_url
                or "80da52722ee7de7a4303290af6783424" in raw_url
                or raw_url in seen
            ):
                continue
            duration_sec = int(st.get("duration") or 0)
            size_bytes = int(st.get("size") or 0)
            if (0 < duration_sec <= 60) or (0 < size_bytes < 2 * 1024 * 1024):
                continue
            seen.add(raw_url)
            res_str = str(st.get("resolutions", ""))
            quality_val = 0
            for q in (2160, 1440, 1080, 720, 480, 360, 240):
                if str(q) in res_str:
                    quality_val = q
                    break
            streams.append(
                {
                    "source": "Mobile Native CDN",
                    "format": "DASH" if ".mpd" in raw_url else st.get("format", "MP4"),
                    "quality": f"{quality_val}p" if quality_val else (res_str or "Default"),
                    "quality_value": quality_val,
                    "url": raw_url,
                    "codec": st.get("codecName"),
                    "duration_sec": st.get("duration"),
                }
            )
        streams.sort(key=lambda s: s["quality_value"], reverse=True)
        return streams

    def get_subtitles(
        self,
        subject_id: str,
        stream_id: Optional[str] = None,
        season: int = 0,
        episode: int = 0,
        timeout: float = 10.0,
    ) -> List[Dict[str, Any]]:
        subs: List[Dict[str, Any]] = []
        seen_urls = set()

        if not stream_id:
            try:
                raw_streams = (
                    self.api_request(
                        "GET",
                        f"/wefeed-mobile-bff/subject-api/play-info?subjectId={subject_id}&se={season}&ep={episode}",
                        timeout=timeout,
                    )
                    .get("data", {})
                    .get("streams", [])
                )
                if raw_streams and raw_streams[0].get("id"):
                    stream_id = str(raw_streams[0]["id"])
            except Exception:
                pass

        def _add_sub(item: Dict[str, Any]) -> None:
            u = item.get("url")
            if u and u not in seen_urls:
                seen_urls.add(u)
                subs.append(
                    {
                        "id": str(item.get("id", "")),
                        "language": item.get("lanName") or item.get("language") or "English",
                        "code": item.get("lan", "en"),
                        "url": u,
                    }
                )

        if stream_id:
            try:
                data = self.api_request(
                    "GET",
                    f"/wefeed-mobile-bff/subject-api/get-stream-captions?subjectId={subject_id}&streamId={stream_id}",
                    timeout=timeout,
                ).get("data", {})
                captions = data if isinstance(data, list) else data.get("extCaptions") or data.get("captions") or []
                for s in captions:
                    if isinstance(s, dict):
                        _add_sub(s)
            except Exception:
                pass

        try:
            res_id = stream_id or "0"
            data = self.api_request(
                "GET",
                f"/wefeed-mobile-bff/subject-api/get-ext-captions?subjectId={subject_id}&resourceId={res_id}&episode={episode}",
                timeout=timeout,
            ).get("data", {})
            ext = data if isinstance(data, list) else data.get("extCaptions") or data.get("captions") or []
            for s in ext:
                if isinstance(s, dict):
                    _add_sub(s)
        except Exception:
            pass

        return subs
