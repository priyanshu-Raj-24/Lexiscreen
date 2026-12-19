import { escapeHtml, iconSvg } from '../icons.js';
import {
  buildDualComparison,
  createInitialModelState,
  predictWithAdaptiveAi,
  trainAdaptiveAiStep,
} from '../adaptiveModel.js';
import {
  analyzeAudioBlob,
  preprocessHandwritingImage,
  renderSampleHandwritingImage,
} from '../mediaUtils.js';
import { DEMO_PRESETS, READING_PASSAGES } from '../samples.js';
import { runRuleBasedScoring } from '../scoringEngine.js';

export function createScreeningController({ getApiKey, onCompleteReport }) {
  let step = 'consent';
  let consentData = false;
  let consentDisclaimer = false;
  let saveToDashboard = true;
  let childName = '';
  let studentCode = 'STU-501';
  let ageYears = 8;
  let grade = 'Grade 3';
  let classSection = '3-A';
  let language = 'en';
  let passageId = 'en-early';

  // Handwriting state
  let rawImageUrl = '';
  let rawImageFile = null;
  let cleanedImageUrl = '';
  let rotationDeg = 0;
  let contrast = 1.35;
  let spacingIrregularity = 24;
  let letterSizeVariance = 22;
  let estimatedLines = 3;
  let observedHandwriting = '';
  let isExtractingVision = false;
  let visionNote = '';

  // Audio state
  let isRecording = false;
  let recordSeconds = 0;
  let audioBlob = null;
  let audioDurationSec = 30;
  let longPauseCount = 0;
  let longestPauseSec = 0;
  let noiseFloorDb = -42;
  let waveformPeaks = Array(48).fill(0.12);
  let spokenWords = [];
  let manualTranscript = '';
  let micError = '';
  let statusMessage = '';

  let mediaRecorder = null;
  let activeAudioCtx = null;
  let activeSessionId = 0;
  let audioChunks = [];
  let timerId = null;
  let analyserId = null;
  let audioStream = null;
  let recognition = null;
  let recStartMs = 0;

  function getSelectedPassage() {
    return READING_PASSAGES.find((p) => p.id === passageId) || READING_PASSAGES[0];
  }

  // Stop active mic streams, audio context, recorder, and timers on exit
  function cleanupStreams() {
    activeSessionId += 1;
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    if (analyserId) {
      clearInterval(analyserId);
      analyserId = null;
    }
    if (mediaRecorder) {
      try {
        mediaRecorder.onstop = null;
        mediaRecorder.ondataavailable = null;
        if (mediaRecorder.state !== 'inactive') mediaRecorder.stop();
      } catch {
        // ignore
      }
      mediaRecorder = null;
    }
    if (audioStream) {
      audioStream.getTracks().forEach((t) => t.stop());
      audioStream = null;
    }
    if (activeAudioCtx) {
      const ctxToClose = activeAudioCtx;
      activeAudioCtx = null;
      try {
        if (ctxToClose.state !== 'closed') ctxToClose.close().catch(() => {});
      } catch {
        // ignore
      }
    }
    if (recognition) {
      try {
        recognition.onresult = null;
        recognition.stop();
      } catch {
        // ignore
      }
      recognition = null;
    }
    isRecording = false;
  }

  // Re-run canvas cleanup after tilt or contrast change
  async function refreshPreprocessedImage(container) {
    if (!rawImageUrl) return;
    try {
      const metrics = await preprocessHandwritingImage(rawImageUrl, { rotationDeg, contrast });
      cleanedImageUrl = metrics.cleanedDataUrl;
      spacingIrregularity = metrics.spacingIrregularity;
      letterSizeVariance = metrics.letterSizeVariance;
      estimatedLines = metrics.estimatedLines;
    } catch {
      // Fallback to raw image preview if canvas decoding fails
      if (!cleanedImageUrl) cleanedImageUrl = rawImageUrl;
    }
    render(container);
  }

  // Fill form with realistic sample handwriting and audio
  function loadDemoPreset(preset, container) {
    const passage = READING_PASSAGES.find((p) => p.id === preset.passageId) || READING_PASSAGES[0];
    consentData = true;
    consentDisclaimer = true;
    childName = preset.childName;
    studentCode = preset.studentCode;
    ageYears = preset.ageYears;
    grade = preset.grade;
    classSection = preset.classSection;
    language = passage.language;
    passageId = passage.id;

    rawImageUrl = renderSampleHandwritingImage(
      preset.handwritingStrokes.textLines,
      preset.handwritingStrokes.jitter,
      preset.handwritingStrokes.baselineTiltDeg
    );
    rawImageFile = null;
    rotationDeg = Number((-preset.handwritingStrokes.baselineTiltDeg).toFixed(1));
    contrast = 1.4;
    observedHandwriting = preset.observedHandwriting;
    spacingIrregularity = preset.spacingIrregularity;
    letterSizeVariance = preset.letterSizeVariance;

    spokenWords = preset.spokenWords;
    manualTranscript = preset.spokenWords.map((w) => w.word).join(' ');
    audioDurationSec = preset.durationSec;

    let pauses = 0;
    let longest = 0;
    for (let i = 1; i < preset.spokenWords.length; i++) {
      const gap = preset.spokenWords[i].startSec - preset.spokenWords[i - 1].endSec;
      if (gap >= 1.2 || preset.spokenWords[i].status === 'hesitation') {
        pauses++;
        longest = Math.max(longest, gap);
      }
    }
    longPauseCount = pauses;
    longestPauseSec = Number(longest.toFixed(1));
    noiseFloorDb = -44;
    waveformPeaks = Array.from({ length: 48 }, (_, idx) => {
      const t = (idx / 48) * preset.durationSec;
      const activeWord = preset.spokenWords.find(
        (w) => t >= w.startSec - 0.15 && t <= w.endSec + 0.15
      );
      return activeWord ? 0.45 + ((idx * 17) % 5) * 0.11 : 0.08;
    });
    visionNote = 'Loaded sample notebook sheet & timestamped reading clip.';
    refreshPreprocessedImage(container);
  }

  function render(container) {
    const selectedPassage = getSelectedPassage();
    const canProceed = consentData && consentDisclaimer;
    const apiKey = getApiKey();

    const stepChip = (id, label, idx) => {
      const order = ['consent', 'handwriting', 'audio', 'processing'];
      const curIdx = order.indexOf(step);
      const cls = idx === curIdx ? 'active' : idx < curIdx ? 'done' : '';
      return `<span class="step-chip ${cls}">${escapeHtml(label)}</span>`;
    };

    container.innerHTML = `
      <div class="container-narrow">
        <div class="stepper-bar">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem;">
            ${stepChip('consent', '1. Consent & Profile', 0)}
            <span style="color:var(--border-strong);">→</span>
            ${stepChip('handwriting', '2. Handwriting Photo', 1)}
            <span style="color:var(--border-strong);">→</span>
            ${stepChip('audio', '3. 30s Reading Voice', 2)}
            <span style="color:var(--border-strong);">→</span>
            ${stepChip('processing', '4. Report & Auto-Delete', 3)}
          </div>
          <span class="muted-xs" style="display:inline-flex;align-items:center;gap:0.35rem;color:var(--teal-800);font-weight:600;">
            ${iconSvg('trash')} Zero raw media saved
          </span>
        </div>

        ${
          step !== 'processing'
            ? `
            <div class="preset-box">
              <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:0.65rem;">
                <span style="display:inline-flex;align-items:center;gap:0.4rem;font-size:0.75rem;font-weight:700;color:var(--teal-900);">
                  ${iconSvg('sparkles')} Quick-Load Realistic School Samples (for instant testing)
                </span>
                <span class="muted-xs" style="color:var(--teal-700);">Preloads canvas handwriting + 30s word timestamps</span>
              </div>
              <div class="grid-3">
                ${DEMO_PRESETS.map(
                  (p) => `
                  <button type="button" class="preset-btn" data-preset-id="${escapeHtml(p.id)}">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:0.25rem;">
                      <span style="font-size:0.75rem;font-weight:700;color:var(--ink-900);">${escapeHtml(p.childName)} (${escapeHtml(p.grade)})</span>
                      <span class="badge badge-stone" style="font-size:0.65rem;">${escapeHtml(p.badge)}</span>
                    </div>
                    <p class="muted-xs" style="margin-top:0.3rem;">${escapeHtml(p.description)}</p>
                  </button>`
                ).join('')}
              </div>
            </div>
            `
            : ''
        }

        ${
          step === 'consent'
            ? `
            <section class="card" style="display:flex;flex-direction:column;gap:1.25rem;">
              <div style="display:flex;gap:0.85rem;align-items:flex-start;border-bottom:1px solid var(--border-stone);padding-bottom:1rem;">
                <div class="icon-box icon-box-teal">${iconSvg('lock', 'icon-md')}</div>
                <div>
                  <h2 class="section-h2">Parent / Teacher Consent &amp; Child Context</h2>
                  <p class="muted-sm">Children’s handwriting photos and voices are sensitive data. Please review and confirm before uploading or recording.</p>
                </div>
              </div>

              <div class="consent-box">
                <label class="checkbox-row">
                  <input type="checkbox" id="sc-consent-data" ${consentData ? 'checked' : ''} />
                  <span><strong>I am a parent, guardian, or authorized teacher</strong> and give consent to temporarily process this child’s handwriting image and 30-second reading audio. I understand that <strong>raw photos and audio are deleted immediately</strong> after analysis.</span>
                </label>
                <label class="checkbox-row">
                  <input type="checkbox" id="sc-consent-disc" ${consentDisclaimer ? 'checked' : ''} />
                  <span>I understand LexiScreen is an <strong>early screening aid, not a diagnosis</strong>, and is designed to prompt a conversation with a qualified specialist.</span>
                </label>
                <label class="checkbox-row" style="border-top:1px solid var(--border-stone);padding-top:0.65rem;font-size:0.75rem;color:var(--ink-600);">
                  <input type="checkbox" id="sc-save-dash" ${saveToDashboard ? 'checked' : ''} />
                  <span>Save <strong>scores and pattern summary only</strong> (no raw photo/audio) to the Teacher Dashboard for class tracking.</span>
                </label>
              </div>

              <div class="grid-2">
                <div class="field-group">
                  <label>Child First Name or Initials</label>
                  <input id="sc-child-name" type="text" class="input" value="${escapeHtml(childName)}" placeholder="e.g., Aarav P." />
                </div>
                <div class="field-group">
                  <label>Student / Pseudonym Code</label>
                  <input id="sc-student-code" type="text" class="input font-mono" value="${escapeHtml(studentCode)}" placeholder="e.g., STU-304" />
                </div>
                <div class="field-group">
                  <label>Age (Years) — adjusts reversal weighting</label>
                  <input id="sc-age" type="number" min="5" max="15" class="input" value="${ageYears}" />
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">
                  <div class="field-group">
                    <label>Grade</label>
                    <select id="sc-grade" class="select">
                      ${['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6']
                        .map((g) => `<option value="${g}" ${grade === g ? 'selected' : ''}>${g}</option>`)
                        .join('')}
                    </select>
                  </div>
                  <div class="field-group">
                    <label>Class / Section</label>
                    <input id="sc-section" type="text" class="input" value="${escapeHtml(classSection)}" placeholder="3-A" />
                  </div>
                </div>
                <div class="field-group">
                  <label>Screening Language</label>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;">
                    <button type="button" id="sc-lang-en" class="btn btn-sm ${language === 'en' ? 'btn-soft-teal' : 'btn-outline'}">English</button>
                    <button type="button" id="sc-lang-hi" class="btn btn-sm ${language === 'hi' ? 'btn-soft-teal' : 'btn-outline'}">हिन्दी (Hindi)</button>
                  </div>
                </div>
                <div class="field-group">
                  <label>Reading &amp; Writing Passage</label>
                  <select id="sc-passage" class="select">
                    ${READING_PASSAGES.filter((p) => p.language === language)
                      .map((p) => `<option value="${p.id}" ${passageId === p.id ? 'selected' : ''}>${escapeHtml(p.title)}</option>`)
                      .join('')}
                  </select>
                </div>
              </div>

              <div style="display:flex;justify-content:flex-end;" class="step-actions">
                <button type="button" id="sc-to-hw" class="btn btn-primary" ${canProceed ? '' : 'disabled'}>
                  <span>Continue to Handwriting Sample</span>
                  ${iconSvg('arrowRight')}
                </button>
              </div>
            </section>
            `
            : step === 'handwriting'
            ? `
            <section class="card" style="display:flex;flex-direction:column;gap:1.25rem;">
              <div style="display:flex;gap:0.85rem;align-items:flex-start;border-bottom:1px solid var(--border-stone);padding-bottom:1rem;">
                <div class="icon-box icon-box-teal">${iconSvg('camera', 'icon-md')}</div>
                <div>
                  <h2 class="section-h2">Track 1: Handwriting Photo &amp; Cleanup</h2>
                  <p class="muted-sm">Ask the child to write the prompt sentence on lined paper, then upload a clear photo (or load a sample above).</p>
                </div>
              </div>

              <div class="pipeline-box" style="padding:1rem;">
                <span class="muted-xs" style="font-weight:700;text-transform:uppercase;">Dictation / Copy Prompt for Child</span>
                <p class="font-display" style="margin-top:0.3rem;font-size:1rem;font-weight:600;">“${escapeHtml(selectedPassage.handwritingPrompt)}”</p>
              </div>

              <div class="grid-2">
                <div style="display:flex;flex-direction:column;gap:0.85rem;">
                  <div class="hw-upload-stack">
                    <label class="dropzone">
                      <span class="text-teal">${iconSvg('upload', 'icon-lg')}</span>
                      <span style="margin-top:0.45rem;font-size:0.875rem;font-weight:700;">Upload handwriting photo</span>
                      <span class="muted-xs">PNG or JPG — cleaned automatically on canvas</span>
                      <input type="file" id="sc-hw-file" accept="image/*" class="hidden" />
                    </label>
                    <label class="btn btn-peach camera-capture-btn" style="cursor:pointer;">
                      ${iconSvg('camera')}
                      <span>Take Photo with Camera</span>
                      <input type="file" id="sc-hw-camera" accept="image/*" capture="environment" class="hidden" />
                    </label>
                  </div>

                  <div class="pipeline-box" style="display:flex;flex-direction:column;gap:0.75rem;">
                    <div style="display:flex;justify-content:space-between;font-size:0.75rem;font-weight:700;">
                      <span>Image Cleanup Controls</span>
                      <span class="font-mono text-teal">Canvas Pipeline</span>
                    </div>
                    <div>
                      <div style="display:flex;justify-content:space-between;" class="muted-xs">
                        <span>Straighten / Deskew</span><span class="font-mono" id="sc-rot-val">${rotationDeg}°</span>
                      </div>
                      <input type="range" id="sc-rot-range" min="-10" max="10" step="0.5" value="${rotationDeg}" style="width:100%;" />
                    </div>
                    <div>
                      <div style="display:flex;justify-content:space-between;" class="muted-xs">
                        <span>Ink Contrast Adjustment</span><span class="font-mono" id="sc-con-val">${contrast.toFixed(2)}x</span>
                      </div>
                      <input type="range" id="sc-con-range" min="0.9" max="2.2" step="0.05" value="${contrast}" style="width:100%;" />
                    </div>
                  </div>
                </div>

                <div style="display:flex;flex-direction:column;gap:0.75rem;">
                  <div class="preview-frame">
                    <div class="preview-header">
                      <span>Preprocessed Image Preview</span>
                      <span>${estimatedLines} line(s) detected</span>
                    </div>
                    ${
                      cleanedImageUrl
                        ? `<img src="${cleanedImageUrl}" alt="Cleaned handwriting preview" class="preview-img" />`
                        : `<div class="muted-xs" style="height:11rem;display:flex;align-items:center;justify-content:center;padding:1rem;text-align:center;">Upload a photo or select a quick-load school sample above to preview cleanup.</div>`
                    }
                  </div>
                  <div class="grid-2" style="gap:0.75rem;">
                    <div class="mini-card" style="background:var(--bg-subtle);">
                      <span class="muted-xs">Spacing Irregularity</span>
                      <div class="font-mono" style="font-size:1.1rem;font-weight:700;">${spacingIrregularity}<span class="muted-xs">/100</span></div>
                    </div>
                    <div class="mini-card" style="background:var(--bg-subtle);">
                      <span class="muted-xs">Letter Size Variance</span>
                      <div class="font-mono" style="font-size:1.1rem;font-weight:700;">${letterSizeVariance}<span class="muted-xs">/100</span></div>
                    </div>
                  </div>
                </div>
              </div>

              <div class="field-group">
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;">
                  <label>Observed Handwritten Text (preserving exact spelling &amp; reversals)</label>
                  ${
                    apiKey && cleanedImageUrl
                      ? `<button type="button" id="sc-vision-btn" class="btn btn-soft-teal btn-sm" ${isExtractingVision ? 'disabled' : ''}>${
                          isExtractingVision ? 'Reading...' : 'Extract Text with Vision AI'
                        }</button>`
                      : ''
                  }
                </div>
                <textarea id="sc-hw-text" rows="2" class="textarea font-mono" placeholder="${escapeHtml(selectedPassage.handwritingPrompt)}">${escapeHtml(observedHandwriting)}</textarea>
                ${visionNote ? `<p class="muted-xs text-teal">${escapeHtml(visionNote)}</p>` : ''}
              </div>

              <div class="step-actions">
                <button type="button" id="sc-back-consent" class="btn btn-outline">${iconSvg('arrowLeft')} <span>Back</span></button>
                <button type="button" id="sc-to-audio" class="btn btn-primary"><span>Continue to 30s Reading</span> ${iconSvg('arrowRight')}</button>
              </div>
            </section>
            `
            : step === 'audio'
            ? `
            <section class="card" style="display:flex;flex-direction:column;gap:1.25rem;">
              <div style="display:flex;gap:0.85rem;align-items:flex-start;border-bottom:1px solid var(--border-stone);padding-bottom:1rem;">
                <div class="icon-box icon-box-sky">${iconSvg('mic', 'icon-md')}</div>
                <div>
                  <h2 class="section-h2">Track 2: 30-Second Reading Aloud</h2>
                  <p class="muted-sm">Have the child read the passage below aloud at their natural pace. Record directly in the browser or upload a short clip.</p>
                </div>
              </div>

              <div class="pipeline-box" style="padding:1.2rem;">
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:0.5rem;margin-bottom:0.45rem;" class="muted-xs">
                  <span style="font-weight:700;text-transform:uppercase;">${escapeHtml(selectedPassage.title)}</span>
                  <span>Expected pace: ${selectedPassage.expectedWpmMin}–${selectedPassage.expectedWpmMax} WPM</span>
                </div>
                <p class="font-display" style="font-size:1.125rem;line-height:1.65;color:var(--ink-900);">${escapeHtml(selectedPassage.readingPrompt)}</p>
              </div>

              <div class="grid-2">
                <div class="mini-card" style="background:rgba(245,245,244,0.65);display:flex;flex-direction:column;justify-content:space-between;">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <span class="field-label">In-Browser Microphone (Max 30s)</span>
                    <span class="font-mono" id="sc-rec-timer" style="font-size:0.875rem;font-weight:700;color:var(--teal-800);">${String(recordSeconds).padStart(2, '0')}s / 30s</span>
                  </div>
                  <div class="waveform-box" id="sc-waveform">
                    ${waveformPeaks
                      .slice(-40)
                      .map(
                        (pk) =>
                          `<div class="waveform-bar ${isRecording ? 'recording' : ''}" style="height:${Math.max(
                            12,
                            Math.round(pk * 100)
                          )}%"></div>`
                      )
                      .join('')}
                  </div>
                  <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
                    ${
                      isRecording
                        ? `<button type="button" id="sc-stop-rec" class="btn btn-danger" style="flex:1;">${iconSvg('square')} <span id="sc-rec-left">Stop (${30 - recordSeconds}s left)</span></button>`
                        : `<button type="button" id="sc-start-rec" class="btn btn-primary" style="flex:1;">${iconSvg('mic')} <span>Start Recording</span></button>`
                    }
                    <label class="btn btn-outline btn-sm" style="cursor:pointer;">
                      ${iconSvg('upload')}
                      <span>Upload Audio</span>
                      <input type="file" id="sc-audio-file" accept="audio/*" class="hidden" />
                    </label>
                  </div>
                  ${micError ? `<p class="muted-xs" style="color:var(--amber-700);margin-top:0.45rem;">${escapeHtml(micError)}</p>` : ''}
                </div>

                <div class="pipeline-box" style="display:flex;flex-direction:column;gap:0.65rem;">
                  <span class="field-label">Audio Preprocessing &amp; Pause Metrics</span>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.55rem;">
                    <div class="mini-card" style="padding:0.6rem;"><span class="muted-xs">Duration</span><div class="font-mono" style="font-weight:700;">${audioDurationSec}s</div></div>
                    <div class="mini-card" style="padding:0.6rem;"><span class="muted-xs">Long Pauses (≥1.2s)</span><div class="font-mono" style="font-weight:700;">${longPauseCount}</div></div>
                    <div class="mini-card" style="padding:0.6rem;"><span class="muted-xs">Longest Pause</span><div class="font-mono" style="font-weight:700;">${longestPauseSec}s</div></div>
                    <div class="mini-card" style="padding:0.6rem;"><span class="muted-xs">Noise Floor</span><div class="font-mono" style="font-weight:700;">${noiseFloorDb} dB</div></div>
                  </div>
                  <p class="muted-xs">Word timestamps detect hesitations, repetitions, skipped words, and reading pace.</p>
                </div>
              </div>

              <div class="field-group">
                <label>Spoken Words Transcript (auto-captured via Speech API / sample, or edit below)</label>
                <textarea id="sc-audio-text" rows="2" class="textarea" placeholder="Words read aloud will appear here during recording, or type/paste observed reading...">${escapeHtml(manualTranscript)}</textarea>
                ${
                  spokenWords.length
                    ? `<div class="word-chip-list">${spokenWords
                        .slice(0, 32)
                        .map((w) => {
                          const cls =
                            w.status === 'hesitation'
                              ? 'hesitation'
                              : w.status === 'repeated' || w.status === 'substituted'
                              ? 'issue'
                              : '';
                          return `<span class="word-chip ${cls}">${escapeHtml(w.word)} <span class="font-mono" style="font-size:0.65rem;opacity:0.6;">${w.startSec.toFixed(1)}s</span></span>`;
                        })
                        .join('')}${
                        spokenWords.length > 32
                          ? `<span class="muted-xs">+${spokenWords.length - 32} more words</span>`
                          : ''
                      }</div>`
                    : ''
                }
              </div>

              <div class="step-actions">
                <button type="button" id="sc-back-hw" class="btn btn-outline">${iconSvg('arrowLeft')} <span>Back</span></button>
                <button type="button" id="sc-run-btn" class="btn btn-primary">${iconSvg('checkCircle')} <span>Analyze &amp; Generate Report</span></button>
              </div>
            </section>
            `
            : `
            <section class="card" style="padding:4rem 1.5rem;text-align:center;display:flex;flex-direction:column;align-items:center;gap:0.85rem;">
              <div class="icon-box icon-box-teal spin" style="width:3.25rem;height:3.25rem;">${iconSvg('refresh', 'icon-lg')}</div>
              <h2 class="section-h2">Building Plain-Language Screening Report</h2>
              <p class="muted-sm">${escapeHtml(statusMessage)}</p>
              <span class="pill-teal">${iconSvg('shieldCheck')} Raw photo &amp; audio files are purged immediately after scoring</span>
            </section>
            `
        }
      </div>
    `;

    // Wire preset buttons
    container.querySelectorAll('[data-preset-id]').forEach((b) => {
      b.addEventListener('click', () => {
        const preset = DEMO_PRESETS.find((p) => p.id === b.getAttribute('data-preset-id'));
        if (preset) loadDemoPreset(preset, container);
      });
    });

    if (step === 'consent') {
      const c1 = container.querySelector('#sc-consent-data');
      const c2 = container.querySelector('#sc-consent-disc');
      const c3 = container.querySelector('#sc-save-dash');
      const nextBtn = container.querySelector('#sc-to-hw');
      const syncProceed = () => {
        nextBtn.disabled = !(consentData && consentDisclaimer);
      };
      c1.addEventListener('change', (e) => {
        consentData = e.target.checked;
        syncProceed();
      });
      c2.addEventListener('change', (e) => {
        consentDisclaimer = e.target.checked;
        syncProceed();
      });
      c3.addEventListener('change', (e) => {
        saveToDashboard = e.target.checked;
      });
      container.querySelector('#sc-child-name').addEventListener('input', (e) => (childName = e.target.value));
      container.querySelector('#sc-student-code').addEventListener('input', (e) => (studentCode = e.target.value));
      container.querySelector('#sc-age').addEventListener('input', (e) => (ageYears = Number(e.target.value) || 8));
      container.querySelector('#sc-grade').addEventListener('change', (e) => (grade = e.target.value));
      container.querySelector('#sc-section').addEventListener('input', (e) => (classSection = e.target.value));
      container.querySelector('#sc-lang-en').addEventListener('click', () => {
        language = 'en';
        passageId = READING_PASSAGES.find((p) => p.language === 'en').id;
        render(container);
      });
      container.querySelector('#sc-lang-hi').addEventListener('click', () => {
        language = 'hi';
        passageId = READING_PASSAGES.find((p) => p.language === 'hi').id;
        render(container);
      });
      container.querySelector('#sc-passage').addEventListener('change', (e) => (passageId = e.target.value));
      nextBtn.addEventListener('click', () => {
        step = 'handwriting';
        render(container);
      });
    } else if (step === 'handwriting') {
      const handleImageSelection = (file) => {
        if (!file) return;
        rawImageFile = file;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            rawImageUrl = reader.result;
            rotationDeg = 0;
            visionNote = apiKey
              ? 'Image cleaned on canvas. Click "Extract Text with Vision AI" or type the observed words.'
              : 'Image cleaned on canvas. Verify or enter the observed handwritten words below.';
            refreshPreprocessedImage(container);
          }
        };
        reader.readAsDataURL(file);
      };
      container.querySelector('#sc-hw-file').addEventListener('change', (e) => {
        handleImageSelection(e.target.files?.[0]);
      });
      const camInput = container.querySelector('#sc-hw-camera');
      if (camInput) {
        camInput.addEventListener('change', (e) => {
          handleImageSelection(e.target.files?.[0]);
        });
      }
      const rotRange = container.querySelector('#sc-rot-range');
      rotRange.addEventListener('input', (e) => {
        rotationDeg = Number(e.target.value);
        const lbl = container.querySelector('#sc-rot-val');
        if (lbl) lbl.textContent = `${rotationDeg}°`;
      });
      rotRange.addEventListener('change', (e) => {
        rotationDeg = Number(e.target.value);
        refreshPreprocessedImage(container);
      });
      const conRange = container.querySelector('#sc-con-range');
      conRange.addEventListener('input', (e) => {
        contrast = Number(e.target.value);
        const lbl = container.querySelector('#sc-con-val');
        if (lbl) lbl.textContent = `${contrast.toFixed(2)}x`;
      });
      conRange.addEventListener('change', (e) => {
        contrast = Number(e.target.value);
        refreshPreprocessedImage(container);
      });
      container.querySelector('#sc-hw-text').addEventListener('input', (e) => {
        observedHandwriting = e.target.value;
      });
      const visionBtn = container.querySelector('#sc-vision-btn');
      if (visionBtn) {
        visionBtn.addEventListener('click', async () => {
          if (!apiKey || !cleanedImageUrl) return;
          isExtractingVision = true;
          visionNote = 'Reading handwriting with Gemini Vision...';
          render(container);
          try {
            const base64Data = cleanedImageUrl.split(',')[1];
            const res = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
                apiKey
              )}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  contents: [
                    {
                      parts: [
                        {
                          text: 'Transcribe the child handwriting in this image EXACTLY as written, preserving every spelling mistake, phonetic spelling, and letter reversal. Return only the transcribed text.',
                        },
                        { inlineData: { mimeType: 'image/png', data: base64Data } },
                      ],
                    },
                  ],
                }),
              }
            );
            const data = await res.json();
            const extracted = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
            if (extracted) {
              observedHandwriting = extracted;
              visionNote = 'Handwriting text extracted via Vision LLM. Review or edit below.';
            } else {
              visionNote = 'Vision API returned empty text—please enter observed words manually.';
            }
          } catch {
            visionNote = 'Vision API request failed—continuing with local rules.';
          } finally {
            isExtractingVision = false;
            render(container);
          }
        });
      }
      container.querySelector('#sc-back-consent').addEventListener('click', () => {
        step = 'consent';
        render(container);
      });
      container.querySelector('#sc-to-audio').addEventListener('click', () => {
        step = 'audio';
        render(container);
      });
    } else if (step === 'audio') {
      const startBtn = container.querySelector('#sc-start-rec');
      const stopBtn = container.querySelector('#sc-stop-rec');
      if (startBtn) {
        startBtn.addEventListener('click', async () => {
          micError = '';
          try {
            if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
              throw new Error('Recording unavailable');
            }
            const sessionId = ++activeSessionId;
            audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (sessionId !== activeSessionId) {
              audioStream.getTracks().forEach((t) => t.stop());
              audioStream = null;
              return;
            }
            const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
            const supportedType =
              typeof MediaRecorder.isTypeSupported === 'function'
                ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || ''
                : '';
            mediaRecorder = supportedType
              ? new MediaRecorder(audioStream, { mimeType: supportedType })
              : new MediaRecorder(audioStream);
            audioChunks = [];
            recStartMs = Date.now();
            recordSeconds = 0;
            spokenWords = [];
            manualTranscript = '';

            // Capture live mic levels for waveform display
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            const ctx = new AudioCtx();
            activeAudioCtx = ctx;
            const src = ctx.createMediaStreamSource(audioStream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 128;
            src.connect(analyser);
            const freqData = new Uint8Array(analyser.frequencyBinCount);

            analyserId = setInterval(() => {
              analyser.getByteFrequencyData(freqData);
              const avg = freqData.reduce((a, b) => a + b, 0) / Math.max(1, freqData.length);
              const level = Math.min(1, Math.max(0.08, avg / 110));
              waveformPeaks = [...waveformPeaks.slice(1), Number(level.toFixed(2))];
              const wf = container.querySelector('#sc-waveform');
              if (wf) {
                wf.innerHTML = waveformPeaks
                  .slice(-40)
                  .map(
                    (pk) =>
                      `<div class="waveform-bar recording" style="height:${Math.max(
                        12,
                        Math.round(pk * 100)
                      )}%"></div>`
                  )
                  .join('');
              }
            }, 150);

            // Record spoken words with timestamps via Speech API
            const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (SpeechRec) {
              recognition = new SpeechRec();
              recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
              recognition.continuous = true;
              recognition.interimResults = true;
              const captured = [];
              recognition.onresult = (event) => {
                const elapsed = (Date.now() - recStartMs) / 1000;
                for (let i = event.resultIndex; i < event.results.length; i++) {
                  if (event.results[i].isFinal) {
                    const words = event.results[i][0].transcript.trim().split(/\s+/).filter(Boolean);
                    const perWord = Math.max(0.28, Math.min(0.6, 1.8 / Math.max(1, words.length)));
                    words.forEach((w, idx) => {
                      const startSec = Math.max(0.1, +(elapsed - (words.length - idx) * perWord).toFixed(2));
                      captured.push({ word: w, startSec, endSec: +(startSec + perWord * 0.85).toFixed(2) });
                    });
                    spokenWords = [...captured];
                    manualTranscript = captured.map((w) => w.word).join(' ');
                    const txtEl = container.querySelector('#sc-audio-text');
                    if (txtEl && document.activeElement !== txtEl) {
                      txtEl.value = manualTranscript;
                    }
                  }
                }
              };
              recognition.onerror = () => {
                // Keep audio recording running even if speech recognition is unavailable on device
              };
              try {
                recognition.start();
              } catch {
                // ignore
              }
            }

            mediaRecorder.ondataavailable = (ev) => {
              if (ev.data.size > 0) audioChunks.push(ev.data);
            };
            mediaRecorder.onstop = async () => {
              if (sessionId !== activeSessionId) return;
              const recordedMime =
                mediaRecorder?.mimeType || audioChunks[0]?.type || supportedType || 'audio/webm';
              cleanupStreams();
              audioBlob = new Blob(audioChunks, { type: recordedMime });
              try {
                const m = await analyzeAudioBlob(audioBlob);
                audioDurationSec = m.durationSec;
                longPauseCount = m.longPauseCount;
                longestPauseSec = m.longestPauseSec;
                noiseFloorDb = m.noiseFloorDb;
                waveformPeaks = m.waveformPeaks;
              } catch {
                audioDurationSec = Math.max(1, recordSeconds);
              }
              isRecording = false;
              render(container);
            };

            mediaRecorder.start();
            isRecording = true;
            // Auto-stop recording at the 30-second limit (update timer DOM in-place to avoid flicker)
            timerId = setInterval(() => {
              recordSeconds += 1;
              const timerEl = container.querySelector('#sc-rec-timer');
              if (timerEl) timerEl.textContent = `${String(recordSeconds).padStart(2, '0')}s / 30s`;
              const leftEl = container.querySelector('#sc-rec-left');
              if (leftEl) leftEl.textContent = `Stop (${Math.max(0, 30 - recordSeconds)}s left)`;
              if (recordSeconds >= 30 && mediaRecorder && mediaRecorder.state !== 'inactive') {
                mediaRecorder.stop();
              }
            }, 1000);
            render(container);
          } catch {
            cleanupStreams();
            micError =
              'Microphone access was blocked or requires HTTPS on mobile. You can upload an audio clip or use a sample reading clip above.';
            render(container);
          }
        });
      }
      if (stopBtn) {
        stopBtn.addEventListener('click', () => {
          if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
          isRecording = false;
        });
      }
      container.querySelector('#sc-audio-file').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        audioBlob = file;
        try {
          const m = await analyzeAudioBlob(file);
          audioDurationSec = m.durationSec;
          longPauseCount = m.longPauseCount;
          longestPauseSec = m.longestPauseSec;
          noiseFloorDb = m.noiseFloorDb;
          waveformPeaks = m.waveformPeaks;
        } catch {
          micError = 'Could not decode audio file—you can still enter or load transcript words.';
        }
        render(container);
      });
      container.querySelector('#sc-audio-text').addEventListener('input', (e) => {
        manualTranscript = e.target.value;
        const tokens = manualTranscript.trim().split(/\s+/).filter(Boolean);
        const stepSec = Math.max(0.35, audioDurationSec / Math.max(1, tokens.length));
        spokenWords = tokens.map((word, idx) => ({
          word,
          startSec: +(idx * stepSec + 0.2).toFixed(2),
          endSec: +((idx + 0.8) * stepSec + 0.2).toFixed(2),
        }));
      });
      container.querySelector('#sc-back-hw').addEventListener('click', () => {
        step = 'handwriting';
        render(container);
      });
      container.querySelector('#sc-run-btn').addEventListener('click', async () => {
        step = 'processing';
        statusMessage = 'Running parallel handwriting & reading-voice checks...';
        render(container);

        const effectiveObserved = observedHandwriting.trim() || selectedPassage.handwritingPrompt;
        const effectiveWords =
          spokenWords.length > 0
            ? spokenWords
            : (manualTranscript.trim() || selectedPassage.readingPrompt)
                .split(/\s+/)
                .filter(Boolean)
                .map((word, idx) => ({
                  word,
                  startSec: +(idx * 0.65 + 0.2).toFixed(2),
                  endSec: +(idx * 0.65 + 0.6).toFixed(2),
                }));

        const payload = {
          childName: childName.trim() || 'Student Sample',
          studentCode: studentCode.trim() || 'STU-501',
          ageYears,
          grade,
          classSection: classSection.trim() || 'General',
          language,
          consentGiven: consentData && consentDisclaimer,
          consentTimestamp: new Date().toISOString(),
          saveToDashboard,
          analysisMode: apiKey ? 'vision-stt-hybrid' : 'local-rules',
          handwriting: {
            expectedText: selectedPassage.handwritingPrompt,
            observedText: effectiveObserved,
            spacingIrregularity,
            letterSizeVariance,
            contrastAdjusted: contrast !== 1,
            deskewDegrees: rotationDeg,
            imageProvided: Boolean(rawImageUrl),
          },
          audio: {
            passageText: selectedPassage.readingPrompt,
            spokenWords: effectiveWords,
            durationSec: audioDurationSec || 30,
            longPauseCount,
            longestPauseSec,
            noiseFloorDb,
            audioProvided: Boolean(audioBlob || spokenWords.length),
          },
        };

        statusMessage = 'Running rule-based scorer & in-built self-training AI...';
        render(container);

        // Ask Gemini for a secondary AI score if key exists
        let geminiAiResult = null;
        if (apiKey) {
          try {
            const gRes = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
                apiKey
              )}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  contents: [
                    {
                      parts: [
                        {
                          text: `Evaluate dyslexia screening indicators (NOT diagnosis). Return strict JSON {"score":0-100,"riskLevel":"LOW"|"MODERATE"|"HIGH","reason":"short 1-sentence reason"}. Expected handwriting: "${payload.handwriting.expectedText}". Observed handwriting: "${payload.handwriting.observedText}". Spacing irregularity: ${payload.handwriting.spacingIrregularity}/100. Letter size variance: ${payload.handwriting.letterSizeVariance}/100. Reading duration: ${payload.audio.durationSec}s, long pauses: ${payload.audio.longPauseCount}, spoken words count: ${payload.audio.spokenWords.length}.`,
                        },
                      ],
                    },
                  ],
                }),
              }
            );
            const gData = await gRes.json();
            const rawTxt = gData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
            const match = rawTxt.match(/\{[\s\S]*\}/);
            if (match) {
              const parsed = JSON.parse(match[0]);
              if (typeof parsed.score === 'number' && parsed.riskLevel) {
                geminiAiResult = {
                  label: 'Gemini 2.5 Flash AI',
                  score: Math.max(0, Math.min(100, Math.round(parsed.score))),
                  riskLevel: String(parsed.riskLevel).toUpperCase(),
                  reason: String(parsed.reason || ''),
                };
              }
            }
          } catch {
            // Keep Gemini comparison optional on network error
          }
        }
        payload.geminiAiResult = geminiAiResult;

        const formData = new FormData();
        formData.append('payload', JSON.stringify(payload));
        if (rawImageFile) formData.append('handwritingImage', rawImageFile);
        if (audioBlob) {
          const ext = audioBlob.type.includes('mp4')
            ? 'm4a'
            : audioBlob.type.includes('ogg')
            ? 'ogg'
            : audioBlob.type.includes('wav')
            ? 'wav'
            : 'webm';
          formData.append('readingAudio', audioBlob, `reading.${ext}`);
        }

        let report;
        try {
          const response = await fetch('/api/screenings', { method: 'POST', body: formData });
          if (!response.ok) throw new Error('API error');
          const json = await response.json();
          report = json.report;
          if (json.modelState) {
            try {
              localStorage.setItem('lexiscreen_adaptive_model_v1', JSON.stringify(json.modelState));
            } catch {
              // ignore
            }
          }
        } catch {
          // Run local scoring and local self-training fallback
          report = runRuleBasedScoring(payload, payload.analysisMode);
          let localModel = createInitialModelState();
          try {
            const savedM = localStorage.getItem('lexiscreen_adaptive_model_v1');
            if (savedM) localModel = JSON.parse(savedM);
          } catch {
            // ignore
          }
          const aiPred = predictWithAdaptiveAi(report.signals, localModel);
          const nextModel = trainAdaptiveAiStep(localModel, report.signals, report.totalScore / 100, false);
          try {
            localStorage.setItem('lexiscreen_adaptive_model_v1', JSON.stringify(nextModel));
          } catch {
            // ignore
          }
          report.modelComparison = buildDualComparison(
            report,
            { ...aiPred, trainingSamples: nextModel.trainingSamples, weights: nextModel.weights },
            geminiAiResult
          );
        }

        // Wipe raw photo and audio from browser memory
        statusMessage = 'Deleting raw handwriting photo & audio recording from memory...';
        rawImageUrl = '';
        cleanedImageUrl = '';
        rawImageFile = null;
        audioBlob = null;
        render(container);

        await new Promise((r) => setTimeout(r, 450));
        step = 'consent';
        onCompleteReport(report);
      });
    }
  }

  return { render, cleanup: cleanupStreams };
}
