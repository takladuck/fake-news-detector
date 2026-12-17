"""Deterministic NLP linguistic forensics, SSRF-safe URL scraping, and verification link builders."""

import ipaddress
import re
import socket
from typing import Dict, List, Optional, Tuple
from urllib.parse import quote_plus, urlparse

from bs4 import BeautifulSoup
from fastapi import HTTPException
import httpx

from schemas import Entity, LinguisticMetrics, SourceMetadata, TriggerMatch, VerificationLink

TRIGGER_CATALOG: Dict[str, List[str]] = {
    "Urgency": [
        "BREAKING",
        "BREAKING NEWS",
        "URGENT",
        "JUST IN",
        "ALERT",
        "WARNING",
        "EMERGENCY",
        "DEVELOPING",
        "CRITICAL",
        "IMMINENT",
    ],
    "Sensationalism": [
        "SHOCKING",
        "UNBELIEVABLE",
        "INCREDIBLE",
        "AMAZING",
        "STUNNING",
        "BOMBSHELL",
        "OUTRAGEOUS",
        "TERRIFYING",
        "YOU WON'T BELIEVE",
        "MUST SEE",
        "UNPRECEDENTED",
        "DISASTER",
    ],
    "Conspiracy Framing": [
        "MAINSTREAM MEDIA",
        "HIDING THE TRUTH",
        "COVER UP",
        "COVER-UP",
        "THEY DON'T WANT YOU TO KNOW",
        "EXPOSED",
        "REVEALED",
        "SCANDAL",
        "DESERVES TO KNOW THE TRUTH",
    ],
    "Anonymous Attribution": [
        "ANONYMOUS INSIDER",
        "SOURCES CLAIM",
        "INSIDERS SAY",
        "MANY ARE SAYING",
        "EXPERTS ARE WARNING",
        "UNCONFIRMED REPORTS",
    ],
}


def _count_syllables(word: str) -> int:
    clean = re.sub(r"[^a-z]", "", word.lower())
    if not clean:
        return 0
    if len(clean) <= 3:
        return 1
    clean = re.sub(r"(?:[^laeiouy]es|ed|[^laeiouy]e)$", "", clean)
    clean = re.sub(r"^y", "", clean)
    groups = re.findall(r"[aeiouy]{1,2}", clean)
    return max(1, len(groups))


def detect_emotional_triggers(text: str) -> Tuple[List[str], List[TriggerMatch]]:
    """Detect emotional manipulation & sensationalism phrases using word-boundary regex."""
    flat_triggers: List[str] = []
    matches: List[TriggerMatch] = []

    for category, phrases in TRIGGER_CATALOG.items():
        for phrase in phrases:
            pattern = re.compile(rf"\b{re.escape(phrase)}\b", re.IGNORECASE)
            hits = pattern.findall(text)
            if hits:
                flat_triggers.append(phrase)
                matches.append(
                    TriggerMatch(
                        phrase=phrase,
                        category=category,
                        count=len(hits),
                    )
                )

    return flat_triggers, matches


def compute_linguistic_metrics(text: str, trigger_count: int = 0) -> LinguisticMetrics:
    """Compute deterministic linguistic, readability, and sensationalism signals."""
    words = re.findall(r"\b[\w'-]+\b", text)
    word_count = len(words)

    raw_sentences = [s.strip() for s in re.split(r"[.!?]+", text) if s.strip()]
    sentence_count = max(1, len(raw_sentences))

    avg_sentence_length = round(word_count / sentence_count, 1) if word_count else 0.0

    lower_words = [w.lower() for w in words]
    lexical_diversity = round(len(set(lower_words)) / word_count, 2) if word_count else 0.0

    syllables = sum(_count_syllables(w) for w in words)
    if word_count > 0:
        flesch = 206.835 - 1.015 * (word_count / sentence_count) - 84.6 * (syllables / word_count)
        flesch = round(max(0.0, min(100.0, flesch)), 1)
    else:
        flesch = 0.0

    alpha_words = [w for w in words if len(w) >= 2 and any(c.isalpha() for c in w)]
    uppercase_words = [w for w in alpha_words if w.isupper()]
    uppercase_ratio = round(len(uppercase_words) / len(alpha_words), 3) if alpha_words else 0.0

    exclamation_count = text.count("!")
    question_count = text.count("?")
    quote_count = len(re.findall(r'"[^"]{8,}"|“[^”]{8,}”', text))
    numeric_data_points = len(re.findall(r"\b\d+(?:[.,]\d+)?%?\b", text))

    # Sensationalism index combines trigger density, exclamation density, and ALL-CAPS shouting
    trigger_score = min(50, trigger_count * 9)
    exclaim_score = min(25, exclamation_count * 6)
    caps_score = min(25, int(uppercase_ratio * 250))
    sensationalism_index = max(0, min(100, trigger_score + exclaim_score + caps_score))

    # Objectivity increases with quotes, numeric evidence, and lower sensationalism
    evidence_bonus = min(20, quote_count * 5 + min(10, numeric_data_points * 2))
    objectivity_score = max(0, min(100, 80 - int(sensationalism_index * 0.7) + evidence_bonus))

    return LinguisticMetrics(
        wordCount=word_count,
        sentenceCount=sentence_count,
        avgSentenceLength=avg_sentence_length,
        lexicalDiversity=lexical_diversity,
        fleschReadingEase=flesch,
        uppercaseRatio=uppercase_ratio,
        exclamationCount=exclamation_count,
        questionCount=question_count,
        quoteCount=quote_count,
        numericDataPoints=numeric_data_points,
        sensationalismIndex=sensationalism_index,
        objectivityScore=objectivity_score,
    )


def validate_public_url(raw_url: str) -> str:
    """Validate URL format and block private/loopback/link-local SSRF targets."""
    url = raw_url.strip()
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise HTTPException(
            status_code=400,
            detail="Invalid URL. Please enter a valid http:// or https:// article URL.",
        )

    hostname = parsed.hostname
    if not hostname:
        raise HTTPException(status_code=400, detail="URL is missing a valid hostname.")

    lowered = hostname.lower()
    if lowered in {"localhost", "127.0.0.1", "::1", "0.0.0.0"} or lowered.endswith(".local"):
        raise HTTPException(status_code=400, detail="Private or local network URLs are not allowed.")

    # Check literal IP first
    try:
        ip_obj = ipaddress.ip_address(hostname)
        if (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_multicast
            or ip_obj.is_reserved
        ):
            raise HTTPException(status_code=400, detail="Private or reserved IP addresses are not allowed.")
    except ValueError:
        # Domain name: resolve and validate resolved IPs (best-effort; allow DNS failures to be caught by httpx)
        try:
            infos = socket.getaddrinfo(hostname, None)
            for info in infos:
                addr = info[4][0]
                ip_obj = ipaddress.ip_address(addr.split("%")[0])
                if (
                    ip_obj.is_private
                    or ip_obj.is_loopback
                    or ip_obj.is_link_local
                    or ip_obj.is_multicast
                    or ip_obj.is_reserved
                ):
                    raise HTTPException(
                        status_code=400,
                        detail="Target domain resolves to a restricted private or metadata IP.",
                    )
        except socket.gaierror:
            pass

    return url


def _extract_meta(soup: BeautifulSoup, *selectors: Tuple[str, str]) -> Optional[str]:
    for attr_name, attr_val in selectors:
        tag = soup.find("meta", attrs={attr_name: attr_val})
        if tag and tag.get("content"):
            val = tag["content"].strip()
            if val:
                return val
    return None


async def fetch_article_content(raw_url: str) -> Tuple[str, SourceMetadata]:
    """Fetch article content and HTML journalism metadata from a public URL."""
    url = validate_public_url(raw_url)
    parsed = urlparse(url)
    domain = (parsed.hostname or parsed.netloc).replace("www.", "")

    try:
        headers = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"
            ),
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
        }

        async with httpx.AsyncClient() as client:
            response = await client.get(url, timeout=15.0, follow_redirects=True, headers=headers)
            response.raise_for_status()

        final_parsed = urlparse(str(response.url))
        final_domain = (final_parsed.hostname or domain).replace("www.", "")
        soup = BeautifulSoup(response.text, "lxml")

        title_tag = soup.find("title")
        og_title = _extract_meta(soup, ("property", "og:title"), ("name", "twitter:title"))
        title_text = og_title or (title_tag.get_text(strip=True) if title_tag else "")

        site_name = _extract_meta(soup, ("property", "og:site_name"), ("name", "application-name"))
        author = _extract_meta(
            soup,
            ("name", "author"),
            ("property", "article:author"),
            ("name", "byl"),
        )
        published_date = _extract_meta(
            soup,
            ("property", "article:published_time"),
            ("name", "publish-date"),
            ("name", "date"),
            ("property", "og:updated_time"),
        )
        canonical_tag = soup.find("link", rel="canonical")
        canonical_url = canonical_tag.get("href") if canonical_tag and canonical_tag.get("href") else str(response.url)

        # Count outbound links inside article container before decomposing
        main_content = None
        for selector in ["article", "main", '[role="main"]', ".article-content", ".post-content"]:
            main_content = soup.select_one(selector)
            if main_content:
                break

        link_scope = main_content if main_content else soup
        outbound_links_count = 0
        for a_tag in link_scope.find_all("a", href=True):
            href = a_tag["href"]
            if href.startswith("http"):
                href_domain = (urlparse(href).hostname or "").replace("www.", "")
                if href_domain and href_domain != final_domain:
                    outbound_links_count += 1

        for element in soup(["script", "style", "nav", "footer", "aside", "iframe", "noscript", "svg"]):
            element.decompose()

        target = main_content if main_content else soup
        text = target.get_text(separator="\n", strip=True)
        lines = [line.strip() for line in text.split("\n") if line.strip()]
        cleaned_text = "\n".join(lines)

        metadata = SourceMetadata(
            domain=final_domain,
            isHttps=final_parsed.scheme == "https",
            siteName=site_name,
            title=title_text[:200] if title_text else None,
            author=author[:120] if author else None,
            publishedDate=published_date[:64] if published_date else None,
            canonicalUrl=canonical_url[:300] if canonical_url else None,
            outboundLinksCount=outbound_links_count,
        )

        full_text = f"{title_text}\n\n{cleaned_text}".strip()
        return full_text, metadata

    except HTTPException:
        raise
    except httpx.TimeoutException:
        raise HTTPException(status_code=408, detail="Request timeout - target website took too long to respond")
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=400, detail=f"Target site returned HTTP {e.response.status_code}")
    except httpx.HTTPError as e:
        raise HTTPException(status_code=400, detail=f"Failed to fetch URL: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error processing URL: {str(e)}")


def build_verification_links(
    text: str,
    entities: List[Entity],
    suggested_queries: List[str],
    title: Optional[str] = None,
) -> List[VerificationLink]:
    """Generate real cross-reference search links for independent fact-checking."""
    if suggested_queries:
        primary_query = suggested_queries[0]
    elif title:
        primary_query = title[:100]
    elif entities:
        primary_query = " ".join(e.name for e in entities[:3])
    else:
        words = re.findall(r"\b[A-Za-z0-9]{4,}\b", text)
        primary_query = " ".join(words[:6]) or "fact check"

    encoded = quote_plus(primary_query[:120])
    secondary_query = suggested_queries[1] if len(suggested_queries) > 1 else primary_query
    encoded_secondary = quote_plus(secondary_query[:120])

    return [
        VerificationLink(
            label="Google Fact Check Explorer",
            provider="Google Fact Check",
            url=f"https://toolbox.google.com/factcheck/explorer/search/{encoded};hl=en",
            query=primary_query[:120],
        ),
        VerificationLink(
            label="Reuters Coverage Search",
            provider="Reuters",
            url=f"https://www.reuters.com/site-search/?query={encoded}",
            query=primary_query[:120],
        ),
        VerificationLink(
            label="AP News Verification",
            provider="Associated Press",
            url=f"https://apnews.com/search?q={encoded_secondary}",
            query=secondary_query[:120],
        ),
        VerificationLink(
            label="Snopes Fact Check Search",
            provider="Snopes",
            url=f"https://www.snopes.com/?s={encoded_secondary}",
            query=secondary_query[:120],
        ),
    ]
