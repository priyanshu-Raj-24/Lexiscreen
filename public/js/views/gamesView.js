import { escapeHtml, iconSvg } from '../icons.js';
import {
  CHOPPER_WORDS,
  FLUENCY_STORIES,
  MEMORY_SETS,
  MIRROR_ROUNDS,
  RHYME_ROUNDS,
  SOUND_PUZZLES,
} from '../samples.js';

const PROGRESS_KEY = 'lexiscreen_game_progress_v1';

const TINTS = {
  paper: { label: 'Warm Paper', cls: 'tint-paper' },
  mint: { label: 'Soft Mint', cls: 'tint-mint' },
  sky: { label: 'Calm Sky', cls: 'tint-sky' },
  cream: { label: 'Butter Cream', cls: 'tint-cream' },
};

const STICKER_BADGES = [
  { stars: 1, label: '🐣 Early Explorer' },
  { stars: 5, label: '🦊 Phonics Fox' },
  { stars: 10, label: '🚀 Rhyme Astronaut' },
  { stars: 18, label: '🦁 Reading Champion' },
];

function speakText(text, enabled, rate = 0.88) {
  if (!enabled || !('speechSynthesis' in window)) return;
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

function deterministicShuffle(items, seedStr) {
  const arr = [...items];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) seed = (seed * 31 + seedStr.charCodeAt(i)) % 100000;
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) % 2147483647;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildMemoryDeck(setIdx) {
  const set = MEMORY_SETS[setIdx % MEMORY_SETS.length];
  const cards = [];
  set.pairs.forEach((p) => {
    cards.push({ id: `${p.key}-s`, pairKey: p.key, label: p.soundLabel, speak: p.speakSound });
    cards.push({ id: `${p.key}-c`, pairKey: p.key, label: p.clueLabel, speak: p.speakClue });
  });
  return deterministicShuffle(cards, `${set.id}-${setIdx}`);
}

export function createGamesController() {
  let activeGame = 'mirror';
  let voiceEnabled = true;
  let wideSpacing = true;
  let tint = 'cream';

  let progress = {
    stars: 0,
    mirrorSolved: 0,
    soundSolved: 0,
    fluencyLinesRead: 0,
    chopperSolved: 0,
    rhymeSolved: 0,
    memorySolved: 0,
  };
  try {
    const saved = localStorage.getItem(PROGRESS_KEY);
    if (saved) progress = { ...progress, ...JSON.parse(saved) };
  } catch {
    // ignore
  }
  const saveProgress = () => {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch {
      // ignore
    }
  };

  // Game 1: Mirror Letter Spotter
  let mirrorIdx = 0;
  let mirrorSelected = null;
  let mirrorHintVisible = false;
  let mirrorSuccess = false;

  // Game 2: Sound-to-Letter Builder
  let puzzleIdx = 0;
  let pickedTileIndices = [];
  let puzzleSolved = false;
  let puzzleNudge = '';

  // Game 3: Syllable & Rhythm Reader
  let storyIdx = 0;
  let activeLineIdx = 0;
  let activeWordIdx = null;
  let showSyllables = true;
  let paceWpm = 65;
  let pacingTimer = null;

  // Game 4: Word-Split Chopper
  let chopIdx = 0;
  let chopCuts = new Set();
  let chopSolved = false;
  let chopFeedback = '';

  // Game 5: Rhyme Rocket Launch
  let rhymeIdx = 0;
  let rhymePicked = null;
  let rhymeLaunched = false;

  // Game 6: Memory Sound-Match
  let memorySetIdx = 0;
  let memoryDeck = buildMemoryDeck(0);
  let flippedIndices = [];
  let matchedKeys = new Set();
  let memoryLocked = false;
  let memoryTimer = null;

  function stopAutoPace() {
    if (pacingTimer) {
      clearInterval(pacingTimer);
      pacingTimer = null;
    }
    if (memoryTimer) {
      clearTimeout(memoryTimer);
      memoryTimer = null;
    }
    activeWordIdx = null;
  }

  function getChopTargetIndices(parts) {
    const indices = [];
    let pos = 0;
    for (let i = 0; i < parts.length - 1; i++) {
      pos += parts[i].length;
      indices.push(pos);
    }
    return indices;
  }

  function render(container) {
    const currentMirror = MIRROR_ROUNDS[mirrorIdx % MIRROR_ROUNDS.length];
    const mirrorChoices = deterministicShuffle(
      [currentMirror.targetLetter, ...currentMirror.distractors],
      currentMirror.id
    );

    const currentPuzzle = SOUND_PUZZLES[puzzleIdx % SOUND_PUZZLES.length];
    const scrambledTiles = deterministicShuffle(
      [...currentPuzzle.tiles, ...currentPuzzle.extraDecoys],
      currentPuzzle.id
    );
    const builtWord = pickedTileIndices.map((idx) => scrambledTiles[idx]).join('');

    const currentStory = FLUENCY_STORIES[storyIdx % FLUENCY_STORIES.length];
    const currentLine = currentStory.lines[activeLineIdx] || currentStory.lines[0];

    const currentChop = CHOPPER_WORDS[chopIdx % CHOPPER_WORDS.length];
    const chopTargets = getChopTargetIndices(currentChop.parts);

    const currentRhyme = RHYME_ROUNDS[rhymeIdx % RHYME_ROUNDS.length];
    const rhymeChoices = deterministicShuffle(
      [currentRhyme.rhymeTarget, ...currentRhyme.distractors],
      currentRhyme.id
    );

    const currentMemSet = MEMORY_SETS[memorySetIdx % MEMORY_SETS.length];
    const memoryComplete = matchedKeys.size === currentMemSet.pairs.length;

    container.innerHTML = `
      <div class="container-medium" style="display:flex;flex-direction:column;gap:1.25rem;">
        <!-- Header & Sticker Rewards -->
        <div class="card" style="display:flex;flex-direction:column;gap:1rem;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:1rem;">
            <div>
              <span class="pill-teal">${iconSvg('sparkles')} <span>Playful Multisensory Arcade</span></span>
              <h1 class="font-display" style="margin-top:0.45rem;font-size:1.5rem;font-weight:700;">Fun Reading &amp; Phonics Games</h1>
              <p class="muted-sm">Six calm, kid-friendly games to collect stars, unlock animal stickers, and build reading confidence.</p>
            </div>
            <div style="display:flex;align-items:center;gap:0.75rem;">
              <div style="display:flex;align-items:center;gap:0.5rem;border-radius:1rem;border:1px solid var(--amber-200);background:var(--amber-50);padding:0.6rem 1rem;">
                <span style="color:var(--amber-600);">${iconSvg('star', 'icon-md')}</span>
                <div>
                  <div class="font-mono" style="font-size:1.25rem;font-weight:700;color:var(--amber-950);line-height:1;">${progress.stars}</div>
                  <div style="font-size:0.65rem;font-weight:700;color:var(--amber-800);text-transform:uppercase;">Stars</div>
                </div>
              </div>
              <div class="muted-xs" style="border-radius:0.9rem;border:1px solid var(--border-stone);background:var(--bg-subtle);padding:0.55rem 0.85rem;">
                <div>Badges: <strong>${STICKER_BADGES.filter((b) => progress.stars >= b.stars).length}/${STICKER_BADGES.length}</strong></div>
                <div>Activities done: <strong>${
                  progress.mirrorSolved +
                  progress.soundSolved +
                  progress.fluencyLinesRead +
                  progress.chopperSolved +
                  progress.rhymeSolved +
                  progress.memorySolved
                }</strong></div>
              </div>
            </div>
          </div>

          <div class="sticker-shelf">
            <span class="muted-xs" style="font-weight:700;">Sticker Shelf:</span>
            ${STICKER_BADGES.map((b) => {
              const unlocked = progress.stars >= b.stars;
              return `<span class="sticker-pill ${unlocked ? 'unlocked' : ''}">${escapeHtml(b.label)} <span class="font-mono">(${b.stars}★)</span></span>`;
            }).join('')}
          </div>
        </div>

        <!-- Comfort Toolbar -->
        <div class="card" style="padding:0.8rem 1rem;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.75rem;font-size:0.75rem;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem;">
            <span style="font-weight:700;color:var(--ink-600);">Reading Tint:</span>
            ${Object.entries(TINTS)
              .map(
                ([k, v]) => `<button type="button" data-tint="${k}" class="btn btn-sm ${
                  tint === k ? 'btn-soft-teal' : 'btn-outline'
                }" style="padding:0.3rem 0.65rem;">${escapeHtml(v.label)}</button>`
              )
              .join('')}
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:0.4rem;">
            <button type="button" id="gm-wide-btn" class="btn btn-sm ${wideSpacing ? 'btn-soft-teal' : 'btn-outline'}">Wide Letter Spacing: ${wideSpacing ? 'ON' : 'OFF'}</button>
            <button type="button" id="gm-voice-btn" class="btn btn-sm ${voiceEnabled ? 'btn-soft-teal' : 'btn-outline'}">${iconSvg('volume')} <span>Voice Assist: ${voiceEnabled ? 'ON' : 'OFF'}</span></button>
          </div>
        </div>

        <!-- 6-Game Selector Grid -->
        <div class="grid-3">
          <button type="button" data-game="mirror" class="card" style="text-align:left;cursor:pointer;padding:0.95rem;${
            activeGame === 'mirror' ? 'border-color:var(--teal-700);background:rgba(240,253,250,0.75);' : ''
          }">
            <div style="display:flex;gap:0.7rem;align-items:flex-start;">
              <div class="icon-box" style="background:var(--teal-700);color:#fff;">${iconSvg('eye', 'icon-md')}</div>
              <div>
                <div class="font-display" style="font-size:0.9rem;font-weight:700;">1. Mirror Letter Spotter</div>
                <p class="muted-xs" style="margin-top:0.2rem;">Spot b/d, p/q &amp; was/saw with shape tricks.</p>
              </div>
            </div>
          </button>

          <button type="button" data-game="sound-builder" class="card" style="text-align:left;cursor:pointer;padding:0.95rem;${
            activeGame === 'sound-builder' ? 'border-color:var(--teal-700);background:rgba(240,253,250,0.75);' : ''
          }">
            <div style="display:flex;gap:0.7rem;align-items:flex-start;">
              <div class="icon-box" style="background:var(--amber-600);color:#fff;">${iconSvg('sparkles', 'icon-md')}</div>
              <div>
                <div class="font-display" style="font-size:0.9rem;font-weight:700;">2. Sound-to-Letter Builder</div>
                <p class="muted-xs" style="margin-top:0.2rem;">Snap phoneme tiles to build tricky words.</p>
              </div>
            </div>
          </button>

          <button type="button" data-game="fluency-ruler" class="card" style="text-align:left;cursor:pointer;padding:0.95rem;${
            activeGame === 'fluency-ruler' ? 'border-color:var(--teal-700);background:rgba(240,253,250,0.75);' : ''
          }">
            <div style="display:flex;gap:0.7rem;align-items:flex-start;">
              <div class="icon-box" style="background:var(--sky-700);color:#fff;">${iconSvg('bookOpenCheck', 'icon-md')}</div>
              <div>
                <div class="font-display" style="font-size:0.9rem;font-weight:700;">3. Syllable &amp; Rhythm Reader</div>
                <p class="muted-xs" style="margin-top:0.2rem;">Guided reading ruler with syllable dots.</p>
              </div>
            </div>
          </button>

          <button type="button" data-game="chopper" class="card" style="text-align:left;cursor:pointer;padding:0.95rem;${
            activeGame === 'chopper' ? 'border-color:var(--teal-700);background:rgba(240,253,250,0.75);' : ''
          }">
            <div style="display:flex;gap:0.7rem;align-items:flex-start;">
              <div class="icon-box" style="background:#7c3aed;color:#fff;font-size:1.1rem;">✂️</div>
              <div>
                <div class="font-display" style="font-size:0.9rem;font-weight:700;">4. Word-Split Chopper</div>
                <p class="muted-xs" style="margin-top:0.2rem;">Slice long words into bite-sized syllable beats!</p>
              </div>
            </div>
          </button>

          <button type="button" data-game="rhyme-rocket" class="card" style="text-align:left;cursor:pointer;padding:0.95rem;${
            activeGame === 'rhyme-rocket' ? 'border-color:var(--teal-700);background:rgba(240,253,250,0.75);' : ''
          }">
            <div style="display:flex;gap:0.7rem;align-items:flex-start;">
              <div class="icon-box" style="background:#0284c7;color:#fff;font-size:1.1rem;">🚀</div>
              <div>
                <div class="font-display" style="font-size:0.9rem;font-weight:700;">5. Rhyme Rocket Launch</div>
                <p class="muted-xs" style="margin-top:0.2rem;">Pick the rhyming fuel pod to blast off!</p>
              </div>
            </div>
          </button>

          <button type="button" data-game="memory-match" class="card" style="text-align:left;cursor:pointer;padding:0.95rem;${
            activeGame === 'memory-match' ? 'border-color:var(--teal-700);background:rgba(240,253,250,0.75);' : ''
          }">
            <div style="display:flex;gap:0.7rem;align-items:flex-start;">
              <div class="icon-box" style="background:#e11d48;color:#fff;font-size:1.1rem;">🃏</div>
              <div>
                <div class="font-display" style="font-size:0.9rem;font-weight:700;">6. Memory Sound-Match</div>
                <p class="muted-xs" style="margin-top:0.2rem;">Flip cards to match sounds with picture words.</p>
              </div>
            </div>
          </button>
        </div>

        <!-- ACTIVE GAME STAGE -->
        <div class="card ${TINTS[tint].cls} ${wideSpacing ? 'wide-spacing' : ''}" style="border-radius:1.5rem;padding:2rem;">
          ${
            activeGame === 'mirror'
              ? `
              <div style="max-width:38rem;margin:0 auto;text-align:center;display:flex;flex-direction:column;gap:1.25rem;">
                <div style="display:flex;justify-content:space-between;align-items:center;" class="muted-xs">
                  <span style="font-weight:700;">Round ${(mirrorIdx % MIRROR_ROUNDS.length) + 1} of ${MIRROR_ROUNDS.length}</span>
                  <button type="button" class="btn btn-outline btn-sm" id="gm-mirror-tip">Shape Tip</button>
                </div>
                <div>
                  <p class="muted-sm">Listen and tap the matching card:</p>
                  <div style="display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:0.75rem;margin-top:0.5rem;">
                    <span class="font-display" style="font-size:1.75rem;font-weight:700;">${escapeHtml(currentMirror.phoneticCue)}</span>
                    <button type="button" class="btn btn-primary btn-sm" style="border-radius:9999px;" id="gm-mirror-hear">${iconSvg('volume')} <span>Hear It</span></button>
                  </div>
                </div>
                <div class="grid-4">
                  ${mirrorChoices
                    .map((choice) => {
                      const isTarget = choice === currentMirror.targetLetter;
                      const isPicked = mirrorSelected === choice;
                      const cls = mirrorSuccess && isTarget ? 'correct' : isPicked && !isTarget ? 'wrong' : '';
                      return `<button type="button" class="mirror-card-btn ${cls}" data-mirror-choice="${escapeHtml(choice)}">${escapeHtml(choice)}</button>`;
                    })
                    .join('')}
                </div>
                ${
                  mirrorHintVisible && !mirrorSuccess
                    ? `<div style="border-radius:0.9rem;border:1px solid var(--amber-200);background:var(--amber-50);padding:0.9rem;font-size:0.875rem;color:var(--amber-950);"><strong>Helpful tip:</strong> ${escapeHtml(currentMirror.mnemonicHint)}</div>`
                    : ''
                }
                ${
                  mirrorSuccess
                    ? `<div style="border-radius:0.9rem;border:1px solid var(--teal-200);background:var(--teal-50);padding:1rem;display:flex;flex-direction:column;gap:0.65rem;align-items:center;">
                        <div style="font-weight:700;color:var(--teal-900);display:flex;align-items:center;gap:0.4rem;">${iconSvg('checkCircle')} Spot on! +1 Star</div>
                        <p class="muted-sm" style="color:var(--teal-900);">“${escapeHtml(currentMirror.sentence)}”</p>
                        <button type="button" class="btn btn-primary" id="gm-mirror-next">Next Card</button>
                      </div>`
                    : ''
                }
              </div>
              `
              : activeGame === 'sound-builder'
              ? `
              <div style="max-width:38rem;margin:0 auto;text-align:center;display:flex;flex-direction:column;gap:1.25rem;">
                <div style="display:flex;justify-content:space-between;align-items:center;" class="muted-xs">
                  <span style="font-weight:700;">Word ${(puzzleIdx % SOUND_PUZZLES.length) + 1} of ${SOUND_PUZZLES.length}</span>
                  <button type="button" class="btn btn-outline btn-sm" id="gm-puzzle-clear">${iconSvg('refresh')} <span>Clear Tiles</span></button>
                </div>
                <div>
                  <div style="font-size:2.4rem;">${currentPuzzle.emoji}</div>
                  <h2 class="section-h2" style="margin-top:0.35rem;">${escapeHtml(currentPuzzle.clue)}</h2>
                  <button type="button" class="btn btn-amber btn-sm" style="border-radius:9999px;margin-top:0.65rem;" id="gm-puzzle-hear">${iconSvg('volume')} <span>Hear Word</span></button>
                </div>
                <div style="min-height:4.8rem;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:0.5rem;border-radius:1rem;border:2px dashed var(--border-strong);background:rgba(255,255,255,0.8);padding:0.9rem;">
                  ${
                    pickedTileIndices.length === 0
                      ? `<span class="muted-sm" style="color:var(--ink-400);">Tap sound tiles below in order to build the word...</span>`
                      : pickedTileIndices.map((idx) => `<span class="tray-tile">${escapeHtml(scrambledTiles[idx])}</span>`).join('')
                  }
                </div>
                <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:0.65rem;">
                  ${scrambledTiles
                    .map((tile, idx) => {
                      const used = pickedTileIndices.includes(idx);
                      return `<button type="button" class="tile-btn" data-tile-idx="${idx}" ${used || puzzleSolved ? 'disabled' : ''}>${escapeHtml(tile)}</button>`;
                    })
                    .join('')}
                </div>
                ${
                  puzzleNudge && !puzzleSolved
                    ? `<div style="border-radius:0.85rem;border:1px solid var(--amber-200);background:var(--amber-50);padding:0.85rem;font-size:0.875rem;color:var(--amber-950);">${escapeHtml(puzzleNudge)}</div>`
                    : ''
                }
                ${
                  puzzleSolved
                    ? `<div style="border-radius:0.9rem;border:1px solid var(--teal-200);background:var(--teal-50);padding:1rem;display:flex;flex-direction:column;gap:0.65rem;align-items:center;">
                        <div style="font-weight:700;color:var(--teal-900);">You built “${escapeHtml(builtWord)}”! +2 Stars</div>
                        <p class="muted-sm" style="color:var(--teal-900);">${escapeHtml(currentPuzzle.phoneticTrapNote)}</p>
                        <button type="button" class="btn btn-primary" id="gm-puzzle-next">Next Word</button>
                      </div>`
                    : ''
                }
              </div>
              `
              : activeGame === 'fluency-ruler'
              ? `
              <div style="max-width:46rem;margin:0 auto;display:flex;flex-direction:column;gap:1.25rem;">
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.75rem;">
                  <div>
                    <h2 class="section-h2">${escapeHtml(currentStory.title)}</h2>
                    <p class="muted-xs">Follow the highlighted reading ruler. Tap any tricky word to hear it aloud.</p>
                  </div>
                  <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;">
                    <button type="button" id="gm-syllable-btn" class="btn btn-sm ${showSyllables ? 'btn-soft-teal' : 'btn-outline'}">Syllable Dots: ${showSyllables ? 'ON' : 'OFF'}</button>
                    <div style="display:flex;align-items:center;gap:0.4rem;border-radius:0.6rem;border:1px solid var(--border-strong);background:#fff;padding:0.35rem 0.65rem;font-size:0.75rem;">
                      <span>Pace:</span>
                      <input type="range" id="gm-wpm-range" min="40" max="100" step="5" value="${paceWpm}" style="width:5rem;" />
                      <span class="font-mono" style="font-weight:700;">${paceWpm} WPM</span>
                    </div>
                  </div>
                </div>
                <div style="display:flex;flex-direction:column;gap:0.7rem;">
                  ${currentStory.lines
                    .map((line, lIdx) => {
                      const isActive = lIdx === activeLineIdx;
                      const words = showSyllables ? line.syllableWords : line.plainWords;
                      return `
                        <div class="fluency-line ${isActive ? 'active' : ''}" data-line-idx="${lIdx}">
                          <div style="display:flex;flex-wrap:wrap;gap:0.45rem;">
                            ${words
                              .map(
                                (w, wIdx) => `<button type="button" class="fluency-word-btn ${
                                  isActive && activeWordIdx === wIdx ? 'highlighted' : ''
                                }" data-line-word="${lIdx}:${wIdx}">${escapeHtml(w)}</button>`
                              )
                              .join('')}
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.75rem;">
                  <div>
                    ${
                      pacingTimer
                        ? `<button type="button" class="btn btn-danger btn-sm" id="gm-stop-pace">${iconSvg('square')} <span>Stop Guide</span></button>`
                        : `<button type="button" class="btn btn-sky btn-sm" id="gm-start-pace">${iconSvg('play')} <span>Guide This Line Aloud</span></button>`
                    }
                  </div>
                  <button type="button" class="btn btn-primary" id="gm-line-done">${iconSvg('checkCircle')} <span>I Read This Line! (+1 Star)</span></button>
                </div>
              </div>
              `
              : activeGame === 'chopper'
              ? `
              <div style="max-width:40rem;margin:0 auto;text-align:center;display:flex;flex-direction:column;gap:1.25rem;">
                <div style="display:flex;justify-content:space-between;align-items:center;" class="muted-xs">
                  <span style="font-weight:700;">Word ${(chopIdx % CHOPPER_WORDS.length) + 1} of ${CHOPPER_WORDS.length} · Needs ${chopTargets.length} cut(s)</span>
                  <button type="button" class="btn btn-outline btn-sm" id="gm-chop-reset">${iconSvg('refresh')} <span>Reset Cuts</span></button>
                </div>
                <div>
                  <div style="font-size:2.6rem;">${currentChop.emoji}</div>
                  <p class="muted-sm" style="margin-top:0.3rem;">Tap between the letters to slice this big word into <strong>${currentChop.parts.length} easy syllable beats</strong>:</p>
                  <button type="button" class="btn btn-primary btn-sm" style="border-radius:9999px;margin-top:0.6rem;" id="gm-chop-hear">${iconSvg('volume')} <span>Hear Word</span></button>
                </div>
                <div class="chop-word-row">
                  ${currentChop.word
                    .split('')
                    .map((ch, idx) => {
                      const letterHtml = `<span class="chop-letter">${escapeHtml(ch)}</span>`;
                      if (idx === currentChop.word.length - 1) return letterHtml;
                      const pos = idx + 1;
                      const isCut = chopCuts.has(pos);
                      return `${letterHtml}<button type="button" class="chop-slot ${isCut ? 'cut' : ''}" data-chop-pos="${pos}" title="Tap to split here">${isCut ? '✂' : '·'}</button>`;
                    })
                    .join('')}
                </div>
                ${
                  chopFeedback && !chopSolved
                    ? `<div style="border-radius:0.85rem;border:1px solid var(--amber-200);background:var(--amber-50);padding:0.85rem;font-size:0.875rem;color:var(--amber-950);">${escapeHtml(chopFeedback)}</div>`
                    : ''
                }
                ${
                  chopSolved
                    ? `<div style="border-radius:1rem;border:1px solid var(--teal-200);background:var(--teal-50);padding:1.1rem;display:flex;flex-direction:column;gap:0.75rem;align-items:center;">
                        <div style="font-weight:700;color:var(--teal-900);">Clean slice! +2 Stars</div>
                        <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:0.5rem;">
                          ${currentChop.parts
                            .map(
                              (part) => `<button type="button" class="chop-chunk-chip" data-chop-say="${escapeHtml(part)}">${escapeHtml(part)}</button>`
                            )
                            .join('')}
                        </div>
                        <p class="muted-xs" style="color:var(--teal-800);">Tap any syllable block above to hear its beat!</p>
                        <button type="button" class="btn btn-primary" id="gm-chop-next">Next Big Word</button>
                      </div>`
                    : ''
                }
              </div>
              `
              : activeGame === 'rhyme-rocket'
              ? `
              <div style="max-width:38rem;margin:0 auto;text-align:center;display:flex;flex-direction:column;gap:1.25rem;">
                <div style="display:flex;justify-content:space-between;align-items:center;" class="muted-xs">
                  <span style="font-weight:700;">Launchpad ${(rhymeIdx % RHYME_ROUNDS.length) + 1} of ${RHYME_ROUNDS.length}</span>
                  <span class="badge badge-sky">Rhyming Fuel Match</span>
                </div>
                <div class="rocket-stage">
                  <div class="rocket-ship ${rhymeLaunched ? 'launched' : ''}">🚀</div>
                  <div style="display:flex;align-items:center;gap:0.5rem;">
                    <span style="font-size:1.75rem;">${currentRhyme.emoji}</span>
                    <span class="font-display" style="font-size:1.75rem;font-weight:700;color:var(--ink-900);">${escapeHtml(currentRhyme.promptWord)}</span>
                  </div>
                  <p class="muted-xs" style="color:var(--sky-900);">Tap the fuel pod that rhymes with <strong>${escapeHtml(currentRhyme.promptWord)}</strong>!</p>
                  <button type="button" class="btn btn-sky btn-sm" style="border-radius:9999px;" id="gm-rhyme-hear">${iconSvg('volume')} <span>Hear Target Word</span></button>
                </div>
                <div class="grid-3">
                  ${rhymeChoices
                    .map((choice) => {
                      const isTarget = choice === currentRhyme.rhymeTarget;
                      const isPicked = rhymePicked === choice;
                      const cls = rhymeLaunched && isTarget ? 'correct' : isPicked && !isTarget ? 'wrong' : '';
                      return `<button type="button" class="rhyme-pod-btn ${cls}" data-rhyme-choice="${escapeHtml(choice)}">
                        <span style="font-size:0.75rem;color:var(--ink-400);font-weight:600;">FUEL POD</span>
                        <span>${escapeHtml(choice)}</span>
                      </button>`;
                    })
                    .join('')}
                </div>
                ${
                  rhymePicked && !rhymeLaunched
                    ? `<div style="border-radius:0.85rem;border:1px solid var(--amber-200);background:var(--amber-50);padding:0.85rem;font-size:0.875rem;color:var(--amber-950);">Good try! <strong>Tip:</strong> ${escapeHtml(currentRhyme.tip)}</div>`
                    : ''
                }
                ${
                  rhymeLaunched
                    ? `<div style="border-radius:1rem;border:1px solid var(--teal-200);background:var(--teal-50);padding:1rem;display:flex;flex-direction:column;gap:0.6rem;align-items:center;">
                        <div style="font-weight:700;color:var(--teal-900);">3… 2… 1… Liftoff! +1 Star</div>
                        <p class="muted-sm" style="color:var(--teal-900);">${escapeHtml(currentRhyme.tip)}</p>
                        <button type="button" class="btn btn-primary" id="gm-rhyme-next">Next Launch</button>
                      </div>`
                    : ''
                }
              </div>
              `
              : `
              <div style="max-width:42rem;margin:0 auto;text-align:center;display:flex;flex-direction:column;gap:1.25rem;">
                <div style="display:flex;justify-content:space-between;align-items:center;" class="muted-xs">
                  <span style="font-weight:700;">${escapeHtml(currentMemSet.title)} · Matched ${matchedKeys.size}/${currentMemSet.pairs.length}</span>
                  <button type="button" class="btn btn-outline btn-sm" id="gm-mem-reset">${iconSvg('refresh')} <span>New Deck</span></button>
                </div>
                <p class="muted-sm">Flip two cards to match each <strong>spelling sound</strong> with its <strong>picture word</strong>!</p>
                <div class="memory-grid">
                  ${memoryDeck
                    .map((card, idx) => {
                      const isMatched = matchedKeys.has(card.pairKey);
                      const isFlipped = isMatched || flippedIndices.includes(idx);
                      const cls = isMatched ? 'matched' : isFlipped ? 'flipped' : 'face-down';
                      return `<button type="button" class="memory-card ${cls}" data-mem-idx="${idx}" ${isFlipped ? 'disabled' : ''}>
                        ${isFlipped ? escapeHtml(card.label) : '★'}
                      </button>`;
                    })
                    .join('')}
                </div>
                ${
                  memoryComplete
                    ? `<div style="border-radius:1rem;border:1px solid var(--teal-200);background:var(--teal-50);padding:1rem;display:flex;flex-direction:column;gap:0.6rem;align-items:center;">
                        <div style="font-weight:700;color:var(--teal-900);">All 4 sound pairs matched! +3 Stars</div>
                        <button type="button" class="btn btn-primary" id="gm-mem-next-set">Play Next Card Set</button>
                      </div>`
                    : ''
                }
              </div>
              `
          }
        </div>
      </div>
    `;

    // Comfort controls
    container.querySelectorAll('[data-tint]').forEach((b) =>
      b.addEventListener('click', () => {
        tint = b.getAttribute('data-tint');
        render(container);
      })
    );
    container.querySelector('#gm-wide-btn').addEventListener('click', () => {
      wideSpacing = !wideSpacing;
      render(container);
    });
    container.querySelector('#gm-voice-btn').addEventListener('click', () => {
      voiceEnabled = !voiceEnabled;
      render(container);
    });

    // Game selector
    container.querySelectorAll('[data-game]').forEach((b) =>
      b.addEventListener('click', () => {
        stopAutoPace();
        activeGame = b.getAttribute('data-game');
        render(container);
      })
    );

    if (activeGame === 'mirror') {
      container.querySelector('#gm-mirror-tip').addEventListener('click', () => {
        mirrorHintVisible = !mirrorHintVisible;
        render(container);
      });
      container.querySelector('#gm-mirror-hear').addEventListener('click', () => {
        speakText(`${currentMirror.phoneticCue}. ${currentMirror.sentence}`, true);
      });
      container.querySelectorAll('[data-mirror-choice]').forEach((b) =>
        b.addEventListener('click', () => {
          const choice = b.getAttribute('data-mirror-choice');
          mirrorSelected = choice;
          if (choice === currentMirror.targetLetter) {
            if (!mirrorSuccess) {
              progress.stars += 1;
              progress.mirrorSolved += 1;
              saveProgress();
            }
            mirrorSuccess = true;
            speakText(`Great job! ${currentMirror.anchorWord}. ${currentMirror.sentence}`, voiceEnabled);
          } else {
            mirrorHintVisible = true;
            speakText(`Good try! Look closely. ${currentMirror.mnemonicHint}`, voiceEnabled);
          }
          render(container);
        })
      );
      const nextBtn = container.querySelector('#gm-mirror-next');
      if (nextBtn) {
        nextBtn.addEventListener('click', () => {
          mirrorIdx = (mirrorIdx + 1) % MIRROR_ROUNDS.length;
          mirrorSelected = null;
          mirrorHintVisible = false;
          mirrorSuccess = false;
          render(container);
        });
      }
    } else if (activeGame === 'sound-builder') {
      container.querySelector('#gm-puzzle-clear').addEventListener('click', () => {
        pickedTileIndices = [];
        puzzleSolved = false;
        puzzleNudge = '';
        render(container);
      });
      container.querySelector('#gm-puzzle-hear').addEventListener('click', () => {
        speakText(currentPuzzle.word, true, 0.8);
      });
      container.querySelectorAll('[data-tile-idx]').forEach((b) =>
        b.addEventListener('click', () => {
          const idx = Number(b.getAttribute('data-tile-idx'));
          if (puzzleSolved || pickedTileIndices.includes(idx)) return;
          const next = [...pickedTileIndices, idx];
          const nextStr = next.map((i) => scrambledTiles[i]).join('');
          speakText(scrambledTiles[idx], voiceEnabled, 0.95);
          if (currentPuzzle.word.startsWith(nextStr)) {
            pickedTileIndices = next;
            puzzleNudge = '';
            if (nextStr === currentPuzzle.word) {
              puzzleSolved = true;
              progress.stars += 2;
              progress.soundSolved += 1;
              saveProgress();
              speakText(`Awesome! You spelled ${currentPuzzle.word}!`, voiceEnabled);
            }
          } else {
            puzzleNudge = `Almost! "${scrambledTiles[idx]}" doesn't fit next. Tip: ${currentPuzzle.phoneticTrapNote}`;
          }
          render(container);
        })
      );
      const nextPBtn = container.querySelector('#gm-puzzle-next');
      if (nextPBtn) {
        nextPBtn.addEventListener('click', () => {
          puzzleIdx = (puzzleIdx + 1) % SOUND_PUZZLES.length;
          pickedTileIndices = [];
          puzzleSolved = false;
          puzzleNudge = '';
          render(container);
        });
      }
    } else if (activeGame === 'fluency-ruler') {
      container.querySelector('#gm-syllable-btn').addEventListener('click', () => {
        showSyllables = !showSyllables;
        render(container);
      });
      container.querySelector('#gm-wpm-range').addEventListener('change', (e) => {
        paceWpm = Number(e.target.value);
        render(container);
      });
      container.querySelectorAll('[data-line-idx]').forEach((el) =>
        el.addEventListener('click', () => {
          stopAutoPace();
          activeLineIdx = Number(el.getAttribute('data-line-idx'));
          render(container);
        })
      );
      container.querySelectorAll('[data-line-word]').forEach((btn) =>
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const [lIdx, wIdx] = btn.getAttribute('data-line-word').split(':').map(Number);
          activeLineIdx = lIdx;
          activeWordIdx = wIdx;
          speakText(currentStory.lines[lIdx].plainWords[wIdx], true, 0.85);
          render(container);
        })
      );
      const startBtn = container.querySelector('#gm-start-pace');
      if (startBtn) {
        startBtn.addEventListener('click', () => {
          stopAutoPace();
          let idx = 0;
          const msPerWord = Math.round((60 / paceWpm) * 1000);
          activeWordIdx = 0;
          speakText(currentLine.plainWords[0], voiceEnabled, 0.92);
          pacingTimer = setInterval(() => {
            idx++;
            if (idx >= currentLine.plainWords.length) {
              stopAutoPace();
            } else {
              activeWordIdx = idx;
              speakText(currentLine.plainWords[idx], voiceEnabled, 0.92);
            }
            render(container);
          }, msPerWord);
          render(container);
        });
      }
      const stopBtn = container.querySelector('#gm-stop-pace');
      if (stopBtn) {
        stopBtn.addEventListener('click', () => {
          stopAutoPace();
          render(container);
        });
      }
      container.querySelector('#gm-line-done').addEventListener('click', () => {
        stopAutoPace();
        progress.stars += 1;
        progress.fluencyLinesRead += 1;
        saveProgress();
        if (activeLineIdx + 1 < currentStory.lines.length) {
          activeLineIdx += 1;
        } else {
          activeLineIdx = 0;
          storyIdx = (storyIdx + 1) % FLUENCY_STORIES.length;
        }
        render(container);
      });
    } else if (activeGame === 'chopper') {
      container.querySelector('#gm-chop-hear').addEventListener('click', () => {
        speakText(currentChop.word, true, 0.8);
      });
      container.querySelector('#gm-chop-reset').addEventListener('click', () => {
        chopCuts = new Set();
        chopSolved = false;
        chopFeedback = '';
        render(container);
      });
      container.querySelectorAll('[data-chop-pos]').forEach((b) =>
        b.addEventListener('click', () => {
          if (chopSolved) return;
          const pos = Number(b.getAttribute('data-chop-pos'));
          if (chopTargets.includes(pos)) {
            chopCuts.add(pos);
            chopFeedback = '';
            if (chopTargets.every((t) => chopCuts.has(t))) {
              chopSolved = true;
              progress.stars += 2;
              progress.chopperSolved += 1;
              saveProgress();
              speakText(`${currentChop.parts.join(', ')}. ${currentChop.word}!`, voiceEnabled, 0.85);
            }
          } else {
            chopFeedback = `Not quite there! Hint: ${currentChop.hint}`;
            speakText(currentChop.hint, voiceEnabled);
          }
          render(container);
        })
      );
      container.querySelectorAll('[data-chop-say]').forEach((b) =>
        b.addEventListener('click', () => speakText(b.getAttribute('data-chop-say'), true, 0.85))
      );
      const nextChop = container.querySelector('#gm-chop-next');
      if (nextChop) {
        nextChop.addEventListener('click', () => {
          chopIdx = (chopIdx + 1) % CHOPPER_WORDS.length;
          chopCuts = new Set();
          chopSolved = false;
          chopFeedback = '';
          render(container);
        });
      }
    } else if (activeGame === 'rhyme-rocket') {
      container.querySelector('#gm-rhyme-hear').addEventListener('click', () => {
        speakText(currentRhyme.promptWord, true, 0.85);
      });
      container.querySelectorAll('[data-rhyme-choice]').forEach((b) =>
        b.addEventListener('click', () => {
          const choice = b.getAttribute('data-rhyme-choice');
          rhymePicked = choice;
          speakText(choice, voiceEnabled, 0.9);
          if (choice === currentRhyme.rhymeTarget) {
            if (!rhymeLaunched) {
              progress.stars += 1;
              progress.rhymeSolved += 1;
              saveProgress();
            }
            rhymeLaunched = true;
            speakText(`Liftoff! ${currentRhyme.promptWord} rhymes with ${choice}!`, voiceEnabled);
          }
          render(container);
        })
      );
      const nextRhyme = container.querySelector('#gm-rhyme-next');
      if (nextRhyme) {
        nextRhyme.addEventListener('click', () => {
          rhymeIdx = (rhymeIdx + 1) % RHYME_ROUNDS.length;
          rhymePicked = null;
          rhymeLaunched = false;
          render(container);
        });
      }
    } else if (activeGame === 'memory-match') {
      container.querySelector('#gm-mem-reset').addEventListener('click', () => {
        memoryDeck = buildMemoryDeck(memorySetIdx);
        flippedIndices = [];
        matchedKeys = new Set();
        memoryLocked = false;
        render(container);
      });
      container.querySelectorAll('[data-mem-idx]').forEach((b) =>
        b.addEventListener('click', () => {
          if (memoryLocked) return;
          const idx = Number(b.getAttribute('data-mem-idx'));
          if (flippedIndices.includes(idx)) return;
          const card = memoryDeck[idx];
          speakText(card.speak, voiceEnabled, 0.9);
          flippedIndices = [...flippedIndices, idx];
          render(container);

          if (flippedIndices.length === 2) {
            const [i1, i2] = flippedIndices;
            const c1 = memoryDeck[i1];
            const c2 = memoryDeck[i2];
            if (c1.pairKey === c2.pairKey) {
              matchedKeys.add(c1.pairKey);
              flippedIndices = [];
              if (matchedKeys.size === currentMemSet.pairs.length) {
                progress.stars += 3;
                progress.memorySolved += 1;
                saveProgress();
                speakText('Amazing memory! You matched every sound pair!', voiceEnabled);
              }
              render(container);
            } else {
              memoryLocked = true;
              memoryTimer = setTimeout(() => {
                memoryTimer = null;
                flippedIndices = [];
                memoryLocked = false;
                render(container);
              }, 850);
            }
          }
        })
      );
      const nextMem = container.querySelector('#gm-mem-next-set');
      if (nextMem) {
        nextMem.addEventListener('click', () => {
          memorySetIdx = (memorySetIdx + 1) % MEMORY_SETS.length;
          memoryDeck = buildMemoryDeck(memorySetIdx);
          flippedIndices = [];
          matchedKeys = new Set();
          memoryLocked = false;
          render(container);
        });
      }
    }
  }

  return { render, cleanup: stopAutoPace };
}
