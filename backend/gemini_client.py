"""Async Gemini 4 Hydrogen client supporting google-genai SDK and httpx REST fallback."""

import asyncio
import json
import os
from typing import Any, Dict, Optional
from urllib.parse import urlparse

from dotenv import load_dotenv
import httpx

try:
    from google import genai as google_genai_sdk
    from google.genai import types as google_genai_types
except ImportError:
    google_genai_sdk = None
    google_genai_types = None

_ENV_PATH = os.path.join(os.path.dirname(__file__), ".env")
load_dotenv(dotenv_path=_ENV_PATH)

DEFAULT_MODEL = "gemini-4-hydrogen"
GEMINI_REST_BASE = "https://generativelanguage.googleapis.com/v1beta/models"


def get_gemini_model() -> str:
    return os.environ.get("GEMINI_MODEL", DEFAULT_MODEL).strip() or DEFAULT_MODEL


def get_gemini_api_key() -> Optional[str]:
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    return key or None


def extract_json_from_response(text: str) -> Dict[str, Any]:
    """Extract JSON from Gemini response, handling markdown fences or raw JSON."""
    json_str = text.strip()
    try:
        if "```json" in text:
            start = text.find("```json") + 7
            end = text.find("```", start)
            if end != -1:
                json_str = text[start:end].strip()
        elif "```" in text:
            start = text.find("```") + 3
            end = text.find("```", start)
            if end != -1:
                json_str = text[start:end].strip()
        else:
            start = text.find("{")
            end = text.rfind("}") + 1
            if start != -1 and end > start:
                json_str = text[start:end]

        parsed = json.loads(json_str)
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError as exc:
        print(f"JSON decode error: {exc} | snippet={json_str[:180]}")
        return {}


class GeminiHydrogenClient:
    """Wrapper around Gemini 4 Hydrogen using the same GEMINI_API_KEY."""

    def __init__(self) -> None:
        self._sdk_client = None
        self._sdk_key = None

    def _get_sdk_client(self, api_key: str):
        if google_genai_sdk is None:
            return None
        if self._sdk_client is None or self._sdk_key != api_key:
            self._sdk_client = google_genai_sdk.Client(api_key=api_key)
            self._sdk_key = api_key
        return self._sdk_client

    async def generate_json(
        self,
        prompt: str,
        thinking_level: str = "LOW",
        temperature: float = 0.2,
    ) -> Dict[str, Any]:
        api_key = get_gemini_api_key()
        if not api_key:
            raise RuntimeError("GEMINI_API_KEY is not configured")

        model_name = get_gemini_model()

        # Prefer official google-genai async SDK when available
        client = self._get_sdk_client(api_key)
        if client is not None and google_genai_types is not None:
            try:
                config = google_genai_types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=temperature,
                    thinking_config=google_genai_types.ThinkingConfig(
                        thinking_level=thinking_level,
                    ),
                )
                response = await client.aio.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=config,
                )
                return extract_json_from_response(response.text or "")
            except Exception as sdk_err:
                print(f"google-genai call failed ({sdk_err}); retrying via REST without thinkingConfig if needed")

        # Native async REST call via httpx (works with zero extra SDK upgrades)
        url = f"{GEMINI_REST_BASE}/{model_name}:generateContent"
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        }
        payload: Dict[str, Any] = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "responseMimeType": "application/json",
                "temperature": temperature,
                "thinkingConfig": {"thinkingLevel": thinking_level},
            },
        }

        async with httpx.AsyncClient(timeout=45.0) as http_client:
            resp = await http_client.post(url, headers=headers, json=payload)
            if resp.status_code == 400 and "thinking" in resp.text.lower():
                # Fallback if thinkingConfig isn't accepted on a specific key/endpoint
                payload["generationConfig"].pop("thinkingConfig", None)
                resp = await http_client.post(url, headers=headers, json=payload)

            resp.raise_for_status()
            data = resp.json()

        candidates = data.get("candidates") or []
        if not candidates:
            return {}
        parts = candidates[0].get("content", {}).get("parts", [])
        text_chunks = [p.get("text", "") for p in parts if isinstance(p, dict) and not p.get("thought")]
        combined = "\n".join(text_chunks).strip()
        return extract_json_from_response(combined)


hydrogen_client = GeminiHydrogenClient()


async def analyze_source_with_ai(url: str, domain_hint: str = "") -> Dict[str, Any]:
    """Evaluate domain reputation and journalistic track record using Gemini 4 Hydrogen."""
    try:
        domain = domain_hint or urlparse(url).netloc.replace("www.", "")
        prompt = f"""Evaluate the journalistic credibility and reputation of this domain: {domain}

Consider:
1. Editorial standards, corrections policy, and ownership transparency
2. Fact-checking track record and primary-source reporting
3. Distinction between wire reporting, mainstream analysis, partisan opinion, satire, or known misinformation

Scoring rubric:
- 85-100: High editorial standards (e.g., Reuters, AP, BBC, Nature, established wire/academic sources)
- 68-84: Generally credible mainstream newspapers/broadcasters (note opinion lean if applicable)
- 45-67: Mixed, hyper-partisan, blog, or unverified emerging domain
- 0-44: Satire without disclaimer, sensationalist tabloid, or known misinformation site

Return ONLY a JSON object:
{{
  "score": <integer 0-100>,
  "reason": "<concise 1-sentence justification>",
  "category": "<Wire Service | Mainstream News | Opinion/Partisan | Academic/Gov | Independent/Blog | Tabloid/Low-Credibility | Unknown>"
}}"""
        result = await hydrogen_client.generate_json(prompt, thinking_level="LOW", temperature=0.1)
        score = int(result.get("score", 50))
        return {
            "score": max(0, min(100, score)),
            "reason": str(result.get("reason", "Evaluated via domain intelligence"))[:220],
            "category": str(result.get("category", "Unknown"))[:60],
        }
    except Exception as exc:
        print(f"Error analyzing source with AI: {exc}")
        return {
            "score": 50,
            "reason": "Source reputation unavailable; defaulted to neutral baseline",
            "category": "Unknown",
        }


async def analyze_with_gemini(
    text: str,
    source_context: str = "",
    analysis_depth: str = "fast",
) -> Dict[str, Any]:
    """Run structured claim, entity, sentiment, bias, and credibility analysis via Gemini 4 Hydrogen."""
    text_sample = text[:12000] if len(text) > 12000 else text
    thinking_level = "HIGH" if analysis_depth == "deep" else os.environ.get("GEMINI_THINKING_LEVEL", "LOW")

    prompt = f"""You are a senior investigative fact-checker and computational media analyst.
Analyze the following article or excerpt for factual reliability, framing bias, named entities, and journalistic rigor.

{source_context}

Article Content:
{text_sample}

Return ONLY a valid JSON object matching this exact schema:
{{
  "credibility_score": <integer 0-100>,
  "bias_score": <integer -100 to 100, where -100=far left, 0=neutral/center, 100=far right>,
  "bias_label": "<Far Left | Left-Center | Center | Right-Center | Far Right>",
  "summary": "<2-sentence neutral executive assessment of what the article claims and how well-evidenced it is>",
  "sentiment": {{
    "polarity": "<Positive | Neutral | Negative | Mixed>",
    "score": <float -1.0 to 1.0>,
    "tone": "<1-3 word tone label e.g. Analytical, Alarmist, Speculative, Advocacy>"
  }},
  "claims": [
    {{
      "text": "<concise factual claim extracted from the article>",
      "verified": <boolean>,
      "status": "<Supported | Unverified | Disputed | Misleading>",
      "confidence": <float 0.0 to 1.0>,
      "rationale": "<1-sentence reason why this claim is supported, disputed, or unverified>"
    }}
  ],
  "entities": [
    {{
      "name": "<entity name>",
      "type": "<Person | Organization | Location | Policy/Event | Statistic | Other>",
      "context": "<brief role in the article>"
    }}
  ],
  "writing_quality": <integer 0-100>,
  "red_flags": [
    "<specific methodological or journalistic red flag, if any>"
  ],
  "recommendations": [
    "<actionable verification step for the reader>"
  ],
  "fact_check_queries": [
    "<short web search query to verify the core claims independently>"
  ]
}}

Rules:
- Extract 3 to 5 key factual claims (not vague opinions).
- Extract up to 8 salient named entities.
- Be conservative with `verified: true`: only mark true when the claim is well-established, specific, and supported by credible evidence or named primary sources.
- Provide 3-4 concise, concrete recommendations."""

    try:
        analysis = await hydrogen_client.generate_json(
            prompt,
            thinking_level=thinking_level,
            temperature=0.2,
        )
        if not analysis:
            raise ValueError("Empty JSON response from Gemini")

        analysis.setdefault("credibility_score", 50)
        analysis.setdefault("bias_score", 0)
        analysis.setdefault("bias_label", "Center")
        analysis.setdefault("summary", "")
        analysis.setdefault("sentiment", {"polarity": "Neutral", "score": 0.0, "tone": "Analytical"})
        if not isinstance(analysis.get("claims"), list):
            analysis["claims"] = []
        if not isinstance(analysis.get("entities"), list):
            analysis["entities"] = []
        analysis.setdefault("writing_quality", 60)
        if not isinstance(analysis.get("red_flags"), list):
            analysis["red_flags"] = []
        if not isinstance(analysis.get("recommendations"), list) or not analysis["recommendations"]:
            analysis["recommendations"] = ["Cross-reference core claims with primary wire services."]
        if not isinstance(analysis.get("fact_check_queries"), list):
            analysis["fact_check_queries"] = []
        return analysis

    except Exception as exc:
        print(f"Gemini API error: {exc}")
        return {
            "credibility_score": 50,
            "bias_score": 0,
            "bias_label": "Center",
            "summary": "Automated LLM analysis encountered an error; heuristic signals are still reported below.",
            "sentiment": {"polarity": "Neutral", "score": 0.0, "tone": "Unavailable"},
            "claims": [],
            "entities": [],
            "writing_quality": 60,
            "red_flags": ["Gemini inference failed for this request"],
            "recommendations": ["Retry analysis or verify backend GEMINI_API_KEY configuration."],
            "fact_check_queries": [],
        }
