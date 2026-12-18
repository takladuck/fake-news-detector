import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';

export default function AnalysisLoader({ inputType = 'text', analysisDepth = 'fast' }) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 100);
    return () => clearInterval(timer);
  }, []);

  const stages = [
    {
      id: '01',
      label:
        inputType === 'url'
          ? 'Fetching article & stripping DOM boilerplate'
          : 'Normalizing & validating text excerpt',
      thresholdMs: 0,
    },
    {
      id: '02',
      label: 'Running linguistic & sensationalism forensics',
      thresholdMs: 700,
    },
    {
      id: '03',
      label: `Decomposing claims & entities via Gemini 4 Hydrogen (${analysisDepth === 'deep' ? 'High' : 'Low'})`,
      thresholdMs: 1600,
    },
    {
      id: '04',
      label: 'Cross-referencing source reputation & credibility index',
      thresholdMs: 4200,
    },
  ];

  // Calculate active stage index based on elapsed time
  let activeIndex = 0;
  for (let i = 0; i < stages.length; i++) {
    if (elapsedMs >= stages[i].thresholdMs) {
      activeIndex = i;
    }
  }

  // Smooth asymptotic progress (never stalls at 0, approaches 94% while waiting)
  const progressPct = Math.min(94, Math.round(14 + 80 * (1 - Math.exp(-elapsedMs / 4500))));
  const secondsText = (elapsedMs / 1000).toFixed(1);

  return (
    <section className="dossier-panel loader-panel" aria-live="polite" aria-busy="true">
      <div className="loader-head">
        <div>
          <span className="kicker">INVESTIGATION IN PROGRESS</span>
          <h2 className="loader-title">Evaluating source signals and factual claims</h2>
        </div>
        <div className="loader-timer mono">{secondsText}s</div>
      </div>

      <div className="loader-bar-track" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
        <div className="loader-bar-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <ol className="loader-stages">
        {stages.map((stage, idx) => {
          const done = idx < activeIndex;
          const active = idx === activeIndex;
          return (
            <li
              key={stage.id}
              className={`loader-stage ${done ? 'done' : active ? 'active' : 'pending'}`}
            >
              <span className="stage-index mono">
                {done ? <Check size={12} strokeWidth={2.6} /> : stage.id}
              </span>
              <span className="stage-text">{stage.label}</span>
              {active && <span className="stage-pulse" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>

      {elapsedMs > 10000 && (
        <p className="loader-note">
          Gemini 4 Hydrogen is taking slightly longer than usual due to API load — holding connection for the complete dossier.
        </p>
      )}

      <div className="loader-skeleton" aria-hidden="true">
        <div className="skel-row">
          <div className="skel-block w-30" />
          <div className="skel-block w-65" />
        </div>
        <div className="skel-line w-90" />
        <div className="skel-line w-75" />
      </div>
    </section>
  );
}
