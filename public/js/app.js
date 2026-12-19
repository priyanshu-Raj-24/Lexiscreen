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
const SESSION_KEY_STORAGE = 'lexiscreen_gemini_key_session';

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
try {
  geminiApiKey = sessionStorage.getItem(SESSION_KEY_STORAGE) || '';
} catch {
  // ignore
}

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

const isTouchDevice =
  (window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches) ||
  navigator.maxTouchPoints > 0;
const prefersReducedMotion =
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (kidsSplash && kidsFreshBtn && kidsResumeBtn) {
  let kidsRaf = null;
  let kidsUserTouching = false;
  let kidsResumeTimer = null;

  // Reveal warm dyslexia background around cursor or finger
  const updateKidsBg = (clientX, clientY) => {
    const rect = kidsSplash.getBoundingClientRect();
    kidsSplash.style.setProperty('--kmx', `${clientX - rect.left}px`);
    kidsSplash.style.setProperty('--kmy', `${clientY - rect.top}px`);
    kidsSplash.classList.add('bg-active');
  };

  const stopKidsAmbient = () => {
    if (kidsRaf) {
      cancelAnimationFrame(kidsRaf);
      kidsRaf = null;
    }
    if (kidsResumeTimer) {
      clearTimeout(kidsResumeTimer);
      kidsResumeTimer = null;
    }
  };

  // On touch/mobile screens (no hover cursor), drift the spotlight softly so the reveal stays alive
  const startKidsAmbient = () => {
    if (!isTouchDevice || prefersReducedMotion || kidsSplash.classList.contains('dismissed')) return;
    if (kidsRaf) return;
    const tick = (now) => {
      if (kidsSplash.classList.contains('dismissed')) {
        stopKidsAmbient();
        return;
      }
      if (!kidsUserTouching) {
        const rect = kidsSplash.getBoundingClientRect();
        const t = now * 0.00075;
        const x = rect.left + rect.width * (0.5 + 0.4 * Math.sin(t));
        const y = rect.top + rect.height * (0.5 + 0.38 * Math.sin(t * 2));
        updateKidsBg(x, y);
      }
      kidsRaf = requestAnimationFrame(tick);
    };
    kidsRaf = requestAnimationFrame(tick);
  };

  kidsSplash.addEventListener('mousemove', (e) => updateKidsBg(e.clientX, e.clientY));
  kidsSplash.addEventListener('mouseleave', () => {
    if (!isTouchDevice) kidsSplash.classList.remove('bg-active');
  });

  const onKidsTouchStart = (clientX, clientY) => {
    kidsUserTouching = true;
    if (kidsResumeTimer) clearTimeout(kidsResumeTimer);
    updateKidsBg(clientX, clientY);
  };
  const onKidsTouchEnd = () => {
    kidsUserTouching = false;
    if (kidsResumeTimer) clearTimeout(kidsResumeTimer);
    if (!isTouchDevice || prefersReducedMotion) {
      kidsResumeTimer = setTimeout(() => kidsSplash.classList.remove('bg-active'), 900);
    }
  };

  kidsSplash.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches && e.touches[0]) onKidsTouchStart(e.touches[0].clientX, e.touches[0].clientY);
    },
    { passive: true }
  );
  kidsSplash.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches && e.touches[0]) onKidsTouchStart(e.touches[0].clientX, e.touches[0].clientY);
    },
    { passive: true }
  );
  kidsSplash.addEventListener('touchend', onKidsTouchEnd, { passive: true });
  kidsSplash.addEventListener('touchcancel', onKidsTouchEnd, { passive: true });

  kidsSplash.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') onKidsTouchStart(e.clientX, e.clientY);
  });
  kidsSplash.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' && kidsUserTouching) updateKidsBg(e.clientX, e.clientY);
  });
  kidsSplash.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') onKidsTouchEnd();
  });

  startKidsAmbient();

  kidsFreshBtn.addEventListener('click', () => {
    stopKidsAmbient();
    kidsSplash.classList.add('dismissed');
    // Proceed to kinetic Swiss start page
    if (introSplash && window.__startIntroAmbient) {
      window.__startIntroAmbient();
    } else if (!introSplash) {
      document.body.classList.remove('intro-locked');
    }
  });

  kidsResumeBtn.addEventListener('click', () => {
    stopKidsAmbient();
    kidsSplash.classList.add('dismissed');
    if (introSplash) {
      introSplash.classList.add('dismissed');
      if (window.__stopIntroAmbient) window.__stopIntroAmbient();
    }
    document.body.classList.remove('intro-locked');
    navigateTo('games');
  });
}

if (introSplash) {
  const kineticChars = Array.from(introSplash.querySelectorAll('.kinetic-char'));
  const interactiveZones = Array.from(
    introSplash.querySelectorAll('.swiss-kinetic-title, .swiss-bento-grid')
  );
  let introRaf = null;
  let introUserTouching = false;
  let introResumeTimer = null;

  // Push and tilt nearby letters smoothly around cursor or touch point
  const moveLetters = (clientX, clientY, scale = 1) => {
    const isNarrow = window.innerWidth < 768;
    const radius = isNarrow ? Math.min(185, Math.max(120, window.innerWidth * 0.44)) : 210;
    const maxForce = (isNarrow ? 18 : 26) * scale;
    for (const ch of kineticChars) {
      const rect = ch.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = cx - clientX;
      const dy = cy - clientY;
      const dist = Math.hypot(dx, dy);

      if (dist < radius && dist > 0.5) {
        const force = (1 - dist / radius) * maxForce;
        const tx = ((dx / dist) * force).toFixed(1);
        const ty = ((dy / dist) * force).toFixed(1);
        const rot = (((dx / radius) * 14 * scale) * (1 - dist / radius)).toFixed(1);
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

  const stopIntroAmbient = () => {
    if (introRaf) {
      cancelAnimationFrame(introRaf);
      introRaf = null;
    }
    if (introResumeTimer) {
      clearTimeout(introResumeTimer);
      introResumeTimer = null;
    }
  };

  // On touch/mobile devices (no hover cursor), sweep a gentle virtual pointer across title & bento tiles
  const startIntroAmbient = () => {
    if (!isTouchDevice || prefersReducedMotion || introSplash.classList.contains('dismissed')) {
      return;
    }
    if (introRaf) return;
    const tick = (now) => {
      if (introSplash.classList.contains('dismissed')) {
        stopIntroAmbient();
        return;
      }
      if (!introUserTouching) {
        const titleEl = introSplash.querySelector('.swiss-kinetic-title');
        const bentoEl = introSplash.querySelector('.swiss-bento-grid');
        const t = now * 0.0012;
        if (titleEl && bentoEl) {
          const cycle = (Math.sin(t * 0.45) + 1) / 2;
          const targetRect =
            cycle > 0.32 ? titleEl.getBoundingClientRect() : bentoEl.getBoundingClientRect();
          const x = targetRect.left + targetRect.width * (0.5 + 0.42 * Math.sin(t * 1.15));
          const y = targetRect.top + targetRect.height * (0.5 + 0.38 * Math.cos(t * 0.9));
          moveLetters(x, y, 0.9);
        }
      }
      introRaf = requestAnimationFrame(tick);
    };
    introRaf = requestAnimationFrame(tick);
  };

  window.__startIntroAmbient = startIntroAmbient;
  window.__stopIntroAmbient = stopIntroAmbient;

  introSplash.addEventListener('mousemove', (e) => moveLetters(e.clientX, e.clientY));
  introSplash.addEventListener('mouseleave', () => {
    if (!isTouchDevice) resetLetters();
  });

  const onIntroTouchStart = (clientX, clientY) => {
    introUserTouching = true;
    if (introResumeTimer) clearTimeout(introResumeTimer);
    moveLetters(clientX, clientY, 1.1);
  };
  const onIntroTouchEnd = () => {
    if (introResumeTimer) clearTimeout(introResumeTimer);
    introResumeTimer = setTimeout(() => {
      introUserTouching = false;
      if (!isTouchDevice || prefersReducedMotion) resetLetters();
    }, 900);
  };

  introSplash.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches && e.touches[0]) onIntroTouchStart(e.touches[0].clientX, e.touches[0].clientY);
    },
    { passive: true }
  );
  introSplash.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches && e.touches[0]) onIntroTouchStart(e.touches[0].clientX, e.touches[0].clientY);
    },
    { passive: true }
  );
  introSplash.addEventListener('touchend', onIntroTouchEnd, { passive: true });
  introSplash.addEventListener('touchcancel', onIntroTouchEnd, { passive: true });

  // Prevent scroll from stealing drags directly over the kinetic letters & bento tiles
  interactiveZones.forEach((zone) => {
    zone.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches && e.touches[0]) {
          e.preventDefault();
          onIntroTouchStart(e.touches[0].clientX, e.touches[0].clientY);
        }
      },
      { passive: false }
    );
  });

  introSplash.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') onIntroTouchStart(e.clientX, e.clientY);
  });
  introSplash.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' && introUserTouching) moveLetters(e.clientX, e.clientY, 1.1);
  });
  introSplash.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') onIntroTouchEnd();
  });

  // Start ambient drift right away if Screen 1 is absent or already dismissed
  if (!kidsSplash || kidsSplash.classList.contains('dismissed')) {
    startIntroAmbient();
  }

  const enterSite = () => {
    stopIntroAmbient();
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
    updateHeader();
    renderMain();
    window.scrollTo({ top: 0, behavior: 'instant' });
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
  const isCompact = window.matchMedia && window.matchMedia('(max-width: 520px)').matches;
  if (isCompact) {
    settingsBtnLabel.textContent = geminiApiKey ? 'AI On' : 'Rules';
  } else {
    settingsBtnLabel.textContent = geminiApiKey ? 'AI Keys Connected' : 'Local Rules Mode';
  }
}

// Stop active timers before switching views and reset scroll position for mobile
function navigateTo(tab) {
  gamesCtrl.cleanup();
  toolkitCtrl.cleanup();
  screeningCtrl.cleanup();
  activeReport = null;
  activeTab = tab;
  updateHeader();
  renderMain();
  window.scrollTo({ top: 0, behavior: 'instant' });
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
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(screenings));
        } catch {
          // ignore
        }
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
const closeSettingsModal = () => settingsModal.classList.add('hidden');
document.getElementById('open-settings-btn').addEventListener('click', () => {
  geminiInput.value = geminiApiKey;
  settingsModal.classList.remove('hidden');
});
document.getElementById('close-settings-btn').addEventListener('click', closeSettingsModal);
settingsModal.addEventListener('click', (e) => {
  if (e.target === settingsModal) closeSettingsModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !settingsModal.classList.contains('hidden')) closeSettingsModal();
});
document.getElementById('clear-settings-btn').addEventListener('click', () => {
  geminiApiKey = '';
  geminiInput.value = '';
  try {
    sessionStorage.removeItem(SESSION_KEY_STORAGE);
  } catch {
    // ignore
  }
  closeSettingsModal();
  updateHeader();
});
document.getElementById('save-settings-btn').addEventListener('click', () => {
  geminiApiKey = geminiInput.value.trim();
  try {
    if (geminiApiKey) sessionStorage.setItem(SESSION_KEY_STORAGE, geminiApiKey);
    else sessionStorage.removeItem(SESSION_KEY_STORAGE);
  } catch {
    // ignore
  }
  closeSettingsModal();
  updateHeader();
});
window.addEventListener('resize', updateHeader);
updateHeader();

// Register service worker for installable offline-capable mobile PWA
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // ignore SW registration failures on unsupported contexts
    });
  });
}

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
