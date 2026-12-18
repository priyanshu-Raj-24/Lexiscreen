import { iconSvg } from './icons.js';
import { DEMO_PRESETS, READING_PASSAGES } from './samples.js';
import { runRuleBasedScoring } from './scoringEngine.js';
import {
  buildDualComparison,
  createInitialModelState,
  predictWithAdaptiveAi,
  trainAdaptiveAiStep,
} from './adaptiveModel.js';
import { renderOverviewView } from './views/overviewView.js';
import { renderReportView } from './views/reportView.js';
import { createDashboardController } from './views/dashboardView.js';
import { createGamesController } from './views/gamesView.js';
import { createScreeningController } from './views/screeningView.js';
import { createToolkitController } from './views/toolkitView.js';

const LOCAL_STORAGE_KEY = 'lexiscreen_scores_v1';

// Generate initial local scores when API is offline
function buildInitialLocalSeed() {
  return DEMO_PRESETS.map((preset) => {
    const passage = READING_PASSAGES.find((p) => p.id === preset.passageId) || READING_PASSAGES[0];
    return runRuleBasedScoring({
      childName: preset.childName,
      studentCode: preset.studentCode,
      ageYears: preset.ageYears,
      grade: preset.grade,
      classSection: preset.classSection,
      language: passage.language,
      consentGiven: true,
      consentTimestamp: new Date().toISOString(),
      handwriting: {
        expectedText: passage.handwritingPrompt,
        observedText: preset.observedHandwriting,
        spacingIrregularity: preset.spacingIrregularity,
        letterSizeVariance: preset.letterSizeVariance,
        contrastAdjusted: true,
        deskewDegrees: -preset.handwritingStrokes.baselineTiltDeg,
        imageProvided: true,
      },
      audio: {
        passageText: passage.readingPrompt,
        spokenWords: preset.spokenWords,
        durationSec: preset.durationSec,
        longPauseCount: 0,
        longestPauseSec: 0,
        noiseFloorDb: -44,
        audioProvided: true,
      },
    });
  });
}

let activeTab = 'overview';
let screenings = [];
let activeReport = null;
let geminiApiKey = '';

const mainEl = document.getElementById('app-main');
const flaggedBadgeEl = document.getElementById('nav-flagged-count');
const settingsBtnLabel = document.getElementById('settings-btn-label');
const settingsModal = document.getElementById('settings-modal');
const geminiInput = document.getElementById('gemini-key-input');

// Starting Screen 1: Kids Safe Welcome
const kidsSplash = document.getElementById('kids-splash');
const kidsSafeIcon = document.getElementById('kids-safe-icon');
const kidsFreshBtn = document.getElementById('kids-fresh-btn');
const kidsResumeBtn = document.getElementById('kids-resume-btn');

if (kidsSafeIcon) {
  kidsSafeIcon.innerHTML = iconSvg('shieldCheck', 'icon-sm');
}

// Kinetic Swiss Start Page (moving letters + Start buttons)
const introSplash = document.getElementById('intro-splash');
const introStartBtn = document.getElementById('intro-start-btn');
const introOrbBtn = document.getElementById('intro-orb-btn');

if (kidsSplash && kidsFreshBtn && kidsResumeBtn) {
  // Reveal warm dyslexia background around cursor
  const updateKidsBg = (clientX, clientY) => {
    const rect = kidsSplash.getBoundingClientRect();
    kidsSplash.style.setProperty('--kmx', `${clientX - rect.left}px`);
    kidsSplash.style.setProperty('--kmy', `${clientY - rect.top}px`);
    kidsSplash.classList.add('bg-active');
  };

  kidsSplash.addEventListener('mousemove', (e) => updateKidsBg(e.clientX, e.clientY));
  kidsSplash.addEventListener('touchmove', (e) => {
    if (e.touches && e.touches[0]) updateKidsBg(e.touches[0].clientX, e.touches[0].clientY);
  });
  kidsSplash.addEventListener('mouseleave', () => kidsSplash.classList.remove('bg-active'));

  kidsFreshBtn.addEventListener('click', () => {
    kidsSplash.classList.add('dismissed');
    // Proceed to kinetic Swiss start page
    if (!introSplash) {
      document.body.classList.remove('intro-locked');
    }
  });

  kidsResumeBtn.addEventListener('click', () => {
    kidsSplash.classList.add('dismissed');
    if (introSplash) introSplash.classList.add('dismissed');
    document.body.classList.remove('intro-locked');
    navigateTo('games');
  });
}

if (introSplash) {
  const kineticChars = Array.from(introSplash.querySelectorAll('.kinetic-char'));

  // Push and tilt nearby letters smoothly around cursor
  const moveLetters = (clientX, clientY) => {
    const radius = 210;
    for (const ch of kineticChars) {
      const rect = ch.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = cx - clientX;
      const dy = cy - clientY;
      const dist = Math.hypot(dx, dy);

      if (dist < radius && dist > 0.5) {
        const force = (1 - dist / radius) * 26;
        const tx = ((dx / dist) * force).toFixed(1);
        const ty = ((dy / dist) * force).toFixed(1);
        const rot = (((dx / radius) * 14) * (1 - dist / radius)).toFixed(1);
        ch.style.transform = `translate3d(${tx}px, ${ty}px, 0) rotate(${rot}deg)`;
      } else {
        ch.style.transform = 'translate3d(0, 0, 0) rotate(0deg)';
      }
    }
  };

  const resetLetters = () => {
    for (const ch of kineticChars) {
      ch.style.transform = 'translate3d(0, 0, 0) rotate(0deg)';
    }
  };

  introSplash.addEventListener('mousemove', (e) => moveLetters(e.clientX, e.clientY));
  introSplash.addEventListener('touchmove', (e) => {
    if (e.touches && e.touches[0]) moveLetters(e.touches[0].clientX, e.touches[0].clientY);
  });
  introSplash.addEventListener('mouseleave', resetLetters);

  const enterSite = () => {
    introSplash.classList.add('dismissed');
    document.body.classList.remove('intro-locked');
  };
  if (introStartBtn) introStartBtn.addEventListener('click', enterSite);
  if (introOrbBtn) introOrbBtn.addEventListener('click', enterSite);
}

// Hydrate static header/modal icons
document.getElementById('brand-icon-slot').innerHTML = iconSvg('bookOpenCheck', 'icon-md');
document.getElementById('modal-key-icon').innerHTML = iconSvg('key', 'icon-sm');
document.querySelectorAll('.nav-icon[data-icon]').forEach((el) => {
  el.innerHTML = iconSvg(el.getAttribute('data-icon'), 'icon-sm');
});

const screeningCtrl = createScreeningController({
  getApiKey: () => geminiApiKey,
  onCompleteReport: (report) => {
    activeReport = report;
    screenings = [report, ...screenings];
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(screenings));
    } catch {
      // ignore
    }
    updateHeader();
    renderMain();
  },
});

const gamesCtrl = createGamesController();
const toolkitCtrl = createToolkitController();

const dashboardCtrl = createDashboardController({
  onViewReport: (rep) => {
    activeReport = rep;
    renderMain();
  },
  onDeleteReport: async (id) => {
    try {
      await fetch(`/api/screenings/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch {
      // ignore
    }
    screenings = screenings.filter((item) => item.id !== id);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(screenings));
    } catch {
      // ignore
    }
    if (activeReport && activeReport.id === id) activeReport = null;
    updateHeader();
    renderMain();
  },
  onStartNew: () => navigateTo('screen'),
});

function updateHeader() {
  document.querySelectorAll('.nav-btn[data-tab], .dock-btn[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-tab') === activeTab && !activeReport);
  });
  const flaggedCount = screenings.filter(
    (s) => s.riskLevel === 'HIGH' || s.riskLevel === 'MODERATE'
  ).length;
  if (flaggedCount > 0) {
    flaggedBadgeEl.textContent = String(flaggedCount);
    flaggedBadgeEl.classList.remove('hidden');
  } else {
    flaggedBadgeEl.classList.add('hidden');
  }
  settingsBtnLabel.textContent = geminiApiKey ? 'AI Keys Connected' : 'Local Rules Mode';
}

// Stop active timers before switching views
function navigateTo(tab) {
  gamesCtrl.cleanup();
  toolkitCtrl.cleanup();
  screeningCtrl.cleanup();
  activeReport = null;
  activeTab = tab;
  updateHeader();
  renderMain();
}

function renderMain() {
  if (activeReport) {
    renderReportView(mainEl, {
      report: activeReport,
      onNewScreening: () => navigateTo('screen'),
      onOpenDashboard: () => navigateTo('dashboard'),
      onOpenGames: () => navigateTo('games'),
      onOpenToolkit: () => navigateTo('toolkit'),
      onTrainFeedback: async (rep, confirmedLevel) => {
        try {
          const res = await fetch('/api/model/feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              screeningId: rep.id,
              confirmedLevel,
              signals: rep.signals,
            }),
          });
          if (!res.ok) throw new Error('offline');
          const data = await res.json();
          if (data.modelState) {
            localStorage.setItem('lexiscreen_adaptive_model_v1', JSON.stringify(data.modelState));
          }
          if (data.report) activeReport = data.report;
        } catch {
          // Train local adaptive AI when backend is unreachable
          let model = createInitialModelState();
          try {
            const raw = localStorage.getItem('lexiscreen_adaptive_model_v1');
            if (raw) model = JSON.parse(raw);
          } catch {
            // ignore
          }
          const map = { LOW: 0.12, MODERATE: 0.52, HIGH: 0.88 };
          const next = trainAdaptiveAiStep(model, rep.signals, map[confirmedLevel] ?? 0.5, true);
          localStorage.setItem('lexiscreen_adaptive_model_v1', JSON.stringify(next));
          const pred = predictWithAdaptiveAi(rep.signals, next);
          rep.modelComparison = buildDualComparison(rep, pred, rep.modelComparison?.geminiAi || null);
          rep.feedbackRecorded = confirmedLevel;
          activeReport = rep;
        }
        screenings = screenings.map((s) => (s.id === activeReport.id ? activeReport : s));
        renderMain();
      },
    });
    return;
  }

  if (activeTab === 'overview') {
    renderOverviewView(mainEl, { onNavigate: navigateTo });
  } else if (activeTab === 'screen') {
    screeningCtrl.render(mainEl);
  } else if (activeTab === 'games') {
    gamesCtrl.render(mainEl);
  } else if (activeTab === 'toolkit') {
    toolkitCtrl.render(mainEl);
  } else {
    dashboardCtrl.render(mainEl, screenings);
  }
}

// Navigation listeners
document.getElementById('brand-home-btn').addEventListener('click', () => navigateTo('overview'));
document.querySelectorAll('.nav-btn[data-tab], .dock-btn[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => navigateTo(btn.getAttribute('data-tab')));
});

// Settings modal listeners
document.getElementById('open-settings-btn').addEventListener('click', () => {
  geminiInput.value = geminiApiKey;
  settingsModal.classList.remove('hidden');
});
document.getElementById('close-settings-btn').addEventListener('click', () => {
  settingsModal.classList.add('hidden');
});
document.getElementById('clear-settings-btn').addEventListener('click', () => {
  geminiApiKey = '';
  geminiInput.value = '';
  settingsModal.classList.add('hidden');
  updateHeader();
});
document.getElementById('save-settings-btn').addEventListener('click', () => {
  geminiApiKey = geminiInput.value.trim();
  settingsModal.classList.add('hidden');
  updateHeader();
});

// Load saved scores from backend, else local cache
renderMain();
fetch('/api/screenings')
  .then((res) => (res.ok ? res.json() : Promise.reject(new Error('offline'))))
  .then((data) => {
    if (Array.isArray(data.screenings)) {
      screenings = data.screenings;
      updateHeader();
      renderMain();
    }
  })
  .catch(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      screenings = saved ? JSON.parse(saved) : buildInitialLocalSeed();
      if (!saved) localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(screenings));
    } catch {
      screenings = buildInitialLocalSeed();
    }
    updateHeader();
    renderMain();
  });
