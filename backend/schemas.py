"""Pydantic schemas for the Fake News Detector API."""

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class AnalysisRequest(BaseModel):
    content: str = Field(..., min_length=1, description="Article URL or raw text to analyze")
    input_type: Literal["url", "text"] = Field(..., description="Input mode: 'url' or 'text'")
    analysis_depth: Literal["fast", "deep"] = Field(
        default="fast",
        description="Gemini 4 Hydrogen reasoning depth: 'fast' (LOW) or 'deep' (HIGH)",
    )
    bypass_cache: bool = Field(
        default=False,
        description="When true, forces fresh analysis instead of returning cached results",
    )


class Claim(BaseModel):
    text: str
    verified: bool
    status: Literal["Supported", "Unverified", "Disputed", "Misleading"] = "Unverified"
    confidence: float = Field(..., ge=0.0, le=1.0)
    rationale: str = ""


class Entity(BaseModel):
    name: str
    type: Literal["Person", "Organization", "Location", "Policy/Event", "Statistic", "Other"] = "Other"
    context: str = ""


class SentimentAnalysis(BaseModel):
    polarity: Literal["Positive", "Neutral", "Negative", "Mixed"] = "Neutral"
    score: float = Field(default=0.0, ge=-1.0, le=1.0)
    tone: str = "Analytical"


class TriggerMatch(BaseModel):
    phrase: str
    category: str
    count: int = 1


class LinguisticMetrics(BaseModel):
    wordCount: int
    sentenceCount: int
    avgSentenceLength: float
    lexicalDiversity: float
    fleschReadingEase: float
    uppercaseRatio: float
    exclamationCount: int
    questionCount: int
    quoteCount: int
    numericDataPoints: int
    sensationalismIndex: int = Field(..., ge=0, le=100)
    objectivityScore: int = Field(..., ge=0, le=100)


class SourceMetadata(BaseModel):
    domain: str
    isHttps: bool = False
    siteName: Optional[str] = None
    title: Optional[str] = None
    author: Optional[str] = None
    publishedDate: Optional[str] = None
    canonicalUrl: Optional[str] = None
    outboundLinksCount: int = 0
    reputationReason: Optional[str] = None
    sourceCategory: Optional[str] = None


class VerificationLink(BaseModel):
    label: str
    provider: str
    url: str
    query: str


class Telemetry(BaseModel):
    model: str
    thinkingLevel: str
    cacheHit: bool
    scrapeMs: int = 0
    forensicsMs: int = 0
    llmMs: int = 0
    totalMs: int = 0
    contentHash: str


class AnalysisResult(BaseModel):
    # Core backwards-compatible fields
    credibilityScore: int = Field(..., ge=0, le=100)
    biasScore: int = Field(..., ge=-100, le=100)
    category: str
    claims: List[Claim]
    emotionalTriggers: List[str]
    sourceReputation: int = Field(..., ge=0, le=100)
    factCheckResults: int
    writingQuality: int = Field(..., ge=0, le=100)
    recommendations: List[str]
    similarArticles: List[Dict]
    analysisMethod: str

    # Extended technical & forensic fields
    summary: str = ""
    biasLabel: str = "Center"
    sentiment: SentimentAnalysis = Field(default_factory=SentimentAnalysis)
    entities: List[Entity] = Field(default_factory=list)
    redFlags: List[str] = Field(default_factory=list)
    triggerDetails: List[TriggerMatch] = Field(default_factory=list)
    linguisticMetrics: Optional[LinguisticMetrics] = None
    sourceMetadata: Optional[SourceMetadata] = None
    verificationLinks: List[VerificationLink] = Field(default_factory=list)
    telemetry: Optional[Telemetry] = None
