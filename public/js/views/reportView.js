import { escapeHtml, iconSvg } from '../icons.js';
import {
  buildDualComparison,
  createInitialModelState,
  predictWithAdaptiveAi,
} from '../adaptiveModel.js';
import { downloadScreeningPdf } from '../mediaUtils.js';

function getLocalModelState() {
  try {
    const raw = localStorage.getItem('lexiscreen_adaptive_model_v1');
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return createInitialModelState();
}

// Render screening summary report with PDF and print options
export function renderReportView(
  container,
  { report, onNewScreening, onOpenDashboard, onOpenGames, onOpenToolkit, onTrainFeedback }
) {
  const isHigh = report.riskLevel === 'HIGH';
  const isMod = report.riskLevel === 'MODERATE';

  // Ensure both rule-based and adaptive AI comparison always show
  const comparison =
    report.modelComparison ||
    buildDualComparison(report, predictWithAdaptiveAi(report.signals, getLocalModelState()), null);
  const ai = comparison.adaptiveAi;
  const rule = comparison.ruleEngine;
  const gem = comparison.geminiAi;

  // Pick calm banner colors based on risk level
  const bannerStyle = isHigh
    ? 'background:rgba(255,241,242,0.9);border-color:var(--rose-200);'
    : isMod
    ? 'background:rgba(255,251,235,0.9);border-color:var(--amber-200);'
    : 'background:rgba(240,253,250,0.85);border-color:var(--teal-200);';

  const badgeBg = isHigh
    ? 'background:var(--rose-700);color:#fff;'
    : isMod
    ? 'background:var(--amber-700);color:#fff;'
    : 'background:var(--teal-700);color:#fff;';

  const titleColor = isHigh
    ? 'color:var(--rose-950);'
    : isMod
    ? 'color:var(--amber-950);'
    : 'color:var(--teal-900);';

  container.innerHTML = `
    <div class="container-narrow" style="display:flex;flex-direction:column;gap:1.25rem;">
      <div class="no-print" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.75rem;">
        <button type="button" class="btn btn-outline btn-sm" id="rep-back-dash">
          ${iconSvg('arrowLeft')}
          <span>Teacher Dashboard</span>
        </button>
        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
          <button type="button" class="btn btn-outline btn-sm" id="rep-print">${iconSvg('printer')} <span>Print</span></button>
          <button type="button" class="btn btn-primary btn-sm" id="rep-pdf">${iconSvg('download')} <span>Download PDF Report</span></button>
          <button type="button" class="btn btn-soft-amber btn-sm" id="rep-games">${iconSvg('gamepad')} <span>Practice Games</span></button>
          <button type="button" class="btn btn-soft-teal btn-sm" id="rep-toolkit">${iconSvg('sparkles')} <span>Kid’s Helper</span></button>
          <button type="button" class="btn btn-outline btn-sm" id="rep-new"><span>New Screening</span></button>
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;border-radius:0.75rem;border:1px solid var(--teal-200);background:rgba(240,253,250,0.75);padding:0.65rem 1rem;font-size:0.75rem;color:var(--teal-900);">
        <span style="display:inline-flex;align-items:center;gap:0.45rem;font-weight:600;">
          ${iconSvg('trash')}
          Privacy confirmed: Raw handwriting photo &amp; audio clip deleted automatically at ${escapeHtml(new Date(report.deletionReceipt.deletedAt).toLocaleTimeString())}.
        </span>
        <span class="font-mono">Stored: scores &amp; summary only</span>
      </div>

      <section class="card" style="${bannerStyle}">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:1rem;">
          <div style="flex:1;min-width:16rem;">
            <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;">
              <span class="badge badge-pill" style="${badgeBg}font-weight:700;">${escapeHtml(report.riskLevel)} INDICATOR</span>
              <span class="badge badge-pill badge-stone">Screening Aid — Not a Diagnosis</span>
            </div>
            <h1 class="font-display" style="margin-top:0.65rem;font-size:1.45rem;font-weight:700;${titleColor}">
              ${escapeHtml(report.headline)}
            </h1>
            <p class="muted-sm" style="margin-top:0.45rem;">${escapeHtml(report.plainSummary)}</p>
          </div>

          <div style="border-radius:0.75rem;border:1px solid #fff;background:rgba(255,255,255,0.92);padding:0.75rem 1rem;text-align:right;">
            <div class="muted-xs" style="font-weight:700;text-transform:uppercase;">Composite Score</div>
            <div class="font-mono" style="font-size:1.5rem;font-weight:700;color:var(--ink-900);">
              ${report.totalScore}<span style="font-size:0.85rem;font-weight:400;color:var(--ink-400);">/100</span>
            </div>
            <div class="muted-xs">${report.flaggedSignalCount} of 6 signals flagged</div>
          </div>
        </div>

        <div class="grid-4" style="margin-top:1.1rem;border-radius:0.75rem;background:rgba(255,255,255,0.85);padding:0.85rem;font-size:0.75rem;">
          <div><span class="muted-xs">Student</span><div style="font-weight:700;">${escapeHtml(report.childName)} (${escapeHtml(report.studentCode)})</div></div>
          <div><span class="muted-xs">Age / Grade</span><div style="font-weight:700;">${report.ageYears} yrs · ${escapeHtml(report.grade)} (${escapeHtml(report.classSection)})</div></div>
          <div><span class="muted-xs">Reading Pace</span><div class="font-mono" style="font-weight:700;">${report.readingMetrics.wpm} WPM <span style="font-family:var(--font-sans);font-weight:400;color:var(--ink-500);">(${escapeHtml(report.readingMetrics.expectedWpmRange)})</span></div></div>
          <div><span class="muted-xs">Language &amp; Date</span><div style="font-weight:700;">${report.language === 'hi' ? 'Hindi' : 'English'} · ${escapeHtml(new Date(report.createdAt).toLocaleDateString())}</div></div>
        </div>
      </section>

      <!-- Dual-Scorer Comparison: Current Rule Engine vs In-Built Self-Training AI -->
      <section class="card" style="background:linear-gradient(155deg,#ffffff 0%,#f2effe 100%);">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.65rem;margin-bottom:0.85rem;">
          <div>
            <span class="pill-teal">${iconSvg('sparkles')} <span>Dual-Model Comparison</span></span>
            <h2 class="section-h2" style="margin-top:0.4rem;">Current Scorer vs. In-Built Self-Training AI</h2>
          </div>
          <span class="badge badge-pill ${
            comparison.agreement === 'Exact Match'
              ? 'badge-teal'
              : comparison.agreement === 'Close'
              ? 'badge-amber'
              : 'badge-rose'
          }">${escapeHtml(comparison.agreement)} · Δ ${comparison.scoreDelta} pts</span>
        </div>

        <p class="muted-sm" style="margin-bottom:1rem;">${escapeHtml(comparison.summary)}</p>

        <div class="${gem ? 'grid-3' : 'grid-2'}">
          <!-- Model A: Current Rule-Based Engine -->
          <div class="mini-card">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="badge badge-teal">Current Engine</span>
              <span class="badge badge-stone font-mono">${escapeHtml(rule.riskLevel)}</span>
            </div>
            <div class="font-display" style="font-size:1rem;font-weight:700;margin-top:0.45rem;">${escapeHtml(rule.label)}</div>
            <div class="font-mono" style="font-size:1.65rem;font-weight:700;margin-top:0.35rem;color:var(--ink-900);">
              ${rule.score}<span class="muted-xs">/100</span>
            </div>
            <p class="muted-xs" style="margin-top:0.3rem;">Fixed documented weights across ${rule.flaggedCount} flagged signal(s) with multi-signal safeguard.</p>
          </div>

          <!-- Model B: In-Built Self-Training AI -->
          <div class="mini-card" style="border-color:var(--violet-500);background:rgba(246,244,254,0.75);">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="badge badge-amber">In-Built Self-Training AI</span>
              <span class="badge badge-stone font-mono">${escapeHtml(ai.riskLevel)}</span>
            </div>
            <div class="font-display" style="font-size:1rem;font-weight:700;margin-top:0.45rem;">${escapeHtml(ai.label)}</div>
            <div class="font-mono" style="font-size:1.65rem;font-weight:700;margin-top:0.35rem;color:var(--violet-700);">
              ${ai.score}<span class="muted-xs">/100 (${Math.round((ai.probability || 0) * 100)}% prob)</span>
            </div>
            <p class="muted-xs" style="margin-top:0.3rem;">
              Trained automatically on <strong>${ai.trainingSamples}</strong> samples (${ai.feedbackUpdates || 0} specialist updates).
            </p>
            <div style="display:flex;flex-wrap:wrap;gap:0.3rem;margin-top:0.5rem;">
              ${Object.entries(ai.weights || {})
                .map(
                  ([k, v]) => `<span class="badge badge-stone font-mono" style="font-size:0.65rem;">${escapeHtml(k)}: ${Number(v).toFixed(2)}</span>`
                )
                .join('')}
            </div>
          </div>

          ${
            gem
              ? `
              <div class="mini-card" style="border-color:var(--sky-200);background:rgba(240,249,255,0.7);">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span class="badge badge-sky">Cloud LLM</span>
                  <span class="badge badge-stone font-mono">${escapeHtml(gem.riskLevel)}</span>
                </div>
                <div class="font-display" style="font-size:1rem;font-weight:700;margin-top:0.45rem;">${escapeHtml(gem.label)}</div>
                <div class="font-mono" style="font-size:1.65rem;font-weight:700;margin-top:0.35rem;color:var(--sky-800);">
                  ${gem.score}<span class="muted-xs">/100</span>
                </div>
                <p class="muted-xs" style="margin-top:0.3rem;">${escapeHtml(gem.reason)}</p>
              </div>
              `
              : ''
          }
        </div>

        <!-- Live Feedback Loop to Train In-Built AI -->
        <div class="no-print" style="margin-top:1rem;border-top:1px solid var(--border-stone);padding-top:0.85rem;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.65rem;">
          <div>
            <span class="field-label">Teach the In-Built AI (Online Training):</span>
            <p class="muted-xs">${
              report.feedbackRecorded
                ? `Saved specialist feedback (${escapeHtml(report.feedbackRecorded)}) — weights updated!`
                : 'Confirm the real outcome below to retrain the in-built AI weights immediately.'
            }</p>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:0.4rem;">
            <button type="button" class="btn btn-outline btn-sm" data-train-lvl="LOW">Mark Clear (Low)</button>
            <button type="button" class="btn btn-soft-amber btn-sm" data-train-lvl="MODERATE">Confirm Moderate</button>
            <button type="button" class="btn btn-primary btn-sm" data-train-lvl="HIGH">Confirm Elevated (High)</button>
          </div>
        </div>
      </section>

      ${
        report.highlightedExamples.length
          ? `<section class="card">
              <h2 class="section-h2">Highlighted Examples Observed</h2>
              <p class="muted-xs" style="margin-bottom:0.9rem;">Concrete patterns extracted from the handwriting sample and reading timestamps.</p>
              <div class="grid-2">
                ${report.highlightedExamples
                  .map(
                    (ex) => `
                    <div class="pipeline-box" style="padding:0.9rem;">
                      <span class="badge ${ex.track === 'Handwriting' ? 'badge-teal' : 'badge-sky'}">${escapeHtml(ex.track)}</span>
                      <div style="margin-top:0.4rem;font-size:0.875rem;font-weight:700;">${escapeHtml(ex.title)}</div>
                      <div class="font-mono muted-xs" style="margin-top:0.25rem;color:var(--ink-700);">${escapeHtml(ex.detail)}</div>
                    </div>`
                  )
                  .join('')}
              </div>
            </section>`
          : ''
      }

      <section class="card">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:1rem;">
          <div>
            <h2 class="section-h2">Documented Weighted Checklist</h2>
            <p class="muted-xs">Transparent rule-based scoring across both tracks. No single signal decides the result.</p>
          </div>
          <span class="badge badge-stone badge-pill font-mono">HW flags: ${report.handwritingFlagCount}/3 · Audio flags: ${report.audioFlagCount}/3</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:0.75rem;">
          ${report.signals
            .map((sig) => {
              const pct = Math.round((sig.score / sig.maxWeight) * 100);
              return `
                <div style="border-radius:0.75rem;border:1px solid ${sig.flagged ? 'var(--amber-200)' : 'var(--border-stone)'};background:${sig.flagged ? 'rgba(255,251,235,0.45)' : 'rgba(250,250,249,0.5)'};padding:1rem;">
                  <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;">
                    <div style="display:flex;align-items:center;gap:0.5rem;">
                      <span class="badge ${sig.source === 'Handwriting' ? 'badge-teal' : 'badge-sky'}">${escapeHtml(sig.source)}</span>
                      <span style="font-size:0.875rem;font-weight:700;">${escapeHtml(sig.label)}</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:0.5rem;">
                      <span class="badge badge-pill ${sig.flagged ? 'badge-amber' : 'badge-teal'}">${sig.flagged ? 'Pattern Flagged' : 'Within Typical Range'}</span>
                      <span class="font-mono" style="font-size:0.75rem;font-weight:700;">${sig.score}/${sig.maxWeight}</span>
                    </div>
                  </div>
                  <div class="progress-track"><div class="progress-fill ${sig.flagged ? 'flagged' : ''}" style="width:${pct}%"></div></div>
                  <p class="muted-xs">${escapeHtml(sig.whyItMatters)}</p>
                  <div class="font-mono muted-xs" style="margin-top:0.35rem;color:var(--ink-800);">Observed: ${escapeHtml(sig.examples.join(' · '))}</div>
                  ${sig.note ? `<p class="muted-xs" style="margin-top:0.25rem;color:var(--teal-800);font-weight:600;">Note: ${escapeHtml(sig.note)}</p>` : ''}
                </div>
              `;
            })
            .join('')}
        </div>
      </section>

      <section class="grid-2">
        <div class="card">
          <h2 class="section-h2" style="margin-bottom:0.65rem;">Suggested Next Steps</h2>
          <ul class="muted-sm" style="padding-left:1.1rem;margin:0;display:flex;flex-direction:column;gap:0.45rem;">
            ${report.nextSteps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
          </ul>
        </div>
        <div class="card">
          <h2 class="section-h2" style="margin-bottom:0.65rem;">Where to Seek Assessment</h2>
          <ul class="muted-sm" style="padding-left:1.1rem;margin:0;display:flex;flex-direction:column;gap:0.45rem;">
            ${report.specialistGuidance.map((g) => `<li>${escapeHtml(g)}</li>`).join('')}
          </ul>
        </div>
      </section>

      <section class="card" style="background:var(--bg-subtle);padding:1rem;font-size:0.75rem;color:var(--ink-600);">
        <strong>Important reminder:</strong> LexiScreen is a prototype screening aid built on documented rules and is not clinically validated. False positives can happen if a child was tired, nervous, or unfamiliar with the passage; false negatives can also occur.
      </section>
    </div>
  `;

  container.querySelector('#rep-back-dash').addEventListener('click', onOpenDashboard);
  container.querySelector('#rep-print').addEventListener('click', () => window.print());
  container.querySelector('#rep-pdf').addEventListener('click', () => downloadScreeningPdf(report));
  container.querySelector('#rep-games').addEventListener('click', onOpenGames);
  container.querySelector('#rep-toolkit').addEventListener('click', onOpenToolkit);
  container.querySelector('#rep-new').addEventListener('click', onNewScreening);
  container.querySelectorAll('[data-train-lvl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (onTrainFeedback) onTrainFeedback(report, btn.getAttribute('data-train-lvl'));
    });
  });
}
