import { escapeHtml, iconSvg } from '../icons.js';

const SIGNALS_TABLE = [
  {
    signal: 'Letter or word reversals (e.g., b/d, p/q)',
    source: 'Handwriting',
    why: 'Persistent reversals beyond the early school years can be one flag. Common in young children, so never used alone.',
  },
  {
    signal: 'Sound-based spelling (e.g., "fotograf")',
    source: 'Handwriting',
    why: 'Suggests difficulty mapping sounds to letters.',
  },
  {
    signal: 'Uneven spacing and letter size',
    source: 'Handwriting',
    why: 'Can point to effortful, uncertain writing.',
  },
  {
    signal: 'Hesitations and long pauses',
    source: 'Audio',
    why: 'May reflect slow word decoding.',
  },
  {
    signal: 'Repeated or skipped words',
    source: 'Audio',
    why: 'May indicate losing place while reading.',
  },
  {
    signal: 'Reading pace and self-corrections',
    source: 'Audio',
    why: 'Gives an overall fluency picture.',
  },
];

export function renderOverviewView(container, { onNavigate }) {
  container.innerHTML = `
    <div class="page-section">
      <section class="card-hero">
        <div class="hero-grid">
          <div style="display:flex;flex-direction:column;gap:1.1rem;">
            <div>
              <span class="pill-teal">${iconSvg('alert')} <span>Early Screening Aid — Not a Medical Diagnosis</span></span>
            </div>
            <h1 class="hero-h1">
              Spot early signs of dyslexia from a child’s
              <span class="text-teal">handwriting</span> and
              <span class="text-teal">reading voice</span>.
            </h1>
            <p class="lead-p">
              Many children who struggle with reading or spelling are never assessed and get
              labelled as lazy or slow instead. LexiScreen helps parents and teachers take the
              first step: noticing overlapping patterns in under two minutes, with a
              plain-language report to start a conversation with a specialist.
            </p>
            <div style="display:flex;flex-wrap:wrap;gap:0.65rem;padding-top:0.25rem;">
              <button type="button" class="btn btn-primary" data-go="screen">
                <span>Start 2-Minute Screening</span>
                ${iconSvg('arrowRight')}
              </button>
              <button type="button" class="btn btn-outline" data-go="dashboard">
                <span>View Teacher Dashboard</span>
              </button>
              <button type="button" class="btn btn-soft-teal" data-go="games">
                <span>Try Practice Games</span>
              </button>
            </div>
            <div class="muted-xs" style="display:flex;flex-wrap:wrap;gap:1rem;padding-top:0.25rem;">
              <span style="display:inline-flex;align-items:center;gap:0.35rem;">${iconSvg('trash')} Raw photos &amp; audio deleted immediately after analysis</span>
              <span style="display:inline-flex;align-items:center;gap:0.35rem;">${iconSvg('lock')} Consent required before any upload</span>
            </div>
          </div>

          <div class="pipeline-box">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem;">
              <span class="muted-xs" style="font-weight:700;text-transform:uppercase;">Parallel Screening Flow</span>
              <span class="badge badge-teal font-mono" style="font-size:0.68rem;">Multi-signal rule</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:0.75rem;">
              <div class="grid-2">
                <div class="mini-card">
                  <div style="display:flex;align-items:center;gap:0.4rem;font-size:0.75rem;font-weight:700;color:var(--teal-800);margin-bottom:0.35rem;">
                    ${iconSvg('camera')} <span>Handwriting Track</span>
                  </div>
                  <p class="muted-xs">Cleanup (crop, deskew, contrast) → reversal, phonetic spelling &amp; spacing checks.</p>
                </div>
                <div class="mini-card">
                  <div style="display:flex;align-items:center;gap:0.4rem;font-size:0.75rem;font-weight:700;color:var(--teal-800);margin-bottom:0.35rem;">
                    ${iconSvg('mic')} <span>30s Reading Track</span>
                  </div>
                  <p class="muted-xs">Noise check &amp; word timestamps → hesitations, skips, repetitions &amp; pace.</p>
                </div>
              </div>
              <div style="text-align:center;">
                <span class="badge badge-stone badge-pill">Rule-Based Scoring Layer (Weighted Checklist)</span>
              </div>
              <div style="border-radius:0.75rem;border:1px solid var(--teal-200);background:var(--teal-50);padding:0.85rem;">
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.75rem;font-weight:700;color:var(--teal-900);">
                  <span style="display:inline-flex;align-items:center;gap:0.4rem;">${iconSvg('fileText')} Plain-Language Report + PDF</span>
                  <span class="badge badge-stone font-mono" style="font-size:0.65rem;">LOW / MODERATE / HIGH</span>
                </div>
                <p class="muted-xs" style="color:var(--teal-800);margin-top:0.3rem;">
                  Highlights specific examples and practical next steps, then purges raw files.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section style="display:flex;flex-direction:column;gap:0.9rem;">
        <div>
          <h2 class="section-h2">Who LexiScreen is built for</h2>
          <p class="muted-sm">Designed to bridge the gap before formal diagnosis—especially where specialist assessments are hard to reach.</p>
        </div>
        <div class="grid-3">
          <div class="card">
            <div class="icon-box icon-box-teal" style="margin-bottom:0.75rem;">${iconSvg('shieldCheck', 'icon-md')}</div>
            <h3 style="font-size:1rem;font-weight:700;">Parents</h3>
            <p class="muted-sm" style="margin-top:0.4rem;">A private, calm first check at home when a child struggles with reading or spelling, with clear guidance on whether to seek an evaluation.</p>
          </div>
          <div class="card">
            <div class="icon-box icon-box-amber" style="margin-bottom:0.75rem;">${iconSvg('clipboardCheck', 'icon-md')}</div>
            <h3 style="font-size:1rem;font-weight:700;">Teachers &amp; Schools</h3>
            <p class="muted-sm" style="margin-top:0.4rem;">A fast way to notice which students may need reading support, plus a class overview dashboard and PDF summary to share with families.</p>
          </div>
          <div class="card">
            <div class="icon-box icon-box-slate" style="margin-bottom:0.75rem;">${iconSvg('bookOpenCheck', 'icon-md')}</div>
            <h3 style="font-size:1rem;font-weight:700;">Special Educators &amp; Counsellors</h3>
            <p class="muted-sm" style="margin-top:0.4rem;">A structured checklist of observed handwriting and fluency patterns to start an informed assessment conversation.</p>
          </div>
        </div>
      </section>

      <section class="card">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:1rem;">
          <div>
            <h2 class="section-h2">What the system checks</h2>
            <p class="muted-sm">No single signal decides the result. The scoring layer only raises the indicator when several signals appear together.</p>
          </div>
          <span class="badge badge-stone badge-pill">6 Documented Signals · 2 Parallel Tracks</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Signal</th><th>Source</th><th>Why it matters</th></tr>
            </thead>
            <tbody>
              ${SIGNALS_TABLE.map(
                (r) => `
                  <tr>
                    <td style="font-weight:600;color:var(--ink-900);">${escapeHtml(r.signal)}</td>
                    <td><span class="badge ${r.source === 'Handwriting' ? 'badge-teal' : 'badge-sky'}">${escapeHtml(r.source)}</span></td>
                    <td class="muted-sm">${escapeHtml(r.why)}</td>
                  </tr>
                `
              ).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="grid-2">
        <div class="card" style="border-color:var(--teal-200);background:rgba(240,253,250,0.45);">
          <h2 class="section-h2" style="color:var(--teal-900);margin-bottom:0.65rem;">Privacy &amp; Ethics Safeguards</h2>
          <ul class="muted-sm" style="padding-left:1.1rem;margin:0;display:flex;flex-direction:column;gap:0.45rem;">
            <li>Mandatory consent screen before any photo or voice recording.</li>
            <li>Raw handwriting photos and audio clips are deleted right after analysis.</li>
            <li>Only numeric scores and pattern summaries are saved in the teacher dashboard.</li>
            <li>Never uses stigmatizing labels—uses “possible indicators” and suggests considering a specialist assessment.</li>
          </ul>
        </div>
        <div class="card" style="border-color:var(--amber-200);background:rgba(255,251,235,0.5);">
          <h2 class="section-h2" style="color:var(--amber-900);margin-bottom:0.65rem;">Open Limitations &amp; Roadmap</h2>
          <ul class="muted-sm" style="padding-left:1.1rem;margin:0;display:flex;flex-direction:column;gap:0.45rem;">
            <li>Dyslexia has no single handwriting or voice signature—LexiScreen flags patterns, it cannot confirm anything.</li>
            <li>False positives may worry families and false negatives may falsely reassure them.</li>
            <li>Public datasets for Indic-language dyslexia are scarce; this prototype uses transparent rules and supports English + Hindi prompts.</li>
            <li>Not yet clinically validated—school &amp; specialist validation pilots are the next step.</li>
          </ul>
        </div>
      </section>

      <section class="card" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:1rem;">
        <div style="display:flex;align-items:center;gap:0.85rem;">
          <div class="icon-box icon-box-teal">${iconSvg('sparkles', 'icon-md')}</div>
          <div>
            <h3 style="font-size:1rem;font-weight:700;">Ready to try the live screening workflow?</h3>
            <p class="muted-sm">Upload your own handwriting photo &amp; voice clip, or test with built-in school samples.</p>
          </div>
        </div>
        <button type="button" class="btn btn-primary" data-go="screen">
          <span>Launch Screening Tool</span>
          ${iconSvg('arrowRight')}
        </button>
      </section>
    </div>
  `;

  container.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => onNavigate(btn.getAttribute('data-go')));
  });
}
