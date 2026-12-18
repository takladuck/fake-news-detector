import React from 'react';

export default function CredibilityMeter({ score = 0 }) {
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));

  const getTone = (val) => {
    if (val >= 70) return 'high';
    if (val >= 40) return 'medium';
    return 'low';
  };

  const tone = getTone(clamped);

  return (
    <div className="credibility-meter">
      <div className="meter-number-row">
        <span className={`meter-score ${tone}`}>{clamped}</span>
        <span className="meter-denom mono">/ 100</span>
      </div>
      <div className="meter-track" aria-hidden="true">
        <div className={`meter-fill ${tone}`} style={{ width: `${clamped}%` }} />
        <span className="meter-tick" style={{ left: '40%' }} />
        <span className="meter-tick" style={{ left: '70%' }} />
      </div>
      <div className="meter-scale mono">
        <span>0</span>
        <span>40</span>
        <span>70</span>
        <span>100</span>
      </div>
    </div>
  );
}
