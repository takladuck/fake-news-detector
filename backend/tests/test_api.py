"""Tests for Fake News Detector API, linguistic forensics, SSRF guard, and cache."""

import os
import sys
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException
from fastapi.testclient import TestClient
import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from cache import AnalysisCache
from forensics import compute_linguistic_metrics, detect_emotional_triggers, validate_public_url
from gemini_client import extract_json_from_response, get_gemini_model
from main import analysis_cache, app


@pytest.fixture(autouse=True)
def reset_cache():
    analysis_cache.clear()
    yield
    analysis_cache.clear()


def test_default_model_is_hydrogen(monkeypatch):
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    assert get_gemini_model() == "gemini-4-hydrogen"


def test_ssrf_guard_blocks_private_and_local_targets():
    for bad_url in [
        "file:///etc/passwd",
        "http://localhost:8000/health",
        "http://127.0.0.1/admin",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5/internal",
        "https://192.168.1.1/router",
    ]:
        with pytest.raises(HTTPException) as exc:
            validate_public_url(bad_url)
        assert exc.value.status_code == 400


def test_ssrf_guard_allows_public_http_url():
    assert validate_public_url("https://example.com/news/story") == "https://example.com/news/story"


def test_emotional_trigger_and_linguistic_forensics():
    sample = (
        'BREAKING NEWS! SHOCKING economic collapse predicted! '
        '"This is unprecedented," says an anonymous insider. '
        "Experts are warning that 42% of sectors face impact."
    )
    triggers, details = detect_emotional_triggers(sample)
    assert "BREAKING NEWS" in triggers or "BREAKING" in triggers
    assert "SHOCKING" in triggers
    assert any(d.category == "Anonymous Attribution" for d in details)

    metrics = compute_linguistic_metrics(sample, trigger_count=len(triggers))
    assert metrics.wordCount > 15
    assert metrics.exclamationCount == 2
    assert metrics.quoteCount == 1
    assert metrics.numericDataPoints >= 1
    assert metrics.sensationalismIndex > 20


def test_extract_json_handles_fences():
    raw = 'Here is the analysis:\n```json\n{"credibility_score": 82, "bias_score": -5}\n```'
    parsed = extract_json_from_response(raw)
    assert parsed["credibility_score"] == 82
    assert parsed["bias_score"] == -5


def test_cache_lru_eviction():
    cache = AnalysisCache(max_size=2, ttl_hours=24)
    cache.set("k1", {"v": 1})
    cache.set("k2", {"v": 2})
    assert cache.get("k1") == {"v": 1}  # k1 becomes MRU
    cache.set("k3", {"v": 3})  # k2 should be evicted
    assert cache.get("k2") is None
    assert cache.get("k1") == {"v": 1}
    assert cache.get("k3") == {"v": 3}


def test_health_and_stats_endpoints():
    client = TestClient(app)
    health_res = client.get("/health")
    assert health_res.status_code == 200
    body = health_res.json()
    assert body["status"] == "healthy"
    assert body["model"] == "gemini-4-hydrogen"
    assert "X-Request-ID" in health_res.headers
    assert "X-Process-Time-Ms" in health_res.headers

    stats_res = client.get("/stats")
    assert stats_res.status_code == 200
    assert stats_res.json()["api_version"] == "3.0.0"


def test_analyze_text_endpoint_and_cache_hit():
    mocked_llm = {
        "credibility_score": 78,
        "bias_score": -10,
        "bias_label": "Center",
        "summary": "The report cites official central bank statistics and named economists.",
        "sentiment": {"polarity": "Neutral", "score": 0.05, "tone": "Analytical"},
        "claims": [
            {
                "text": "Quarterly inflation slowed to 2.4% according to official CPI data.",
                "verified": True,
                "status": "Supported",
                "confidence": 0.88,
                "rationale": "Matches standard statistical agency reporting structure.",
            }
        ],
        "entities": [
            {"name": "Federal Reserve", "type": "Organization", "context": "Monetary policy source"}
        ],
        "writing_quality": 85,
        "red_flags": [],
        "recommendations": ["Review the primary CPI release table for full context."],
        "fact_check_queries": ["Federal Reserve quarterly CPI 2.4%"],
    }

    sample_text = (
        "According to official CPI data published Tuesday, quarterly inflation eased to 2.4 percent "
        "as energy prices stabilized across regional benchmarks. Economists at the central bank noted "
        "that supply chain throughput improved over the past two quarters."
    )

    client = TestClient(app)
    with patch("main.analyze_with_gemini", new=AsyncMock(return_value=mocked_llm)):
        first = client.post(
            "/analyze",
            json={"content": sample_text, "input_type": "text", "analysis_depth": "fast"},
        )
        assert first.status_code == 200
        data = first.json()
        assert data["category"] == "Credible"
        assert data["telemetry"]["model"] == "gemini-4-hydrogen"
        assert data["telemetry"]["cacheHit"] is False
        assert len(data["entities"]) == 1
        assert len(data["verificationLinks"]) == 4

        # Second request should hit cache
        second = client.post(
            "/analyze",
            json={"content": sample_text, "input_type": "text", "analysis_depth": "fast"},
        )
        assert second.status_code == 200
        assert second.json()["telemetry"]["cacheHit"] is True
