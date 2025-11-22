import React, { useState } from 'react';
import { AlertCircle, CheckCircle, TrendingUp, MessageSquare, Search, Link2, Shield, AlertTriangle } from 'lucide-react';
import './App.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export default function FakeNewsDetector() {
  const [input, setInput] = useState('');
  const [inputType, setInputType] = useState('url');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const analyzeContent = async () => {
    if (!input.trim()) {
      setError('Please enter some content to analyze');
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);
    
    try {
      const response = await fetch(`${API_URL}/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: input,
          input_type: inputType
        })
      });

      if (!response.ok) {
        throw new Error(`API Error: ${response.status}`);
      }

      const data = await response.json();
      setResult(data);
    } catch (err) {
      console.error('Analysis error:', err);
      setError(err.message || `Failed to analyze content. Make sure backend is running on ${API_URL}`);
    } finally {
      setLoading(false);
    }
  };

  const loadDemoArticle = () => {
    setInputType('text');
    setInput(`BREAKING NEWS: SHOCKING Economic Collapse Predicted!

Experts are warning of an imminent economic disaster that could affect millions. Sources claim that the situation is far worse than officials are admitting.

"This is unprecedented," says an anonymous insider. "The public deserves to know the truth!"

Critics argue that mainstream media is hiding crucial information from citizens. Several independent analysts have raised concerns about the current trajectory.

The full impact remains to be seen, but many are preparing for the worst-case scenario.`);
  };

  const getScoreClass = (score) => {
    if (score >= 70) return 'score-high';
    if (score >= 40) return 'score-medium';
    return 'score-low';
  };

  const getScoreLabel = (score) => {
    if (score >= 70) return 'Credible';
    if (score >= 40) return 'Questionable';
    return 'Not Credible';
  };

  const getBiasLabel = (score) => {
    if (score < -30) return 'Left Bias';
    if (score > 30) return 'Right Bias';
    return 'Center/Balanced';
  };

  const getBiasClass = (score) => {
    if (score < -30) return 'bias-left';
    if (score > 30) return 'bias-right';
    return 'bias-center';
  };

  return (
    <div className="app-container">
      <div className="content-wrapper">
        {/* Header */}
        <header className="app-header">
          <div className="header-content">
            <Shield className="header-icon" size={48} />
            <h1>AI Fake News Detector</h1>
          </div>
          <p className="header-subtitle">Analyze articles for credibility, bias, and misinformation</p>
          <div className="header-info">
            🖥️ Running on Oracle - Backend
          </div>
        </header>

        {/* Input Section */}
        <div className="card input-card">
          <div className="input-type-selector">
            <button
              onClick={() => setInputType('url')}
              className={`type-button ${inputType === 'url' ? 'active' : ''}`}
            >
              <Link2 size={16} />
              URL
            </button>
            <button
              onClick={() => setInputType('text')}
              className={`type-button ${inputType === 'text' ? 'active' : ''}`}
            >
              <MessageSquare size={16} />
              Text
            </button>
          </div>

          {inputType === 'url' ? (
            <input
              type="text"
              placeholder="Enter article URL (e.g., https://example.com/article)"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="input-field"
            />
          ) : (
            <textarea
              placeholder="Paste article text here..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              rows={6}
              className="textarea-field"
            />
          )}

          {error && (
            <div className="error-box">
              <AlertTriangle size={20} />
              <div>
                <div className="error-title">Error</div>
                <div className="error-message">{error}</div>
                <div className="error-help">
                  Make sure your backend is running: <code>python main.py</code>
                </div>
              </div>
            </div>
          )}

          <button
            onClick={analyzeContent}
            disabled={!input || loading}
            className="analyze-button"
          >
            {loading ? (
              <>
                <div className="spinner"></div>
                Analyzing...
              </>
            ) : (
              <>
                <Search size={20} />
                Analyze Article
              </>
            )}
          </button>

          <button onClick={loadDemoArticle} className="demo-button">
            📝 Load Demo Article (for testing)
          </button>
        </div>

        {/* Results */}
        {result && (
          <div className="results-container">
            {/* Credibility Score */}
            <div className="card">
              <h2 className="card-title">Credibility Analysis</h2>
              
              <div className="score-grid">
                <div className="score-item">
                  <div className={`score-value ${getScoreClass(result.credibilityScore)}`}>
                    {result.credibilityScore}
                  </div>
                  <div className="score-label">CREDIBILITY SCORE</div>
                  <div className={`score-category ${getScoreClass(result.credibilityScore)}`}>
                    {getScoreLabel(result.credibilityScore)}
                  </div>
                </div>

                <div className="score-item">
                  <div className={`bias-badge ${getBiasClass(result.biasScore)}`}>
                    {getBiasLabel(result.biasScore)}
                  </div>
                  <div className="score-label">POLITICAL BIAS</div>
                  <div className="score-detail">Score: {result.biasScore}</div>
                </div>

                <div className="score-item">
                  <div className="score-value score-reputation">
                    {result.sourceReputation}%
                  </div>
                  <div className="score-label">SOURCE REPUTATION</div>
                  <div className="score-detail">Based on domain analysis</div>
                </div>
              </div>

              {/* Bias Spectrum */}
              <div className="bias-spectrum">
                <div className="spectrum-label">BIAS SPECTRUM</div>
                <div className="spectrum-bar">
                  <div 
                    className="spectrum-marker"
                    style={{ left: `${50 + (result.biasScore / 2)}%` }}
                  >
                    <div className="marker-label">Your Article</div>
                  </div>
                </div>
                <div className="spectrum-labels">
                  <span>Left</span>
                  <span>Center</span>
                  <span>Right</span>
                </div>
              </div>

              {/* Breakdown */}
              <div className="metrics-grid">
                <div className="metric-box">
                  <div className="metric-label">Writing Quality</div>
                  <div className="metric-value">{result.writingQuality}%</div>
                </div>
                <div className="metric-box">
                  <div className="metric-label">Fact Checks Found</div>
                  <div className="metric-value">{result.factCheckResults}</div>
                </div>
                <div className="metric-box">
                  <div className="metric-label">Emotional Triggers</div>
                  <div className="metric-value">{result.emotionalTriggers.length}</div>
                </div>
              </div>
            </div>

            {/* Claims Analysis */}
            {result.claims && result.claims.length > 0 && (
              <div className="card">
                <h2 className="card-title">Factual Claims Analysis</h2>
                <div className="claims-list">
                  {result.claims.map((claim, idx) => (
                    <div key={idx} className="claim-item">
                      {claim.verified ? (
                        <CheckCircle className="claim-icon verified" size={24} />
                      ) : (
                        <AlertCircle className="claim-icon unverified" size={24} />
                      )}
                      <div className="claim-content">
                        <div className="claim-text">{claim.text}</div>
                        <div className="claim-meta">
                          <span className={claim.verified ? 'verified' : 'unverified'}>
                            {claim.verified ? 'Verified' : 'Unverified'}
                          </span>
                          <span className="confidence">
                            Confidence: {(claim.confidence * 100).toFixed(0)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Emotional Triggers */}
            {result.emotionalTriggers && result.emotionalTriggers.length > 0 && (
              <div className="card warning-card">
                <div className="card-header">
                  <AlertTriangle className="warning-icon" size={24} />
                  <h2 className="card-title">Emotional Manipulation Detected</h2>
                </div>
                <div className="triggers-list">
                  {result.emotionalTriggers.map((trigger, idx) => (
                    <span key={idx} className="trigger-badge">
                      {trigger}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Recommendations */}
            {result.recommendations && result.recommendations.length > 0 && (
              <div className="card">
                <h2 className="card-title">Recommendations</h2>
                <ul className="recommendations-list">
                  {result.recommendations.map((rec, idx) => (
                    <li key={idx} className="recommendation-item">
                      <TrendingUp className="recommendation-icon" size={20} />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Similar Articles */}
            {result.similarArticles && result.similarArticles.length > 0 && (
              <div className="card">
                <h2 className="card-title">Compare with Similar Coverage</h2>
                <div className="articles-list">
                  {result.similarArticles.map((article, idx) => (
                    <div key={idx} className="article-item">
                      <div className="article-info">
                        <div className="article-title">{article.title}</div>
                        <div className="article-source">{article.source}</div>
                      </div>
                      <span className="article-bias">{article.bias}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <footer className="app-footer">
          <p>BTech Project • AI/ML Powered Misinformation Detection</p>
          <p>Frontend: On Vercel - https://fake-news-detector-rho.vercel.app</p>
          
          {/* Developer Info */}
          <div className="developer-info">
            <p>Built by <strong>Mohit Kumar Singh</strong></p>
            <div className="social-links">
              <a href="https://github.com/takladuck" target="_blank" rel="noopener noreferrer">
                GitHub
              </a>
              <span> • </span>
              <a href="https://linkedin.com/in/mohittdg" target="_blank" rel="noopener noreferrer">
                LinkedIn
              </a>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}