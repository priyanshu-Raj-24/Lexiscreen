import { escapeHtml, iconSvg } from '../icons.js';

const WINS_KEY = 'lexiscreen_kid_wins_v1';
const PROGRESS_KEY = 'lexiscreen_game_progress_v1';

const POCKET_CARDS = [
  {
    pair: 'b vs d',
    title: 'The "bed" Hand Trick',
    emoji: '🛏️',
    tip: 'Make two thumbs-up fists side by side: your left hand makes "b", your right hand makes "d"—just like the word "bed"!',
    speak: 'b says buh as in ball. d says duh as in dog. Think of the word bed.',
  },
  {
    pair: 'p vs q',
    title: 'Tail Direction Trick',
    emoji: '🐧',
    tip: '"p" points right like a proud penguin tummy; "q" curls left like a queen’s crown with a little kick.',
    speak: 'p says puh as in pond. q says kw as in quiet.',
  },
  {
    pair: 'was vs saw',
    title: 'Start-Sound Check',
    emoji: '👀',
    tip: 'Look at the first letter! "w" starts with /w/ (was), "s" starts with /s/ (saw—like seeing with eyes).',
    speak: 'w a s is was. s a w is saw.',
  },
  {
    pair: 'because',
    title: 'Big Elephants Can...',
    emoji: '🐘',
    tip: 'Big Elephants Can Always Understand Small Elephants → b-e-c-a-u-s-e!',
    speak: 'because. Big elephants can always understand small elephants.',
  },
  {
    pair: 'friend',
    title: 'Friend to the End',
    emoji: '🤝',
    tip: 'Remember the silent "i": a "fri-end" stays with you to the end!',
    speak: 'friend. F r i e n d, friend.',
  },
  {
    pair: 'said',
    title: 'Tiny Ants In Dirt',
    emoji: '🐜',
    tip: 'Sounds like "sed", spelled s-a-i-d (Silly Ants In Dirt).',
    speak: 'said. S a i d, said.',
  },
];

const AFFIRMATIONS = [
  'Different brains learn in amazing ways—taking your time is a superpower!',
  'Mistakes just show your brain is growing new reading pathways.',
  'Every single word you sound out makes you stronger.',
  'You are brave, curious, and capable—read at your own calm pace.',
];

const SAMPLE_HOMEWORK_TEXT =
  'Because the morning sun was bright, the little blue bird sang a happy song near the wooden bridge.';

function speak(text, rate = 0.8) {
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-IN';
    u.rate = rate;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore
  }
}

export function createToolkitController() {
  let readerText = SAMPLE_HOMEWORK_TEXT;
  let readerRate = 0.8;
  let activeWordIndex = -1;
  let isReadingAloud = false;
  let readerTimer = null;

  let breathActive = false;
  let breathPhase = 'Ready';
  let breathCount = 4;
  let breathTimer = null;
  let affirmationIdx = 0;

  let wins = [
    { id: 'w1', text: 'Opened LexiScreen Kid’s Helper', time: 'Today' },
  ];
  try {
    const saved = localStorage.getItem(WINS_KEY);
    if (saved) wins = JSON.parse(saved);
  } catch {
    // ignore
  }

  const saveWins = () => {
    try {
      localStorage.setItem(WINS_KEY, JSON.stringify(wins));
    } catch {
      // ignore
    }
  };

  // Award one star whenever child logs a win
  const awardStar = () => {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      const p = raw
        ? JSON.parse(raw)
        : { stars: 0, mirrorSolved: 0, soundSolved: 0, fluencyLinesRead: 0, chopperSolved: 0, rhymeSolved: 0, memorySolved: 0 };
      p.stars = Number(p.stars || 0) + 1;
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
    } catch {
      // ignore
    }
  };

  // Clear reading and breathing timers when leaving view
  function cleanup() {
    if (readerTimer) {
      clearInterval(readerTimer);
      readerTimer = null;
    }
    if (breathTimer) {
      clearInterval(breathTimer);
      breathTimer = null;
    }
    isReadingAloud = false;
    breathActive = false;
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  function render(container) {
    const words = readerText.trim().split(/\s+/).filter(Boolean);

    container.innerHTML = `
      <div class="container-medium" style="display:flex;flex-direction:column;gap:1.35rem;">
        <!-- Header -->
        <div class="card" style="background:transparent;border-top:none;padding:0.25rem 0 0.5rem;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:1rem;">
          <div>
            <span class="pill-teal">${iconSvg('sparkles')} <span>Daily Child Support Toolkit</span></span>
            <h1 class="font-display" style="margin-top:0.45rem;font-size:1.65rem;font-weight:700;">
              Kid’s Reading Helper &amp; <span class="italic-accent">Calm Corner</span>
            </h1>
            <p class="muted-sm">Practical everyday tools for homework reading, tricky letter memory tricks, calm focus, and celebrating small wins.</p>
          </div>
          <div style="font-size:2.4rem;">🌟</div>
        </div>

        <!-- 1. Read-It-To-Me Homework Helper -->
        <section class="card" style="display:flex;flex-direction:column;gap:1rem;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.75rem;">
            <div>
              <h2 class="section-h2">1. Read-It-To-Me Homework Helper</h2>
              <p class="muted-xs">Paste any school sentence below. Tap any word to hear it slowly, or listen word-by-word with the highlight guide.</p>
            </div>
            <div style="display:flex;align-items:center;gap:0.5rem;border-radius:9999px;border:1px solid var(--border-strong);background:var(--bg-subtle);padding:0.35rem 0.75rem;font-size:0.75rem;">
              <span>Voice Speed:</span>
              <input type="range" id="tk-rate" min="0.6" max="1.05" step="0.05" value="${readerRate}" style="width:5rem;" />
              <span class="font-mono" id="tk-rate-val" style="font-weight:700;">${readerRate.toFixed(2)}x</span>
            </div>
          </div>

          <textarea id="tk-input" rows="2" class="textarea font-display" placeholder="Type or paste a sentence from a book or homework...">${escapeHtml(readerText)}</textarea>

          <div id="tk-word-preview" class="wide-spacing" style="border-radius:1.25rem;border:2px solid var(--peach-300);background:var(--tint-cream, #fffaf0);padding:1.15rem;display:flex;flex-wrap:wrap;gap:0.45rem;">
            ${words
              .map(
                (w, idx) => `<button type="button" class="fluency-word-btn ${
                  idx === activeWordIndex ? 'highlighted' : ''
                }" data-tk-word="${idx}">${escapeHtml(w)}</button>`
              )
              .join('')}
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:0.5rem;justify-content:space-between;align-items:center;">
            <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
              ${
                isReadingAloud
                  ? `<button type="button" id="tk-stop-read" class="btn btn-danger btn-sm">${iconSvg('square')} <span>Stop Reading</span></button>`
                  : `<button type="button" id="tk-start-read" class="btn btn-primary btn-sm">${iconSvg('volume')} <span>Read Slowly Word-by-Word</span></button>`
              }
              <button type="button" id="tk-read-full" class="btn btn-peach btn-sm">${iconSvg('play')} <span>Hear Full Sentence</span></button>
            </div>
            <button type="button" id="tk-reset-sample" class="btn btn-outline btn-sm">Load Example Sentence</button>
          </div>
        </section>

        <!-- 2. Pocket Trick Cards for Confusable Letters & Words -->
        <section class="card" style="display:flex;flex-direction:column;gap:1rem;">
          <div>
            <h2 class="section-h2">2. Tricky Letter &amp; Spelling Pocket Cards</h2>
            <p class="muted-xs">Tap “Hear Tip” on any card to revise memory tricks without any test pressure.</p>
          </div>
          <div class="grid-3">
            ${POCKET_CARDS.map(
              (c, idx) => `
              <div class="pocket-card">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span class="badge badge-teal font-mono" style="font-size:0.8rem;">${escapeHtml(c.pair)}</span>
                  <span style="font-size:1.5rem;">${c.emoji}</span>
                </div>
                <div class="font-display" style="font-weight:700;font-size:0.95rem;margin-top:0.35rem;">${escapeHtml(c.title)}</div>
                <p class="muted-xs" style="margin-top:0.25rem;flex:1;">${escapeHtml(c.tip)}</p>
                <button type="button" class="btn btn-peach btn-sm" style="margin-top:0.65rem;align-self:flex-start;" data-pocket-idx="${idx}">
                  ${iconSvg('volume')} <span>Hear Tip</span>
                </button>
              </div>
              `
            ).join('')}
          </div>
        </section>

        <!-- 3. Calm Breathing Corner & 4. Daily Wins Celebration -->
        <div class="grid-2">
          <section class="card" style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:0.9rem;background:var(--bg-canvas);">
            <h2 class="section-h2">3. Calm Focus Brain-Break</h2>
            <p class="muted-xs">Feeling stuck or tired? Take 3 slow breaths with the calm bubble before reading.</p>
            <div class="breathing-orb ${breathActive ? `phase-${breathPhase.toLowerCase().replace(/\s+/g, '-')}` : ''}">
              <div class="font-display" style="font-size:1rem;font-weight:700;">${escapeHtml(breathPhase)}</div>
              ${breathActive ? `<div class="font-mono" style="font-size:1.25rem;font-weight:700;">${breathCount}</div>` : ''}
            </div>
            <p class="muted-sm" style="font-style:italic;color:var(--violet-700);">“${escapeHtml(AFFIRMATIONS[affirmationIdx])}”</p>
            <div style="display:flex;flex-wrap:wrap;gap:0.5rem;justify-content:center;">
              <button type="button" id="tk-breath-toggle" class="btn btn-sky btn-sm">
                ${breathActive ? 'Pause Breathing' : 'Start 4-4-4 Calm Breath'}
              </button>
              <button type="button" id="tk-next-affirm" class="btn btn-outline btn-sm">New Encouragement</button>
            </div>
          </section>

          <section class="card" style="display:flex;flex-direction:column;gap:0.9rem;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div>
                <h2 class="section-h2">4. My Daily Wins (+1 ★)</h2>
                <p class="muted-xs">Celebrate every effort—reading one line, trying a tough word, or staying calm!</p>
              </div>
              <span style="font-size:1.6rem;">🎉</span>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:0.4rem;">
              ${[
                'Read 1 paragraph aloud',
                'Practiced b / d pocket card',
                'Split a big word into syllables',
                'Took a calm breathing break',
              ]
                .map(
                  (presetWin) => `<button type="button" class="btn btn-outline btn-sm" data-quick-win="${escapeHtml(presetWin)}">+ ${escapeHtml(presetWin)}</button>`
                )
                .join('')}
            </div>

            <div style="display:flex;gap:0.4rem;">
              <input id="tk-win-input" type="text" class="input" placeholder="Or type your own reading win today..." />
              <button type="button" id="tk-add-win" class="btn btn-peach btn-sm" style="flex-shrink:0;">Add Win ★</button>
            </div>

            <div style="display:flex;flex-direction:column;gap:0.4rem;max-height:9.5rem;overflow-y:auto;">
              ${wins
                .slice(0, 6)
                .map(
                  (w) => `<div class="win-chip"><span>⭐ ${escapeHtml(w.text)}</span><span class="muted-xs font-mono">${escapeHtml(w.time)}</span></div>`
                )
                .join('')}
            </div>
          </section>
        </div>
      </div>
    `;

    // Reader listeners (update word preview in-place so mobile keyboards never flicker)
    const bindWordButtons = (currentWords) => {
      container.querySelectorAll('[data-tk-word]').forEach((b) =>
        b.addEventListener('click', () => {
          const idx = Number(b.getAttribute('data-tk-word'));
          activeWordIndex = idx;
          speak(currentWords[idx], Math.max(0.6, readerRate - 0.05));
          container.querySelectorAll('[data-tk-word]').forEach((el, i) => {
            el.classList.toggle('highlighted', i === idx);
          });
        })
      );
    };
    const rateEl = container.querySelector('#tk-rate');
    rateEl.addEventListener('input', (e) => {
      readerRate = Number(e.target.value);
      const lbl = container.querySelector('#tk-rate-val');
      if (lbl) lbl.textContent = `${readerRate.toFixed(2)}x`;
    });
    rateEl.addEventListener('change', (e) => {
      readerRate = Number(e.target.value);
    });
    container.querySelector('#tk-input').addEventListener('input', (e) => {
      readerText = e.target.value;
      activeWordIndex = -1;
      const nextWords = readerText.trim().split(/\s+/).filter(Boolean);
      const previewEl = container.querySelector('#tk-word-preview');
      if (previewEl) {
        previewEl.innerHTML = nextWords
          .map(
            (w, idx) =>
              `<button type="button" class="fluency-word-btn" data-tk-word="${idx}">${escapeHtml(w)}</button>`
          )
          .join('');
        bindWordButtons(nextWords);
      }
    });
    container.querySelector('#tk-reset-sample').addEventListener('click', () => {
      readerText = SAMPLE_HOMEWORK_TEXT;
      activeWordIndex = -1;
      render(container);
    });
    bindWordButtons(words);
    container.querySelector('#tk-read-full').addEventListener('click', () => {
      speak(readerText, readerRate);
    });

    const startBtn = container.querySelector('#tk-start-read');
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        const liveWords = readerText.trim().split(/\s+/).filter(Boolean);
        if (!liveWords.length) return;
        if (readerTimer) clearInterval(readerTimer);
        isReadingAloud = true;
        let idx = 0;
        activeWordIndex = 0;
        speak(liveWords[0], readerRate);
        const ms = Math.round(700 / readerRate);
        readerTimer = setInterval(() => {
          idx++;
          if (idx >= liveWords.length) {
            clearInterval(readerTimer);
            readerTimer = null;
            isReadingAloud = false;
            activeWordIndex = -1;
          } else {
            activeWordIndex = idx;
            speak(liveWords[idx], readerRate);
          }
          render(container);
        }, ms);
        render(container);
      });
    }
    const stopBtn = container.querySelector('#tk-stop-read');
    if (stopBtn) {
      stopBtn.addEventListener('click', () => {
        if (readerTimer) clearInterval(readerTimer);
        readerTimer = null;
        isReadingAloud = false;
        activeWordIndex = -1;
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
        render(container);
      });
    }

    // Pocket cards
    container.querySelectorAll('[data-pocket-idx]').forEach((b) =>
      b.addEventListener('click', () => {
        const card = POCKET_CARDS[Number(b.getAttribute('data-pocket-idx'))];
        if (card) speak(card.speak, 0.85);
      })
    );

    // Breathing corner
    container.querySelector('#tk-next-affirm').addEventListener('click', () => {
      affirmationIdx = (affirmationIdx + 1) % AFFIRMATIONS.length;
      speak(AFFIRMATIONS[affirmationIdx], 0.88);
      render(container);
    });
    container.querySelector('#tk-breath-toggle').addEventListener('click', () => {
      if (breathActive) {
        if (breathTimer) clearInterval(breathTimer);
        breathTimer = null;
        breathActive = false;
        breathPhase = 'Ready';
        render(container);
        return;
      }
      const phases = ['Breathe In', 'Hold', 'Breathe Out'];
      let pIdx = 0;
      breathActive = true;
      breathPhase = phases[0];
      breathCount = 4;
      speak('Breathe in slowly', 0.82);
      breathTimer = setInterval(() => {
        breathCount--;
        if (breathCount <= 0) {
          pIdx = (pIdx + 1) % phases.length;
          breathPhase = phases[pIdx];
          breathCount = 4;
          speak(breathPhase, 0.82);
        }
        render(container);
      }, 1000);
      render(container);
    });

    // Wins log
    const addWin = (text) => {
      const clean = text.trim();
      if (!clean) return;
      wins = [
        { id: `w_${Date.now()}`, text: clean, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
        ...wins,
      ].slice(0, 20);
      saveWins();
      awardStar();
      speak(`Way to go! ${clean}`, 0.9);
      render(container);
    };

    container.querySelectorAll('[data-quick-win]').forEach((b) =>
      b.addEventListener('click', () => addWin(b.getAttribute('data-quick-win')))
    );
    container.querySelector('#tk-add-win').addEventListener('click', () => {
      const input = container.querySelector('#tk-win-input');
      addWin(input.value);
    });
    container.querySelector('#tk-win-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addWin(e.target.value);
      }
    });
  }

  return { render, cleanup };
}
