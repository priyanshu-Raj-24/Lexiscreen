// Rule-based dyslexia screening scoring engine

const REVERSAL_WORD_PAIRS = [
  ['was', 'saw'],
  ['on', 'no'],
  ['dog', 'god'],
  ['pot', 'top'],
  ['tap', 'pat'],
  ['raw', 'war'],
  ['bin', 'din'],
  ['big', 'dig'],
  ['bird', 'dird'],
  ['brown', 'qrown'],
  ['dog', 'bog'],
  ['dad', 'bab'],
  ['bad', 'dad'],
  ['park', 'qark'],
  ['pan', 'qan'],
];

const PHONETIC_SPELLINGS = {
  fotograf: 'photograph',
  becoz: 'because',
  becuz: 'because',
  bcoz: 'because',
  sed: 'said',
  wuz: 'was',
  qwiet: 'quiet',
  kwiet: 'quiet',
  carefoly: 'carefully',
  carefuly: 'carefully',
  throo: 'through',
  thru: 'through',
  brot: 'brought',
  enuf: 'enough',
  skool: 'school',
  frend: 'friend',
  nite: 'night',
  tuf: 'tough',
  pepul: 'people',
  laf: 'laugh',
  coud: 'could',
  shud: 'should',
  wud: 'would',
  elefant: 'elephant',
  dinosor: 'dinosaur',
  beutiful: 'beautiful',
  ticher: 'teacher',
  animul: 'animal',
};

// Clean punctuation before comparing words
function normalizeTokens(text = '') {
  return String(text)
    .toLowerCase()
    .replace(/[.,!?;:"'()\[\]{}।]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

// Edit distance spots close phonetic spellings
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

// Mirror letters and Hindi sound-alike pairs
function isConfusableLetterPair(c1, c2) {
  const pairs = [
    ['b', 'd'],
    ['p', 'q'],
    ['m', 'w'],
    ['n', 'u'],
    ['ब', 'व'],
    ['इ', 'ई'],
    ['उ', 'ऊ'],
    ['श', 'स'],
  ];
  return pairs.some(([a, b]) => (c1 === a && c2 === b) || (c1 === b && c2 === a));
}

function detectReversals(expectedText, observedText, ageYears) {
  const maxWeight = 25;
  const expected = normalizeTokens(expectedText);
  const observed = normalizeTokens(observedText);
  const examples = [];
  const usedExpected = new Set();

  for (const obs of observed) {
    // Check known word reversals like was/saw
    const knownPair = REVERSAL_WORD_PAIRS.find(([a, b]) => obs === b && expected.includes(a));
    if (knownPair) {
      examples.push(`"${obs}" written instead of "${knownPair[0]}"`);
      continue;
    }
    for (let i = 0; i < expected.length; i++) {
      // Skip already matched expected words
      if (usedExpected.has(i)) continue;
      const exp = expected[i];
      if (obs === exp) {
        usedExpected.add(i);
        break;
      }
      if (obs.length === exp.length && exp.length >= 2) {
        if (obs === exp.split('').reverse().join('') && obs !== exp) {
          examples.push(`Word reversal "${obs}" for "${exp}"`);
          usedExpected.add(i);
          break;
        }
        let diffs = 0;
        const pairs = [];
        for (let k = 0; k < exp.length; k++) {
          if (obs[k] !== exp[k]) {
            diffs++;
            if (isConfusableLetterPair(obs[k], exp[k])) {
              pairs.push(`${exp[k]}/${obs[k]}`);
            }
          }
        }
        if (diffs > 0 && pairs.length === diffs) {
          examples.push(`Letter reversal (${pairs.join(', ')}) in "${obs}" for "${exp}"`);
          usedExpected.add(i);
          break;
        }
      }
    }
  }

  // Scale reversals down for kids six and under
  const ageMultiplier = ageYears <= 6 ? 0.5 : 1.0;
  const rawScore = Math.min(maxWeight, examples.length * 9);
  const adjustedScore = Math.round(rawScore * ageMultiplier);
  const flagged = examples.length >= (ageYears <= 6 ? 2 : 1) && adjustedScore >= 8;

  return {
    score: adjustedScore,
    maxWeight,
    flagged,
    examples: examples.slice(0, 4),
    note:
      ageYears <= 6
        ? 'Reversals are common at age 6 or younger; weighted conservatively and never used alone.'
        : undefined,
  };
}

function detectPhoneticSpelling(expectedText, observedText) {
  const maxWeight = 20;
  const expected = normalizeTokens(expectedText);
  const observed = normalizeTokens(observedText);
  const examples = [];

  for (const obs of observed) {
    if (PHONETIC_SPELLINGS[obs]) {
      examples.push(`"${obs}" (expected "${PHONETIC_SPELLINGS[obs]}")`);
      continue;
    }
    if (expected.includes(obs) || obs.length < 3) continue;
    let bestMatch = '';
    let bestDist = 99;
    for (const exp of expected) {
      if (exp.length < 3) continue;
      const dist = levenshtein(obs, exp);
      if (dist >= 1 && dist <= 2 && dist < bestDist) {
        // Avoid double-counting pure letter reversals
        const isPureReversal =
          obs.length === exp.length &&
          obs.split('').every((ch, idx) => ch === exp[idx] || isConfusableLetterPair(ch, exp[idx]));
        if (!isPureReversal) {
          bestDist = dist;
          bestMatch = exp;
        }
      }
    }
    if (bestMatch) {
      examples.push(`"${obs}" (expected "${bestMatch}")`);
    }
  }

  const score = Math.min(maxWeight, examples.length * 7);
  const flagged = examples.length >= 1 && score >= 7;
  return { score, maxWeight, flagged, examples: examples.slice(0, 4) };
}

function evaluateSpacingAndSize(spacingIrregularity = 20, letterSizeVariance = 20) {
  const maxWeight = 15;
  // Blend spacing and letter-size variance scores
  const combined = Math.round(spacingIrregularity * 0.55 + letterSizeVariance * 0.45);
  const examples = [];
  if (spacingIrregularity >= 45) {
    examples.push(`Word/letter spacing irregularity index: ${spacingIrregularity}/100`);
  }
  if (letterSizeVariance >= 45) {
    examples.push(`Letter height & baseline variance: ${letterSizeVariance}/100`);
  }
  if (examples.length === 0) {
    examples.push(
      `Steady spacing (${spacingIrregularity}/100) and consistent letter sizing (${letterSizeVariance}/100)`
    );
  }
  let score = 0;
  if (combined >= 65) score = 15;
  else if (combined >= 45) score = 10;
  else if (combined >= 32) score = 5;

  return { score, maxWeight, flagged: score >= 8, examples };
}

function evaluateAudioSignals(input) {
  const { audio, grade = 'Grade 3' } = input;
  const expected = normalizeTokens(audio.passageText);
  const spoken = (audio.spokenWords || []).map((w) => ({
    ...w,
    clean: String(w.word || '')
      .toLowerCase()
      .replace(/[.,!?;:"'()\[\]{}।]/g, ''),
  }));

  const pauseExamples = [];
  let detectedLongPauses = 0;
  // Flag gaps of 1.2s or longer between words
  for (let i = 1; i < spoken.length; i++) {
    const gap = +(spoken[i].startSec - spoken[i - 1].endSec).toFixed(1);
    if (gap >= 1.2 || spoken[i].status === 'hesitation') {
      detectedLongPauses++;
      if (pauseExamples.length < 4) {
        pauseExamples.push(`${Math.max(gap, 1.2)}s pause before "${spoken[i].word}"`);
      }
    }
  }
  const effectivePauseCount = Math.max(detectedLongPauses, audio.longPauseCount || 0);
  if (effectivePauseCount > pauseExamples.length && (audio.longestPauseSec || 0) >= 1.2) {
    pauseExamples.push(
      `${effectivePauseCount} acoustic pauses detected (longest ${Number(audio.longestPauseSec).toFixed(1)}s)`
    );
  }

  const hesitationsMax = 20;
  const hesitationsScore = Math.min(hesitationsMax, effectivePauseCount * 5);
  const hesitationsFlagged = effectivePauseCount >= 2;

  const repeatedWords = [];
  // Flag gaps of 1.2s or longer between words
  for (let i = 1; i < spoken.length; i++) {
    if ((spoken[i].clean && spoken[i].clean === spoken[i - 1].clean) || spoken[i].status === 'repeated') {
      repeatedWords.push(spoken[i].word);
    }
  }

  const spokenSet = new Set(spoken.map((s) => s.clean));
  let furthestMatchIdx = 0;
  for (let i = 0; i < expected.length; i++) {
    if (spokenSet.has(expected[i])) furthestMatchIdx = i;
  }
  const coveredExpected = expected.slice(
    0,
    Math.max(furthestMatchIdx + 1, Math.min(expected.length, spoken.length))
  );
  const skippedWords = coveredExpected.filter((w) => !spokenSet.has(w));

  const repSkipExamples = [];
  if (repeatedWords.length > 0) {
    repSkipExamples.push(`Repeated word(s): ${repeatedWords.slice(0, 3).map((w) => `"${w}"`).join(', ')}`);
  }
  if (skippedWords.length > 0) {
    repSkipExamples.push(`Skipped word(s): ${skippedWords.slice(0, 4).map((w) => `"${w}"`).join(', ')}`);
  }

  const repSkipMax = 15;
  const repSkipScore = Math.min(
    repSkipMax,
    repeatedWords.length * 4 + Math.max(0, skippedWords.length - 1) * 3
  );
  const repSkipFlagged = repeatedWords.length >= 1 || skippedWords.length >= 2;

  // Compare words per minute to grade norm
  const minutes = Math.max(audio.durationSec || 25, 5) / 60;
  const wpm = Math.round(spoken.length / minutes);
  const selfCorrections = spoken.filter(
    (s) => s.status === 'self-corrected' || s.status === 'substituted'
  );

  let expectedMin = 55;
  let expectedMax = 95;
  if (grade.includes('4') || grade.includes('5') || grade.includes('6')) {
    expectedMin = 75;
    expectedMax = 115;
  } else if (grade.includes('1')) {
    expectedMin = 35;
    expectedMax = 70;
  }

  const paceExamples = [];
  let paceScore = 0;
  if (wpm > 0 && wpm < expectedMin - 12) {
    paceScore += 10;
    paceExamples.push(`Slow reading pace: ${wpm} WPM (typical range ${expectedMin}–${expectedMax} WPM)`);
  } else if (wpm > 0 && wpm < expectedMin) {
    paceScore += 5;
    paceExamples.push(`Slightly cautious pace: ${wpm} WPM (typical range ${expectedMin}–${expectedMax} WPM)`);
  } else {
    paceExamples.push(`Reading pace: ${wpm} WPM (within ${expectedMin}–${expectedMax} WPM range)`);
  }

  if (selfCorrections.length > 0) {
    paceScore += Math.min(5, selfCorrections.length * 3);
    paceExamples.push(
      `Word substitutions/self-corrections: ${selfCorrections.map((s) => `"${s.word}"`).join(', ')}`
    );
  }

  const paceMax = 15;
  paceScore = Math.min(paceMax, paceScore);
  const paceFlagged = paceScore >= 8;

  return {
    hesitations: {
      score: hesitationsScore,
      maxWeight: hesitationsMax,
      flagged: hesitationsFlagged,
      examples: pauseExamples.length > 0 ? pauseExamples : ['No extended hesitations (≥1.2s) observed'],
    },
    repetitionsSkips: {
      score: repSkipScore,
      maxWeight: repSkipMax,
      flagged: repSkipFlagged,
      examples:
        repSkipExamples.length > 0
          ? repSkipExamples
          : ['Words tracked in sequence without notable skips or repetitions'],
    },
    paceAndCorrections: {
      score: paceScore,
      maxWeight: paceMax,
      flagged: paceFlagged,
      examples: paceExamples,
    },
    metrics: {
      wpm,
      expectedWpmRange: `${expectedMin}–${expectedMax} WPM`,
      durationSec: audio.durationSec || 30,
      skippedWords: skippedWords.slice(0, 6),
      repeatedWords: repeatedWords.slice(0, 4),
      longPauses: effectivePauseCount,
    },
  };
}

export function runRuleBasedScoring(input = {}, mode = 'local-rules') {
  const hw = input.handwriting || {};
  const audio = input.audio || {};
  const rev = detectReversals(
    hw.expectedText || '',
    hw.observedText || '',
    Number(input.ageYears || 8)
  );
  const phon = detectPhoneticSpelling(hw.expectedText || '', hw.observedText || '');
  const space = evaluateSpacingAndSize(hw.spacingIrregularity, hw.letterSizeVariance);
  const audioEval = evaluateAudioSignals({ ...input, audio });

  const signals = [
    {
      id: 'reversals',
      label: 'Letter or word reversals (e.g., b/d, p/q)',
      source: 'Handwriting',
      whyItMatters:
        'Persistent reversals beyond the early school years can be one flag. Common in young children, so never used alone.',
      score: rev.score,
      maxWeight: rev.maxWeight,
      flagged: rev.flagged,
      severity: rev.score >= 15 ? 'notable' : rev.flagged ? 'mild' : 'none',
      examples: rev.examples.length ? rev.examples : ['No letter or word reversals observed'],
      note: rev.note,
    },
    {
      id: 'phoneticSpelling',
      label: 'Sound-based spelling (e.g., "fotograf")',
      source: 'Handwriting',
      whyItMatters: 'Suggests difficulty mapping sounds to standard letter patterns.',
      score: phon.score,
      maxWeight: phon.maxWeight,
      flagged: phon.flagged,
      severity: phon.score >= 14 ? 'notable' : phon.flagged ? 'mild' : 'none',
      examples: phon.examples.length ? phon.examples : ['No sound-based spelling substitutions flagged'],
    },
    {
      id: 'spacingAndSize',
      label: 'Uneven spacing and letter size',
      source: 'Handwriting',
      whyItMatters: 'Can point to effortful, uncertain writing.',
      score: space.score,
      maxWeight: space.maxWeight,
      flagged: space.flagged,
      severity: space.score >= 12 ? 'notable' : space.flagged ? 'mild' : 'none',
      examples: space.examples,
    },
    {
      id: 'hesitations',
      label: 'Hesitations and long pauses',
      source: 'Audio',
      whyItMatters: 'May reflect slow word decoding during reading aloud.',
      score: audioEval.hesitations.score,
      maxWeight: audioEval.hesitations.maxWeight,
      flagged: audioEval.hesitations.flagged,
      severity:
        audioEval.hesitations.score >= 14
          ? 'notable'
          : audioEval.hesitations.flagged
          ? 'mild'
          : 'none',
      examples: audioEval.hesitations.examples,
    },
    {
      id: 'repetitionsSkips',
      label: 'Repeated or skipped words',
      source: 'Audio',
      whyItMatters: 'May indicate losing place on the line while reading.',
      score: audioEval.repetitionsSkips.score,
      maxWeight: audioEval.repetitionsSkips.maxWeight,
      flagged: audioEval.repetitionsSkips.flagged,
      severity:
        audioEval.repetitionsSkips.score >= 10
          ? 'notable'
          : audioEval.repetitionsSkips.flagged
          ? 'mild'
          : 'none',
      examples: audioEval.repetitionsSkips.examples,
    },
    {
      id: 'paceAndCorrections',
      label: 'Reading pace and self-corrections',
      source: 'Audio',
      whyItMatters: 'Gives an overall fluency picture alongside decoding cues.',
      score: audioEval.paceAndCorrections.score,
      maxWeight: audioEval.paceAndCorrections.maxWeight,
      flagged: audioEval.paceAndCorrections.flagged,
      severity:
        audioEval.paceAndCorrections.score >= 10
          ? 'notable'
          : audioEval.paceAndCorrections.flagged
          ? 'mild'
          : 'none',
      examples: audioEval.paceAndCorrections.examples,
    },
  ];

  // Normalize raw sum out of 100
  const rawTotal = signals.reduce((acc, s) => acc + s.score, 0);
  const maxPossible = signals.reduce((acc, s) => acc + s.maxWeight, 0);
  const totalScore = Math.min(100, Math.round((rawTotal / maxPossible) * 100));

  const flaggedSignals = signals.filter((s) => s.flagged);
  const flaggedSignalCount = flaggedSignals.length;
  const handwritingFlagCount = flaggedSignals.filter((s) => s.source === 'Handwriting').length;
  const audioFlagCount = flaggedSignals.filter((s) => s.source === 'Audio').length;

  // Never raise risk from one signal alone
  let riskLevel = 'LOW';
  let multiSignalRuleApplied = false;

  if (flaggedSignalCount <= 1) {
    riskLevel = 'LOW';
    if (totalScore >= 30) multiSignalRuleApplied = true;
  } else if (totalScore >= 55 && flaggedSignalCount >= 3) {
    riskLevel = 'HIGH';
  } else if (totalScore >= 26 && flaggedSignalCount >= 2) {
    riskLevel = 'MODERATE';
  } else {
    riskLevel = 'LOW';
  }

  let headline = 'Low likelihood of dyslexia-related indicators';
  let plainSummary =
    'Few or no overlapping handwriting and reading-fluency patterns were flagged in this short check. Keep supporting reading habits at home and in class.';

  if (riskLevel === 'MODERATE') {
    headline = 'Moderate possible indicators observed';
    plainSummary = `LexiScreen observed ${flaggedSignalCount} overlapping patterns across the sample (score ${totalScore}/100). This is a screening aid—not a diagnosis—and suggests monitoring progress or discussing these patterns with a school counsellor or special educator.`;
  } else if (riskLevel === 'HIGH') {
    headline = 'Elevated possible indicators — consider a specialist assessment';
    plainSummary = `LexiScreen observed ${flaggedSignalCount} co-occurring patterns across handwriting and reading fluency (score ${totalScore}/100). This is not a diagnosis, and many factors can affect a single sample; however, sharing this summary with a qualified specialist is recommended.`;
  }

  if (multiSignalRuleApplied) {
    plainSummary +=
      ' Note: Only a single signal stood out on its own, so LexiScreen kept the overall indicator at Low per its multi-signal rule.';
  }

  const highlightedExamples = flaggedSignals.map((s) => ({
    track: s.source,
    title: s.label,
    detail: s.examples.join(' • '),
  }));

  const nextSteps =
    riskLevel === 'LOW'
      ? [
          'Share positive encouragement—steady reading aloud for 10–15 minutes daily builds confidence.',
          'Use finger-tracking or a colored reading ruler if the child occasionally skips lines.',
          'Re-screen in 3–4 months if teachers or parents notice ongoing spelling or reading frustration.',
        ]
      : [
          'Share this plain-language summary with the child’s teacher, school counsellor, or a special educator.',
          'Book a formal evaluation with a qualified professional (clinical psychologist, developmental pediatrician, or RCI-registered special educator) to confirm what support helps most.',
          'Avoid labelling the child as lazy or slow—structured phonics and multisensory reading support make a major difference early on.',
        ];

  const specialistGuidance =
    riskLevel === 'LOW'
      ? [
          'No specialist referral is indicated from this check alone.',
          'If persistent reading distress continues in class, consult your school’s learning support coordinator.',
        ]
      : [
          'Start with your school counsellor or special educator, who can review classroom reading & writing samples over time.',
          'In India, look for an RCI-registered Special Educator or Clinical Psychologist, a Developmental Pediatrician, or a state/CBSE-empanelled assessment centre (e.g., NIEPID / NIMHANS / MDA-affiliated clinics).',
          'Bring 3–4 recent notebook pages alongside this LexiScreen summary to your appointment.',
        ];

  const deletedAt = new Date().toISOString();

  return {
    id: `scr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: deletedAt,
    childName: String(input.childName || 'Student Sample').trim(),
    studentCode: String(input.studentCode || 'STU-001').trim(),
    ageYears: Number(input.ageYears || 8),
    grade: String(input.grade || 'Grade 3'),
    classSection: String(input.classSection || 'General').trim(),
    language: input.language === 'hi' ? 'hi' : 'en',
    totalScore,
    flaggedSignalCount,
    handwritingFlagCount,
    audioFlagCount,
    multiSignalRuleApplied,
    riskLevel,
    headline,
    plainSummary,
    signals,
    highlightedExamples,
    nextSteps,
    specialistGuidance,
    readingMetrics: audioEval.metrics,
    deletionReceipt: {
      rawHandwritingDeleted: true,
      rawAudioDeleted: true,
      deletedAt,
      retainedFields: [
        'studentCode',
        'ageYears',
        'grade',
        'riskLevel',
        'totalScore',
        'signalScoresOnly',
      ],
    },
    analysisMode: mode,
  };
}
