"""A small, polite HTTP client built on the standard library.

Both data sources ask scrapers to behave:
- Liquipedia: at most 1 request per 2 seconds, gzip, a User-Agent with contact
  info, and one re-used connection (https://liquipedia.net/api-terms-of-use).
- deadlock-api.com: no hard limit on cached match files, but we still pace requests.

Using `http.client` directly lets us keep one connection open (keep-alive),
which `urllib.request.urlopen` does not do.
"""

from __future__ import annotations

import gzip
import http.client
import json
import os
import time
import zlib
from pathlib import Path
from urllib.parse import urlencode

PROJECT_DIR = Path(__file__).resolve().parents[1]


def load_contact() -> str:
    """Read the contact used in the User-Agent from the environment or `.env`."""
    contact = os.environ.get("SCRAPER_CONTACT")
    env_file = PROJECT_DIR / ".env"
    if not contact and env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            key, _, value = line.partition("=")
            if key.strip() == "SCRAPER_CONTACT":
                contact = value.strip().strip('"')
    if not contact:
        raise SystemExit(
            "Set SCRAPER_CONTACT in dlns_win_predictor/.env (see .env.example). "
            "Liquipedia requires contact info in the User-Agent."
        )
    return contact


def user_agent() -> str:
    return f"DLNS-WinPredictor/0.1 (https://hackathon.dlns.gg; {load_contact()})"


class HttpError(RuntimeError):
    def __init__(self, status: int, body: str):
        super().__init__(f"HTTP {status}: {body[:200]}")
        self.status = status


class PoliteClient:
    """Keeps one HTTPS connection per host and waits `min_interval_s` between requests."""

    def __init__(self, host: str, min_interval_s: float, timeout_s: float = 60, max_retries: int = 4):
        self.host = host
        self.min_interval_s = min_interval_s
        self.timeout_s = timeout_s
        self.max_retries = max_retries
        self.headers = {"User-Agent": user_agent(), "Accept-Encoding": "gzip"}
        self._conn: http.client.HTTPSConnection | None = None
        self._last_request = 0.0

    def _connection(self) -> http.client.HTTPSConnection:
        if self._conn is None:
            self._conn = http.client.HTTPSConnection(self.host, timeout=self.timeout_s)
        return self._conn

    def _reset(self) -> None:
        if self._conn is not None:
            self._conn.close()
        self._conn = None

    def _wait_turn(self) -> None:
        wait = self.min_interval_s - (time.monotonic() - self._last_request)
        if wait > 0:
            time.sleep(wait)
        self._last_request = time.monotonic()

    def get_bytes(self, path: str, params: dict | None = None) -> bytes:
        url = path + ("?" + urlencode(params) if params else "")
        for attempt in range(self.max_retries + 1):
            self._wait_turn()
            try:
                conn = self._connection()
                conn.request("GET", url, headers=self.headers)
                resp = conn.getresponse()
                body = resp.read()
            except (http.client.HTTPException, OSError):
                self._reset()
                if attempt == self.max_retries:
                    raise
                time.sleep(2 ** attempt * 5)
                continue

            encoding = (resp.getheader("Content-Encoding") or "").lower()
            if encoding == "gzip":
                body = gzip.decompress(body)
            elif encoding == "deflate":
                body = zlib.decompress(body)

            if resp.status == 200:
                return body
            if resp.status in (429, 500, 502, 503, 504) and attempt < self.max_retries:
                retry_after = resp.getheader("Retry-After")
                time.sleep(float(retry_after) if retry_after and retry_after.isdigit() else 2 ** attempt * 10)
                continue
            raise HttpError(resp.status, body.decode("utf-8", "replace"))
        raise RuntimeError("unreachable")

    def get_json(self, path: str, params: dict | None = None):
        return json.loads(self.get_bytes(path, params))
