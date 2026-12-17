"""Thread-safe bounded LRU + TTL cache for analysis results."""

from collections import OrderedDict
from datetime import datetime, timedelta, timezone
import hashlib
import threading
from typing import Dict, Optional


class AnalysisCache:
    """In-memory LRU cache with TTL expiration and hit/miss telemetry."""

    def __init__(self, max_size: int = 256, ttl_hours: int = 24) -> None:
        self._max_size = max(1, max_size)
        self._ttl = timedelta(hours=max(1, ttl_hours))
        self._store: OrderedDict[str, Dict] = OrderedDict()
        self._lock = threading.Lock()
        self.hits = 0
        self.misses = 0

    @staticmethod
    def build_key(content: str, input_type: str, analysis_depth: str) -> str:
        normalized = f"{input_type}:{analysis_depth}:{content.strip()}"
        return hashlib.sha256(normalized.encode("utf-8")).hexdigest()

    def get(self, key: str) -> Optional[Dict]:
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                self.misses += 1
                return None

            if datetime.now(timezone.utc) - entry["timestamp"] >= self._ttl:
                del self._store[key]
                self.misses += 1
                return None

            self._store.move_to_end(key)
            self.hits += 1
            return entry["result"]

    def set(self, key: str, result: Dict) -> None:
        with self._lock:
            if key in self._store:
                self._store.move_to_end(key)
            self._store[key] = {
                "result": result,
                "timestamp": datetime.now(timezone.utc),
            }
            while len(self._store) > self._max_size:
                self._store.popitem(last=False)

    def clear(self) -> int:
        with self._lock:
            count = len(self._store)
            self._store.clear()
            return count

    def stats(self) -> Dict:
        with self._lock:
            total = self.hits + self.misses
            hit_rate = round((self.hits / total) * 100, 1) if total > 0 else 0.0
            return {
                "entries": len(self._store),
                "max_size": self._max_size,
                "ttl_hours": int(self._ttl.total_seconds() // 3600),
                "hits": self.hits,
                "misses": self.misses,
                "hit_rate_percent": hit_rate,
            }
