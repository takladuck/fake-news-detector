export const SAMPLE_ARTICLES = [
  {
    id: 'sensationalist',
    label: 'Sensationalist Clickbait',
    badge: 'Low Credibility',
    inputType: 'text',
    content: `BREAKING NEWS: SHOCKING Economic Collapse Predicted!

Experts are warning of an imminent economic disaster that could wipe out millions of savings accounts overnight. Unconfirmed reports claim that the real numbers are far worse than officials are admitting.

"This is completely unprecedented," says an anonymous insider. "The public deserves to know the truth before it is too late!"

Critics argue that mainstream media is hiding crucial information from everyday citizens. You won't believe what independent analysts have uncovered in secret memos.`,
  },
  {
    id: 'wire',
    label: 'Objective Wire Report',
    badge: 'High Credibility',
    inputType: 'text',
    content: `Central Bank Holds Benchmark Interest Rate Steady Amid Cooling Inflation

FRANKFURT — The European Central Bank left its benchmark deposit rate unchanged at 3.25% on Thursday after annual headline inflation eased to 2.3% in November, matching consensus estimates from 34 surveyed economists.

"Recent indicators confirm that disinflation remains broadly on track, though services price growth warrants continued vigilance," Governing Council spokesperson Elena Lindqvist said during a scheduled press briefing.

According to Eurostat data published earlier this week, core inflation excluding energy and food edged down 0.2 percentage points to 2.7%, while industrial output rose 0.4% quarter-over-quarter.`,
  },
  {
    id: 'partisan',
    label: 'Opinion / Framing Piece',
    badge: 'Bias Analysis',
    inputType: 'text',
    content: `Why the New Urban Transit Mandate Will Hurt Working Families

Lawmakers pushed through another sweeping metropolitan transit surcharge yesterday, ignoring warnings from small business coalitions across three districts. Proponents claim the $1.4 billion package will cut commuter delays by 18% over five years, yet commuters are already paying record fuel taxes.

"This policy shifts the financial burden onto suburban tradespeople who have no viable rail alternative," argued Marcus Vance of the Regional Commerce Alliance. Meanwhile, city planners insist congestion pricing is the only proven mechanism to modernize aging rail corridors.`,
  },
];

export const OFFLINE_SAMPLE_RESULT = {
  credibilityScore: 28,
  biasScore: -12,
  biasLabel: 'Center',
  category: 'Not Credible',
  summary:
    'The excerpt relies heavily on urgent, sensationalist framing and anonymous sourcing without verifiable statistics, named institutions, or primary documentation.',
  sentiment: {
    polarity: 'Negative',
    score: -0.78,
    tone: 'Alarmist',
  },
  claims: [
    {
      text: 'An imminent economic disaster could wipe out millions of savings accounts overnight.',
      verified: false,
      status: 'Unverified',
      confidence: 0.91,
      rationale: 'No named economic institution, dataset, or regulatory filing supports this assertion.',
    },
    {
      text: 'An anonymous insider stated officials are concealing worse economic numbers.',
      verified: false,
      status: 'Disputed',
      confidence: 0.85,
      rationale: 'Relies on uncorroborated anonymous attribution paired with conspiracy framing.',
    },
  ],
  entities: [
    { name: 'Anonymous Insider', type: 'Person', context: 'Uncorroborated source quoted in excerpt' },
    { name: 'Mainstream Media', type: 'Organization', context: 'Target of unsubstantiated concealment claim' },
  ],
  emotionalTriggers: [
    'BREAKING NEWS',
    'SHOCKING',
    'IMMINENT',
    'UNPRECEDENTED',
    'ANONYMOUS INSIDER',
    'MAINSTREAM MEDIA',
  ],
  triggerDetails: [
    { phrase: 'BREAKING NEWS', category: 'Urgency', count: 1 },
    { phrase: 'SHOCKING', category: 'Sensationalism', count: 1 },
    { phrase: 'ANONYMOUS INSIDER', category: 'Anonymous Attribution', count: 1 },
    { phrase: 'MAINSTREAM MEDIA', category: 'Conspiracy Framing', count: 1 },
  ],
  sourceReputation: 45,
  factCheckResults: 0,
  writingQuality: 38,
  redFlags: [
    'Reliance on anonymous insider attribution with zero named experts',
    'Conspiracy framing claiming mainstream media is hiding information',
    'All-caps headline urgency paired with hyperbolic predictions',
  ],
  recommendations: [
    'High sensationalism detected (6 emotional triggers) — verify primary sources independently.',
    'Check official central bank or treasury releases before accepting collapse claims.',
    'Look for named economists, peer-reviewed data, and direct institutional citations.',
  ],
  linguisticMetrics: {
    wordCount: 78,
    sentenceCount: 7,
    avgSentenceLength: 11.1,
    lexicalDiversity: 0.82,
    fleschReadingEase: 41.2,
    uppercaseRatio: 0.038,
    exclamationCount: 2,
    questionCount: 0,
    quoteCount: 2,
    numericDataPoints: 0,
    sensationalismIndex: 74,
    objectivityScore: 34,
  },
  verificationLinks: [
    {
      label: 'Google Fact Check Explorer',
      provider: 'Google Fact Check',
      url: 'https://toolbox.google.com/factcheck/explorer/search/economic%20collapse%20savings%20accounts;hl=en',
      query: 'economic collapse savings accounts',
    },
    {
      label: 'Reuters Coverage Search',
      provider: 'Reuters',
      url: 'https://www.reuters.com/site-search/?query=economic%20collapse%20savings%20accounts',
      query: 'economic collapse savings accounts',
    },
  ],
  similarArticles: [],
  analysisMethod: 'Hydrogen AI (22%) · Source (45%) · Writing (38%) · Objectivity (26%)',
  telemetry: {
    model: 'gemini-4-hydrogen',
    thinkingLevel: 'LOW',
    cacheHit: false,
    scrapeMs: 0,
    forensicsMs: 2,
    llmMs: 0,
    totalMs: 2,
    contentHash: 'offline-demo',
  },
  isOfflinePreview: true,
};
