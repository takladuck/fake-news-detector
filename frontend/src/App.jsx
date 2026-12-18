import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle,
  Copy,
  Download,
  Flag,
  Globe,
  Link2,
  MessageSquare,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Trash2,
} from 'lucide-react';
import AnalysisLoader from './components/AnalysisLoader';
import CredibilityMeter from './components/CredibilityMeter';
import { OFFLINE_SAMPLE_RESULT, SAMPLE_ARTICLES } from './data/samples';
import './App.css';

const API_URL =
  import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:8000');

const HISTORY_STORAGE_KEY = 'fnd_analysis_history_v1';
const THEME_STORAGE_KEY = 'fnd_theme';
const MAX_HISTORY_ITEMS = 6;

export default function FakeNewsDetector() {
  const [input, setInput] = useState('');
  const [inputType, setInputType] = useState('url');
  const [analysisDepth, setAnalysisDepth] = useState('fast');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('claims');
  const [copied, setCopied] = useState(false);
  const [theme, setTheme] = useState(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    }
    return 'light';
  });
  const [backendStatus, setBackendStatus] = useState({
    state: 'checking',
    model: 'gemini-4-hydrogen',
  });
  const [history, setHistory] = useState(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let cancelled = false;
    const checkHealth = async () => {
      try {
        const res = await fetch(`${API_URL}/health`);
        if (!res.ok) throw new Error('Health check failed');
        const data = await res.json();
        if (!cancelled) {
          setBackendStatus({
            state: 'online',
            model: data.model || 'gemini-4-hydrogen',
          });
        }
      } catch {
        if (!cancelled) {
          setBackendStatus((prev) => ({ ...prev, state: 'offline' }));
        }
      }
    };
    checkHealth();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  const wordCount = useMemo(() => {
    const trimmed = input.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }, [input]);

  const persistHistory = (entry) => {
    setHistory((prev) => {
      const filtered = prev.filter((item) => item.id !== entry.id);
      const next = [entry, ...filtered].slice(0, MAX_HISTORY_ITEMS);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const analyzeContent = async ({ bypassCache = false } = {}) => {
    const trimmed = input.trim();
    if (!trimmed) {
      setError('Enter an article URL or paste an excerpt to begin analysis.');
      return;
    }

    setLoading(true);
    setError(null);
    if (!bypassCache) {
      setResult(null);
    }

    try {
      const response = await fetch(`${API_URL}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: trimmed,
          input_type: inputType,
          analysis_depth: analysisDepth,
          bypass_cache: bypassCache,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.detail || `API Error: ${response.status}`);
      }

      setResult(payload);
      setActiveTab('claims');
      setBackendStatus((prev) => ({
        ...prev,
        state: 'online',
        model: payload.telemetry?.model || prev.model,
      }));

      persistHistory({
        id: payload.telemetry?.contentHash || `${Date.now()}`,
        label:
          payload.sourceMetadata?.title ||
          payload.sourceMetadata?.domain ||
          trimmed.slice(0, 48) + (trimmed.length > 48 ? '…' : ''),
        inputType,
        input: trimmed,
        credibilityScore: payload.credibilityScore,
        category: payload.category,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        result: payload,
      });
    } catch (err) {
      console.error('Analysis error:', err);
      setError(
        err.message || `Could not reach the backend at ${API_URL}. Verify the FastAPI server is running.`
      );
    } finally {
      setLoading(false);
    }
  };

  const loadSample = (sample) => {
    setInputType(sample.inputType);
    setInput(sample.content);
    setError(null);
  };

  const loadOfflineDemo = () => {
    const sample = SAMPLE_ARTICLES[0];
    setInputType(sample.inputType);
    setInput(sample.content);
    setError(null);
    setResult(OFFLINE_SAMPLE_RESULT);
    setActiveTab('claims');
  };

  const exportJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `credibility-dossier-${result.telemetry?.contentHash || 'analysis'}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const copyMarkdownReport = async () => {
    if (!result) return;
    const lines = [
      `# Credibility Dossier — AI Fake News Detector`,
      `- **Verdict:** ${result.category} (${result.credibilityScore}/100)`,
      `- **Bias:** ${result.biasLabel || getBiasLabel(result.biasScore)} (${result.biasScore})`,
      `- **Source Reputation:** ${result.sourceReputation}%`,
      `- **Model:** ${result.telemetry?.model || 'gemini-4-hydrogen'}`,
      ``,
      `## Summary`,
      result.summary || result.analysisMethod,
      ``,
      `## Claims`,
      ...(result.claims || []).map(
        (c) => `- [${c.status || (c.verified ? 'Supported' : 'Unverified')}] ${c.text} (${Math.round(c.confidence * 100)}%)`
      ),
      ``,
      `## Recommendations`,
      ...(result.recommendations || []).map((r) => `- ${r}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const clearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const getScoreTone = (score) => {
    if (score >= 70) return 'high';
    if (score >= 40) return 'medium';
    return 'low';
  };

  const getBiasLabel = (score) => {
    if (score <= -60) return 'Far Left';
    if (score <= -20) return 'Left-Center';
    if (score >= 60) return 'Far Right';
    if (score >= 20) return 'Right-Center';
    return 'Center';
  };

  const getClaimStatusClass = (claim) => {
    const status = (claim.status || (claim.verified ? 'Supported' : 'Unverified')).toLowerCase();
    if (status === 'supported') return 'supported';
    if (status === 'disputed' || status === 'misleading') return 'disputed';
    return 'unverified';
  };

  return (
    <div className="page-shell">
      <div className="editorial-container">
        {/* Masthead */}
        <header className="masthead">
          <div className="masthead-meta mono">
            <span>MEDIA FORENSICS &amp; CLAIM VERIFICATION</span>
            <div className="masthead-right">
              <span className={`api-status ${backendStatus.state}`}>
                <span className="status-dot" />
                {backendStatus.state === 'online'
                  ? `API ONLINE · ${backendStatus.model}`
                  : backendStatus.state === 'offline'
                  ? 'API UNREACHABLE'
                  : 'CONNECTING…'}
              </span>
              <button
                type="button"
                onClick={toggleTheme}
                className="theme-toggle"
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              >
                {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              </button>
            </div>
          </div>

          <div className="masthead-title-block">
            <h1>AI Fake News Detector</h1>
            <p className="masthead-dek">
              Inspect articles and excerpts for factual claim reliability, framing bias, linguistic
              sensationalism, and source provenance.
            </p>
          </div>
        </header>

        {/* Input Desk */}
        <section className="desk-panel" aria-label="Article analysis input">
          <div className="desk-toolbar">
            <div className="mode-tabs" role="tablist" aria-label="Input format">
              <button
                type="button"
                role="tab"
                aria-selected={inputType === 'url'}
                onClick={() => setInputType('url')}
                className={`mode-tab ${inputType === 'url' ? 'active' : ''}`}
              >
                <Link2 size={14} />
                Article URL
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inputType === 'text'}
                onClick={() => setInputType('text')}
                className={`mode-tab ${inputType === 'text' ? 'active' : ''}`}
              >
                <MessageSquare size={14} />
                Paste Excerpt
              </button>
            </div>

            <div className="depth-switch" aria-label="Reasoning depth">
              <span className="depth-caption mono">REASONING</span>
              <button
                type="button"
                onClick={() => setAnalysisDepth('fast')}
                className={`depth-opt ${analysisDepth === 'fast' ? 'active' : ''}`}
              >
                Fast
              </button>
              <button
                type="button"
                onClick={() => setAnalysisDepth('deep')}
                className={`depth-opt ${analysisDepth === 'deep' ? 'active' : ''}`}
              >
                Deep
              </button>
            </div>
          </div>

          {inputType === 'url' ? (
            <div className="field-wrap">
              <Globe size={16} className="field-icon" />
              <input
                type="url"
                placeholder="https://www.reuters.com/world/..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !loading && analyzeContent()}
                className="field-input has-icon"
              />
            </div>
          ) : (
            <div>
              <textarea
                placeholder="Paste a news story, headline, or social claim (at least 50 characters)..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                rows={6}
                className="field-textarea"
              />
              <div className="field-counter mono">
                <span>{wordCount} words</span>
                <span>{input.length} chars</span>
              </div>
            </div>
          )}

          <div className="desk-footer">
            <div className="sample-row">
              <span className="sample-prefix mono">SAMPLES:</span>
              {SAMPLE_ARTICLES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => loadSample(sample)}
                  className="sample-link"
                >
                  {sample.label}
                </button>
              ))}
            </div>

            <div className="desk-actions">
              {input && (
                <button
                  type="button"
                  onClick={() => {
                    setInput('');
                    setError(null);
                  }}
                  className="icon-btn"
                  title="Clear input"
                  aria-label="Clear input"
                >
                  <Trash2 size={15} />
                </button>
              )}
              <button
                type="button"
                onClick={() => analyzeContent({ bypassCache: false })}
                disabled={!input.trim() || loading}
                className="btn-primary"
              >
                <Search size={15} />
                {loading ? 'Analyzing…' : 'Analyze'}
              </button>
            </div>
          </div>

          {error && (
            <div className="error-notice" role="alert">
              <AlertTriangle size={16} className="error-ico" />
              <div className="error-copy">
                <strong>Analysis could not be completed.</strong> {error}
              </div>
              <button type="button" onClick={loadOfflineDemo} className="sample-link">
                Preview offline sample
              </button>
            </div>
          )}
        </section>

        {/* Recent History */}
        {history.length > 0 && !loading && (
          <section className="history-bar" aria-label="Recent analyses">
            <span className="history-kicker mono">RECENT:</span>
            <div className="history-list">
              {history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setInputType(item.inputType);
                    setInput(item.input);
                    setResult(item.result);
                    setError(null);
                  }}
                  className="history-item"
                >
                  <span className={`history-badge mono ${getScoreTone(item.credibilityScore)}`}>
                    {item.credibilityScore}
                  </span>
                  <span className="history-name">{item.label}</span>
                </button>
              ))}
            </div>
            <button type="button" onClick={clearHistory} className="clear-history mono">
              Clear
            </button>
          </section>
        )}

        {/* Loading State */}
        {loading && <AnalysisLoader inputType={inputType} analysisDepth={analysisDepth} />}

        {/* Results Dossier */}
        {result && !loading && (
          <main className="dossier">
            {/* Dossier Header */}
            <section className="dossier-header">
              <div className="dossier-meta-row">
                <div className="dossier-tags mono">
                  <span className={`verdict-tag ${getScoreTone(result.credibilityScore)}`}>
                    {result.category.toUpperCase()}
                  </span>
                  {result.isOfflinePreview ? (
                    <span className="meta-note">OFFLINE SAMPLE</span>
                  ) : (
                    <span className="meta-note">
                      {result.telemetry?.cacheHit ? 'CACHED' : 'LIVE'} ·{' '}
                      {result.telemetry?.model || 'gemini-4-hydrogen'} ·{' '}
                      {result.telemetry?.totalMs ?? 0}ms
                    </span>
                  )}
                </div>

                <div className="dossier-tools">
                  {!result.isOfflinePreview && (
                    <button
                      type="button"
                      onClick={() => analyzeContent({ bypassCache: true })}
                      className="tool-btn"
                    >
                      <RefreshCw size={13} />
                      Re-run
                    </button>
                  )}
                  <button type="button" onClick={copyMarkdownReport} className="tool-btn">
                    {copied ? <Check size={13} /> : <Copy size={13} />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button type="button" onClick={exportJson} className="tool-btn">
                    <Download size={13} />
                    JSON
                  </button>
                </div>
              </div>

              {result.summary && <p className="dossier-summary">{result.summary}</p>}
              <div className="dossier-formula mono">{result.analysisMethod}</div>
            </section>

            {/* 3-Column Broadsheet Score Table */}
            <section className="score-strip" aria-label="Credibility and bias metrics">
              <div className="score-cell">
                <span className="kicker">01 · CREDIBILITY INDEX</span>
                <CredibilityMeter score={result.credibilityScore} />
                <div className="cell-footnote">
                  Weighted score across AI verification, source track record, writing rigor, and
                  neutrality.
                </div>
              </div>

              <div className="score-cell">
                <span className="kicker">02 · FRAMING &amp; TONE</span>
                <div className="bias-readout">
                  <span className="bias-word">
                    {result.biasLabel || getBiasLabel(result.biasScore)}
                  </span>
                  <span className="bias-val mono">
                    {result.biasScore > 0 ? `+${result.biasScore}` : result.biasScore}
                  </span>
                </div>
                <div className="ruler-track">
                  <div
                    className="ruler-pin"
                    style={{ left: `${Math.max(3, Math.min(97, 50 + result.biasScore / 2))}%` }}
                  />
                </div>
                <div className="ruler-labels mono">
                  <span>LEFT</span>
                  <span>CENTER</span>
                  <span>RIGHT</span>
                </div>
                <div className="tone-line">
                  <span>
                    Polarity: <strong>{result.sentiment?.polarity || 'Neutral'}</strong>
                  </span>
                  <span>·</span>
                  <span>
                    Tone: <strong>{result.sentiment?.tone || 'Analytical'}</strong>
                  </span>
                </div>
              </div>

              <div className="score-cell">
                <span className="kicker">03 · SUB-SIGNALS</span>
                <div className="signal-rows">
                  <div className="signal-item">
                    <div className="signal-head">
                      <span>Source Reputation</span>
                      <span className="mono">{result.sourceReputation}%</span>
                    </div>
                    <div className="hairline-bar">
                      <div
                        className="hairline-fill"
                        style={{ width: `${result.sourceReputation}%` }}
                      />
                    </div>
                  </div>

                  <div className="signal-item">
                    <div className="signal-head">
                      <span>Writing Quality</span>
                      <span className="mono">{result.writingQuality}%</span>
                    </div>
                    <div className="hairline-bar">
                      <div
                        className="hairline-fill"
                        style={{ width: `${result.writingQuality}%` }}
                      />
                    </div>
                  </div>

                  <div className="signal-item">
                    <div className="signal-head">
                      <span>Sensationalism Risk</span>
                      <span className="mono">
                        {result.linguisticMetrics?.sensationalismIndex ??
                          Math.min(100, (result.emotionalTriggers?.length || 0) * 18)}
                        %
                      </span>
                    </div>
                    <div className="hairline-bar">
                      <div
                        className="hairline-fill warn"
                        style={{
                          width: `${
                            result.linguisticMetrics?.sensationalismIndex ??
                            Math.min(100, (result.emotionalTriggers?.length || 0) * 18)
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Section Tabs */}
            <nav className="section-tabs" aria-label="Forensic report sections">
              <button
                type="button"
                onClick={() => setActiveTab('claims')}
                className={`sec-tab ${activeTab === 'claims' ? 'active' : ''}`}
              >
                Claims &amp; Entities ({result.claims?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('linguistics')}
                className={`sec-tab ${activeTab === 'linguistics' ? 'active' : ''}`}
              >
                Linguistic Forensics
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('verification')}
                className={`sec-tab ${activeTab === 'verification' ? 'active' : ''}`}
              >
                Source &amp; Cross-Reference
              </button>
            </nav>

            {activeTab === 'claims' && (
              <div className="editorial-split">
                <section className="split-main">
                  <div className="section-head">
                    <h2>Factual Claims</h2>
                    <span className="mono count-note">
                      {result.factCheckResults} / {result.claims?.length || 0} supported
                    </span>
                  </div>
                  <div className="claims-list">
                    {(result.claims || []).map((claim, idx) => {
                      const statusClass = getClaimStatusClass(claim);
                      return (
                        <article key={idx} className={`claim-row ${statusClass}`}>
                          <div className="claim-row-meta mono">
                            <span className={`claim-pill ${statusClass}`}>
                              {claim.verified ? (
                                <CheckCircle size={12} />
                              ) : (
                                <AlertCircle size={12} />
                              )}
                              {(claim.status || (claim.verified ? 'Supported' : 'Unverified')).toUpperCase()}
                            </span>
                            <span>{Math.round((claim.confidence || 0) * 100)}% CONFIDENCE</span>
                          </div>
                          <p className="claim-copy">{claim.text}</p>
                          {claim.rationale && <p className="claim-why">{claim.rationale}</p>}
                        </article>
                      );
                    })}
                  </div>
                </section>

                <aside className="split-side">
                  {result.entities && result.entities.length > 0 && (
                    <section className="side-block">
                      <div className="section-head">
                        <h2>Named Entities</h2>
                        <span className="mono count-note">{result.entities.length}</span>
                      </div>
                      <ul className="entity-list">
                        {result.entities.map((ent, idx) => (
                          <li key={idx} className="entity-row">
                            <div className="entity-row-head">
                              <strong>{ent.name}</strong>
                              <span className="entity-kind mono">{ent.type}</span>
                            </div>
                            {ent.context && <p className="entity-desc">{ent.context}</p>}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {result.redFlags && result.redFlags.length > 0 && (
                    <section className="side-block flag-block">
                      <div className="section-head">
                        <h2>
                          <Flag size={14} /> Red Flags
                        </h2>
                      </div>
                      <ul className="bullet-list">
                        {result.redFlags.map((flag, idx) => (
                          <li key={idx}>{flag}</li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {result.recommendations && result.recommendations.length > 0 && (
                    <section className="side-block">
                      <div className="section-head">
                        <h2>Reader Guidance</h2>
                      </div>
                      <ul className="bullet-list">
                        {result.recommendations.map((rec, idx) => (
                          <li key={idx}>{rec}</li>
                        ))}
                      </ul>
                    </section>
                  )}
                </aside>
              </div>
            )}

            {activeTab === 'linguistics' && (
              <div className="editorial-split">
                <section className="split-main">
                  <div className="section-head">
                    <h2>Linguistic &amp; Readability Metrics</h2>
                    <span className="mono count-note">DETERMINISTIC NLP</span>
                  </div>
                  {result.linguisticMetrics ? (
                    <div className="metric-table">
                      <div className="metric-cell">
                        <span className="metric-k">Word Count</span>
                        <strong className="metric-v mono">{result.linguisticMetrics.wordCount}</strong>
                      </div>
                      <div className="metric-cell">
                        <span className="metric-k">Flesch Reading Ease</span>
                        <strong className="metric-v mono">
                          {result.linguisticMetrics.fleschReadingEase}
                        </strong>
                      </div>
                      <div className="metric-cell">
                        <span className="metric-k">Avg Sentence Length</span>
                        <strong className="metric-v mono">
                          {result.linguisticMetrics.avgSentenceLength}w
                        </strong>
                      </div>
                      <div className="metric-cell">
                        <span className="metric-k">Lexical Diversity</span>
                        <strong className="metric-v mono">
                          {Math.round(result.linguisticMetrics.lexicalDiversity * 100)}%
                        </strong>
                      </div>
                      <div className="metric-cell">
                        <span className="metric-k">Quoted Attributions</span>
                        <strong className="metric-v mono">{result.linguisticMetrics.quoteCount}</strong>
                      </div>
                      <div className="metric-cell">
                        <span className="metric-k">Numeric Citations</span>
                        <strong className="metric-v mono">
                          {result.linguisticMetrics.numericDataPoints}
                        </strong>
                      </div>
                      <div className="metric-cell">
                        <span className="metric-k">ALL-CAPS Ratio</span>
                        <strong className="metric-v mono">
                          {(result.linguisticMetrics.uppercaseRatio * 100).toFixed(1)}%
                        </strong>
                      </div>
                      <div className="metric-cell">
                        <span className="metric-k">Objectivity Score</span>
                        <strong className="metric-v mono">
                          {result.linguisticMetrics.objectivityScore}%
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <p className="muted-p">Linguistic metrics unavailable for this entry.</p>
                  )}
                </section>

                <aside className="split-side">
                  <section className="side-block">
                    <div className="section-head">
                      <h2>Emotional Triggers</h2>
                      <span className="mono count-note">
                        {result.emotionalTriggers?.length || 0} FLAGGED
                      </span>
                    </div>
                    {result.triggerDetails && result.triggerDetails.length > 0 ? (
                      <div className="trigger-list">
                        {result.triggerDetails.map((t, idx) => (
                          <div key={idx} className="trigger-item">
                            <span className="trigger-word">{t.phrase}</span>
                            <span className="trigger-kind mono">{t.category}</span>
                          </div>
                        ))}
                      </div>
                    ) : result.emotionalTriggers && result.emotionalTriggers.length > 0 ? (
                      <div className="trigger-list">
                        {result.emotionalTriggers.map((phrase, idx) => (
                          <div key={idx} className="trigger-item">
                            <span className="trigger-word">{phrase}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="muted-p">
                        No high-arousal manipulation or clickbait triggers detected.
                      </p>
                    )}

                    {result.telemetry && (
                      <div className="timing-footer mono">
                        <div>SCRAPE: {result.telemetry.scrapeMs}ms</div>
                        <div>FORENSICS: {result.telemetry.forensicsMs}ms</div>
                        <div>HYDROGEN LLM: {result.telemetry.llmMs}ms</div>
                        <div>TOTAL: {result.telemetry.totalMs}ms</div>
                      </div>
                    )}
                  </section>
                </aside>
              </div>
            )}

            {activeTab === 'verification' && (
              <div className="editorial-split">
                <section className="split-main">
                  <div className="section-head">
                    <h2>Source Provenance</h2>
                    <span className="mono count-note">{result.sourceReputation} / 100</span>
                  </div>
                  {result.sourceMetadata ? (
                    <dl className="kv-list">
                      <div className="kv-row">
                        <dt>Domain</dt>
                        <dd className="mono">{result.sourceMetadata.domain}</dd>
                      </div>
                      <div className="kv-row">
                        <dt>Transport</dt>
                        <dd>{result.sourceMetadata.isHttps ? 'HTTPS' : 'HTTP'}</dd>
                      </div>
                      {result.sourceMetadata.sourceCategory && (
                        <div className="kv-row">
                          <dt>Classification</dt>
                          <dd>{result.sourceMetadata.sourceCategory}</dd>
                        </div>
                      )}
                      {result.sourceMetadata.author && (
                        <div className="kv-row">
                          <dt>Byline</dt>
                          <dd>{result.sourceMetadata.author}</dd>
                        </div>
                      )}
                      {result.sourceMetadata.publishedDate && (
                        <div className="kv-row">
                          <dt>Published</dt>
                          <dd className="mono">{result.sourceMetadata.publishedDate}</dd>
                        </div>
                      )}
                      <div className="kv-row">
                        <dt>Outbound Citations</dt>
                        <dd className="mono">{result.sourceMetadata.outboundLinksCount}</dd>
                      </div>
                      {result.sourceMetadata.reputationReason && (
                        <p className="reputation-note">{result.sourceMetadata.reputationReason}</p>
                      )}
                    </dl>
                  ) : (
                    <p className="muted-p">
                      Submitted as raw text without an origin URL. Switch to Article URL mode to
                      inspect domain track record, SSL status, bylines, and outbound citations.
                    </p>
                  )}
                </section>

                <aside className="split-side">
                  <section className="side-block">
                    <div className="section-head">
                      <h2>Cross-Reference Search</h2>
                    </div>
                    <div className="xref-list">
                      {(result.verificationLinks && result.verificationLinks.length > 0
                        ? result.verificationLinks
                        : (result.similarArticles || []).map((a) => ({
                            label: a.title,
                            provider: a.source,
                            url: a.url || 'https://toolbox.google.com/factcheck/explorer',
                            query: '',
                          }))
                      ).map((item, idx) => (
                        <a
                          key={idx}
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="xref-row"
                        >
                          <div>
                            <div className="xref-title">{item.label}</div>
                            <div className="xref-sub">
                              {item.provider}
                              {item.query ? ` · “${item.query}”` : ''}
                            </div>
                          </div>
                          <ArrowUpRight size={15} />
                        </a>
                      ))}
                    </div>
                  </section>
                </aside>
              </div>
            )}
          </main>
        )}

        {/* Footer */}
        <footer className="site-footer">
          <span className="mono">FASTAPI · REACT · GEMINI 4 HYDROGEN</span>
          <span>
            Built by <strong>Mohit Kumar Singh</strong> ·{' '}
            <a href="https://github.com/takladuck" target="_blank" rel="noopener noreferrer">
              GitHub
            </a>{' '}
            ·{' '}
            <a href="https://linkedin.com/in/mohittdg" target="_blank" rel="noopener noreferrer">
              LinkedIn
            </a>
          </span>
        </footer>
      </div>
    </div>
  );
}
