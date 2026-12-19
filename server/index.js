import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runRuleBasedScoring } from './scoringEngine.js';
import {
  buildDualComparison,
  createInitialModelState,
  predictWithAdaptiveAi,
  trainAdaptiveAiStep,
} from './adaptiveModel.js';

// Keep scores locally; temp uploads get deleted immediately
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'screenings.json');
const MODEL_FILE = path.join(DATA_DIR, 'adaptive-model.json');
const TEMP_UPLOAD_DIR = path.join(os.tmpdir(), 'lexiscreen-temp-uploads');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(TEMP_UPLOAD_DIR, { recursive: true });

// Remove any orphaned temp files left behind by an unclean exit
try {
  for (const entry of fs.readdirSync(TEMP_UPLOAD_DIR)) {
    try {
      fs.unlinkSync(path.join(TEMP_UPLOAD_DIR, entry));
    } catch {
      // ignore
    }
  }
} catch {
  // ignore
}

// Limit uploads to 15 MB per file and restrict to image/audio MIME types
const upload = multer({
  dest: TEMP_UPLOAD_DIR,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok =
      file.mimetype.startsWith('image/') ||
      file.mimetype.startsWith('audio/') ||
      file.mimetype === 'application/octet-stream';
    if (!ok) return cb(new Error('Only image and audio files are accepted.'));
    cb(null, true);
  },
});

// Starter rows for first-time dashboard preview
const SEED_SCREENINGS = [
  {
    id: 'scr_seed_rohan',
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    childName: 'Rohan K.',
    studentCode: 'STU-304',
    ageYears: 8,
    grade: 'Grade 3',
    classSection: '3-B',
    language: 'en',
    totalScore: 76,
    flaggedSignalCount: 5,
    handwritingFlagCount: 3,
    audioFlagCount: 2,
    multiSignalRuleApplied: false,
    riskLevel: 'HIGH',
    headline: 'Elevated possible indicators — consider a specialist assessment',
    plainSummary:
      'LexiScreen observed 5 co-occurring patterns across handwriting and reading fluency (score 76/100). This is not a diagnosis, and many factors can affect a single sample; however, sharing this summary with a qualified specialist is recommended.',
    signals: [
      {
        id: 'reversals',
        label: 'Letter or word reversals (e.g., b/d, p/q)',
        source: 'Handwriting',
        whyItMatters:
          'Persistent reversals beyond the early school years can be one flag. Common in young children, so never used alone.',
        score: 25,
        maxWeight: 25,
        flagged: true,
        severity: 'notable',
        examples: [
          '"dig" written instead of "big"',
          'Letter reversal (b/d) in "dird" for "bird"',
          '"qrown" written instead of "brown"',
        ],
      },
      {
        id: 'phoneticSpelling',
        label: 'Sound-based spelling (e.g., "fotograf")',
        source: 'Handwriting',
        whyItMatters: 'Suggests difficulty mapping sounds to standard letter patterns.',
        score: 20,
        maxWeight: 20,
        flagged: true,
        severity: 'notable',
        examples: [
          '"fotograf" (expected "photograph")',
          '"becoz" (expected "because")',
          '"wuz" (expected "was")',
        ],
      },
      {
        id: 'spacingAndSize',
        label: 'Uneven spacing and letter size',
        source: 'Handwriting',
        whyItMatters: 'Can point to effortful, uncertain writing.',
        score: 15,
        maxWeight: 15,
        flagged: true,
        severity: 'notable',
        examples: [
          'Word/letter spacing irregularity index: 74/100',
          'Letter height & baseline variance: 68/100',
        ],
      },
      {
        id: 'hesitations',
        label: 'Hesitations and long pauses',
        source: 'Audio',
        whyItMatters: 'May reflect slow word decoding during reading aloud.',
        score: 15,
        maxWeight: 20,
        flagged: true,
        severity: 'notable',
        examples: [
          '2.2s pause before "quietly"',
          '2.0s pause before "wooden"',
          '2.2s pause before "garden"',
        ],
      },
      {
        id: 'repetitionsSkips',
        label: 'Repeated or skipped words',
        source: 'Audio',
        whyItMatters: 'May indicate losing place on the line while reading.',
        score: 10,
        maxWeight: 15,
        flagged: true,
        severity: 'notable',
        examples: ['Repeated word(s): "the"', 'Skipped word(s): "down", "small"'],
      },
      {
        id: 'paceAndCorrections',
        label: 'Reading pace and self-corrections',
        source: 'Audio',
        whyItMatters: 'Gives an overall fluency picture alongside decoding cues.',
        score: 8,
        maxWeight: 15,
        flagged: true,
        severity: 'mild',
        examples: ['Slightly cautious pace: 50 WPM (typical range 55–95 WPM)'],
      },
    ],
    highlightedExamples: [
      {
        track: 'Handwriting',
        title: 'Letter or word reversals (e.g., b/d, p/q)',
        detail: '"dig" written instead of "big" • Letter reversal (b/d) in "dird" for "bird"',
      },
      {
        track: 'Handwriting',
        title: 'Sound-based spelling (e.g., "fotograf")',
        detail: '"fotograf" (expected "photograph") • "becoz" (expected "because")',
      },
      {
        track: 'Audio',
        title: 'Hesitations and long pauses',
        detail: '2.2s pause before "quietly" • 2.0s pause before "wooden"',
      },
    ],
    nextSteps: [
      'Share this plain-language summary with the child’s teacher, school counsellor, or a special educator.',
      'Book a formal evaluation with a qualified professional (clinical psychologist, developmental pediatrician, or RCI-registered special educator).',
    ],
    specialistGuidance: [
      'In India, look for an RCI-registered Special Educator or Clinical Psychologist, or a CBSE/state-empanelled assessment centre.',
    ],
    readingMetrics: {
      wpm: 50,
      expectedWpmRange: '55–95 WPM',
      durationSec: 30,
      skippedWords: ['down', 'small'],
      repeatedWords: ['the'],
      longPauses: 4,
    },
    deletionReceipt: {
      rawHandwritingDeleted: true,
      rawAudioDeleted: true,
      deletedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      retainedFields: ['studentCode', 'ageYears', 'grade', 'riskLevel', 'totalScore', 'signalScoresOnly'],
    },
    analysisMode: 'local-rules',
  },
  {
    id: 'scr_seed_ananya',
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    childName: 'Ananya M.',
    studentCode: 'STU-412',
    ageYears: 9,
    grade: 'Grade 4',
    classSection: '4-A',
    language: 'en',
    totalScore: 34,
    flaggedSignalCount: 2,
    handwritingFlagCount: 1,
    audioFlagCount: 1,
    multiSignalRuleApplied: false,
    riskLevel: 'MODERATE',
    headline: 'Moderate possible indicators observed',
    plainSummary:
      'LexiScreen observed 2 overlapping patterns across the sample (score 34/100). This is a screening aid—not a diagnosis—and suggests monitoring progress or discussing these patterns with a school counsellor or special educator.',
    signals: [
      {
        id: 'reversals',
        label: 'Letter or word reversals (e.g., b/d, p/q)',
        source: 'Handwriting',
        whyItMatters:
          'Persistent reversals beyond the early school years can be one flag. Common in young children, so never used alone.',
        score: 0,
        maxWeight: 25,
        flagged: false,
        severity: 'none',
        examples: ['No letter or word reversals observed'],
      },
      {
        id: 'phoneticSpelling',
        label: 'Sound-based spelling (e.g., "fotograf")',
        source: 'Handwriting',
        whyItMatters: 'Suggests difficulty mapping sounds to standard letter patterns.',
        score: 14,
        maxWeight: 20,
        flagged: true,
        severity: 'notable',
        examples: ['"throo" (expected "through")', '"becoz" (expected "because")'],
      },
      {
        id: 'spacingAndSize',
        label: 'Uneven spacing and letter size',
        source: 'Handwriting',
        whyItMatters: 'Can point to effortful, uncertain writing.',
        score: 5,
        maxWeight: 15,
        flagged: false,
        severity: 'none',
        examples: ['Steady spacing (42/100) and consistent letter sizing (36/100)'],
      },
      {
        id: 'hesitations',
        label: 'Hesitations and long pauses',
        source: 'Audio',
        whyItMatters: 'May reflect slow word decoding during reading aloud.',
        score: 10,
        maxWeight: 20,
        flagged: true,
        severity: 'mild',
        examples: ['1.7s pause before "gathered"', '1.7s pause before "umbrella"'],
      },
      {
        id: 'repetitionsSkips',
        label: 'Repeated or skipped words',
        source: 'Audio',
        whyItMatters: 'May indicate losing place on the line while reading.',
        score: 0,
        maxWeight: 15,
        flagged: false,
        severity: 'none',
        examples: ['Words tracked in sequence without notable skips or repetitions'],
      },
      {
        id: 'paceAndCorrections',
        label: 'Reading pace and self-corrections',
        source: 'Audio',
        whyItMatters: 'Gives an overall fluency picture alongside decoding cues.',
        score: 0,
        maxWeight: 15,
        flagged: false,
        severity: 'none',
        examples: ['Reading pace: 77 WPM (within 75–115 WPM range)'],
      },
    ],
    highlightedExamples: [
      {
        track: 'Handwriting',
        title: 'Sound-based spelling (e.g., "fotograf")',
        detail: '"throo" (expected "through") • "becoz" (expected "because")',
      },
      {
        track: 'Audio',
        title: 'Hesitations and long pauses',
        detail: '1.7s pause before "gathered" • 1.7s pause before "umbrella"',
      },
    ],
    nextSteps: [
      'Share this plain-language summary with the child’s teacher or school counsellor.',
      'Re-check fluency after targeted syllable/phonics practice.',
    ],
    specialistGuidance: [
      'Start with your school counsellor or special educator to review classroom writing samples over time.',
    ],
    readingMetrics: {
      wpm: 77,
      expectedWpmRange: '75–115 WPM',
      durationSec: 29,
      skippedWords: [],
      repeatedWords: [],
      longPauses: 2,
    },
    deletionReceipt: {
      rawHandwritingDeleted: true,
      rawAudioDeleted: true,
      deletedAt: new Date(Date.now() - 86400000).toISOString(),
      retainedFields: ['studentCode', 'ageYears', 'grade', 'riskLevel', 'totalScore', 'signalScoresOnly'],
    },
    analysisMode: 'local-rules',
  },
  {
    id: 'scr_seed_kabir',
    createdAt: new Date(Date.now() - 3600000 * 6).toISOString(),
    childName: 'Kabir S.',
    studentCode: 'STU-209',
    ageYears: 7,
    grade: 'Grade 2',
    classSection: '2-A',
    language: 'en',
    totalScore: 5,
    flaggedSignalCount: 0,
    handwritingFlagCount: 0,
    audioFlagCount: 0,
    multiSignalRuleApplied: false,
    riskLevel: 'LOW',
    headline: 'Low likelihood of dyslexia-related indicators',
    plainSummary:
      'Few or no overlapping handwriting and reading-fluency patterns were flagged in this short check. Keep supporting reading habits at home and in class.',
    signals: [
      {
        id: 'reversals',
        label: 'Letter or word reversals (e.g., b/d, p/q)',
        source: 'Handwriting',
        whyItMatters:
          'Persistent reversals beyond the early school years can be one flag. Common in young children, so never used alone.',
        score: 0,
        maxWeight: 25,
        flagged: false,
        severity: 'none',
        examples: ['No letter or word reversals observed'],
      },
      {
        id: 'phoneticSpelling',
        label: 'Sound-based spelling (e.g., "fotograf")',
        source: 'Handwriting',
        whyItMatters: 'Suggests difficulty mapping sounds to standard letter patterns.',
        score: 0,
        maxWeight: 20,
        flagged: false,
        severity: 'none',
        examples: ['No sound-based spelling substitutions flagged'],
      },
      {
        id: 'spacingAndSize',
        label: 'Uneven spacing and letter size',
        source: 'Handwriting',
        whyItMatters: 'Can point to effortful, uncertain writing.',
        score: 0,
        maxWeight: 15,
        flagged: false,
        severity: 'none',
        examples: ['Steady spacing (18/100) and consistent letter sizing (22/100)'],
      },
      {
        id: 'hesitations',
        label: 'Hesitations and long pauses',
        source: 'Audio',
        whyItMatters: 'May reflect slow word decoding during reading aloud.',
        score: 0,
        maxWeight: 20,
        flagged: false,
        severity: 'none',
        examples: ['No extended hesitations (≥1.2s) observed'],
      },
      {
        id: 'repetitionsSkips',
        label: 'Repeated or skipped words',
        source: 'Audio',
        whyItMatters: 'May indicate losing place on the line while reading.',
        score: 0,
        maxWeight: 15,
        flagged: false,
        severity: 'none',
        examples: ['Words tracked in sequence without notable skips or repetitions'],
      },
      {
        id: 'paceAndCorrections',
        label: 'Reading pace and self-corrections',
        source: 'Audio',
        whyItMatters: 'Gives an overall fluency picture alongside decoding cues.',
        score: 5,
        maxWeight: 15,
        flagged: false,
        severity: 'none',
        examples: ['Reading pace: 88 WPM (within 55–95 WPM range)'],
      },
    ],
    highlightedExamples: [],
    nextSteps: [
      'Share positive encouragement—steady reading aloud for 10–15 minutes daily builds confidence.',
    ],
    specialistGuidance: ['No specialist referral is indicated from this check alone.'],
    readingMetrics: {
      wpm: 88,
      expectedWpmRange: '55–95 WPM',
      durationSec: 26,
      skippedWords: [],
      repeatedWords: [],
      longPauses: 0,
    },
    deletionReceipt: {
      rawHandwritingDeleted: true,
      rawAudioDeleted: true,
      deletedAt: new Date(Date.now() - 3600000 * 6).toISOString(),
      retainedFields: ['studentCode', 'ageYears', 'grade', 'riskLevel', 'totalScore', 'signalScoresOnly'],
    },
    analysisMode: 'local-rules',
  },
];

function readStore() {
  try {
    // Seed initial file on first launch
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(SEED_SCREENINGS, null, 2), 'utf-8');
      return SEED_SCREENINGS;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : SEED_SCREENINGS;
  } catch {
    return SEED_SCREENINGS;
  }
}

function writeStore(records) {
  fs.writeFileSync(DB_FILE, JSON.stringify(records, null, 2), 'utf-8');
}

// Load or initialize self-training AI model weights
function readModelState() {
  try {
    if (!fs.existsSync(MODEL_FILE)) {
      const init = createInitialModelState();
      fs.writeFileSync(MODEL_FILE, JSON.stringify(init, null, 2), 'utf-8');
      return init;
    }
    return JSON.parse(fs.readFileSync(MODEL_FILE, 'utf-8'));
  } catch {
    return createInitialModelState();
  }
}

function writeModelState(state) {
  fs.writeFileSync(MODEL_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

// Basic security & mobile capability headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'LexiScreen API',
    rawFilesStored: 0,
  });
});

app.get('/api/screenings', (_req, res) => {
  const records = readStore();
  res.json({ screenings: records });
});

app.post(
  '/api/screenings',
  upload.fields([
    { name: 'handwritingImage', maxCount: 1 },
    { name: 'readingAudio', maxCount: 1 },
  ]),
  async (req, res) => {
    // Track temp upload paths so we always delete them
    const tempFiles = [];
    if (req.files && typeof req.files === 'object') {
      for (const arr of Object.values(req.files)) {
        for (const f of arr) {
          if (f?.path) tempFiles.push(f.path);
        }
      }
    }

    // Delete raw temp files right away
    const cleanupTempFiles = () => {
      for (const filePath of tempFiles) {
        try {
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        } catch {
          // Ignore cleanup errors
        }
      }
    };

    try {
      const payload =
        typeof req.body?.payload === 'string'
          ? JSON.parse(req.body.payload)
          : req.body;

      // Require parent or teacher consent first
      if (!payload || !payload.consentGiven) {
        cleanupTempFiles();
        return res
          .status(400)
          .json({ error: 'Explicit parent/teacher consent is required before analysis.' });
      }

      const report = runRuleBasedScoring(payload, payload.analysisMode || 'local-rules');

      // Score with in-built AI, then auto-train on sample
      const currentModel = readModelState();
      const aiBefore = predictWithAdaptiveAi(report.signals, currentModel);
      const nextModel = trainAdaptiveAiStep(
        currentModel,
        report.signals,
        report.totalScore / 100,
        false
      );
      writeModelState(nextModel);

      report.modelComparison = buildDualComparison(
        report,
        { ...aiBefore, trainingSamples: nextModel.trainingSamples, weights: nextModel.weights },
        payload.geminiAiResult || null
      );

      // Store scores only, capped at 100 entries
      if (payload.saveToDashboard !== false) {
        const current = readStore();
        const updated = [report, ...current].slice(0, 100);
        writeStore(updated);
      }

      cleanupTempFiles();
      return res.status(201).json({ report, modelState: nextModel });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid screening payload',
      });
    } finally {
      cleanupTempFiles();
    }
  }
);

app.delete('/api/screenings/:id', (req, res) => {
  const { id } = req.params;
  const current = readStore();
  const next = current.filter((item) => item.id !== id);
  writeStore(next);
  res.json({ deleted: next.length !== current.length, id });
});

// Return current in-built AI weights and sample count
app.get('/api/model', (_req, res) => {
  res.json({ modelState: readModelState() });
});

// Train in-built AI immediately from teacher/specialist feedback
app.post('/api/model/feedback', (req, res) => {
  const { screeningId, confirmedLevel, signals } = req.body || {};
  const records = readStore();
  const found = records.find((r) => r.id === screeningId);
  const targetSignals = found?.signals || signals;

  if (!Array.isArray(targetSignals) || targetSignals.length === 0) {
    return res.status(400).json({ error: 'Valid screening signals are required for training.' });
  }

  const levelMap = { LOW: 0.12, MODERATE: 0.52, HIGH: 0.88 };
  const target01 = levelMap[confirmedLevel];
  if (target01 === undefined) {
    return res.status(400).json({ error: 'confirmedLevel must be LOW, MODERATE, or HIGH.' });
  }

  const nextModel = trainAdaptiveAiStep(readModelState(), targetSignals, target01, true);
  writeModelState(nextModel);

  let updatedReport = found || null;
  if (found) {
    const newPred = predictWithAdaptiveAi(found.signals, nextModel);
    found.modelComparison = buildDualComparison(
      found,
      newPred,
      found.modelComparison?.geminiAi || null
    );
    found.feedbackRecorded = confirmedLevel;
    writeStore(records);
    updatedReport = found;
  }

  return res.json({ modelState: nextModel, report: updatedReport });
});

// Serve static frontend and local jspdf bundle
const publicDir = path.join(__dirname, '..', 'public');
const jspdfUmd = path.join(__dirname, '..', 'node_modules', 'jspdf', 'dist', 'jspdf.umd.min.js');

app.get('/vendor/jspdf.umd.min.js', (_req, res) => {
  if (fs.existsSync(jspdfUmd)) {
    res.sendFile(jspdfUmd);
  } else {
    res.status(404).send('// jspdf not found');
  }
});

// Return JSON 404 for unknown API endpoints instead of index.html
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

if (fs.existsSync(publicDir)) {
  app.use(
    express.static(publicDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('sw.js')) {
          res.setHeader('Cache-Control', 'no-cache');
        } else if (filePath.endsWith('.webmanifest')) {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        }
      },
    })
  );
  app.get('*', (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });
}

// Clean JSON error responses for Multer upload limits / bad JSON payloads
app.use((err, req, res, _next) => {
  if (req.files && typeof req.files === 'object') {
    for (const arr of Object.values(req.files)) {
      for (const f of arr) {
        try {
          if (f?.path && fs.existsSync(f.path)) fs.unlinkSync(f.path);
        } catch {
          // ignore
        }
      }
    }
  }
  if (err instanceof multer.MulterError) {
    const msg =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the 15 MB limit.'
        : err.message;
    return res.status(400).json({ error: msg });
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Malformed JSON payload.' });
  }
  return res.status(500).json({ error: err?.message || 'Unexpected server error.' });
});

const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '0.0.0.0';
app.listen(PORT, HOST, () => {
  console.log(`LexiScreen API listening on http://localhost:${PORT} (bound ${HOST})`);
});
