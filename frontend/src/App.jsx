import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BarChart2,
  Check,
  CheckCircle,
  Clock,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Flag,
  Globe,
  Link2,
  MessageSquare,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  TrendingUp,
  Zap,
} from 'lucide-react';
import RadialGauge from './components/RadialGauge';
import { OFFLINE_SAMPLE_RESULT, SAMPLE_ARTICLES } from './data/samples';
import './App.css';

const API_URL =
  import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:8000');

const HISTORY_STORAGE_KEY = 'fnd_analysis_history_v1';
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
  const [backendStatus, setBackendStatus] = useState({
    state: 'checking',
    model: 'gemini-4-hydrogen',
    cacheSize: 0,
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
            cacheSize: data.cache_size ?? 0,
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
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const analyzeContent = async ({ bypassCache = false } = {}) => {
    const trimmed = input.trim();
    if (!trimmed) {
      setError('Please enter an article URL or paste article text to analyze.');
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
          trimmed.slice(0, 52) + (trimmed.length > 52 ? '...' : ''),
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
        err.message || `Failed to reach backend at ${API_URL}. Verify the FastAPI server is running.`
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
    link.download = `credibility-report-${result.telemetry?.contentHash || 'analysis'}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const copyMarkdownReport = async () => {
    if (!result) return;
    const lines = [
      `# AI Fake News Detector — Forensic Report`,
      `- **Verdict:** ${result.category} (${result.credibilityScore}/100)`,
      `- **Political Bias:** ${result.biasLabel || getBiasLabel(result.biasScore)} (${result.biasScore})`,
      `- **Source Reputation:** ${result.sourceReputation}%`,
      `- **Model:** ${result.telemetry?.model || 'gemini-4-hydrogen'}`,
      ``,
      `## Summary`,
      result.summary || result.analysisMethod,
      ``,
      `## Key Claims`,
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
      // Clipboard fallback ignored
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
    <div className="app-shell">
      <div className="bg-grid" aria-hidden="true" />
      <div className="bg-glow" aria-hidden="true" />

      <div className="workspace">
        {/* Top Navigation / Telemetry Header */}
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark">
              <Shield size={22} />
            </div>
            <div>
              <div className="brand-title-row">
                <h1>AI Fake News Detector</h1>
                <span className="version-pill">v3.0</span>
              </div>
              <p className="brand-subtitle">
                NLP forensics, factual claim decomposition &amp; bias telemetry
              </p>
            </div>
          </div>

          <div className="status-cluster">
            <div className={`status-pill ${backendStatus.state}`}>
              <span className="status-dot" />
              <span>
                {backendStatus.state === 'online'
                  ? 'API Online'
                  : backendStatus.state === 'offline'
                  ? 'API Unreachable'
                  : 'Checking API...'}
              </span>
            </div>
            <div className="model-pill" title="Active Gemini Model">
              <Cpu size={14} />
              <span>{backendStatus.model}</span>
            </div>
          </div>
        </header>

        {/* Input Workbench */}
        <section className="panel workbench-panel">
          <div className="workbench-controls">
            <div className="segmented-control" role="tablist" aria-label="Input mode">
              <button
                type="button"
                onClick={() => setInputType('url')}
                className={`seg-btn ${inputType === 'url' ? 'active' : ''}`}
              >
                <Link2 size={15} />
                Article URL
              </button>
              <button
                type="button"
                onClick={() => setInputType('text')}
                className={`seg-btn ${inputType === 'text' ? 'active' : ''}`}
              >
                <MessageSquare size={15} />
                Raw Text
              </button>
            </div>

            <div className="depth-control" title="Choose Gemini 4 Hydrogen reasoning budget">
              <span className="depth-label">Reasoning:</span>
              <button
                type="button"
                onClick={() => setAnalysisDepth('fast')}
                className={`depth-btn ${analysisDepth === 'fast' ? 'active' : ''}`}
              >
                <Zap size={13} />
                Fast
              </button>
              <button
                type="button"
                onClick={() => setAnalysisDepth('deep')}
                className={`depth-btn ${analysisDepth === 'deep' ? 'active' : ''}`}
              >
                <Activity size={13} />
                Deep
              </button>
            </div>
          </div>

          {inputType === 'url' ? (
            <div className="input-wrap">
              <Globe size={18} className="input-prefix-icon" />
              <input
                type="url"
                placeholder="https://www.reuters.com/world/... (public article URL)"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !loading && analyzeContent()}
                className="url-input"
              />
            </div>
          ) : (
            <div className="textarea-wrap">
              <textarea
                placeholder="Paste a news article, social post, or excerpt (minimum 50 characters)..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                rows={6}
                className="text-input"
              />
              <div className="text-meta">
                <span>{wordCount} words</span>
                <span>{input.length} chars</span>
              </div>
            </div>
          )}

          {/* Preset Samples */}
          <div className="sample-bar">
            <span className="sample-label">Try sample:</span>
            <div className="sample-chips">
              {SAMPLE_ARTICLES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => loadSample(sample)}
                  className="sample-chip"
                >
                  <FileText size={13} />
                  <span>{sample.label}</span>
                  <span className="sample-chip-tag">{sample.badge}</span>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="error-banner" role="alert">
              <AlertTriangle size={18} className="error-icon" />
              <div className="error-body">
                <div className="error-title">Analysis Request Failed</div>
                <div className="error-msg">{error}</div>
                <div className="error-actions">
                  <button type="button" onClick={loadOfflineDemo} className="ghost-btn">
                    Preview Offline Sample Report
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="submit-row">
            <button
              type="button"
              onClick={() => analyzeContent({ bypassCache: false })}
              disabled={!input.trim() || loading}
              className="primary-btn"
            >
              {loading ? (
                <>
                  <span className="spinner" />
                  Running NLP &amp; Hydrogen Verification...
                </>
              ) : (
                <>
                  <Search size={18} />
                  Run Credibility Analysis
                </>
              )}
            </button>

            {input && (
              <button
                type="button"
                onClick={() => {
                  setInput('');
                  setError(null);
                }}
                className="secondary-btn"
                title="Clear input"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </section>

        {/* Recent History Strip */}
        {history.length > 0 && (
          <section className="history-strip">
            <div className="history-header">
              <span className="history-title">
                <Clock size={14} /> Recent Analyses
              </span>
              <button type="button" onClick={clearHistory} className="link-btn">
                Clear
              </button>
            </div>
            <div className="history-items">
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
                  className="history-pill"
                >
                  <span className={`history-score ${getScoreTone(item.credibilityScore)}`}>
                    {item.credibilityScore}
                  </span>
                  <span className="history-text">{item.label}</span>
                  <span className="history-time">{item.timestamp}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Analysis Results */}
        {result && (
          <main className="results-stack">
            {/* Executive Verdict Header */}
            <section className="panel verdict-panel">
              <div className="verdict-top">
                <div className="verdict-badges">
                  <span className={`verdict-badge ${getScoreTone(result.credibilityScore)}`}>
                    {result.category}
                  </span>
                  {result.isOfflinePreview ? (
                    <span className="meta-badge warning">OFFLINE SAMPLE PREVIEW</span>
                  ) : (
                    <span className={`meta-badge ${result.telemetry?.cacheHit ? 'cached' : 'live'}`}>
                      {result.telemetry?.cacheHit ? 'CACHE HIT' : 'LIVE HYDROGEN'}
                    </span>
                  )}
                  {result.telemetry && (
                    <span className="meta-badge mono">
                      {result.telemetry.model} · {result.telemetry.thinkingLevel} ·{' '}
                      {result.telemetry.totalMs}ms
                    </span>
                  )}
                </div>

                <div className="verdict-actions">
                  {!result.isOfflinePreview && (
                    <button
                      type="button"
                      onClick={() => analyzeContent({ bypassCache: true })}
                      disabled={loading}
                      className="action-btn"
                      title="Bypass cache and re-run analysis"
                    >
                      <RefreshCw size={14} />
                      Re-analyze
                    </button>
                  )}
                  <button type="button" onClick={copyMarkdownReport} className="action-btn">
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    {copied ? 'Copied' : 'Copy Report'}
                  </button>
                  <button type="button" onClick={exportJson} className="action-btn">
                    <Download size={14} />
                    JSON
                  </button>
                </div>
              </div>

              {result.summary && <p className="verdict-summary">{result.summary}</p>}
              <div className="scoring-formula">{result.analysisMethod}</div>
            </section>

            {/* Primary KPI Grid */}
            <section className="kpi-grid">
              <div className="panel kpi-card gauge-card">
                <span className="kpi-label">CREDIBILITY SCORE</span>
                <RadialGauge score={result.credibilityScore} />
                <span className={`kpi-sub ${getScoreTone(result.credibilityScore)}`}>
                  {result.category}
                </span>
              </div>

              <div className="panel kpi-card">
                <span className="kpi-label">POLITICAL BIAS &amp; FRAMING</span>
                <div className="bias-heading">
                  <span className="bias-title">
                    {result.biasLabel || getBiasLabel(result.biasScore)}
                  </span>
                  <span className="mono bias-num">
                    {result.biasScore > 0 ? `+${result.biasScore}` : result.biasScore}
                  </span>
                </div>
                <div className="spectrum-wrap">
                  <div className="spectrum-track">
                    <div
                      className="spectrum-thumb"
                      style={{ left: `${Math.max(2, Math.min(98, 50 + result.biasScore / 2))}%` }}
                    />
                  </div>
                  <div className="spectrum-scale">
                    <span>Left (-100)</span>
                    <span>Center (0)</span>
                    <span>Right (+100)</span>
                  </div>
                </div>
                <div className="sentiment-row">
                  <span className="sentiment-chip">
                    Polarity: <strong>{result.sentiment?.polarity || 'Neutral'}</strong>
                  </span>
                  <span className="sentiment-chip">
                    Tone: <strong>{result.sentiment?.tone || 'Analytical'}</strong>
                  </span>
                </div>
              </div>

              <div className="panel kpi-card mini-stats-card">
                <span className="kpi-label">SIGNAL BREAKDOWN</span>
                <div className="mini-stat-list">
                  <div className="mini-stat-row">
                    <span>Source Reputation</span>
                    <strong className="mono">{result.sourceReputation}%</strong>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill indigo"
                      style={{ width: `${result.sourceReputation}%` }}
                    />
                  </div>

                  <div className="mini-stat-row">
                    <span>Writing Quality</span>
                    <strong className="mono">{result.writingQuality}%</strong>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill emerald"
                      style={{ width: `${result.writingQuality}%` }}
                    />
                  </div>

                  <div className="mini-stat-row">
                    <span>Sensationalism Risk</span>
                    <strong className="mono">
                      {result.linguisticMetrics?.sensationalismIndex ??
                        Math.min(100, (result.emotionalTriggers?.length || 0) * 18)}
                      %
                    </strong>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill amber"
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
            </section>

            {/* Forensic Tabs */}
            <div className="forensic-tabs" role="tablist">
              <button
                type="button"
                onClick={() => setActiveTab('claims')}
                className={`tab-btn ${activeTab === 'claims' ? 'active' : ''}`}
              >
                <CheckCircle size={15} />
                Claims &amp; Entities ({result.claims?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('linguistics')}
                className={`tab-btn ${activeTab === 'linguistics' ? 'active' : ''}`}
              >
                <BarChart2 size={15} />
                Linguistic Forensics
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('verification')}
                className={`tab-btn ${activeTab === 'verification' ? 'active' : ''}`}
              >
                <Globe size={15} />
                Source &amp; Fact-Check Links
              </button>
            </div>

            {activeTab === 'claims' && (
              <div className="two-col-grid">
                {/* Claims */}
                <section className="panel">
                  <div className="panel-head">
                    <h2>Factual Claims Decomposition</h2>
                    <span className="count-pill mono">
                      {result.factCheckResults} / {result.claims?.length || 0} supported
                    </span>
                  </div>
                  <div className="claims-stack">
                    {(result.claims || []).map((claim, idx) => {
                      const statusClass = getClaimStatusClass(claim);
                      return (
                        <div key={idx} className={`claim-card ${statusClass}`}>
                          <div className="claim-top">
                            <span className={`claim-status ${statusClass}`}>
                              {claim.verified ? (
                                <CheckCircle size={13} />
                              ) : (
                                <AlertCircle size={13} />
                              )}
                              {claim.status || (claim.verified ? 'Supported' : 'Unverified')}
                            </span>
                            <span className="mono confidence-text">
                              {Math.round((claim.confidence || 0) * 100)}% confidence
                            </span>
                          </div>
                          <p className="claim-statement">{claim.text}</p>
                          {claim.rationale && <p className="claim-rationale">{claim.rationale}</p>}
                          <div className="confidence-bar">
                            <div
                              className={`confidence-fill ${statusClass}`}
                              style={{ width: `${Math.round((claim.confidence || 0) * 100)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Entities + Red Flags + Recommendations */}
                <div className="right-stack">
                  {result.entities && result.entities.length > 0 && (
                    <section className="panel">
                      <div className="panel-head">
                        <h2>Named Entities (NER)</h2>
                        <span className="count-pill mono">{result.entities.length} extracted</span>
                      </div>
                      <div className="entity-grid">
                        {result.entities.map((ent, idx) => (
                          <div key={idx} className="entity-chip">
                            <div className="entity-top">
                              <span className="entity-name">{ent.name}</span>
                              <span className="entity-type">{ent.type}</span>
                            </div>
                            {ent.context && <div className="entity-context">{ent.context}</div>}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {result.redFlags && result.redFlags.length > 0 && (
                    <section className="panel alert-panel">
                      <div className="panel-head">
                        <h2>
                          <Flag size={16} /> Journalistic Red Flags
                        </h2>
                      </div>
                      <ul className="flag-list">
                        {result.redFlags.map((flag, idx) => (
                          <li key={idx}>{flag}</li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {result.recommendations && result.recommendations.length > 0 && (
                    <section className="panel">
                      <div className="panel-head">
                        <h2>Verification Recommendations</h2>
                      </div>
                      <ul className="rec-list">
                        {result.recommendations.map((rec, idx) => (
                          <li key={idx}>
                            <TrendingUp size={15} className="rec-icon" />
                            <span>{rec}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'linguistics' && (
              <div className="two-col-grid">
                <section className="panel">
                  <div className="panel-head">
                    <h2>Linguistic &amp; Readability Telemetry</h2>
                    <span className="count-pill mono">Deterministic NLP</span>
                  </div>
                  {result.linguisticMetrics ? (
                    <div className="telemetry-grid">
                      <div className="telemetry-tile">
                        <span className="tile-label">Word Count</span>
                        <strong className="tile-val mono">
                          {result.linguisticMetrics.wordCount}
                        </strong>
                      </div>
                      <div className="telemetry-tile">
                        <span className="tile-label">Flesch Reading Ease</span>
                        <strong className="tile-val mono">
                          {result.linguisticMetrics.fleschReadingEase}
                        </strong>
                      </div>
                      <div className="telemetry-tile">
                        <span className="tile-label">Avg Sentence Length</span>
                        <strong className="tile-val mono">
                          {result.linguisticMetrics.avgSentenceLength}w
                        </strong>
                      </div>
                      <div className="telemetry-tile">
                        <span className="tile-label">Lexical Diversity</span>
                        <strong className="tile-val mono">
                          {Math.round(result.linguisticMetrics.lexicalDiversity * 100)}%
                        </strong>
                      </div>
                      <div className="telemetry-tile">
                        <span className="tile-label">Quoted Attributions</span>
                        <strong className="tile-val mono">
                          {result.linguisticMetrics.quoteCount}
                        </strong>
                      </div>
                      <div className="telemetry-tile">
                        <span className="tile-label">Numeric Evidence</span>
                        <strong className="tile-val mono">
                          {result.linguisticMetrics.numericDataPoints}
                        </strong>
                      </div>
                      <div className="telemetry-tile">
                        <span className="tile-label">ALL-CAPS Ratio</span>
                        <strong className="tile-val mono">
                          {(result.linguisticMetrics.uppercaseRatio * 100).toFixed(1)}%
                        </strong>
                      </div>
                      <div className="telemetry-tile">
                        <span className="tile-label">Objectivity Score</span>
                        <strong className="tile-val mono">
                          {result.linguisticMetrics.objectivityScore}%
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <p className="muted-copy">Linguistic metrics unavailable for this response.</p>
                  )}
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <h2>Emotional &amp; Manipulation Triggers</h2>
                    <span className="count-pill mono">
                      {result.emotionalTriggers?.length || 0} flagged
                    </span>
                  </div>
                  {result.triggerDetails && result.triggerDetails.length > 0 ? (
                    <div className="trigger-grid">
                      {result.triggerDetails.map((t, idx) => (
                        <div key={idx} className="trigger-pill">
                          <span className="trigger-phrase">{t.phrase}</span>
                          <span className="trigger-cat">{t.category}</span>
                        </div>
                      ))}
                    </div>
                  ) : result.emotionalTriggers && result.emotionalTriggers.length > 0 ? (
                    <div className="trigger-grid">
                      {result.emotionalTriggers.map((phrase, idx) => (
                        <div key={idx} className="trigger-pill">
                          <span className="trigger-phrase">{phrase}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="clean-state">
                      <CheckCircle size={18} />
                      <span>No high-arousal manipulation or clickbait triggers detected.</span>
                    </div>
                  )}

                  {result.telemetry && (
                    <div className="pipeline-box">
                      <h3>Pipeline Execution Breakdown</h3>
                      <div className="pipeline-metrics mono">
                        <span>Scrape: {result.telemetry.scrapeMs}ms</span>
                        <span>Forensics: {result.telemetry.forensicsMs}ms</span>
                        <span>Hydrogen LLM: {result.telemetry.llmMs}ms</span>
                        <span>Total: {result.telemetry.totalMs}ms</span>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'verification' && (
              <div className="two-col-grid">
                <section className="panel">
                  <div className="panel-head">
                    <h2>Source Intelligence</h2>
                    <span className="count-pill mono">{result.sourceReputation}/100</span>
                  </div>
                  {result.sourceMetadata ? (
                    <div className="meta-table">
                      <div className="meta-row">
                        <span>Domain</span>
                        <strong className="mono">{result.sourceMetadata.domain}</strong>
                      </div>
                      <div className="meta-row">
                        <span>Transport</span>
                        <strong>{result.sourceMetadata.isHttps ? 'HTTPS Verified' : 'HTTP'}</strong>
                      </div>
                      {result.sourceMetadata.sourceCategory && (
                        <div className="meta-row">
                          <span>Classification</span>
                          <strong>{result.sourceMetadata.sourceCategory}</strong>
                        </div>
                      )}
                      {result.sourceMetadata.author && (
                        <div className="meta-row">
                          <span>Author</span>
                          <strong>{result.sourceMetadata.author}</strong>
                        </div>
                      )}
                      {result.sourceMetadata.publishedDate && (
                        <div className="meta-row">
                          <span>Published</span>
                          <strong className="mono">{result.sourceMetadata.publishedDate}</strong>
                        </div>
                      )}
                      <div className="meta-row">
                        <span>Outbound Citations</span>
                        <strong className="mono">{result.sourceMetadata.outboundLinksCount}</strong>
                      </div>
                      {result.sourceMetadata.reputationReason && (
                        <p className="reputation-note">{result.sourceMetadata.reputationReason}</p>
                      )}
                    </div>
                  ) : (
                    <p className="muted-copy">
                      Analyzed as raw text without an origin URL. Switch to Article URL mode to
                      inspect domain reputation, SSL status, byline metadata, and outbound citations.
                    </p>
                  )}
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <h2>Independent Cross-Reference</h2>
                    <span className="count-pill mono">Live Search</span>
                  </div>
                  <div className="verify-links">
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
                        className="verify-link-card"
                      >
                        <div>
                          <div className="verify-label">{item.label}</div>
                          <div className="verify-query">
                            {item.provider}
                            {item.query ? ` · "${item.query}"` : ''}
                          </div>
                        </div>
                        <ExternalLink size={16} />
                      </a>
                    ))}
                  </div>
                </section>
              </div>
            )}
          </main>
        )}

        {/* Footer */}
        <footer className="app-footer">
          <div>
            FastAPI · React · Gemini 4 Hydrogen (<code>{backendStatus.model}</code>)
          </div>
          <div className="footer-author">
            Built by <strong>Mohit Kumar Singh</strong> ·{' '}
            <a href="https://github.com/takladuck" target="_blank" rel="noopener noreferrer">
              GitHub
            </a>{' '}
            ·{' '}
            <a href="https://linkedin.com/in/mohittdg" target="_blank" rel="noopener noreferrer">
              LinkedIn
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}
