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

const GAME_CATALOG = [
  {
    id: 'mirror',
    numWord: 'One',
    title: 'Mirror Letter Spotter',
    category: 'letters',
    desc: 'Spot b/d, p/q, and was/saw with audio & shape tricks.',
    emoji: '👀',
    total: MIRROR_ROUNDS.length,
    getDone: (p) => Math.min(MIRROR_ROUNDS.length, p.mirrorSolved),
  },
  {
    id: 'sound-builder',
    numWord: 'Two',
    title: 'Sound-to-Letter Builder',
    category: 'letters',
    desc: 'Snap phoneme tiles together to master tricky spellings.',
    emoji: '🧩',
    total: SOUND_PUZZLES.length,
    getDone: (p) => Math.min(SOUND_PUZZLES.length, p.soundSolved),
  },
  {
    id: 'fluency-ruler',
    numWord: 'Three',
    title: 'Syllable & Rhythm Reader',
    category: 'fluency',
    desc: 'Follow the colored reading ruler with syllable dots.',
    emoji: '📖',
    total: 6,
    getDone: (p) => Math.min(6, p.fluencyLinesRead),
  },
  {
    id: 'chopper',
    numWord: 'Four',
    title: 'Word-Split Chopper',
    category: 'letters',
    desc: 'Slice big scary words into friendly syllable beats.',
    emoji: '✂️',
    total: CHOPPER_WORDS.length,
    getDone: (p) => Math.min(CHOPPER_WORDS.length, p.chopperSolved),
  },
  {
    id: 'rhyme-rocket',
    numWord: 'Five',
    title: 'Rhyme Rocket Launch',
    category: 'fluency',
    desc: 'Pick the rhyming fuel pod to blast your rocket up!',
    emoji: '🚀',
    total: RHYME_ROUNDS.length,
    getDone: (p) => Math.min(RHYME_ROUNDS.length, p.rhymeSolved),
  },
  {
    id: 'memory-match',
    numWord: 'Six',
    title: 'Memory Sound-Match',
    category: 'memory',
    desc: 'Flip cards to match phonics sounds with picture words.',
    emoji: '🃏',
    total: MEMORY_SETS.length,
    getDone: (p) => Math.min(MEMORY_SETS.length, p.memorySolved),
  },
];

// Speak word or hint aloud using browser voice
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

// Deterministic shuffle keeps card layout steady per round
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
  let categoryFilter = 'all';
  let gameSearch = '';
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

  // Game 1
  let mirrorIdx = 0;
  let mirrorSelected = null;
  let mirrorHintVisible = false;
  let mirrorSuccess = false;

  // Game 2
  let puzzleIdx = 0;
  let pickedTileIndices = [];
  let puzzleSolved = false;
  let puzzleNudge = '';

  // Game 3
  let storyIdx = 0;
  let activeLineIdx = 0;
  let activeWordIdx = null;
  let showSyllables = true;
  let paceWpm = 65;
  let pacingTimer = null;

  // Game 4
  let chopIdx = 0;
  let chopCuts = new Set();
  let chopSolved = false;
  let chopFeedback = '';

  // Game 5
  let rhymeIdx = 0;
  let rhymePicked = null;
  let rhymeLaunched = false;

  // Game 6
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
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    activeWordIdx = null;
  }

  // Map syllable parts into character split positions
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
    const level = Math.floor(progress.stars / 6) + 1;
    const levelPct = Math.min(100, Math.max(10, Math.round(((progress.stars % 6) / 6) * 100)));

    const filteredGames = GAME_CATALOG.filter((g) => {
      if (categoryFilter !== 'all' && g.category !== categoryFilter) return false;
      if (gameSearch.trim()) {
        const q = gameSearch.toLowerCase();
        return g.title.toLowerCase().includes(q) || g.desc.toLowerCase().includes(q);
      }
      return true;
    });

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
        <!-- Swiss Header + Level Bar -->
        <div class="card" style="background:transparent;border-top:none;padding:0.25rem 0 0.75rem;display:flex;flex-direction:column;gap:1rem;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:1rem;">
            <div>
              <h1 class="font-display" style="font-size:2rem;font-weight:700;line-height:1.05;color:#111111;">
                Pick a New<br /><span class="italic-accent">Practice Game</span>
              </h1>
            </div>
            <div style="display:flex;align-items:center;gap:0.75rem;">
              <div style="border-radius:9999px;background:var(--bg-subtle);color:#111111;padding:0.55rem 1rem;display:flex;align-items:center;gap:0.65rem;">
                <span style="font-size:1.25rem;">🏆</span>
                <div>
                  <div class="font-mono" style="font-size:0.82rem;font-weight:700;">LVL ${level} · ${progress.stars} ★</div>
                  <div style="height:0.35rem;width:6.5rem;border-radius:9999px;background:rgba(17,17,17,0.12);margin-top:0.25rem;overflow:hidden;">
                    <div style="height:100%;width:${levelPct}%;background:var(--coral-600);border-radius:9999px;"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Search Bar + Category Filter Pills -->
          <div style="display:flex;flex-wrap:wrap;gap:0.75rem;align-items:center;justify-content:space-between;">
            <div class="search-pill-bar gm-search-wrap">
              ${iconSvg('search')}
              <input type="search" id="gm-search" value="${escapeHtml(gameSearch)}" placeholder="Search games (e.g. rhyme, mirror, chopper)..." />
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:0.4rem;">
              ${[
                { id: 'all', label: 'All' },
                { id: 'letters', label: 'Letters & Spelling' },
                { id: 'fluency', label: 'Fluency & Rhymes' },
                { id: 'memory', label: 'Memory' },
              ]
                .map(
                  (c) => `<button type="button" data-cat="${c.id}" class="btn btn-sm ${
                    categoryFilter === c.id ? 'btn-primary' : 'btn-outline'
                  }">${escapeHtml(c.label)}</button>`
                )
                .join('')}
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

        <!-- Lesson/Game Cards Grid (Mockup Right-Screen Style) -->
        <div class="grid-3">
          ${filteredGames
            .map((g) => {
              const done = g.getDone(progress);
              const isSelected = activeGame === g.id;
              return `
              <div class="feature-card-mock" data-pick-game="${g.id}" style="${
                isSelected ? 'background:var(--lime-100);' : ''
              }">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;">
                  <div class="font-display" style="font-size:1rem;font-weight:700;line-height:1.35;color:var(--ink-900);">
                    Game <span class="circled-word">${escapeHtml(g.numWord)}</span> ${escapeHtml(g.title)}
                  </div>
                  <span class="badge" style="background:var(--ink-900);color:#fff;font-family:var(--font-mono);flex-shrink:0;">${done}/${g.total}</span>
                </div>
                <p class="muted-xs">${escapeHtml(g.desc)}</p>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:0.25rem;">
                  <button type="button" class="btn btn-sm ${isSelected ? 'btn-primary' : 'btn-peach'}" data-start-game="${g.id}">
                    ${isSelected ? 'Playing' : 'Start'}
                  </button>
                  <span style="font-size:2rem;line-height:1;">${g.emoji}</span>
                </div>
              </div>
              `;
            })
            .join('')}
        </div>

        <!-- Comfort Toolbar -->
        <div class="card" style="padding:0.75rem 1rem;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.75rem;font-size:0.75rem;">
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

        <!-- ACTIVE GAME STAGE -->
        <div id="gm-active-stage" class="card game-stage ${TINTS[tint].cls} ${wideSpacing ? 'wide-spacing' : ''}">
          ${
            activeGame === 'mirror'
              ? `
              <div style="max-width:38rem;margin:0 auto;text-align:center;display:flex;flex-direction:column;gap:1.25rem;">
                <div style="display:flex;justify-content:space-between;align-items:center;" class="muted-xs">
                  <span style="font-weight:700;">Mirror Letter Spotter · Round ${(mirrorIdx % MIRROR_ROUNDS.length) + 1} of ${MIRROR_ROUNDS.length}</span>
                  <button type="button" class="btn btn-outline btn-sm" id="gm-mirror-tip">Shape Tip</button>
                </div>
                <div>
                  <p class="muted-sm">Listen and tap the matching card:</p>
                  <div style="display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:0.75rem;margin-top:0.5rem;">
                    <span class="font-display" style="font-size:1.75rem;font-weight:700;">${escapeHtml(currentMirror.phoneticCue)}</span>
                    <button type="button" class="btn btn-primary btn-sm" id="gm-mirror-hear">${iconSvg('volume')} <span>Hear It</span></button>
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
                    ? `<div style="border-radius:1rem;border:1px solid var(--peach-400);background:var(--peach-100);padding:0.9rem;font-size:0.875rem;color:var(--ink-900);"><strong>Helpful tip:</strong> ${escapeHtml(currentMirror.mnemonicHint)}</div>`
                    : ''
                }
                ${
                  mirrorSuccess
                    ? `<div style="border-radius:1rem;border:1px solid var(--teal-200);background:var(--teal-50);padding:1rem;display:flex;flex-direction:column;gap:0.65rem;align-items:center;">
                        <div style="font-weight:700;color:var(--teal-900);display:flex;align-items:center;gap:0.4rem;">${iconSvg('checkCircle')} Spot on! +1 Star</div>
                        <p class="muted-sm" style="color:var(--teal-900);">“${escapeHtml(currentMirror.sentence)}”</p>
                        <button type="button" class="btn btn-peach" id="gm-mirror-next">Next Card →</button>
                      </div>`
                    : ''
                }
              </div>
              `
              : activeGame === 'sound-builder'
              ? `
              <div style="max-width:38rem;margin:0 auto;text-align:center;display:flex;flex-direction:column;gap:1.25rem;">
                <div style="display:flex;justify-content:space-between;align-items:center;" class="muted-xs">
                  <span style="font-weight:700;">Sound-to-Letter Builder · Word ${(puzzleIdx % SOUND_PUZZLES.length) + 1} of ${SOUND_PUZZLES.length}</span>
                  <button type="button" class="btn btn-outline btn-sm" id="gm-puzzle-clear">${iconSvg('refresh')} <span>Clear Tiles</span></button>
                </div>
                <div>
                  <div style="font-size:2.4rem;">${currentPuzzle.emoji}</div>
                  <h2 class="section-h2" style="margin-top:0.35rem;">${escapeHtml(currentPuzzle.clue)}</h2>
                  <button type="button" class="btn btn-peach btn-sm" style="margin-top:0.65rem;" id="gm-puzzle-hear">${iconSvg('volume')} <span>Hear Word</span></button>
                </div>
                <div style="min-height:4.8rem;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:0.5rem;border-radius:1.1rem;border:2px dashed var(--border-strong);background:rgba(255,255,255,0.85);padding:0.9rem;">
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
                    ? `<div style="border-radius:0.85rem;border:1px solid var(--peach-400);background:var(--peach-100);padding:0.85rem;font-size:0.875rem;color:var(--ink-900);">${escapeHtml(puzzleNudge)}</div>`
                    : ''
                }
                ${
                  puzzleSolved
                    ? `<div style="border-radius:1rem;border:1px solid var(--teal-200);background:var(--teal-50);padding:1rem;display:flex;flex-direction:column;gap:0.65rem;align-items:center;">
                        <div style="font-weight:700;color:var(--teal-900);">You built “${escapeHtml(builtWord)}”! +2 Stars</div>
                        <p class="muted-sm" style="color:var(--teal-900);">${escapeHtml(currentPuzzle.phoneticTrapNote)}</p>
                        <button type="button" class="btn btn-peach" id="gm-puzzle-next">Next Word →</button>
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
                    <div style="display:flex;align-items:center;gap:0.4rem;border-radius:9999px;border:1px solid var(--border-strong);background:#fff;padding:0.35rem 0.75rem;font-size:0.75rem;">
                      <span>Pace:</span>
                      <input type="range" id="gm-wpm-range" min="40" max="100" step="5" value="${paceWpm}" style="width:5rem;" />
                      <span class="font-mono" id="gm-wpm-val" style="font-weight:700;">${paceWpm} WPM</span>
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
                  <button type="button" class="btn btn-peach" id="gm-line-done">${iconSvg('checkCircle')} <span>I Read This Line! (+1 Star)</span></button>
                </div>
              </div>
              `
              : activeGame === 'chopper'
              ? `
              <div style="max-width:40rem;margin:0 auto;text-align:center;display:flex;flex-direction:column;gap:1.25rem;">
                <div style="display:flex;justify-content:space-between;align-items:center;" class="muted-xs">
                  <span style="font-weight:700;">Word-Split Chopper · Word ${(chopIdx % CHOPPER_WORDS.length) + 1} of ${CHOPPER_WORDS.length} (${chopTargets.length} cuts)</span>
                  <button type="button" class="btn btn-outline btn-sm" id="gm-chop-reset">${iconSvg('refresh')} <span>Reset Cuts</span></button>
                </div>
                <div>
                  <div style="font-size:2.6rem;">${currentChop.emoji}</div>
                  <p class="muted-sm" style="margin-top:0.3rem;">Tap between the letters to slice this big word into <strong>${currentChop.parts.length} easy syllable beats</strong>:</p>
                  <button type="button" class="btn btn-primary btn-sm" style="margin-top:0.6rem;" id="gm-chop-hear">${iconSvg('volume')} <span>Hear Word</span></button>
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
                    ? `<div style="border-radius:0.85rem;border:1px solid var(--peach-400);background:var(--peach-100);padding:0.85rem;font-size:0.875rem;color:var(--ink-900);">${escapeHtml(chopFeedback)}</div>`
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
                        <button type="button" class="btn btn-peach" id="gm-chop-next">Next Big Word →</button>
                      </div>`
                    : ''
                }
              </div>
              `
              : activeGame === 'rhyme-rocket'
              ? `
              <div style="max-width:38rem;margin:0 auto;text-align:center;display:flex;flex-direction:column;gap:1.25rem;">
                <div style="display:flex;justify-content:space-between;align-items:center;" class="muted-xs">
                  <span style="font-weight:700;">Rhyme Rocket · Launchpad ${(rhymeIdx % RHYME_ROUNDS.length) + 1} of ${RHYME_ROUNDS.length}</span>
                  <span class="badge badge-teal">Rhyming Fuel Match</span>
                </div>
                <div class="rocket-stage">
                  <div class="rocket-ship ${rhymeLaunched ? 'launched' : ''}">🚀</div>
                  <div style="display:flex;align-items:center;gap:0.5rem;">
                    <span style="font-size:1.75rem;">${currentRhyme.emoji}</span>
                    <span class="font-display" style="font-size:1.75rem;font-weight:700;color:var(--ink-900);">${escapeHtml(currentRhyme.promptWord)}</span>
                  </div>
                  <p class="muted-xs" style="color:var(--ink-700);">Tap the fuel pod that rhymes with <strong>${escapeHtml(currentRhyme.promptWord)}</strong>!</p>
                  <button type="button" class="btn btn-sky btn-sm" id="gm-rhyme-hear">${iconSvg('volume')} <span>Hear Target Word</span></button>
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
                    ? `<div style="border-radius:0.85rem;border:1px solid var(--peach-400);background:var(--peach-100);padding:0.85rem;font-size:0.875rem;color:var(--ink-900);">Good try! <strong>Tip:</strong> ${escapeHtml(currentRhyme.tip)}</div>`
                    : ''
                }
                ${
                  rhymeLaunched
                    ? `<div style="border-radius:1rem;border:1px solid var(--teal-200);background:var(--teal-50);padding:1rem;display:flex;flex-direction:column;gap:0.6rem;align-items:center;">
                        <div style="font-weight:700;color:var(--teal-900);">3… 2… 1… Liftoff! +1 Star</div>
                        <p class="muted-sm" style="color:var(--teal-900);">${escapeHtml(currentRhyme.tip)}</p>
                        <button type="button" class="btn btn-peach" id="gm-rhyme-next">Next Launch →</button>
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
                        <button type="button" class="btn btn-peach" id="gm-mem-next-set">Play Next Card Set →</button>
                      </div>`
                    : ''
                }
              </div>
              `
          }
        </div>
      </div>
    `;

    // Search & category filters
    const searchEl = container.querySelector('#gm-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        const pos = e.target.selectionStart ?? e.target.value.length;
        gameSearch = e.target.value;
        render(container);
        const next = container.querySelector('#gm-search');
        if (next) {
          next.focus();
          try {
            next.setSelectionRange(pos, pos);
          } catch {
            // type="search" on some browsers may throw on setSelectionRange
          }
        }
      });
    }
    container.querySelectorAll('[data-cat]').forEach((b) =>
      b.addEventListener('click', () => {
        categoryFilter = b.getAttribute('data-cat');
        render(container);
      })
    );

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

    // Game selector cards
    container.querySelectorAll('[data-pick-game]').forEach((card) =>
      card.addEventListener('click', () => {
        stopAutoPace();
        activeGame = card.getAttribute('data-pick-game');
        render(container);
        const stage = container.querySelector('#gm-active-stage');
        if (stage) stage.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
      const wpmEl = container.querySelector('#gm-wpm-range');
      wpmEl.addEventListener('input', (e) => {
        paceWpm = Number(e.target.value);
        const lbl = container.querySelector('#gm-wpm-val');
        if (lbl) lbl.textContent = `${paceWpm} WPM`;
      });
      wpmEl.addEventListener('change', (e) => {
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
        stopAutoPace();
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
              // Lock clicks briefly while mismatched cards flip back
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
          stopAutoPace();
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
