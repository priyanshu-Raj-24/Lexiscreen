// In-built online logistic AI scorer that learns over time

const FEATURE_NAMES = [
  'reversals',
  'phoneticSpelling',
  'spacingAndSize',
  'hesitations',
  'repetitionsSkips',
  'paceAndCorrections',
];

// Bootstrap weights learned from initial synthetic dyslexia profiles
const DEFAULT_MODEL_STATE = {
  version: 1,
  trainingSamples: 12,
  feedbackUpdates: 0,
  learningRate: 0.18,
  bias: -2.15,
  weights: {
    reversals: 1.45,
    phoneticSpelling: 1.35,
    spacingAndSize: 0.95,
    hesitations: 1.25,
    repetitionsSkips: 1.15,
    paceAndCorrections: 1.05,
  },
  lastUpdatedAt: new Date().toISOString(),
};

function sigmoid(z) {
  return 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
}

// Convert signal scores into 0..1 feature vector
export function extractFeatureVector(signals) {
  const vec = {};
  for (const sig of signals) {
    vec[sig.id] = sig.maxWeight > 0 ? sig.score / sig.maxWeight : 0;
  }
  return vec;
}

export function createInitialModelState() {
  return JSON.parse(JSON.stringify(DEFAULT_MODEL_STATE));
}

// Predict 0..100 risk score and level from current weights
export function predictWithAdaptiveAi(signals, modelState) {
  const state = modelState || DEFAULT_MODEL_STATE;
  const vec = extractFeatureVector(signals);

  let z = state.bias;
  for (const name of FEATURE_NAMES) {
    z += (state.weights[name] || 0) * (vec[name] || 0);
  }

  const probability = sigmoid(z);
  const score = Math.round(probability * 100);

  let riskLevel = 'LOW';
  if (score >= 60) riskLevel = 'HIGH';
  else if (score >= 32) riskLevel = 'MODERATE';

  return {
    score,
    probability: Number(probability.toFixed(3)),
    riskLevel,
    trainingSamples: state.trainingSamples,
    feedbackUpdates: state.feedbackUpdates,
    weights: { ...state.weights },
  };
}

// Run one online gradient step to update weights
export function trainAdaptiveAiStep(modelState, signals, targetScore01, isExplicitFeedback = false) {
  const state = modelState ? JSON.parse(JSON.stringify(modelState)) : createInitialModelState();
  const vec = extractFeatureVector(signals);

  let z = state.bias;
  for (const name of FEATURE_NAMES) {
    z += (state.weights[name] || 0) * (vec[name] || 0);
  }
  const pred = sigmoid(z);
  const error = targetScore01 - pred;

  // Use stronger learning rate on explicit human feedback
  const lr = isExplicitFeedback ? state.learningRate : state.learningRate * 0.35;

  state.bias = Number((state.bias + lr * error).toFixed(4));
  for (const name of FEATURE_NAMES) {
    const updated = (state.weights[name] || 0) + lr * error * (vec[name] || 0);
    // Clamp weights so one feature stays bounded
    state.weights[name] = Number(Math.max(0.1, Math.min(3.5, updated)).toFixed(4));
  }

  state.trainingSamples += 1;
  if (isExplicitFeedback) state.feedbackUpdates += 1;
  state.lastUpdatedAt = new Date().toISOString();
  return state;
}

// Compare rule-based engine and in-built adaptive AI outputs
export function buildDualComparison(ruleReport, aiPrediction, geminiAiResult = null) {
  const diff = Math.abs(ruleReport.totalScore - aiPrediction.score);
  const sameLevel = ruleReport.riskLevel === aiPrediction.riskLevel;

  let agreement = 'Exact Match';
  if (!sameLevel && diff >= 18) agreement = 'Divergent';
  else if (!sameLevel || diff >= 10) agreement = 'Close';

  const summary = sameLevel
    ? `Both the Rule-Based Scorer (${ruleReport.totalScore}/100, ${ruleReport.riskLevel}) and the In-Built Self-Training AI (${aiPrediction.score}/100, ${aiPrediction.riskLevel}) agree on ${ruleReport.riskLevel} indicators.`
    : `Rule-Based Scorer flagged ${ruleReport.riskLevel} (${ruleReport.totalScore}/100) while In-Built Self-Training AI estimated ${aiPrediction.riskLevel} (${aiPrediction.score}/100). Multi-signal rules safeguard against single-feature spikes.`;

  return {
    agreement,
    scoreDelta: diff,
    summary,
    ruleEngine: {
      label: 'Current Rule-Based Scorer',
      score: ruleReport.totalScore,
      riskLevel: ruleReport.riskLevel,
      flaggedCount: ruleReport.flaggedSignalCount,
    },
    adaptiveAi: {
      label: 'In-Built Self-Training AI',
      score: aiPrediction.score,
      probability: aiPrediction.probability,
      riskLevel: aiPrediction.riskLevel,
      trainingSamples: aiPrediction.trainingSamples,
      feedbackUpdates: aiPrediction.feedbackUpdates,
      weights: aiPrediction.weights,
    },
    geminiAi: geminiAiResult,
  };
}
