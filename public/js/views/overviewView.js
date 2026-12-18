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

function getPracticeStats() {
  try {
    const raw = localStorage.getItem('lexiscreen_game_progress_v1');
    if (raw) {
      const p = JSON.parse(raw);
      const stars = Number(p.stars || 0);
      const level = Math.floor(stars / 6) + 1;
      const pct = Math.min(100, Math.max(10, Math.round(((stars % 6) / 6) * 100)));
      return { stars, level, pct };
    }
  } catch {
    // ignore
  }
  return { stars: 0, level: 1, pct: 12 };
}

export function renderOverviewView(container, { onNavigate }) {
  const stats = getPracticeStats();

  container.innerHTML = `
    <div class="page-section">
      <!-- Signature Violet Level & Progress Banner (Mockup Middle Screen) -->
      <section class="level-banner">
        <div style="flex:1;min-width:16rem;">
          <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
            <span style="font-family:var(--font-display);font-size:1.35rem;font-weight:700;">Level ${stats.level}</span>
            <span style="border-radius:9999px;background:rgba(255,255,255,0.2);padding:0.15rem 0.65rem;font-size:0.72rem;font-weight:600;">${stats.stars} ★ Earned</span>
            <span style="border-radius:9999px;background:rgba(255,255,255,0.16);padding:0.15rem 0.65rem;font-size:0.72rem;font-weight:600;">Screening Aid · Not a Diagnosis</span>
          </div>
          <p style="margin-top:0.35rem;font-size:0.875rem;color:rgba(255,255,255,0.92);">
            This is your first step to noticing reading patterns &amp; building confidence!
          </p>
          <div class="level-progress-wrap">
            <div class="level-progress-fill" style="width:${stats.pct}%;">
              <span class="level-progress-knob"></span>
            </div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:0.85rem;">
          <div style="font-size:3rem;line-height:1;filter:drop-shadow(0 6px 12px rgba(0,0,0,0.2));">🏆</div>
        </div>
      </section>

      <!-- 5 Circular Quick-Action Discs -->
      <section class="quick-circle-row" aria-label="Quick Actions">
        <button type="button" class="quick-circle-btn" data-go="screen">
          <span class="quick-circle-disc">📝</span>
          <span>Screening</span>
        </button>
        <button type="button" class="quick-circle-btn" data-go="games">
          <span class="quick-circle-disc">🎮</span>
          <span>Games</span>
        </button>
        <button type="button" class="quick-circle-btn" data-scroll="signals-section">
          <span class="quick-circle-disc">🔍</span>
          <span>Signals</span>
        </button>
        <button type="button" class="quick-circle-btn" data-go="dashboard">
          <span class="quick-circle-disc">📊</span>
          <span>Dashboard</span>
        </button>
        <button type="button" class="quick-circle-btn" data-scroll="safeguards-section">
          <span class="quick-circle-disc">🛡️</span>
          <span>Safeguards</span>
        </button>
      </section>

      <!-- Core Hero Card -->
      <section class="card-hero">
        <div class="hero-grid">
          <div style="display:flex;flex-direction:column;gap:0.95rem;">
            <div>
              <span class="pill-teal">${iconSvg('sparkles')} <span>Early Screening + Playful Practice</span></span>
            </div>
            <h1 class="hero-h1">
              Spot early signs from <span class="circled-word">handwriting</span> &amp;
              <span class="italic-accent">reading voice</span>.
            </h1>
            <p class="lead-p">
              Many children who struggle with reading or spelling are never assessed and get
              labelled as lazy or slow instead. LexiScreen checks two simple inputs in under
              two minutes and pairs plain-language reports with 6 confidence-building games.
            </p>
            <div style="display:flex;flex-wrap:wrap;gap:0.65rem;padding-top:0.2rem;">
              <button type="button" class="btn btn-primary" data-go="screen">
                <span>Start 2-Minute Screening</span>
                ${iconSvg('arrowRight')}
              </button>
              <button type="button" class="btn btn-peach" data-go="games">
                <span>Play 6 Practice Games</span>
              </button>
            </div>
          </div>

          <div class="pipeline-box" style="background:rgba(255,255,255,0.85);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem;">
              <span class="muted-xs" style="font-weight:700;text-transform:uppercase;">Parallel Screening Flow</span>
              <span class="badge badge-teal font-mono">Multi-signal rule</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:0.7rem;">
              <div class="grid-2" style="gap:0.65rem;">
                <div class="mini-card">
                  <div style="display:flex;align-items:center;gap:0.35rem;font-size:0.75rem;font-weight:700;color:var(--violet-700);margin-bottom:0.3rem;">
                    ${iconSvg('camera')} <span>Handwriting</span>
                  </div>
                  <p class="muted-xs">Canvas cleanup → reversals, phonetic spelling &amp; spacing.</p>
                </div>
                <div class="mini-card">
                  <div style="display:flex;align-items:center;gap:0.35rem;font-size:0.75rem;font-weight:700;color:var(--violet-700);margin-bottom:0.3rem;">
                    ${iconSvg('mic')} <span>30s Voice</span>
                  </div>
                  <p class="muted-xs">Pause &amp; pace check → hesitations, skips &amp; repetitions.</p>
                </div>
              </div>
              <div style="text-align:center;">
                <span class="badge badge-amber">Rule-Based Scoring Layer</span>
              </div>
              <div style="border-radius:1rem;border:1px solid var(--border-strong);background:var(--violet-50);padding:0.8rem;">
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.75rem;font-weight:700;color:var(--ink-900);">
                  <span>Plain-Language Report + PDF</span>
                  <span class="badge badge-stone font-mono" style="font-size:0.65rem;">LOW / MOD / HIGH</span>
                </div>
                <p class="muted-xs" style="margin-top:0.25rem;">Raw photos &amp; audio are deleted immediately after analysis.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Illustrated Action Cards (Mockup Lessons/Games Style with ↗ Buttons) -->
      <section class="grid-3">
        <button type="button" class="feature-card-mock" data-go="screen">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="display:flex;align-items:center;gap:0.5rem;">
              <span class="icon-box icon-box-teal">${iconSvg('clipboardCheck', 'icon-md')}</span>
              <span class="font-display" style="font-size:1.05rem;font-weight:700;">Screening</span>
            </div>
            <span class="circle-arrow-btn" aria-hidden="true">↗</span>
          </div>
          <p class="muted-sm">Upload a handwriting photo and record 30s reading to get a clear, non-diagnostic indicator report &amp; PDF.</p>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="badge badge-teal">English + हिन्दी</span>
            <span style="font-size:1.8rem;">✍️</span>
          </div>
        </button>

        <button type="button" class="feature-card-mock" data-go="games">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="display:flex;align-items:center;gap:0.5rem;">
              <span class="icon-box icon-box-amber">${iconSvg('gamepad', 'icon-md')}</span>
              <span class="font-display" style="font-size:1.05rem;font-weight:700;">Games</span>
            </div>
            <span class="circle-arrow-btn" aria-hidden="true">↗</span>
          </div>
          <p class="muted-sm">6 calm multisensory games for b/d reversals, phonics tiles, syllable chopping, rhyming rockets &amp; fluency.</p>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="badge badge-amber">6 Kid-Safe Games</span>
            <span style="font-size:1.8rem;">🚀</span>
          </div>
        </button>

        <button type="button" class="feature-card-mock" data-go="dashboard">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="display:flex;align-items:center;gap:0.5rem;">
              <span class="icon-box icon-box-sky">${iconSvg('dashboard', 'icon-md')}</span>
              <span class="font-display" style="font-size:1.05rem;font-weight:700;">Dashboard</span>
            </div>
            <span class="circle-arrow-btn" aria-hidden="true">↗</span>
          </div>
          <p class="muted-sm">Teacher overview of flagged students, CSV class export, and shareable specialist summaries (scores only).</p>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="badge badge-sky">0 Bytes Raw Media</span>
            <span style="font-size:1.8rem;">🏫</span>
          </div>
        </button>
      </section>

      <!-- What the System Checks -->
      <section class="card" id="signals-section">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;margin-bottom:1rem;">
          <div>
            <h2 class="section-h2">What the system checks</h2>
            <p class="muted-sm">No single signal decides the result. The scoring layer only raises the indicator when several signals appear together.</p>
          </div>
          <span class="badge badge-teal">6 Documented Signals · 2 Parallel Tracks</span>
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

      <!-- Safeguards & Open Limitations -->
      <section class="grid-2" id="safeguards-section">
        <div class="card" style="background:linear-gradient(155deg,#ffffff,#f4f1fe);">
          <h2 class="section-h2" style="color:var(--violet-700);margin-bottom:0.65rem;">Privacy &amp; Ethics Safeguards</h2>
          <ul class="muted-sm" style="padding-left:1.1rem;margin:0;display:flex;flex-direction:column;gap:0.45rem;">
            <li>Mandatory consent screen before any photo or voice recording.</li>
            <li>Raw handwriting photos and audio clips are deleted right after analysis.</li>
            <li>Only numeric scores and pattern summaries are saved in the teacher dashboard.</li>
            <li>Never uses stigmatizing labels—uses “possible indicators” and suggests considering a specialist assessment.</li>
          </ul>
        </div>
        <div class="card" style="background:linear-gradient(155deg,#ffffff,#fef6ec);">
          <h2 class="section-h2" style="color:var(--amber-900);margin-bottom:0.65rem;">Open Limitations &amp; Roadmap</h2>
          <ul class="muted-sm" style="padding-left:1.1rem;margin:0;display:flex;flex-direction:column;gap:0.45rem;">
            <li>Dyslexia has no single handwriting or voice signature—LexiScreen flags patterns, it cannot confirm anything.</li>
            <li>False positives may worry families and false negatives may falsely reassure them.</li>
            <li>Public datasets for Indic-language dyslexia are scarce; this prototype uses transparent rules and supports English + Hindi prompts.</li>
            <li>Not yet clinically validated—school &amp; specialist validation pilots are the next step.</li>
          </ul>
        </div>
      </section>
    </div>
  `;

  container.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => onNavigate(btn.getAttribute('data-go')));
  });
  container.querySelectorAll('[data-scroll]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.getAttribute('data-scroll'));
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}
