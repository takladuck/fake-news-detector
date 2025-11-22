from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, HttpUrl
from typing import Optional, List, Dict
import google.generativeai as genai
import os
from dotenv import load_dotenv
import re
from urllib.parse import urlparse
import httpx
from bs4 import BeautifulSoup
import json
import hashlib
from datetime import datetime, timedelta

app = FastAPI(title="Fake News Detector API")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

# Load .env from this directory (if present) so local development can use backend/.env
_env_path = os.path.join(os.path.dirname(__file__), ".env")
load_dotenv(dotenv_path=_env_path)

# Initialize Gemini - ensure API key exists
_gemini_key = os.environ.get("GEMINI_API_KEY")
if not _gemini_key:
    print("Error: environment variable GEMINI_API_KEY is not set.")
    print(f"This service will also look for a .env file in {os.path.dirname(__file__)}")
    print("Set it for cmd.exe with: set GEMINI_API_KEY=your_key")
    print("Or in PowerShell: $env:GEMINI_API_KEY='your_key'")
    raise SystemExit(1)

genai.configure(api_key=_gemini_key)
model = genai.GenerativeModel('gemini-2.5-flash')

# Simple in-memory cache (in production, use Redis)
analysis_cache = {}
CACHE_DURATION = timedelta(hours=24)

class AnalysisRequest(BaseModel):
    content: str
    input_type: str  # "url" or "text"

class Claim(BaseModel):
    text: str
    verified: bool
    confidence: float

class AnalysisResult(BaseModel):
    credibilityScore: int
    biasScore: int
    category: str
    claims: List[Claim]
    emotionalTriggers: List[str]
    sourceReputation: int
    factCheckResults: int
    writingQuality: int
    recommendations: List[str]
    similarArticles: List[Dict]
    analysisMethod: str  # NEW: Shows how credibility was calculated

# Emotional trigger words - expanded list
EMOTIONAL_TRIGGERS = [
    "BREAKING", "SHOCKING", "URGENT", "UNBELIEVABLE", "AMAZING",
    "You won't believe", "MUST SEE", "BOMBSHELL", "INCREDIBLE",
    "REVEALED", "EXPOSED", "SCANDAL", "OUTRAGEOUS", "TERRIFYING",
    "STUNNING", "EXCLUSIVE", "ALERT", "WARNING", "CONFIRMED",
    "DEVELOPING", "JUST IN", "CRITICAL", "EMERGENCY"
]

def get_cache_key(content: str) -> str:
    """Generate cache key from content"""
    return hashlib.md5(content.encode()).hexdigest()

def get_from_cache(key: str) -> Optional[Dict]:
    """Get cached result if not expired"""
    if key in analysis_cache:
        cached_data = analysis_cache[key]
        if datetime.now() - cached_data['timestamp'] < CACHE_DURATION:
            return cached_data['result']
        else:
            del analysis_cache[key]
    return None

def save_to_cache(key: str, result: Dict):
    """Save result to cache"""
    analysis_cache[key] = {
        'result': result,
        'timestamp': datetime.now()
    }

async def fetch_article_content(url: str) -> str:
    """Fetch article content from URL with better error handling"""
    try:
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
        
        async with httpx.AsyncClient() as client:
            response = await client.get(url, timeout=15.0, follow_redirects=True, headers=headers)
            response.raise_for_status()
            
            soup = BeautifulSoup(response.text, 'html.parser')
            
            # Remove unwanted elements
            for element in soup(["script", "style", "nav", "footer", "aside", "iframe", "noscript"]):
                element.decompose()
            
            # Try to find main content area
            main_content = None
            for selector in ['article', 'main', '[role="main"]', '.article-content', '.post-content']:
                main_content = soup.select_one(selector)
                if main_content:
                    break
            
            if main_content:
                text = main_content.get_text(separator='\n', strip=True)
            else:
                text = soup.get_text(separator='\n', strip=True)
            
            # Get title
            title = soup.find('title')
            title_text = title.get_text() if title else ""
            
            # Clean up text
            lines = [line.strip() for line in text.split('\n') if line.strip()]
            text = '\n'.join(lines)
            
            return f"{title_text}\n\n{text}"
            
    except httpx.TimeoutException:
        raise HTTPException(status_code=408, detail="Request timeout - website took too long to respond")
    except httpx.HTTPError as e:
        raise HTTPException(status_code=400, detail=f"Failed to fetch URL: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error processing URL: {str(e)}")

async def analyze_source_with_ai(url: str) -> int:
    """
    Use AI to analyze source credibility instead of hardcoded list.
    This is MUCH better than the hardcoded dictionary!
    """
    try:
        domain = urlparse(url).netloc.replace('www.', '')
        
        # Use Gemini to evaluate the source
        prompt = f"""Analyze the credibility of this news source domain: {domain}

Consider:
1. Reputation in journalism
2. Fact-checking record
3. Editorial standards
4. Ownership and transparency
5. Awards and recognition
6. History of corrections/retractions

Provide a credibility score from 0-100 where:
- 90-100: Highly credible (Reuters, AP, BBC, Nature, Science)
- 70-89: Generally credible (Major newspapers, established media)
- 50-69: Mixed credibility (Opinion-heavy sites, newer outlets)
- 30-49: Low credibility (Known for sensationalism)
- 0-29: Not credible (Known fake news sites, satire without disclaimer)

Respond with ONLY a JSON object:
{{
  "score": <number 0-100>,
  "reason": "<brief explanation>",
  "category": "<category name>"
}}"""

        response = model.generate_content(prompt)
        result = extract_json_from_response(response.text)
        
        score = result.get('score', 50)
        # Ensure score is in valid range
        return max(0, min(100, int(score)))
        
    except Exception as e:
        print(f"Error analyzing source with AI: {e}")
        # Fallback to neutral score
        return 50

def detect_emotional_triggers(text: str) -> List[str]:
    """Detect emotional manipulation triggers"""
    found = []
    text_upper = text.upper()
    
    for trigger in EMOTIONAL_TRIGGERS:
        if trigger in text_upper:
            if trigger not in found:  # Avoid duplicates
                found.append(trigger)
    
    return found

def extract_json_from_response(text: str) -> dict:
    """Extract JSON from Gemini response, handling markdown code blocks"""
    try:
        # Try to find JSON in markdown code blocks
        if "```json" in text:
            start = text.find("```json") + 7
            end = text.find("```", start)
            json_str = text[start:end].strip()
        elif "```" in text:
            start = text.find("```") + 3
            end = text.find("```", start)
            json_str = text[start:end].strip()
        else:
            # Try to find JSON object directly
            start = text.find('{')
            end = text.rfind('}') + 1
            if start != -1 and end > start:
                json_str = text[start:end]
            else:
                json_str = text.strip()
        
        # Remove any leading/trailing whitespace and parse
        return json.loads(json_str)
        
    except json.JSONDecodeError as e:
        print(f"JSON decode error: {e}")
        print(f"Attempted to parse: {json_str[:200] if 'json_str' in locals() else text[:200]}")
        # Return default structure
        return {
            "credibility_score": 50,
            "bias_score": 0,
            "claims": [],
            "writing_quality": 60,
            "recommendations": ["Unable to parse full analysis - please try again"]
        }

async def analyze_with_gemini(text: str, source_context: str = "") -> Dict:
    """Analyze text using Gemini API with improved prompt"""
    
    # Limit text length to avoid token limits
    text_sample = text[:6000] if len(text) > 6000 else text
    
    prompt = f"""You are an expert fact-checker and media analyst. Analyze this article for credibility, bias, and misinformation.

{source_context}

Article Text:
{text_sample}

Provide a detailed analysis in valid JSON format (respond with ONLY the JSON object, no additional text):

{{
  "credibility_score": <number 0-100>,
  "bias_score": <number -100 to 100>,
  "claims": [
    {{
      "text": "<factual claim from article>",
      "verified": <true/false>,
      "confidence": <0.0-1.0>
    }}
  ],
  "writing_quality": <number 0-100>,
  "recommendations": [
    "<specific recommendation>"
  ],
  "red_flags": [
    "<any suspicious elements found>"
  ]
}}

Guidelines:
- credibility_score: Overall trustworthiness considering evidence, logic, sources cited
- bias_score: Political lean (-100=far left, 0=center, +100=far right)
- claims: Extract 3-5 key factual claims that can be fact-checked
- writing_quality: Grammar, structure, professionalism, proper sourcing
- recommendations: 3-4 actionable suggestions for readers
- red_flags: List any suspicious patterns (anonymous sources only, no sources cited, logical fallacies, etc.)

Respond with ONLY the JSON object."""

    try:
        response = model.generate_content(prompt)
        response_text = response.text
        
        # Extract and parse JSON
        analysis = extract_json_from_response(response_text)
        
        # Validate required keys
        if "credibility_score" not in analysis:
            analysis["credibility_score"] = 50
        if "bias_score" not in analysis:
            analysis["bias_score"] = 0
        if "claims" not in analysis or not isinstance(analysis["claims"], list):
            analysis["claims"] = []
        if "writing_quality" not in analysis:
            analysis["writing_quality"] = 60
        if "recommendations" not in analysis or not isinstance(analysis["recommendations"], list):
            analysis["recommendations"] = ["Analysis incomplete - please try again"]
        
        return analysis
        
    except Exception as e:
        print(f"Gemini API error: {e}")
        return {
            "credibility_score": 50,
            "bias_score": 0,
            "claims": [],
            "writing_quality": 60,
            "recommendations": ["API error occurred - please try again"],
            "red_flags": ["Analysis could not be completed"]
        }

@app.get("/")
async def root():
    return {
        "message": "Fake News Detector API", 
        "status": "running",
        "ai_model": "Google Gemini 1.5 Flash",
        "version": "2.0",
        "features": [
            "AI-powered source credibility analysis",
            "Dynamic emotional trigger detection",
            "Caching for improved performance",
            "Enhanced error handling"
        ]
    }

@app.get("/health")
async def health():
    return {
        "status": "healthy", 
        "model": "gemini-2.5-flash",
        "cache_size": len(analysis_cache),
        "uptime": "running"
    }

@app.post("/analyze", response_model=AnalysisResult)
async def analyze_article(request: AnalysisRequest):
    """Main endpoint to analyze article - IMPROVED VERSION"""
    
    try:
        # Basic validation
        if len(request.content.strip()) < 50:
            raise HTTPException(
                status_code=400, 
                detail="Text too short for meaningful analysis (minimum 50 characters)"
            )
        
        # Check cache first (for URLs)
        cache_key = get_cache_key(request.content)
        cached_result = get_from_cache(cache_key)
        if cached_result:
            print("Returning cached result")
            return AnalysisResult(**cached_result)
        
        # Get content
        if request.input_type == "url":
            text = await fetch_article_content(request.content)
            # Use AI to analyze source credibility (NOT hardcoded!)
            source_reputation = await analyze_source_with_ai(request.content)
            source_context = f"Source URL: {request.content}"
        else:
            text = request.content
            source_reputation = 50  # Unknown source for text input
            source_context = "Source: User-provided text (source unknown)"
        
        # Validate text length
        if len(text.strip()) < 100:
            raise HTTPException(
                status_code=400,
                detail="Article content too short or could not extract meaningful text"
            )
        
        # Detect emotional triggers
        emotional_triggers = detect_emotional_triggers(text)
        
        # Analyze with Gemini
        gemini_analysis = await analyze_with_gemini(text, source_context)
        
        # Extract claims with better validation
        claims = []
        if "claims" in gemini_analysis and isinstance(gemini_analysis["claims"], list):
            for claim_data in gemini_analysis.get("claims", [])[:5]:
                if isinstance(claim_data, dict) and "text" in claim_data:
                    claims.append(Claim(
                        text=claim_data.get("text", "No claim text")[:500],  # Limit length
                        verified=claim_data.get("verified", False),
                        confidence=float(min(max(claim_data.get("confidence", 0.5), 0.0), 1.0))
                    ))
        
        # Add default claim if none extracted
        if not claims:
            claims.append(Claim(
                text="Could not extract specific verifiable claims from this article",
                verified=False,
                confidence=0.3
            ))
        
        # Calculate final credibility score with weighted factors
        ai_credibility = int(gemini_analysis.get("credibility_score", 50))
        writing_quality = int(gemini_analysis.get("writing_quality", 60))
        
        # More sophisticated scoring
        credibility_score = int(
            (ai_credibility * 0.5) +           # AI assessment (50%)
            (source_reputation * 0.25) +       # Source quality (25%)
            (writing_quality * 0.15) +         # Writing (15%)
            (max(0, 100 - len(emotional_triggers) * 10) * 0.10)  # Emotional manipulation penalty (10%)
        )
        
        # Ensure bounds
        credibility_score = max(0, min(100, credibility_score))
        
        # Determine category
        if credibility_score >= 70:
            category = "Credible"
        elif credibility_score >= 40:
            category = "Questionable"
        else:
            category = "Not Credible"
        
        # Build comprehensive recommendations
        recommendations = list(gemini_analysis.get("recommendations", []))[:3]
        
        # Add contextual recommendations
        if len(emotional_triggers) > 3:
            recommendations.insert(0, 
                f"⚠️ High emotional manipulation detected ({len(emotional_triggers)} triggers) - approach with extreme skepticism"
            )
        elif len(emotional_triggers) > 0:
            recommendations.insert(0,
                f"Note: {len(emotional_triggers)} emotional trigger(s) detected - verify claims independently"
            )
        
        if source_reputation < 50:
            recommendations.append(
                "Unknown or low-reputation source - cross-reference with established news outlets"
            )
        
        if ai_credibility < 40:
            recommendations.append(
                "Low AI credibility score - fact-check all claims before sharing"
            )
        
        # Add red flags to recommendations if present
        red_flags = gemini_analysis.get("red_flags", [])
        if red_flags:
            recommendations.append(f"⚠️ Red flags detected: {', '.join(red_flags[:2])}")
        
        # Limit recommendations
        recommendations = recommendations[:6]
        
        # Create analysis method description
        analysis_method = f"AI Analysis ({ai_credibility}%) + Source Reputation ({source_reputation}%) + Writing Quality ({writing_quality}%)"
        if len(emotional_triggers) > 0:
            analysis_method += f" - Emotional Penalty ({len(emotional_triggers)} triggers)"
        
        # Mock similar articles (in production, use News API)
        similar_articles = [
            {"title": "Related Coverage Available", "source": "Check Reuters, AP", "bias": "Center"},
            {"title": "Cross-reference Recommended", "source": "Multiple sources", "bias": "Various"}
        ]
        
        result_dict = {
            "credibilityScore": credibility_score,
            "biasScore": int(gemini_analysis.get("bias_score", 0)),
            "category": category,
            "claims": claims,
            "emotionalTriggers": emotional_triggers,
            "sourceReputation": source_reputation,
            "factCheckResults": len([c for c in claims if c.verified]),
            "writingQuality": writing_quality,
            "recommendations": recommendations,
            "similarArticles": similar_articles,
            "analysisMethod": analysis_method
        }
        
        # Cache the result
        save_to_cache(cache_key, result_dict)
        
        return AnalysisResult(**result_dict)
        
    except HTTPException:
        raise
    except Exception as e:
        print(f"Error in analyze_article: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(
            status_code=500, 
            detail=f"Analysis failed: {str(e)}"
        )

@app.get("/stats")
async def get_stats():
    """Get API statistics"""
    return {
        "cache_entries": len(analysis_cache),
        "emotional_triggers_count": len(EMOTIONAL_TRIGGERS),
        "api_version": "2.0"
    }

@app.delete("/cache")
async def clear_cache():
    """Clear analysis cache (useful for testing)"""
    analysis_cache.clear()
    return {"message": "Cache cleared", "status": "success"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)