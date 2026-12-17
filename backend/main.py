"""FastAPI entrypoint for the AI Fake News Detector powered by Gemini 4 Hydrogen."""

import asyncio
from contextlib import asynccontextmanager
import os
import time
from typing import Dict, List
import uuid

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

from cache import AnalysisCache
from forensics import (
    TRIGGER_CATALOG,
    build_verification_links,
    compute_linguistic_metrics,
    detect_emotional_triggers,
    fetch_article_content,
)
from gemini_client import (
    analyze_source_with_ai,
    analyze_with_gemini,
    get_gemini_api_key,
    get_gemini_model,
)
from schemas import (
    AnalysisRequest,
    AnalysisResult,
    Claim,
    Entity,
    SentimentAnalysis,
    SourceMetadata,
    Telemetry,
)

_CACHE_MAX_SIZE = int(os.environ.get("CACHE_MAX_SIZE", "256"))
_CACHE_TTL_HOURS = int(os.environ.get("CACHE_TTL_HOURS", "24"))
analysis_cache = AnalysisCache(max_size=_CACHE_MAX_SIZE, ttl_hours=_CACHE_TTL_HOURS)

_metrics = {
    "total_analyses": 0,
    "total_latency_ms": 0,
}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if not get_gemini_api_key():
        print("WARNING: GEMINI_API_KEY is not set. Live /analyze requests will return fallback diagnostics.")
    else:
        print(f"Initialized Fake News Detector API with model={get_gemini_model()}")
    yield


app = FastAPI(
    title="Fake News Detector API",
    version="3.0.0",
    description="Multi-stage NLP forensics, claim decomposition, and bias detection powered by Gemini 4 Hydrogen.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
    max_age=600,
)


@app.middleware("http")
async def add_telemetry_headers(request: Request, call_next):
    request_id = str(uuid.uuid4())[:8]
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = int((time.perf_counter() - start) * 1000)
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Process-Time-Ms"] = str(elapsed_ms)
    return response


def _clamp(value: int, low: int, high: int) -> int:
    return max(low, min(high, value))


def _derive_bias_label(score: int, ai_label: str) -> str:
    if ai_label in {"Far Left", "Left-Center", "Center", "Right-Center", "Far Right"}:
        return ai_label
    if score <= -60:
        return "Far Left"
    if score <= -20:
        return "Left-Center"
    if score >= 60:
        return "Far Right"
    if score >= 20:
        return "Right-Center"
    return "Center"


@app.get("/")
async def root():
    return {
        "message": "Fake News Detector API",
        "status": "running",
        "ai_model": "Google Gemini 4 Hydrogen",
        "model_id": get_gemini_model(),
        "version": "3.0.0",
        "features": [
            "Gemini 4 Hydrogen structured JSON & tunable thinking",
            "Concurrent URL metadata extraction & domain reputation scoring",
            "Deterministic linguistic & readability forensics",
            "Named entity recognition & claim decomposition",
            "SSRF-protected URL fetcher",
            "Bounded LRU+TTL response cache",
        ],
    }


@app.get("/health")
async def health():
    cache_stats = analysis_cache.stats()
    return {
        "status": "healthy",
        "model": get_gemini_model(),
        "api_key_configured": bool(get_gemini_api_key()),
        "cache_size": cache_stats["entries"],
        "cache_hit_rate": cache_stats["hit_rate_percent"],
        "uptime": "running",
    }


@app.post("/analyze", response_model=AnalysisResult)
async def analyze_article(request: AnalysisRequest):
    """Run multi-stage misinformation, bias, claim, and linguistic forensic analysis."""
    req_start = time.perf_counter()

    content = request.content.strip()
    if request.input_type == "text" and len(content) < 50:
        raise HTTPException(
            status_code=400,
            detail="Text too short for meaningful analysis (minimum 50 characters)",
        )
    if request.input_type == "url" and len(content) < 8:
        raise HTTPException(status_code=400, detail="Please provide a valid article URL")

    cache_key = AnalysisCache.build_key(content, request.input_type, request.analysis_depth)
    if not request.bypass_cache:
        cached = analysis_cache.get(cache_key)
        if cached:
            result_copy = dict(cached)
            if isinstance(result_copy.get("telemetry"), dict):
                result_copy["telemetry"] = {
                    **result_copy["telemetry"],
                    "cacheHit": True,
                    "totalMs": max(1, int((time.perf_counter() - req_start) * 1000)),
                }
            return AnalysisResult(**result_copy)

    scrape_ms = 0
    source_metadata = None
    source_reputation = 50
    source_reason = "User-supplied raw text (origin domain unknown)"
    source_category = "Direct Text"

    if request.input_type == "url":
        scrape_start = time.perf_counter()
        text, source_metadata = await fetch_article_content(content)
        scrape_ms = int((time.perf_counter() - scrape_start) * 1000)
        source_context = (
            f"Source URL: {content} | Domain: {source_metadata.domain} | "
            f"Author: {source_metadata.author or 'Unknown'} | Published: {source_metadata.publishedDate or 'Unknown'}"
        )
    else:
        text = content
        source_context = "Source: User-provided text (source domain unknown)"

    if len(text.strip()) < 80:
        raise HTTPException(
            status_code=400,
            detail="Article content too short or could not extract meaningful journalistic text",
        )

    # Deterministic linguistic & manipulation forensics
    forensics_start = time.perf_counter()
    emotional_triggers, trigger_details = detect_emotional_triggers(text)
    linguistic_metrics = compute_linguistic_metrics(text, trigger_count=len(emotional_triggers))
    forensics_ms = int((time.perf_counter() - forensics_start) * 1000)

    # Concurrent Gemini 4 Hydrogen calls for URL mode
    llm_start = time.perf_counter()
    if request.input_type == "url" and source_metadata is not None:
        source_task = analyze_source_with_ai(content, domain_hint=source_metadata.domain)
        article_task = analyze_with_gemini(text, source_context, analysis_depth=request.analysis_depth)
        source_info, gemini_analysis = await asyncio.gather(source_task, article_task)
        source_reputation = source_info["score"]
        source_reason = source_info["reason"]
        source_category = source_info["category"]
        source_metadata = SourceMetadata(
            **{
                **source_metadata.model_dump(),
                "reputationReason": source_reason,
                "sourceCategory": source_category,
            }
        )
    else:
        gemini_analysis = await analyze_with_gemini(text, source_context, analysis_depth=request.analysis_depth)
    llm_ms = int((time.perf_counter() - llm_start) * 1000)

    # Normalize claims
    claims: List[Claim] = []
    valid_statuses = {"Supported", "Unverified", "Disputed", "Misleading"}
    for raw_claim in gemini_analysis.get("claims", [])[:6]:
        if isinstance(raw_claim, dict) and raw_claim.get("text"):
            verified = bool(raw_claim.get("verified", False))
            raw_status = str(raw_claim.get("status", "Supported" if verified else "Unverified"))
            status = raw_status if raw_status in valid_statuses else ("Supported" if verified else "Unverified")
            try:
                conf = float(raw_claim.get("confidence", 0.5))
            except (TypeError, ValueError):
                conf = 0.5
            claims.append(
                Claim(
                    text=str(raw_claim["text"])[:500],
                    verified=verified,
                    status=status,
                    confidence=round(max(0.0, min(1.0, conf)), 2),
                    rationale=str(raw_claim.get("rationale", ""))[:300],
                )
            )

    if not claims:
        claims.append(
            Claim(
                text="No specific verifiable factual claims could be isolated from this excerpt.",
                verified=False,
                status="Unverified",
                confidence=0.3,
                rationale="Insufficient concrete factual assertions for automated verification.",
            )
        )

    # Normalize entities
    valid_entity_types = {"Person", "Organization", "Location", "Policy/Event", "Statistic", "Other"}
    entities: List[Entity] = []
    for raw_entity in gemini_analysis.get("entities", [])[:8]:
        if isinstance(raw_entity, dict) and raw_entity.get("name"):
            etype = str(raw_entity.get("type", "Other"))
            if etype not in valid_entity_types:
                etype = "Other"
            entities.append(
                Entity(
                    name=str(raw_entity["name"])[:80],
                    type=etype,
                    context=str(raw_entity.get("context", ""))[:140],
                )
            )

    # Normalize sentiment
    raw_sent = gemini_analysis.get("sentiment") or {}
    polarity = str(raw_sent.get("polarity", "Neutral"))
    if polarity not in {"Positive", "Neutral", "Negative", "Mixed"}:
        polarity = "Neutral"
    try:
        sent_score = max(-1.0, min(1.0, float(raw_sent.get("score", 0.0))))
    except (TypeError, ValueError):
        sent_score = 0.0
    sentiment = SentimentAnalysis(
        polarity=polarity,
        score=round(sent_score, 2),
        tone=str(raw_sent.get("tone", "Analytical"))[:40],
    )

    ai_credibility = _clamp(int(gemini_analysis.get("credibility_score", 50)), 0, 100)
    writing_quality = _clamp(int(gemini_analysis.get("writing_quality", 60)), 0, 100)
    bias_score = _clamp(int(gemini_analysis.get("bias_score", 0)), -100, 100)
    bias_label = _derive_bias_label(bias_score, str(gemini_analysis.get("bias_label", "")))

    # Weighted multi-factor credibility score
    anti_sensationalism = max(0, 100 - linguistic_metrics.sensationalismIndex)
    credibility_score = _clamp(
        int(
            (ai_credibility * 0.50)
            + (source_reputation * 0.25)
            + (writing_quality * 0.15)
            + (anti_sensationalism * 0.10)
        ),
        0,
        100,
    )

    if credibility_score >= 70:
        category = "Credible"
    elif credibility_score >= 40:
        category = "Questionable"
    else:
        category = "Not Credible"

    red_flags = [str(f)[:200] for f in gemini_analysis.get("red_flags", [])[:6] if f]
    recommendations = [str(r)[:240] for r in gemini_analysis.get("recommendations", [])[:4] if r]

    if len(emotional_triggers) >= 3:
        recommendations.insert(
            0,
            f"High sensationalism detected ({len(emotional_triggers)} emotional triggers) — verify primary sources independently.",
        )
    elif emotional_triggers:
        recommendations.insert(
            0,
            f"{len(emotional_triggers)} emotional trigger(s) flagged — inspect framing before sharing.",
        )
    if source_reputation < 50:
        recommendations.append("Unverified or low-reputation source — cross-check with established wire services.")

    recommendations = recommendations[:6]

    suggested_queries = [str(q)[:120] for q in gemini_analysis.get("fact_check_queries", [])[:3] if q]
    verification_links = build_verification_links(
        text=text,
        entities=entities,
        suggested_queries=suggested_queries,
        title=source_metadata.title if source_metadata else None,
    )
    similar_articles: List[Dict] = [
        {"title": link.label, "source": link.provider, "bias": "Reference", "url": link.url}
        for link in verification_links
    ]

    analysis_method = (
        f"Hydrogen AI ({ai_credibility}%) · Source ({source_reputation}%) · "
        f"Writing ({writing_quality}%) · Objectivity ({anti_sensationalism}%)"
    )

    total_ms = max(1, int((time.perf_counter() - req_start) * 1000))
    _metrics["total_analyses"] += 1
    _metrics["total_latency_ms"] += total_ms

    thinking_level = "HIGH" if request.analysis_depth == "deep" else os.environ.get("GEMINI_THINKING_LEVEL", "LOW")

    result = AnalysisResult(
        credibilityScore=credibility_score,
        biasScore=bias_score,
        category=category,
        claims=claims,
        emotionalTriggers=emotional_triggers,
        sourceReputation=source_reputation,
        factCheckResults=sum(1 for c in claims if c.verified),
        writingQuality=writing_quality,
        recommendations=recommendations,
        similarArticles=similar_articles,
        analysisMethod=analysis_method,
        summary=str(gemini_analysis.get("summary", ""))[:500],
        biasLabel=bias_label,
        sentiment=sentiment,
        entities=entities,
        redFlags=red_flags,
        triggerDetails=trigger_details,
        linguisticMetrics=linguistic_metrics,
        sourceMetadata=source_metadata,
        verificationLinks=verification_links,
        telemetry=Telemetry(
            model=get_gemini_model(),
            thinkingLevel=thinking_level,
            cacheHit=False,
            scrapeMs=scrape_ms,
            forensicsMs=forensics_ms,
            llmMs=llm_ms,
            totalMs=total_ms,
            contentHash=cache_key[:12],
        ),
    )

    analysis_cache.set(cache_key, result.model_dump())
    return result


@app.get("/stats")
async def get_stats():
    """Return runtime cache, telemetry, and NLP catalog statistics."""
    cache_stats = analysis_cache.stats()
    total = _metrics["total_analyses"]
    avg_ms = round(_metrics["total_latency_ms"] / total, 1) if total > 0 else 0.0
    trigger_count = sum(len(phrases) for phrases in TRIGGER_CATALOG.values())

    return {
        "api_version": "3.0.0",
        "model": get_gemini_model(),
        "total_analyses": total,
        "avg_latency_ms": avg_ms,
        "emotional_triggers_count": trigger_count,
        "cache_entries": cache_stats["entries"],
        "cache": cache_stats,
    }


@app.delete("/cache")
async def clear_cache():
    """Clear analysis cache."""
    cleared = analysis_cache.clear()
    return {"message": f"Cleared {cleared} cached entries", "status": "success"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
